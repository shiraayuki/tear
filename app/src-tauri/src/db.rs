//! Lokaler Zwischenspeicher in SQLite.
//!
//! Fertige Matches und Timelines ändern sich nie und werden genau einmal geladen.
//! Profile, Ränge und Mastery tragen einen Zeitstempel und werden im Hintergrund erneuert.

use flate2::{read::DeflateDecoder, write::DeflateEncoder, Compression};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::Value;
use std::io::{Read, Write};
use std::path::Path;
use std::sync::Mutex;

/// Erhöhen, wenn sich die gekürzten Matches ändern: dann werden sie aus den Rohdaten neu erzeugt.
pub const SLIM_VERSION: i64 = 1;

pub struct Db(Mutex<Connection>);

pub struct PlayerRow {
    pub puuid: String,
    pub platform: String,
    pub name: String,
    pub tag: String,
    pub icon: i64,
    pub level: i64,
    pub mastery: Value,
    pub match_ids: Vec<String>,
    pub updated: i64,
}

pub fn pack(v: &Value) -> Vec<u8> {
    let mut e = DeflateEncoder::new(Vec::new(), Compression::fast());
    let _ = e.write_all(&serde_json::to_vec(v).unwrap_or_default());
    e.finish().unwrap_or_default()
}

pub fn unpack(b: &[u8]) -> Option<Value> {
    let mut s = Vec::new();
    DeflateDecoder::new(b).read_to_end(&mut s).ok()?;
    serde_json::from_slice(&s).ok()
}

