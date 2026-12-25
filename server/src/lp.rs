//! LP-Verlauf der Accounts, die Tear meldet: alle 5 Minuten die Ränge, bei genau einem neuen
//! Spiel bekommt das neueste Spiel dieser Queue die LP-Änderung.

use crate::db::Db;
use crate::riot::Riot;
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

fn region(platform: &str) -> &'static str {
    match platform {
        "na1" | "br1" | "la1" | "la2" => "americas",
        "kr" | "jp1" => "asia",
        "oc1" | "sg2" | "tw2" | "vn2" => "sea",
        _ => "europe",
    }
}

/// Gleiche Rechnung wie in der App: Stufe mal 400 plus Division mal 100 plus LP.
pub fn abs_lp(tier: &str, div: &str, lp: i64) -> Option<i64> {
    const T: [&str; 10] = ["IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM", "EMERALD", "DIAMOND", "MASTER", "GRANDMASTER", "CHALLENGER"];
    let t = T.iter().position(|x| *x == tier)? as i64;
    if t >= 7 {
        return Some(2800 + lp);
    }
    let d = match div { "IV" => 0, "III" => 1, "II" => 2, "I" => 3, _ => return None };
    Some(t * 400 + d * 100 + lp)
}

async fn record(db: &Db, riot: &Riot, puuid: &str, platform: &str) {
    let Ok(v) = riot.get(platform, &format!("/lol/league/v4/entries/by-puuid/{puuid}")).await else { return };
    let t = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_millis() as i64;
    for e in v.as_array().into_iter().flatten() {
        let (q, queue) = match e["queueType"].as_str() {
            Some("RANKED_SOLO_5x5") => ("solo", 420),
            Some("RANKED_FLEX_SR") => ("flex", 440),
            _ => continue,
        };
        let Some(abs) = abs_lp(e["tier"].as_str().unwrap_or(""), e["rank"].as_str().unwrap_or(""), e["leaguePoints"].as_i64().unwrap_or(0)) else { continue };
        let (w, l) = (e["wins"].as_i64().unwrap_or(0), e["losses"].as_i64().unwrap_or(0));
        let last = db.lp_last(puuid, q);
        if last.is_some_and(|x| x == (abs, w, l)) {
            continue;
        }
        db.lp_add(puuid, q, t, abs, w, l);
        if let Some((a0, w0, l0)) = last {
            if (w + l) - (w0 + l0) == 1 {
                let path = format!("/lol/match/v5/matches/by-puuid/{puuid}/ids?queue={queue}&count=1");
                if let Ok(ids) = riot.get(region(platform), &path).await {
                    if let Some(id) = ids[0].as_str() {
                        db.set_match_lp(id, puuid, abs - a0);
                    }
                }
            }
        }
    }
}

pub async fn run(db: Arc<Db>, riot: Arc<Riot>) {
    loop {
        for (puuid, platform) in db.tracked() {
            record(&db, &riot, &puuid, &platform).await;
        }
        tokio::time::sleep(Duration::from_secs(300)).await;
    }
}
