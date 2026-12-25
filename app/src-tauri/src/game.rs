//! Game: Spielzustand und Draft aus dem League-Client, Spieler im laufenden Spiel über Spectator-V5.
//! Tear liest nur und handelt nur auf Knopfdruck (Runen-Import, Annehmen).

use crate::lcu::Lcu;
use crate::riot::{platform, RiotError};
use crate::service::{now_ms, Service};
use reqwest::Method;
use serde_json::{json, Map, Value};

type R<T> = Result<T, String>;

fn slim_team(t: &Value, mine: bool) -> Vec<Value> {
    t.as_array()
        .into_iter()
        .flatten()
        .map(|p| {
            let mut o = json!({
                "cell": p["cellId"], "champ": p["championId"], "intent": p["championPickIntent"],
                "pos": p["assignedPosition"].as_str().unwrap_or_default(),
            });
            // Namen nur, wenn der Client sie zeigt. Versteckte Spieler bleiben versteckt.
            let hidden = p["nameVisibilityType"].as_str().is_some_and(|v| v == "HIDDEN");
            if mine && !hidden {
                o["name"] = p["gameName"].clone();
                o["tag"] = p["tagLine"].clone();
            }
            o
        })
        .collect()
}

fn slim_cs(s: &Value) -> Value {
    let me = s["localPlayerCellId"].as_i64().unwrap_or(-1);
    let (mut ba, mut be) = (Vec::new(), Vec::new());
    for a in s["actions"].as_array().into_iter().flatten().flat_map(|x| x.as_array().into_iter().flatten()) {
        if a["type"] == "ban" && a["completed"] == true && a["championId"].as_i64().unwrap_or(0) > 0 {
            if a["isAllyAction"] == true { ba.push(a["championId"].clone()) } else { be.push(a["championId"].clone()) }
        }
    }
    json!({
        "me": me,
        "left": (s["timer"]["adjustedTimeLeftInPhase"].as_f64().unwrap_or(0.0) / 1000.0).ceil(),
        "at": now_ms(),
        "tphase": s["timer"]["phase"],
        "my": slim_team(&s["myTeam"], true),
        "their": slim_team(&s["theirTeam"], false),
        "bansA": ba, "bansE": be,
    })
}

impl Lcu {
    /// Zustand des Clients: phase (None, Lobby, Matchmaking, ReadyCheck, ChampSelect, InProgress, …),
    /// Queue, Wartezeit, Draft.
    pub async fn game_state(&self) -> Value {
        // gameflow-phase antwortet immer, solange der Client bereit ist. Die Sitzung gibt es nur in Lobby und Spiel.
        let Some(ph) = self.call("/lol-gameflow/v1/gameflow-phase").await else {
            let starting = crate::lcu::running() || crate::accounts::LAUNCHING.load(std::sync::atomic::Ordering::Relaxed);
            return json!({"phase": if starting { "Starting" } else { "Closed" }});
        };
        let phase = ph.as_str().unwrap_or("None").to_string();
        let fs = if phase == "None" { Value::Null } else { self.call("/lol-gameflow/v1/session").await.unwrap_or(Value::Null) };
        let mut o = json!({"phase": phase, "queue": fs["gameData"]["queue"]["id"], "qname": fs["gameData"]["queue"]["description"]});
        match phase.as_str() {
            "Matchmaking" | "ReadyCheck" => {
                if let Some(m) = self.call("/lol-matchmaking/v1/search").await {
                    o["inq"] = m["timeInQueue"].clone();
                    o["est"] = m["estimatedQueueTime"].clone();
                    o["rc"] = m["readyCheck"]["playerResponse"].clone();
                }
            }
            "ChampSelect" => {
                if let Some(s) = self.call("/lol-champ-select/v1/session").await {
                    o["cs"] = slim_cs(&s);
                }
            }
            _ => {}
        }
        o
    }

    pub async fn accept(&self) -> bool {
        self.req(Method::POST, "/lol-matchmaking/v1/ready-check/accept", None).await.is_some()
    }

