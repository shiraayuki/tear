//! Statische Spieldaten von Data Dragon: Champions, Zauber, Runen. Öffentlich, ohne Schlüssel.
//! Einmal je Version geladen und in der Datenbank gehalten.

use crate::db::Db;
use crate::service::now_ms;
use serde_json::{json, Map, Value};

const DD: &str = "https://ddragon.leagueoflegends.com";
const DAY_MS: i64 = 86_400_000;
/// Erhöhen, wenn sich der Aufbau der gespeicherten Daten ändert.
const FMT: i64 = 2;

async fn get(http: &reqwest::Client, url: &str) -> Option<Value> {
    http.get(url).send().await.ok()?.error_for_status().ok()?.json().await.ok()
}

fn build(version: &str, champs: &Value, spells: &Value, runes: &Value) -> Value {
    let mut c = Map::new();
    for ch in champs["data"].as_object().into_iter().flat_map(|o| o.values()) {
        if let Some(k) = ch["key"].as_str() {
            c.insert(k.to_string(), json!([ch["id"], ch["name"], ch["info"]["attack"], ch["info"]["magic"], ch["info"]["defense"], ch["tags"]]));
        }
    }
    let mut s = Map::new();
    for sp in spells["data"].as_object().into_iter().flat_map(|o| o.values()) {
        if let Some(k) = sp["key"].as_str() {
            s.insert(k.to_string(), json!([sp["id"], sp["name"]]));
        }
    }
    let mut r = Map::new();
    for style in runes.as_array().into_iter().flatten() {
        r.insert(style["id"].to_string(), json!([style["name"], style["icon"]]));
        for slot in style["slots"].as_array().into_iter().flatten() {
            for rune in slot["runes"].as_array().into_iter().flatten() {
                r.insert(rune["id"].to_string(), json!([rune["name"], rune["icon"]]));
            }
        }
    }
    json!({ "version": version, "fmt": FMT, "champs": c, "spells": s, "runes": r })
}

/// Liefert die gespeicherten Daten sofort. Ist ein Tag vergangen, wird im Hintergrund auf eine neue Version geprüft.
pub async fn load(db: &Db, http: &reqwest::Client, allow_net: bool) -> Option<Value> {
    let cached = db.kv_get("ddragon").filter(|(v, _)| v["fmt"].as_i64() == Some(FMT));
    if let Some((v, t)) = &cached {
        if !allow_net || now_ms() - t < DAY_MS {
            return Some(v.clone());
        }
    }
    if !allow_net {
        return None;
    }
    let versions = get(http, &format!("{DD}/api/versions.json")).await;
    let ver = versions.as_ref().and_then(|v| v[0].as_str()).map(str::to_string);
    let Some(ver) = ver else { return cached.map(|c| c.0) };
    if let Some((v, _)) = &cached {
        if v["version"].as_str() == Some(ver.as_str()) {
            db.kv_set("ddragon", v, now_ms());
            return Some(v.clone());
        }
    }
    let (uc, us, ur) = (
        format!("{DD}/cdn/{ver}/data/en_US/champion.json"),
        format!("{DD}/cdn/{ver}/data/en_US/summoner.json"),
        format!("{DD}/cdn/{ver}/data/en_US/runesReforged.json"),
    );
    let (c, s, r) = tokio::join!(get(http, &uc), get(http, &us), get(http, &ur));
    match (c, s, r) {
        (Some(c), Some(s), Some(r)) => {
            let v = build(&ver, &c, &s, &r);
            db.kv_set("ddragon", &v, now_ms());
            Some(v)
        }
        _ => cached.map(|c| c.0),
    }
}
