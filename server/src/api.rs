//! HTTP-Schnittstelle für die App. Antworten werden 10 Minuten zwischengespeichert.

use crate::db::Db;
use axum::extract::{Path, Query, State as S};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

pub struct State {
    db: Arc<Db>,
    cache: Mutex<HashMap<String, (Instant, Value)>>,
}

const TTL: Duration = Duration::from_secs(600);

impl State {
    pub fn new(db: Arc<Db>) -> Self {
        Self { db, cache: Mutex::new(HashMap::new()) }
    }
    pub fn clear(&self) {
        self.cache.lock().unwrap().retain(|_, v| v.0.elapsed() < TTL);
    }
    fn cached(&self, k: &str, f: impl FnOnce() -> Value) -> Value {
        if let Some((t, v)) = self.cache.lock().unwrap().get(k) {
            if t.elapsed() < TTL {
                return v.clone();
            }
        }
        let v = f();
        self.cache.lock().unwrap().insert(k.to_string(), (Instant::now(), v.clone()));
        v
    }

    /// Der neueste Patch, solange er genug Spiele hat, sonst zusätzlich der davor.
    fn patches(&self) -> Vec<String> {
        let P = self.db.patches();
        match P.as_slice() {
            [] => vec![],
            [a, ..] if a.1 >= 3000 => vec![a.0.clone()],
            L => L.iter().take(2).map(|x| x.0.clone()).collect(),
        }
    }

    fn main_pos(&self, champ: i64, p: &[String]) -> Option<(String, i64, i64)> {
        self.db.roles(champ, p).into_iter().next()
    }

    fn champ(&self, id: i64, pos: Option<String>) -> Value {
        let p = self.patches();
        let total = self.db.total_matches(&p).max(1);
        let roles = self.db.roles(id, &p);
        let g: i64 = roles.iter().map(|r| r.1).sum();
        let Some(r) = pos.and_then(|x| roles.iter().find(|r| r.0 == x).cloned()).or_else(|| roles.first().cloned()) else {
            return json!({ "patch": p.first(), "matches": total, "g": 0 });
        };
        let (pos, pg, pw) = r;
        // Runen: häufigste vollständige Seiten
        let runes: Vec<Value> = self.db.field(id, &pos, "runes", &p).into_iter().take(2).filter_map(|(s, g, w)| {
            let mut it = s.split('|');
            let num = |x: &str| x.split(',').filter_map(|v| v.parse::<i64>().ok()).collect::<Vec<_>>();
            let (st, pk, sh) = (num(it.next()?), num(it.next()?), num(it.next()?));
            (st.len() == 2 && pk.len() == 6 && sh.len() == 3).then(|| json!({ "styles": st, "perks": pk, "shards": sh, "g": g, "w": w }))
        }).collect();
        // Items einzeln zählen
        let mut I: HashMap<i64, (i64, i64)> = HashMap::new();
        for (s, g, w) in self.db.field(id, &pos, "items", &p) {
            for x in s.split(',').filter_map(|v| v.parse::<i64>().ok()) {
                let e = I.entry(x).or_default();
                e.0 += g;
                e.1 += w;
            }
        }
        let mut items: Vec<(i64, i64, i64)> = I.into_iter().map(|(k, (g, w))| (k, g, w)).collect();
        items.sort_by_key(|x| -x.1);
        items.truncate(8);
        let spells: Vec<Value> = self.db.field(id, &pos, "spells", &p).into_iter().take(2).filter_map(|(s, g, w)| {
            let v: Vec<i64> = s.split(',').filter_map(|x| x.parse().ok()).collect();
            (v.len() == 2).then(|| json!([v[0], v[1], g, w]))
        }).collect();
        let vs: Vec<_> = self.db.vs(id, &pos, &p).into_iter().filter(|x| x.1 >= 3).collect();
        json!({
            "patch": p.first(), "matches": total, "g": g,
            "roles": roles.iter().map(|r| json!([r.0, r.1, r.2])).collect::<Vec<_>>(),
            "pos": pos, "pg": pg, "pw": pw,
            "pick": g as f64 * 100.0 / total as f64,
            "ban": self.db.bans(id, &p) as f64 * 100.0 / total as f64,
            "vs": vs, "runes": runes, "items": items, "spells": spells,
        })
    }

    /// Gegner je Champion und Rolle. Ohne Rolle die meistgespielte.
    fn counters(&self, list: &str) -> Value {
        let p = self.patches();
        let mut out = serde_json::Map::new();
        for e in list.split(',').filter(|x| !x.is_empty()).take(10) {
            let (c, pos) = e.split_once(':').unwrap_or((e, ""));
            let Ok(c) = c.parse::<i64>() else { continue };
            let k = format!("vs:{c}:{pos}");
            let v = self.cached(&k, || {
                let r = if pos.is_empty() { self.main_pos(c, &p) } else { self.db.roles(c, &p).into_iter().find(|r| r.0 == pos).or_else(|| Some((pos.to_string(), 0, 0))) };
                let Some((pos, g, w)) = r else { return Value::Null };
                let vs: Vec<_> = self.db.vs(c, &pos, &p).into_iter().filter(|x| x.1 >= 3).collect();
                json!({ "pos": pos, "g": g, "w": w, "vs": vs })
            });
            out.insert(e.to_string(), v);
        }
        Value::Object(out)
    }
}

#[derive(Deserialize)]
struct PosQ {
    pos: Option<String>,
}
#[derive(Deserialize)]
struct Track {
    puuid: String,
    platform: String,
    #[serde(default)]
    remove: bool,
}
#[derive(Deserialize)]
struct SinceQ {
    since: Option<i64>,
}
#[derive(Deserialize)]
struct ListQ {
    c: String,
}

pub fn router(st: Arc<State>) -> Router {
    Router::new()
        .route("/v1/status", get(|S(s): S<Arc<State>>| async move {
            let (players, matches) = s.db.counts();
            Json(json!({ "patches": s.db.patches(), "players": players, "matches": matches, "pending": s.db.pending() }))
        }))
        .route("/v1/champ/{id}", get(|S(s): S<Arc<State>>, Path(id): Path<i64>, Query(q): Query<PosQ>| async move {
            let k = format!("c:{id}:{}", q.pos.clone().unwrap_or_default());
            let s2 = s.clone();
            let v = tokio::task::spawn_blocking(move || s2.cached(&k, || s2.champ(id, q.pos))).await.unwrap_or(Value::Null);
            Json(v)
        }))
        .route("/v1/counters", get(|S(s): S<Arc<State>>, Query(q): Query<ListQ>| async move {
            Json(tokio::task::spawn_blocking(move || s.counters(&q.c)).await.unwrap_or(Value::Null))
        }))
        .route("/v1/track", post(|S(s): S<Arc<State>>, Json(t): Json<Track>| async move {
            let ok = t.puuid.len() <= 100 && t.platform.len() <= 6 && t.platform.chars().all(|c| c.is_ascii_alphanumeric());
            if ok {
                if t.remove { s.db.untrack(&t.puuid) } else { s.db.track(&t.puuid, &t.platform) }
            }
            Json(json!({ "ok": ok }))
        }))
        .route("/v1/lp/{puuid}", get(|S(s): S<Arc<State>>, Path(p): Path<String>, Query(q): Query<SinceQ>| async move {
            let (lp, m) = s.db.lp_hist(&p, q.since.unwrap_or(0));
            Json(json!({ "lp": lp, "m": m }))
        }))
        .with_state(st)
}