    /// Legt eine Runenseite „Tear“ an und macht sie aktiv. Eine alte Tear-Seite wird ersetzt,
    /// ist kein Platz mehr frei, die aktuell gewählte bearbeitbare Seite.
    pub async fn import_runes(&self, name: &str, styles: [i64; 2], perks: &[i64]) -> R<()> {
        let pages = self.call("/lol-perks/v1/pages").await.ok_or("no_client")?;
        let pages = pages.as_array().cloned().unwrap_or_default();
        let ours = pages.iter().find(|p| p["name"].as_str().is_some_and(|n| n.starts_with("Tear")) && p["isDeletable"] == true);
        if let Some(p) = ours {
            let _ = self.req(Method::DELETE, &format!("/lol-perks/v1/pages/{}", p["id"]), None).await;
        } else {
            let inv = self.call("/lol-perks/v1/inventory").await;
            let owned = inv.as_ref().and_then(|i| i["ownedPageCount"].as_u64()).unwrap_or(0) as usize;
            let editable = pages.iter().filter(|p| p["isDeletable"] == true).count();
            if owned > 0 && editable >= owned {
                if let Some(p) = pages.iter().find(|p| p["current"] == true && p["isDeletable"] == true).or_else(|| pages.iter().find(|p| p["isDeletable"] == true)) {
                    let _ = self.req(Method::DELETE, &format!("/lol-perks/v1/pages/{}", p["id"]), None).await;
                }
            }
        }
        let body = json!({"name": format!("Tear: {name}"), "primaryStyleId": styles[0], "subStyleId": styles[1], "selectedPerkIds": perks, "current": true});
        self.req(Method::POST, "/lol-perks/v1/pages", Some(&body)).await.map(|_| ()).ok_or_else(|| "rejected".into())
    }

    /// Einstellungen des eingeloggten Accounts: Tasten (input) und Spiel (game).
    pub async fn settings(&self) -> Option<(Value, Value)> {
        let (g, i) = tokio::join!(self.call("/lol-game-settings/v1/game-settings"), self.call("/lol-game-settings/v1/input-settings"));
        Some((g?, i?))
    }

    pub async fn apply_settings(&self, game: &Value, input: &Value) -> bool {
        let mut ok = true;
        if game.as_object().is_some_and(|o| !o.is_empty()) {
            ok &= self.req(Method::PATCH, "/lol-game-settings/v1/game-settings", Some(game)).await.is_some();
        }
        if !input.is_null() {
            ok &= self.req(Method::PATCH, "/lol-game-settings/v1/input-settings", Some(input)).await.is_some();
        }
        if ok {
            let _ = self.req(Method::POST, "/lol-game-settings/v1/save", None).await;
        }
        ok
    }
}

/// Bereiche der Spiel-Einstellungen je Auswahl im Dialog „Copy settings“.
fn sections(what: &str) -> &'static [&'static str] {
    match what {
        "i" => &["HUD", "FloatingText", "Chat", "MapSkinOptions", "ItemShop"],
        "s" => &["Volume", "Voice"],
        "g" => &["General", "Performance", "LossOfControl", "Replay", "Highlights", "Accessibility"],
        _ => &[],
    }
}

impl Service {
    /// Liest die Einstellungen des eingeloggten Accounts und merkt sie für die Ziel-Accounts vor.
    /// Angewendet werden sie, sobald ein Ziel im Client eingeloggt ist (siehe `apply_pending`).
    pub async fn copy_settings(&self, lcu: &Lcu, targets: &[String], what: &[String]) -> R<()> {
        let (g, i) = lcu.settings().await.ok_or("no_client")?;
        let mut game = Map::new();
        for w in what {
            for s in sections(w) {
                if let Some(v) = g.get(*s) {
                    game.insert(s.to_string(), v.clone());
                }
            }
        }
        let input = if what.iter().any(|w| w == "k") { i } else { Value::Null };
        let mut pend = self.db.kv_get("copy_pending").map(|x| x.0).unwrap_or(json!({}));
        for t in targets {
            pend[t] = json!({"game": game, "input": input});
        }
        self.db.kv_set("copy_pending", &pend, now_ms());
        Ok(())
    }

    pub fn copy_cancel(&self, targets: &[String]) {
        let mut pend = self.db.kv_get("copy_pending").map(|x| x.0).unwrap_or(json!({}));
        if let Some(o) = pend.as_object_mut() {
            for t in targets {
                o.remove(t);
            }
        }
        self.db.kv_set("copy_pending", &pend, now_ms());
    }

