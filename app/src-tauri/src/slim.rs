//! Kürzt Riots Antworten auf das, was die Oberfläche braucht. Die Rohdaten bleiben gepackt in der
//! Datenbank, damit spätere Funktionen nichts neu laden müssen.

use serde_json::{json, Value};

fn i(v: &Value) -> i64 {
    v.as_i64().unwrap_or(0)
}

pub fn slim_match(raw: &Value) -> Option<Value> {
    let info = &raw["info"];
    let id = raw["metadata"]["matchId"].as_str()?;
    let parts = info["participants"].as_array()?;
    let dur = i(&info["gameDuration"]);
    let start = info["gameStartTimestamp"].as_i64().or(info["gameCreation"].as_i64()).unwrap_or(0);
    let remake = parts.iter().any(|p| p["gameEndedInEarlySurrender"].as_bool() == Some(true));
    let team_kills = |t: i64| parts.iter().filter(|p| i(&p["teamId"]) == t).map(|p| i(&p["kills"])).sum::<i64>();
    let (k100, k200) = (team_kills(100), team_kills(200));
    let p: Vec<Value> = parts
        .iter()
        .map(|p| {
            let team = i(&p["teamId"]);
            let tk = if team == 100 { k100 } else { k200 };
            let (k, a) = (i(&p["kills"]), i(&p["assists"]));
            let styles = p["perks"]["styles"].as_array().cloned().unwrap_or_default();
            let sel = |n: usize| -> Vec<i64> {
                styles.get(n).and_then(|s| s["selections"].as_array()).map(|a| a.iter().map(|x| i(&x["perk"])).collect()).unwrap_or_default()
            };
            let perks: Vec<i64> = [sel(0), sel(1)].concat();
            let st = &p["perks"]["statPerks"];
            let name = p["riotIdGameName"].as_str().filter(|s| !s.is_empty()).or(p["summonerName"].as_str()).unwrap_or("");
            json!({
                "puuid": p["puuid"], "name": name, "tag": p["riotIdTagline"].as_str().unwrap_or(""),
                "champ": i(&p["championId"]), "team": team, "pos": p["teamPosition"].as_str().unwrap_or(""),
                "win": p["win"].as_bool().unwrap_or(false),
                "k": k, "d": i(&p["deaths"]), "a": a,
                "cs": i(&p["totalMinionsKilled"]) + i(&p["neutralMinionsKilled"]),
                "lv": i(&p["champLevel"]),
                "items": (0..7).map(|n| i(&p[format!("item{n}")])).collect::<Vec<_>>(),
                "spells": [i(&p["summoner1Id"]), i(&p["summoner2Id"])],
                "perks": perks,
                "styles": [styles.first().map(|s| i(&s["style"])).unwrap_or(0), styles.get(1).map(|s| i(&s["style"])).unwrap_or(0)],
                "shards": [i(&st["offense"]), i(&st["flex"]), i(&st["defense"])],
                "dmg": i(&p["totalDamageDealtToChampions"]),
                "vis": i(&p["visionScore"]),
                "gold": i(&p["goldEarned"]),
                "kp": if tk > 0 { ((k + a) * 100 + tk / 2) / tk } else { 0 },
            })
        })
        .collect();
    Some(json!({ "id": id, "queue": i(&info["queueId"]), "start": start, "dur": dur, "remake": remake, "p": p }))
}

/// Gold und CS je Minute, Käufe, Fähigkeiten und Tode. Teilnehmer 1 bis 10 als Index 0 bis 9.
pub fn slim_timeline(raw: &Value) -> Option<Value> {
    let frames = raw["info"]["frames"].as_array()?;
    let pids: Vec<Value> = raw["info"]["participants"]
        .as_array()
        .map(|a| a.iter().map(|p| p["puuid"].clone()).collect())
        .or_else(|| raw["metadata"]["participants"].as_array().cloned())?;
    let mut gold = Vec::new();
    let mut cs = Vec::new();
    let mut items = Vec::new();
    let mut skills = Vec::new();
    let mut kills = Vec::new();
    for f in frames {
        let pf = &f["participantFrames"];
        gold.push((1..=10).map(|n| i(&pf[n.to_string()]["totalGold"])).collect::<Vec<_>>());
        cs.push((1..=10).map(|n| { let x = &pf[n.to_string()]; i(&x["minionsKilled"]) + i(&x["jungleMinionsKilled"]) }).collect::<Vec<_>>());
        for e in f["events"].as_array().into_iter().flatten() {
            let t = i(&e["timestamp"]);
            match e["type"].as_str().unwrap_or("") {
                "ITEM_PURCHASED" => items.push(json!([i(&e["participantId"]) - 1, t, i(&e["itemId"]), 0])),
                "ITEM_SOLD" => items.push(json!([i(&e["participantId"]) - 1, t, i(&e["itemId"]), 1])),
                "ITEM_UNDO" => items.push(json!([i(&e["participantId"]) - 1, t, i(&e["beforeId"]), 2])),
                "SKILL_LEVEL_UP" if e["levelUpType"].as_str() != Some("EVOLVE") => {
                    skills.push(json!([i(&e["participantId"]) - 1, i(&e["skillSlot"])]))
                }
                "CHAMPION_KILL" => {
                    let assists: Vec<i64> = e["assistingParticipantIds"].as_array().map(|a| a.iter().map(|x| i(x) - 1).collect()).unwrap_or_default();
                    kills.push(json!([t, i(&e["killerId"]) - 1, i(&e["victimId"]) - 1, assists]))
                }
                _ => {}
            }
        }
    }
    Some(json!({ "pids": pids, "gold": gold, "cs": cs, "items": items, "skills": skills, "kills": kills }))
}

pub fn slim_ranks(raw: &Value) -> Value {
    let v: Vec<Value> = raw
        .as_array()
        .into_iter()
        .flatten()
        .filter(|e| matches!(e["queueType"].as_str(), Some("RANKED_SOLO_5x5" | "RANKED_FLEX_SR")))
        .map(|e| {
            json!({
                "q": if e["queueType"] == "RANKED_SOLO_5x5" { "solo" } else { "flex" },
                "tier": e["tier"], "div": e["rank"], "lp": e["leaguePoints"], "w": e["wins"], "l": e["losses"],
            })
        })
        .collect();
    Value::Array(v)
}

pub fn slim_mastery(raw: &Value) -> Value {
    let v: Vec<Value> = raw
        .as_array()
        .into_iter()
        .flatten()
        .map(|m| json!([i(&m["championId"]), i(&m["championLevel"]), i(&m["championPoints"]), i(&m["lastPlayTime"])]))
        .collect();
    Value::Array(v)
}
