//! Werte aller Spieler (Winrate, Counter, Build) vom eigenen Tear-Server.
//!
//! Die Adresse steht in TEAR_SERVER (Umgebung oder `.env`). Ohne Adresse liefert alles
//! `no_server`, und die Oberfläche zeigt nur eigene Werte.

use serde_json::Value;
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

type R<T> = Result<T, String>;

pub struct Stats {
    http: reqwest::Client,
    base: Option<String>,
    cache: Mutex<HashMap<String, (Instant, Value)>>,
}

fn server_url() -> Option<String> {
    if let Ok(v) = std::env::var("TEAR_SERVER") {
        if !v.trim().is_empty() {
            return Some(v.trim().trim_end_matches('/').to_string());
        }
    }
    let mut dir = std::env::current_dir().ok()?;
    for _ in 0..5 {
        if let Ok(t) = std::fs::read_to_string(dir.join(".env")) {
            if let Some(v) = t.lines().find_map(|l| l.trim().strip_prefix("TEAR_SERVER=")) {
                let v = v.trim().trim_matches('"').trim_end_matches('/');
                if !v.is_empty() {
                    return Some(v.to_string());
                }
            }
        }
        if !dir.pop() {
            break;
        }
    }
    None
}

impl Stats {
    pub fn new() -> Self {
        Self {
            http: reqwest::Client::builder().timeout(Duration::from_secs(6)).build().unwrap_or_default(),
            base: server_url(),
            cache: Mutex::new(HashMap::new()),
        }
    }

    pub fn enabled(&self) -> bool {
        self.base.is_some()
    }

    async fn get(&self, path: &str) -> R<Value> {
        let base = self.base.as_ref().ok_or("no_server")?;
        if let Some((t, v)) = self.cache.lock().unwrap().get(path) {
            if t.elapsed() < Duration::from_secs(600) {
                return Ok(v.clone());
            }
        }
        let r = self.http.get(format!("{base}{path}")).send().await.map_err(|_| "server_down")?;
        if !r.status().is_success() {
            return Err("server_down".into());
        }
        let v: Value = r.json().await.map_err(|_| "server_down")?;
        self.cache.lock().unwrap().insert(path.to_string(), (Instant::now(), v.clone()));
        Ok(v)
    }

    /// Account beim Server an- oder abmelden, damit er dessen LP rund um die Uhr aufzeichnet.
    pub async fn track(&self, puuid: &str, platform: &str, remove: bool) -> R<()> {
        let base = self.base.as_ref().ok_or("no_server")?;
        self.http.post(format!("{base}/v1/track")).json(&serde_json::json!({ "puuid": puuid, "platform": platform, "remove": remove })).send().await.map_err(|_| "server_down")?;
        Ok(())
    }

    /// LP-Verlauf vom Server, ohne Zwischenspeicher.
    pub async fn lp(&self, puuid: &str) -> R<Value> {
        let base = self.base.as_ref().ok_or("no_server")?;
        let r = self.http.get(format!("{base}/v1/lp/{puuid}")).send().await.map_err(|_| "server_down")?;
        r.json().await.map_err(|_| "server_down".into())
    }

    pub async fn champ(&self, id: i64, pos: Option<String>) -> R<Value> {
        let q = pos.filter(|p| p.chars().all(|c| c.is_ascii_uppercase())).map(|p| format!("?pos={p}")).unwrap_or_default();
        self.get(&format!("/v1/champ/{id}{q}")).await
    }

    /// `list`: Einträge `champ:ROLLE` (Rolle darf leer sein), durch Komma getrennt.
    pub async fn counters(&self, list: &str) -> R<Value> {
        let ok = list.chars().all(|c| c.is_ascii_alphanumeric() || c == ':' || c == ',');
        if !ok {
            return Err("bad_input".into());
        }
        self.get(&format!("/v1/counters?c={list}")).await
    }
}