impl Db {
    pub fn open(path: &Path) -> rusqlite::Result<Self> {
        let c = Connection::open(path)?;
        c.execute_batch(
            "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=OFF;
             CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v BLOB NOT NULL, t INTEGER NOT NULL);
             CREATE TABLE IF NOT EXISTS players(
               puuid TEXT PRIMARY KEY, platform TEXT NOT NULL, name TEXT NOT NULL, tag TEXT NOT NULL,
               icon INTEGER NOT NULL DEFAULT 0, level INTEGER NOT NULL DEFAULT 0,
               mastery BLOB, match_ids TEXT NOT NULL DEFAULT '[]',
               updated INTEGER NOT NULL DEFAULT 0, opened INTEGER NOT NULL DEFAULT 0);
             CREATE TABLE IF NOT EXISTS riot_ids(key TEXT PRIMARY KEY, puuid TEXT NOT NULL);
             CREATE TABLE IF NOT EXISTS ranks(puuid TEXT PRIMARY KEY, ranks TEXT NOT NULL, t INTEGER NOT NULL);
             CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY, start INTEGER NOT NULL, v INTEGER NOT NULL, slim TEXT NOT NULL, raw BLOB NOT NULL);
             CREATE TABLE IF NOT EXISTS timelines(id TEXT PRIMARY KEY, slim TEXT NOT NULL, raw BLOB NOT NULL);
             CREATE TABLE IF NOT EXISTS accounts(
               puuid TEXT PRIMARY KEY, platform TEXT NOT NULL, name TEXT NOT NULL, tag TEXT NOT NULL,
               sort INTEGER NOT NULL DEFAULT 0, added INTEGER NOT NULL, expired INTEGER NOT NULL DEFAULT 0, session BLOB);
             CREATE TABLE IF NOT EXISTS lp(puuid TEXT NOT NULL, t INTEGER NOT NULL, q TEXT NOT NULL, abs INTEGER NOT NULL, w INTEGER NOT NULL, l INTEGER NOT NULL);
             CREATE INDEX IF NOT EXISTS lp_i ON lp(puuid, q, t);
             CREATE TABLE IF NOT EXISTS match_lp(id TEXT NOT NULL, puuid TEXT NOT NULL, d INTEGER NOT NULL, PRIMARY KEY(id, puuid));",
        )?;
        Ok(Self(Mutex::new(c)))
    }

    fn c(&self) -> std::sync::MutexGuard<'_, Connection> {
        self.0.lock().unwrap()
    }

    pub fn kv_get(&self, k: &str) -> Option<(Value, i64)> {
        self.c()
            .query_row("SELECT v, t FROM kv WHERE k=?1", [k], |r| Ok((r.get::<_, Vec<u8>>(0)?, r.get::<_, i64>(1)?)))
            .optional()
            .ok()
            .flatten()
            .and_then(|(b, t)| Some((unpack(&b)?, t)))
    }

    pub fn kv_set(&self, k: &str, v: &Value, t: i64) {
        let _ = self.c().execute("INSERT OR REPLACE INTO kv(k, v, t) VALUES (?1, ?2, ?3)", params![k, pack(v), t]);
    }

    pub fn riot_id(&self, key: &str) -> Option<String> {
        self.c().query_row("SELECT puuid FROM riot_ids WHERE key=?1", [key], |r| r.get(0)).optional().ok().flatten()
    }

    pub fn set_riot_id(&self, key: &str, puuid: &str) {
        let _ = self.c().execute("INSERT OR REPLACE INTO riot_ids(key, puuid) VALUES (?1, ?2)", params![key, puuid]);
    }

    pub fn player(&self, puuid: &str) -> Option<PlayerRow> {
        self.c()
            .query_row(
                "SELECT puuid, platform, name, tag, icon, level, mastery, match_ids, updated FROM players WHERE puuid=?1",
                [puuid],
                |r| {
                    Ok(PlayerRow {
                        puuid: r.get(0)?,
                        platform: r.get(1)?,
                        name: r.get(2)?,
                        tag: r.get(3)?,
                        icon: r.get(4)?,
                        level: r.get(5)?,
                        mastery: r.get::<_, Option<Vec<u8>>>(6)?.and_then(|b| unpack(&b)).unwrap_or(Value::Array(vec![])),
                        match_ids: serde_json::from_str(&r.get::<_, String>(7)?).unwrap_or_default(),
                        updated: r.get(8)?,
                    })
                },
            )
            .optional()
            .ok()
            .flatten()
    }

    /// Legt einen Spieler an, ohne vorhandene Daten zu überschreiben.
    pub fn touch_player(&self, puuid: &str, platform: &str, name: &str, tag: &str) {
        let _ = self.c().execute(
            "INSERT INTO players(puuid, platform, name, tag) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(puuid) DO UPDATE SET platform=excluded.platform,
               name=CASE WHEN excluded.name<>'' THEN excluded.name ELSE players.name END,
               tag=CASE WHEN excluded.tag<>'' THEN excluded.tag ELSE players.tag END",
            params![puuid, platform, name, tag],
        );
    }

    pub fn save_player(&self, p: &PlayerRow) {
        let _ = self.c().execute(
            "INSERT OR REPLACE INTO players(puuid, platform, name, tag, icon, level, mastery, match_ids, updated, opened)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, COALESCE((SELECT opened FROM players WHERE puuid=?1), 0))",
            params![p.puuid, p.platform, p.name, p.tag, p.icon, p.level, pack(&p.mastery), serde_json::to_string(&p.match_ids).unwrap(), p.updated],
        );
    }

    pub fn set_match_ids(&self, puuid: &str, ids: &[String]) {
        let _ = self.c().execute("UPDATE players SET match_ids=?2 WHERE puuid=?1", params![puuid, serde_json::to_string(ids).unwrap()]);
    }

    pub fn mark_opened(&self, puuid: &str, t: i64) {
        let _ = self.c().execute("UPDATE players SET opened=?2 WHERE puuid=?1", params![puuid, t]);
    }

    /// Zuletzt geöffnete Profile für die Suche.
    pub fn recent(&self, n: usize) -> Vec<Value> {
        let c = self.c();
        let mut st = match c.prepare(
            "SELECT p.puuid, p.platform, p.name, p.tag, p.icon, r.ranks FROM players p LEFT JOIN ranks r ON r.puuid=p.puuid
             WHERE p.opened>0 ORDER BY p.opened DESC LIMIT ?1",
        ) {
            Ok(s) => s,
            Err(_) => return vec![],
        };
        st.query_map([n as i64], |r| {
            Ok(serde_json::json!({
                "puuid": r.get::<_, String>(0)?, "platform": r.get::<_, String>(1)?,
                "name": r.get::<_, String>(2)?, "tag": r.get::<_, String>(3)?, "icon": r.get::<_, i64>(4)?,
                "ranks": r.get::<_, Option<String>>(5)?.and_then(|s| serde_json::from_str::<Value>(&s).ok()),
            }))
        })
        .map(|it| it.filter_map(|x| x.ok()).collect())
        .unwrap_or_default()
    }

    pub fn ranks(&self, puuid: &str) -> Option<(Value, i64)> {
        self.c()
            .query_row("SELECT ranks, t FROM ranks WHERE puuid=?1", [puuid], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)))
            .optional()
            .ok()
            .flatten()
            .and_then(|(s, t)| Some((serde_json::from_str(&s).ok()?, t)))
    }

    pub fn set_ranks(&self, puuid: &str, v: &Value, t: i64) {
        let _ = self.c().execute("INSERT OR REPLACE INTO ranks(puuid, ranks, t) VALUES (?1, ?2, ?3)", params![puuid, v.to_string(), t]);
    }

    /// Gekürzte Matches in der Reihenfolge der IDs. Fehlende fallen weg.
    pub fn matches(&self, ids: &[String]) -> Vec<Value> {
        let c = self.c();
        let mut st = c.prepare_cached("SELECT v, slim, raw FROM matches WHERE id=?1").unwrap();
        let mut out = Vec::with_capacity(ids.len());
        let mut stale = Vec::new();
        for id in ids {
            let row: Option<(i64, String, Vec<u8>)> = st.query_row([id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).optional().ok().flatten();
            match row {
                Some((v, slim, _)) if v == SLIM_VERSION => {
                    if let Ok(x) = serde_json::from_str(&slim) {
                        out.push(x)
                    }
                }
                Some((_, _, raw)) => {
                    if let Some(x) = unpack(&raw).as_ref().and_then(crate::slim::slim_match) {
                        stale.push((id.clone(), x.to_string()));
                        out.push(x);
                    }
                }
                None => {}
            }
        }
        drop(st);
        for (id, s) in stale {
            let _ = c.execute("UPDATE matches SET v=?2, slim=?3 WHERE id=?1", params![id, SLIM_VERSION, s]);
        }
        out
    }

    pub fn has_match(&self, id: &str) -> bool {
        self.c().query_row("SELECT 1 FROM matches WHERE id=?1", [id], |_| Ok(())).optional().ok().flatten().is_some()
    }

    pub fn save_match(&self, id: &str, start: i64, slim: &Value, raw: &Value) {
        let _ = self.c().execute(
            "INSERT OR REPLACE INTO matches(id, start, v, slim, raw) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![id, start, SLIM_VERSION, slim.to_string(), pack(raw)],
        );
    }

    pub fn timeline(&self, id: &str) -> Option<Value> {
        self.c()
            .query_row("SELECT slim FROM timelines WHERE id=?1", [id], |r| r.get::<_, String>(0))
            .optional()
            .ok()
            .flatten()
            .and_then(|s| serde_json::from_str(&s).ok())
    }

    pub fn save_timeline(&self, id: &str, slim: &Value, raw: &Value) {
        let _ = self.c().execute("INSERT OR REPLACE INTO timelines(id, slim, raw) VALUES (?1, ?2, ?3)", params![id, slim.to_string(), pack(raw)]);
    }

    /* ---------- Eigene Accounts ---------- */

    pub fn accounts(&self) -> Vec<Value> {
        let c = self.c();
        let mut st = c.prepare("SELECT puuid, platform, name, tag, expired, session IS NOT NULL FROM accounts ORDER BY sort, added").unwrap();
        st.query_map([], |r| {
            Ok(serde_json::json!({"puuid": r.get::<_, String>(0)?, "platform": r.get::<_, String>(1)?, "name": r.get::<_, String>(2)?, "tag": r.get::<_, String>(3)?, "expired": r.get::<_, i64>(4)? != 0, "login": r.get::<_, bool>(5)?}))
        })
        .map(|m| m.flatten().collect())
        .unwrap_or_default()
    }

    pub fn save_account(&self, puuid: &str, platform: &str, name: &str, tag: &str, session: Option<&[u8]>, now: i64) {
        let c = self.c();
        let n: i64 = c.query_row("SELECT COUNT(*) FROM accounts", [], |r| r.get(0)).unwrap_or(0);
        let _ = c.execute(
            "INSERT INTO accounts(puuid, platform, name, tag, sort, added, expired, session) VALUES (?1,?2,?3,?4,?5,?6,0,?7)
             ON CONFLICT(puuid) DO UPDATE SET platform=?2, name=?3, tag=?4, expired=0, session=COALESCE(?7, session)",
            params![puuid, platform, name, tag, n, now, session],
        );
    }

    pub fn account_session(&self, puuid: &str) -> Option<Vec<u8>> {
        self.c().query_row("SELECT session FROM accounts WHERE puuid=?1", [puuid], |r| r.get(0)).optional().ok().flatten().flatten()
    }

    pub fn set_account_session(&self, puuid: &str, session: &[u8]) {
        let _ = self.c().execute("UPDATE accounts SET session=?2, expired=0 WHERE puuid=?1", params![puuid, session]);
    }

    pub fn set_expired(&self, puuid: &str, v: bool) {
        let _ = self.c().execute("UPDATE accounts SET expired=?2 WHERE puuid=?1", params![puuid, v as i64]);
    }

    pub fn remove_account(&self, puuid: &str) {
        let c = self.c();
        let _ = c.execute("DELETE FROM accounts WHERE puuid=?1", [puuid]);
        let _ = c.execute("DELETE FROM lp WHERE puuid=?1", [puuid]);
        let _ = c.execute("DELETE FROM match_lp WHERE puuid=?1", [puuid]);
    }

    pub fn reorder(&self, ids: &[String]) {
        let c = self.c();
        for (i, id) in ids.iter().enumerate() {
            let _ = c.execute("UPDATE accounts SET sort=?2 WHERE puuid=?1", params![id, i as i64]);
        }
    }

    /* ---------- LP-Verlauf, den Tear selbst aufzeichnet ---------- */

    /// Letzter Stand einer Queue: (abs, wins, losses, Zeit).
    pub fn lp_last(&self, puuid: &str, q: &str) -> Option<(i64, i64, i64, i64)> {
        self.c()
            .query_row("SELECT abs, w, l, t FROM lp WHERE puuid=?1 AND q=?2 ORDER BY t DESC LIMIT 1", params![puuid, q], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
            .optional()
            .ok()
            .flatten()
    }

    pub fn lp_add(&self, puuid: &str, q: &str, t: i64, abs: i64, w: i64, l: i64) {
        let _ = self.c().execute("INSERT INTO lp(puuid, t, q, abs, w, l) VALUES (?1,?2,?3,?4,?5,?6)", params![puuid, t, q, abs, w, l]);
    }

    /// Verlauf als [[Zeit, abs], …], älteste zuerst.
    /// Punkt vom Server übernehmen, außer Tear kennt diesen Stand (gleiche Siege und Niederlagen) schon.
    pub fn lp_merge(&self, puuid: &str, q: &str, t: i64, abs: i64, w: i64, l: i64) {
        let _ = self.c().execute(
            "INSERT INTO lp(puuid, t, q, abs, w, l) SELECT ?1,?2,?3,?4,?5,?6 WHERE NOT EXISTS (SELECT 1 FROM lp WHERE puuid=?1 AND q=?3 AND w=?5 AND l=?6)",
            params![puuid, t, q, abs, w, l],
        );
    }
    pub fn match_lp_merge(&self, id: &str, puuid: &str, d: i64) {
        let _ = self.c().execute("INSERT OR IGNORE INTO match_lp(id, puuid, d) VALUES (?1,?2,?3)", params![id, puuid, d]);
    }

    pub fn lp_hist(&self, puuid: &str, q: &str) -> Vec<Value> {
        let c = self.c();
        let mut st = c.prepare("SELECT t, abs FROM lp WHERE puuid=?1 AND q=?2 ORDER BY t").unwrap();
        st.query_map(params![puuid, q], |r| Ok(serde_json::json!([r.get::<_, i64>(0)?, r.get::<_, i64>(1)?]))).map(|m| m.flatten().collect()).unwrap_or_default()
    }

    pub fn set_match_lp(&self, id: &str, puuid: &str, d: i64) {
        let _ = self.c().execute("INSERT OR REPLACE INTO match_lp(id, puuid, d) VALUES (?1,?2,?3)", params![id, puuid, d]);
    }

    /// LP-Änderung je Match eines Spielers: {matchId: delta}.
    pub fn match_lp(&self, puuid: &str) -> Value {
        let c = self.c();
        let mut st = c.prepare("SELECT id, d FROM match_lp WHERE puuid=?1").unwrap();
        let m: serde_json::Map<String, Value> = st.query_map([puuid], |r| Ok((r.get::<_, String>(0)?, Value::from(r.get::<_, i64>(1)?)))).map(|m| m.flatten().collect()).unwrap_or_default();
        Value::Object(m)
    }

}
