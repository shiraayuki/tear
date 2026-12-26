//! Profile: sofort aus der Datenbank, im Hintergrund von Riot erneuert.

use crate::db::{Db, PlayerRow};
use crate::riot::{platform, DataSource, Platform, Prio, RiotError};
use crate::slim;
use futures::stream::{self, StreamExt};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tokio::sync::Mutex as AMutex;

pub const FIRST_PAGE: u32 = 20;
/// So lange gilt ein Profil beim Öffnen als frisch und wird nicht neu geladen.
const FRESH_MS: i64 = 120_000;
/// Ränge im Scoreboard.
const RANK_TTL_MS: i64 = 6 * 3600_000;

pub fn now_ms() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

pub struct Service {
    pub db: Arc<Db>,
    src: Option<Arc<dyn DataSource>>,
    pub(crate) app: AppHandle,
    locks: AMutex<HashMap<String, Arc<AMutex<()>>>>,
}

type R<T> = Result<T, String>;

fn plat(code: &str) -> R<&'static Platform> {
    platform(code).ok_or_else(|| "bad_platform".to_string())
}

fn e(err: RiotError) -> String {
    err.code()
}

impl Service {
    pub fn new(db: Arc<Db>, src: Option<Arc<dyn DataSource>>, app: AppHandle) -> Self {
        Self { db, src, app, locks: AMutex::new(HashMap::new()) }
    }

    /// Ohne Riot-Schlüssel (öffentliche Version, bis Riot zustimmt) laufen nur Teile über den League-Client.
    pub fn has_riot(&self) -> bool {
        self.src.is_some()
    }

    pub(crate) fn src(&self) -> R<&Arc<dyn DataSource>> {
        self.src.as_ref().ok_or_else(|| RiotError::NoSource.code())
    }

    async fn lock(&self, puuid: &str) -> Arc<AMutex<()>> {
        self.locks.lock().await.entry(puuid.to_string()).or_default().clone()
    }

    /// Name#Tag auf einem Server zur PUUID. Bekannte Namen ohne Anfrage.
    pub async fn lookup(&self, name: &str, tag: &str, code: &str) -> R<String> {
        let p = plat(code)?;
        let key = format!("{}#{}", name.trim().to_lowercase(), tag.trim().to_lowercase());
        if let Some(puuid) = self.db.riot_id(&key) {
            self.db.touch_player(&puuid, p.code, "", "");
            return Ok(puuid);
        }
        // Ohne Riot-Schlüssel: eigene, feste ID aus Server und Name#Tag (reicht für Accounts und Wechsel)
        if !self.has_riot() {
            let puuid = format!("local-{}-{key}", p.code);
            self.db.set_riot_id(&key, &puuid);
            self.db.touch_player(&puuid, p.code, name.trim(), tag.trim());
            return Ok(puuid);
        }
        let acc = self.src()?.account_by_riot_id(p, name.trim(), tag.trim()).await.map_err(e)?;
        let puuid = acc["puuid"].as_str().ok_or("not_found")?.to_string();
        self.db.set_riot_id(&key, &puuid);
        self.db.touch_player(&puuid, p.code, acc["gameName"].as_str().unwrap_or(name), acc["tagLine"].as_str().unwrap_or(tag));
        Ok(puuid)
    }

    /// Profil nur aus der Datenbank. `None`, wenn noch nie vollständig geladen.
    pub fn cached(&self, puuid: &str) -> Option<Value> {
        let p = self.db.player(puuid)?;
        if p.updated == 0 {
            return None;
        }
        self.db.mark_opened(puuid, now_ms());
        Some(self.dto(&p))
    }

    fn dto(&self, p: &PlayerRow) -> Value {
        let ranks = self.db.ranks(&p.puuid).map(|r| r.0).unwrap_or(json!([]));
        let matches = self.db.matches(&p.match_ids);
        json!({
            "puuid": p.puuid, "platform": p.platform, "name": p.name, "tag": p.tag, "icon": p.icon, "level": p.level,
            "ranks": ranks, "mastery": p.mastery, "matches": matches, "more": p.match_ids.len() as u32 >= FIRST_PAGE,
            "updated": p.updated,
        })
    }

    fn progress(&self, puuid: &str, done: usize, total: usize) {
        let _ = self.app.emit("profile-progress", json!({ "puuid": puuid, "done": done, "total": total }));
    }

    /// Fehlende Matches laden, fertige nie doppelt.
    pub(crate) async fn fetch_matches(&self, p: &Platform, puuid: &str, ids: &[String]) -> R<()> {
        let src = self.src()?.clone();
        let missing: Vec<String> = ids.iter().filter(|id| !self.db.has_match(id)).cloned().collect();
        let total = missing.len();
        if total == 0 {
            return Ok(());
        }
        self.progress(puuid, 0, total);
        let mut done = 0;
        let mut failed = None;
        let mut s = stream::iter(missing)
            .map(|id| {
                let src = src.clone();
                async move { (id.clone(), src.match_detail(p, &id).await) }
            })
            .buffer_unordered(6);
        while let Some((id, res)) = s.next().await {
            match res {
                Ok(raw) => {
                    if let Some(sl) = slim::slim_match(&raw) {
                        self.db.save_match(&id, sl["start"].as_i64().unwrap_or(0), &sl, &raw);
                    }
                }
                Err(RiotError::NotFound) => {}
                Err(err) => failed = Some(err),
            }
            done += 1;
            self.progress(puuid, done, total);
        }
        match failed {
            Some(err) => Err(e(err)),
            None => Ok(()),
        }
    }

