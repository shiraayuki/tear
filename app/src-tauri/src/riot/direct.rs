//! Direkter Zugriff auf die Riot-API mit dem Entwickler-Schlüssel. Nur für die Entwicklung.

use super::limit::{Limiter, Prio};
use super::{account_region, DataSource, Platform, Result, RiotError};
use async_trait::async_trait;
use serde_json::Value;
use std::time::Duration;

/// Hält den Schlüssel so, dass er in keiner Ausgabe auftaucht.
struct ApiKey(String);

impl std::fmt::Debug for ApiKey {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("ApiKey(hidden)")
    }
}

pub struct RiotDirect {
    http: reqwest::Client,
    key: ApiKey,
    limits: Limiter,
}

/// Sucht RIOT_API_KEY in der Umgebung oder in einer `.env` im Arbeitsordner oder darüber.
/// Wird zur Laufzeit gelesen, der Schlüssel steckt nie im Programm.
#[cfg(any(debug_assertions, feature = "dev-key"))]
fn load_key() -> Option<String> {
    if let Ok(k) = std::env::var("RIOT_API_KEY") {
        if !k.trim().is_empty() {
            return Some(k.trim().to_string());
        }
    }
    let mut dir = std::env::current_dir().ok()?;
    for _ in 0..5 {
        if let Ok(text) = std::fs::read_to_string(dir.join(".env")) {
            for line in text.lines() {
                if let Some(v) = line.trim().strip_prefix("RIOT_API_KEY=") {
                    let v = v.trim().trim_matches('"');
                    if !v.is_empty() {
                        return Some(v.to_string());
                    }
                }
            }
        }
        if !dir.pop() {
            break;
        }
    }
    None
}

#[cfg(not(any(debug_assertions, feature = "dev-key")))]
fn load_key() -> Option<String> {
    None
}

impl RiotDirect {
    pub fn from_env(http: reqwest::Client) -> Option<Self> {
        Some(Self { http, key: ApiKey(load_key()?), limits: Limiter::personal_key() })
    }

    async fn get(&self, host: &str, path: &str, prio: Prio) -> Result<Value> {
        let url = format!("https://{host}.api.riotgames.com{path}");
        let mut tries = 0u32;
        loop {
            tries += 1;
            self.limits.acquire(host, prio).await;
            let res = self.http.get(&url).header("X-Riot-Token", &self.key.0).send().await;
            let r = match res {
                Ok(r) => r,
                Err(_) if tries < 3 => {
                    tokio::time::sleep(Duration::from_millis(400 * tries as u64)).await;
                    continue;
                }
                Err(_) => return Err(RiotError::Net),
            };
            let h = r.headers();
            let hv = |n: &str| h.get(n).and_then(|v| v.to_str().ok()).map(str::to_string);
            self.limits.observe(host, hv("x-app-rate-limit").as_deref(), hv("x-app-rate-limit-count").as_deref());
            let status = r.status().as_u16();
            crate::metric_line(&format!("riot_{host}"), status as f64);
            match status {
                200 => return r.json::<Value>().await.map_err(|_| RiotError::Net),
                404 => return Err(RiotError::NotFound),
                401 | 403 => return Err(RiotError::Forbidden),
                429 if tries < 5 => {
                    // Riots Wartezeit einhalten. Fehlt sie (Engpass bei Riot), selbst länger warten.
                    let secs = hv("retry-after").and_then(|s| s.parse::<u64>().ok()).unwrap_or(1u64 << tries.min(4));
                    self.limits.pause(host, Duration::from_secs(secs));
                }
                500..=599 if tries < 3 => tokio::time::sleep(Duration::from_millis(800 * tries as u64)).await,
                s => return Err(RiotError::Http(s)),
            }
        }
    }
}

fn enc(s: &str) -> String {
    let mut o = String::new();
    for b in s.as_bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => o.push(*b as char),
            _ => o.push_str(&format!("%{b:02X}")),
        }
    }
    o
}

#[async_trait]
impl DataSource for RiotDirect {
    async fn account_by_riot_id(&self, p: &Platform, name: &str, tag: &str) -> Result<Value> {
        let path = format!("/riot/account/v1/accounts/by-riot-id/{}/{}", enc(name), enc(tag));
        self.get(account_region(p), &path, Prio::High).await
    }
    async fn account_by_puuid(&self, p: &Platform, puuid: &str) -> Result<Value> {
        self.get(account_region(p), &format!("/riot/account/v1/accounts/by-puuid/{}", enc(puuid)), Prio::High).await
    }
    async fn summoner(&self, p: &Platform, puuid: &str) -> Result<Value> {
        self.get(p.code, &format!("/lol/summoner/v4/summoners/by-puuid/{}", enc(puuid)), Prio::High).await
    }
    async fn league(&self, p: &Platform, puuid: &str, prio: Prio) -> Result<Value> {
        self.get(p.code, &format!("/lol/league/v4/entries/by-puuid/{}", enc(puuid)), prio).await
    }
    async fn mastery(&self, p: &Platform, puuid: &str) -> Result<Value> {
        self.get(p.code, &format!("/lol/champion-mastery/v4/champion-masteries/by-puuid/{}", enc(puuid)), Prio::High).await
    }
    async fn match_ids(&self, p: &Platform, puuid: &str, start: u32, count: u32) -> Result<Value> {
        let path = format!("/lol/match/v5/matches/by-puuid/{}/ids?start={start}&count={count}", enc(puuid));
        self.get(p.region, &path, Prio::High).await
    }
    async fn match_detail(&self, p: &Platform, id: &str) -> Result<Value> {
        self.get(p.region, &format!("/lol/match/v5/matches/{}", enc(id)), Prio::High).await
    }
    async fn timeline(&self, p: &Platform, id: &str) -> Result<Value> {
        self.get(p.region, &format!("/lol/match/v5/matches/{}/timeline", enc(id)), Prio::High).await
    }
    async fn active_game(&self, p: &Platform, puuid: &str) -> Result<Value> {
        self.get(p.code, &format!("/lol/spectator/v5/active-games/by-summoner/{}", enc(puuid)), Prio::High).await
    }
    async fn mastery_champ(&self, p: &Platform, puuid: &str, champ: i64) -> Result<Value> {
        self.get(p.code, &format!("/lol/champion-mastery/v4/champion-masteries/by-puuid/{}/by-champion/{champ}", enc(puuid)), Prio::Low).await
    }
}
