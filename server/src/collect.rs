//! Sammler: Rangliste ab dem eingestellten Rang holen, deren Ranglistenspiele abfragen und
//! jedes Spiel einmal speichern.

use crate::db::{Db, Pick};
use crate::riot::{Riot, E};
use crate::{api, Conf};
use serde_json::Value;
use std::collections::HashSet;
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const QUEUE: &str = "RANKED_SOLO_5x5";
const DIVS: [&str; 4] = ["I", "II", "III", "IV"];

fn now() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs() as i64
}

/// Fertige Items des aktuellen Patches (keine Bauteile, Tränke oder Schmuckstücke).
async fn completed_items() -> HashSet<i64> {
    let get = |u: String| async move { reqwest::get(u).await.ok()?.json::<Value>().await.ok() };
    let Some(v) = get("https://ddragon.leagueoflegends.com/api/versions.json".into()).await.and_then(|v| v[0].as_str().map(String::from)) else {
        return HashSet::new();
    };
    let Some(d) = get(format!("https://ddragon.leagueoflegends.com/cdn/{v}/data/en_US/item.json")).await else { return HashSet::new() };
    let mut S = HashSet::new();
    for (id, it) in d["data"].as_object().into_iter().flatten() {
        let tags: Vec<&str> = it["tags"].as_array().into_iter().flatten().filter_map(|t| t.as_str()).collect();
        let done = it["into"].as_array().map_or(true, |a| a.is_empty());
        let gold = it["gold"]["total"].as_i64().unwrap_or(0);
        let sr = it["maps"]["11"].as_bool().unwrap_or(false);
        if done && sr && gold >= 900 && it["gold"]["purchasable"] != false && !tags.contains(&"Consumable") && !tags.contains(&"Trinket") {
            if let Ok(i) = id.parse() {
                S.insert(i);
            }
        }
    }
    S
}