    /// Lädt das Profil neu. Ohne `force` bleibt ein frisches Profil, wie es ist.
    pub async fn refresh(&self, puuid: &str, code: &str, force: bool) -> R<Value> {
        let lock = self.lock(puuid).await;
        let _g = lock.lock().await;
        let p = plat(code)?;
        let old = self.db.player(puuid);
        if let Some(o) = &old {
            if !force && o.updated > 0 && now_ms() - o.updated < FRESH_MS {
                return Ok(self.dto(o));
            }
        }
        let src = self.src()?.clone();
        let (acc, sum, league, mastery, ids) = tokio::join!(
            src.account_by_puuid(p, puuid),
            src.summoner(p, puuid),
            src.league(p, puuid, Prio::High),
            src.mastery(p, puuid),
            src.match_ids(p, puuid, 0, FIRST_PAGE),
        );
        let sum = sum.map_err(e)?;
        let acc = acc.unwrap_or(Value::Null);
        let ids: Vec<String> = serde_json::from_value(ids.map_err(e)?).unwrap_or_default();
        let t = now_ms();
        if let Ok(l) = &league {
            self.db.set_ranks(puuid, &slim::slim_ranks(l), t);
        }
        // Bereits geladene ältere Seiten behalten.
        let mut all = ids.clone();
        if let Some(o) = &old {
            if let Some(pos) = ids.last().and_then(|last| o.match_ids.iter().position(|x| x == last)) {
                all.extend(o.match_ids[pos + 1..].iter().cloned());
            }
        }
        let row = PlayerRow {
            puuid: puuid.to_string(),
            platform: p.code.to_string(),
            name: acc["gameName"].as_str().map(str::to_string).or(old.as_ref().map(|o| o.name.clone())).unwrap_or_default(),
            tag: acc["tagLine"].as_str().map(str::to_string).or(old.as_ref().map(|o| o.tag.clone())).unwrap_or_default(),
            icon: sum["profileIconId"].as_i64().unwrap_or(0),
            level: sum["summonerLevel"].as_i64().unwrap_or(0),
            mastery: mastery.map(|m| slim::slim_mastery(&m)).ok().or(old.as_ref().map(|o| o.mastery.clone())).unwrap_or(json!([])),
            match_ids: old.as_ref().map(|o| o.match_ids.clone()).unwrap_or_default(),
            updated: old.as_ref().map(|o| o.updated).unwrap_or(0),
        };
        self.db.save_player(&row);
        let res = self.fetch_matches(p, puuid, &all).await;
        self.db.set_match_ids(puuid, &all);
        let mut row = self.db.player(puuid).ok_or("db")?;
        // Fehlen Matches, gilt das Profil nicht als frisch. Ein ganz neues wird trotzdem gezeigt.
        if res.is_ok() || row.updated == 0 {
            row.updated = t;
        }
        self.db.save_player(&row);
        self.db.mark_opened(puuid, t);
        res?;
        Ok(self.dto(&row))
    }

    /// Nächste Seite älterer Matches.
    pub async fn more(&self, puuid: &str, code: &str, count: u32) -> R<Value> {
        let lock = self.lock(puuid).await;
        let _g = lock.lock().await;
        let p = plat(code)?;
        let row = self.db.player(puuid).ok_or("not_found")?;
        let start = row.match_ids.len() as u32;
        let ids: Vec<String> = serde_json::from_value(self.src()?.match_ids(p, puuid, start, count).await.map_err(e)?).unwrap_or_default();
        let new: Vec<String> = ids.into_iter().filter(|x| !row.match_ids.contains(x)).collect();
        self.fetch_matches(p, puuid, &new).await?;
        let mut all = row.match_ids.clone();
        all.extend(new.iter().cloned());
        self.db.set_match_ids(puuid, &all);
        Ok(json!({ "matches": self.db.matches(&new), "more": new.len() as u32 >= count }))
    }

    pub async fn timeline(&self, id: &str, code: &str) -> R<Value> {
        if let Some(t) = self.db.timeline(id) {
            return Ok(t);
        }
        let raw = self.src()?.timeline(plat(code)?, id).await.map_err(e)?;
        let sl = slim::slim_timeline(&raw).ok_or("bad_timeline")?;
        self.db.save_timeline(id, &sl, &raw);
        Ok(sl)
    }

    /// Ränge mehrerer Spieler, etwa fürs Scoreboard. Gespeicherte zuerst, der Rest mit niedriger Priorität.
    pub async fn ranks(&self, puuids: Vec<String>, code: &str) -> R<Value> {
        let p = plat(code)?;
        let now = now_ms();
        let mut out = serde_json::Map::new();
        let mut need = Vec::new();
        for id in puuids {
            match self.db.ranks(&id) {
                Some((r, t)) if now - t < RANK_TTL_MS => {
                    out.insert(id, r);
                }
                _ => need.push(id),
            }
        }
        if let Ok(src) = self.src() {
            let res: Vec<(String, Result<Value, RiotError>)> = stream::iter(need)
                .map(|id| {
                    let src = src.clone();
                    async move { (id.clone(), src.league(p, &id, Prio::Low).await) }
                })
                .buffer_unordered(5)
                .collect()
                .await;
            for (id, r) in res {
                if let Ok(raw) = r {
                    let s = slim::slim_ranks(&raw);
                    self.db.set_ranks(&id, &s, now);
                    out.insert(id, s);
                }
            }
        }
        Ok(Value::Object(out))
    }
}