    /// Vorgemerkte Einstellungen für den gerade eingeloggten Account anwenden.
    pub async fn apply_pending(&self, lcu: &Lcu, puuid: &str) -> bool {
        let Some((mut pend, _)) = self.db.kv_get("copy_pending") else { return false };
        let Some(p) = pend.get(puuid).cloned() else { return false };
        if !lcu.apply_settings(&p["game"], &p["input"]).await {
            return false;
        }
        if let Some(o) = pend.as_object_mut() {
            o.remove(puuid);
        }
        self.db.kv_set("copy_pending", &pend, now_ms());
        true
    }

    /// Spieler im laufenden Spiel des Accounts. Versteckte Spieler ohne Namen und PUUID.
    pub async fn live_game(&self, puuid: &str, code: &str) -> R<Value> {
        let p = platform(code).ok_or("bad_platform")?;
        let g = match self.src()?.active_game(p, puuid).await {
            Ok(g) => g,
            Err(RiotError::NotFound) => return Ok(Value::Null),
            Err(e) => return Err(e.code()),
        };
        let parts: Vec<Value> = g["participants"]
            .as_array()
            .into_iter()
            .flatten()
            .map(|x| {
                let (name, tag) = x["riotId"].as_str().and_then(|r| r.split_once('#')).map(|(a, b)| (a.to_string(), b.to_string())).unwrap_or_default();
                let perks = &x["perks"];
                json!({
                    "puuid": x["puuid"], "name": name, "tag": tag, "team": x["teamId"], "champ": x["championId"],
                    "spells": [x["spell1Id"], x["spell2Id"]], "icon": x["profileIconId"],
                    "perks": perks["perkIds"], "styles": [perks["perkStyle"], perks["perkSubStyle"]],
                })
            })
            .collect();
        Ok(json!({"id": g["gameId"], "queue": g["gameQueueConfigId"], "start": g["gameStartTime"], "p": parts}))
    }

    /// Profilwerte eines Mitspielers: Rang, Mastery auf dem Champion, mit `deep` auch Rollen und
    /// Champion-Winrate aus seinen letzten Spielen.
    pub async fn live_player(&self, puuid: &str, code: &str, champ: i64, deep: bool) -> R<Value> {
        let p = platform(code).ok_or("bad_platform")?;
        let src = self.src()?.clone();
        let (ranks, m) = tokio::join!(self.ranks(vec![puuid.to_string()], code), src.mastery_champ(p, puuid, champ));
        let mut o = json!({
            "ranks": ranks.ok().and_then(|r| r.get(puuid).cloned()).unwrap_or(json!([])),
            "mastery": m.map(|m| json!([m["championLevel"], m["championPoints"]])).unwrap_or(json!([0, 0])),
        });
        if deep {
            let ids: Vec<String> = match self.db.player(puuid) {
                Some(pl) if pl.match_ids.len() >= 10 && now_ms() - pl.updated < 6 * 3600_000 => pl.match_ids[..10].to_vec(),
                _ => serde_json::from_value(src.match_ids(p, puuid, 0, 10).await.map_err(|e| e.code())?).unwrap_or_default(),
            };
            let _ = self.fetch_matches(p, puuid, &ids).await;
            let (mut roles, mut g, mut w, mut n) = (Map::new(), 0, 0, 0);
            for m in self.db.matches(&ids) {
                if m["remake"] == true {
                    continue;
                }
                let Some(me) = m["p"].as_array().and_then(|a| a.iter().find(|x| x["puuid"] == puuid)) else { continue };
                n += 1;
                let pos = me["pos"].as_str().unwrap_or_default();
                if !pos.is_empty() {
                    *roles.entry(pos.to_string()).or_insert(json!(0)) = json!(roles.get(pos).and_then(|v| v.as_i64()).unwrap_or(0) + 1);
                }
                if me["champ"].as_i64() == Some(champ) {
                    g += 1;
                    w += me["win"].as_bool().unwrap_or(false) as i64;
                }
            }
            o["roles"] = Value::Object(roles);
            o["games"] = json!(n);
            o["champ"] = json!([g, w]);
        }
        Ok(o)
    }
}