async fn ladder(c: &Conf, db: &Db, riot: &Riot) {
    let mut L = Vec::new();
    for t in &c.tiers {
        match t.as_str() {
            "MASTER" | "GRANDMASTER" | "CHALLENGER" => {
                let path = format!("/lol/league/v4/{}leagues/by-queue/{QUEUE}", t.to_lowercase());
                if let Ok(v) = riot.get(&c.platform, &path).await {
                    for e in v["entries"].as_array().into_iter().flatten() {
                        if let Some(p) = e["puuid"].as_str() {
                            L.push((p.to_string(), t.clone()));
                        }
                    }
                }
            }
            _ => {
                for d in DIVS {
                    // Zwei Seiten je Stufe (gut 400 Spieler) reichen, die Spiele überschneiden sich ohnehin
                    for page in 1..=2 {
                        let path = format!("/lol/league-exp/v4/entries/{QUEUE}/{t}/{d}?page={page}");
                        if let Ok(v) = riot.get(&c.platform, &path).await {
                            for e in v.as_array().into_iter().flatten() {
                                if let Some(p) = e["puuid"].as_str() {
                                    L.push((p.to_string(), format!("{t} {d}")));
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    println!("Rangliste: {} Spieler", L.len());
    db.add_players(&L);
}

/// Ein Spiel zerlegen. `None` bei anderen Queues und Remakes.
fn players(m: &Value) -> Vec<String> {
    m["metadata"]["participants"].as_array().into_iter().flatten().filter_map(|x| x.as_str().map(String::from)).collect()
}

fn parse(m: &Value, items: &HashSet<i64>) -> Option<(String, i64, Vec<Pick>, Vec<i64>)> {
    let i = &m["info"];
    if i["queueId"].as_i64()? != 420 || i["gameDuration"].as_i64().unwrap_or(0) < 300 {
        return None;
    }
    let P = i["participants"].as_array()?;
    if P.len() != 10 || P.iter().any(|p| p["gameEndedInEarlySurrender"] == true) {
        return None;
    }
    let patch = i["gameVersion"].as_str()?.split('.').take(2).collect::<Vec<_>>().join(".");
    let at = i["gameEndTimestamp"].as_i64().or(i["gameCreation"].as_i64()).unwrap_or(0) / 1000;
    let mut picks = Vec::new();
    for p in P {
        let pos = p["teamPosition"].as_str().unwrap_or("").to_string();
        let team = p["teamId"].as_i64();
        let opp = if pos.is_empty() {
            0
        } else {
            let O: Vec<&Value> = P.iter().filter(|o| o["teamId"].as_i64() != team && o["teamPosition"].as_str() == Some(&pos)).collect();
            if O.len() == 1 { O[0]["championId"].as_i64().unwrap_or(0) } else { 0 }
        };
        let st = &p["perks"]["styles"];
        let sel = |k: usize| -> Vec<String> { st[k]["selections"].as_array().into_iter().flatten().filter_map(|x| x["perk"].as_i64()).map(|x| x.to_string()).collect() };
        let sp = &p["perks"]["statPerks"];
        let runes = format!(
            "{},{}|{}|{},{},{}",
            st[0]["style"].as_i64().unwrap_or(0),
            st[1]["style"].as_i64().unwrap_or(0),
            [sel(0), sel(1)].concat().join(","),
            sp["offense"].as_i64().unwrap_or(0),
            sp["flex"].as_i64().unwrap_or(0),
            sp["defense"].as_i64().unwrap_or(0)
        );
        let mut it: Vec<i64> = (0..6).filter_map(|k| p[format!("item{k}")].as_i64()).filter(|x| items.contains(x)).collect();
        it.sort();
        it.dedup();
        let mut s = [p["summoner1Id"].as_i64().unwrap_or(0), p["summoner2Id"].as_i64().unwrap_or(0)];
        s.sort();
        picks.push(Pick {
            champ: p["championId"].as_i64()?,
            pos,
            win: p["win"] == true,
            opp,
            runes,
            items: it.iter().map(|x| x.to_string()).collect::<Vec<_>>().join(","),
            spells: format!("{},{}", s[0], s[1]),
        });
    }
    let bans = i["teams"].as_array().into_iter().flatten().flat_map(|t| t["bans"].as_array().cloned().unwrap_or_default()).filter_map(|b| b["championId"].as_i64()).filter(|&c| c > 0).collect();
    Some((patch, at, picks, bans))
}

pub async fn run(c: Arc<Conf>, db: Arc<Db>, riot: Arc<Riot>, state: Arc<api::State>) {
    let mut items = completed_items().await;
    let mut items_at = now();
    let mut log_at = 0;
    loop {
        let t = now();
        if db.kv("ladder_at").and_then(|v| v.parse::<i64>().ok()).unwrap_or(0) < t - 12 * 3600 {
            ladder(&c, &db, &riot).await;
            db.set_kv("ladder_at", &t.to_string());
            db.prune(3);
        }
        if t - items_at > 6 * 3600 || items.is_empty() {
            let n = completed_items().await;
            if !n.is_empty() {
                items = n;
            }
            items_at = t;
        }
        if t - log_at > 300 {
            let (p, m) = db.counts();
            let st: Vec<u64> = riot.stat.iter().map(|x| x.swap(0, std::sync::atomic::Ordering::Relaxed)).collect();
            println!("{p} Spieler, {m} Spiele, {} vorgemerkt. Anfragen: {} ok, {} zu viele, {} Fehler, {} ms Antwortzeit", db.pending(), st[0], st[1], st[2], st[3] / (st[0] + st[1] + st[2]).max(1));
            log_at = t;
            state.clear();
        }
        // Erst vorgemerkte Spiele abarbeiten, dann den nächsten fälligen Spieler fragen (alle 3 Stunden)
        let due = db.next_player().filter(|x| x.1 < t - 3 * 3600);
        let pending = db.pending();
        if pending >= 30 || (due.is_none() && pending > 0) {
            let Some(id) = db.next_pending() else { continue };
            match riot.get(&c.region, &format!("/lol/match/v5/matches/{id}")).await {
                Ok(m) => match parse(&m, &items) {
                    Some((patch, at, picks, bans)) => {
                        db.save_match(&id, &patch, at, &picks, &bans);
                        db.add_seen(&players(&m));
                    }
                    None => db.drop_pending(&id),
                },
                Err(E::NotFound) => db.drop_pending(&id),
                Err(E::Other(e)) => {
                    eprintln!("Spiel {id}: {e}");
                    db.drop_pending(&id);
                }
            }
        } else if let Some((puuid, checked)) = due {
            let from = checked.max(t - 7 * 86400);
            let path = format!("/lol/match/v5/matches/by-puuid/{puuid}/ids?queue=420&type=ranked&startTime={from}&count=20");
            if let Ok(v) = riot.get(&c.region, &path).await {
                let ids: Vec<String> = v.as_array().into_iter().flatten().filter_map(|x| x.as_str().map(String::from)).collect();
                db.queue(&ids);
            }
            db.checked(&puuid, t);
        } else {
            tokio::time::sleep(Duration::from_secs(60)).await;
        }
    }
}
