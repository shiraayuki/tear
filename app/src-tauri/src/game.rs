//! Game: Spielzustand und Draft aus dem League-Client, Spieler im laufenden Spiel über Spectator-V5.
//! Tear liest nur und handelt nur auf Knopfdruck oder wenn der Spieler die Automatik einschaltet.

use crate::lcu::Lcu;
use crate::riot::{platform, RiotError};
use crate::service::{now_ms, Service};
use reqwest::Method;
use serde_json::{json, Map, Value};

type R<T> = Result<T, String>;

/// Auto copy: eingeloggter Account, seit wann, schon kopiert.
static AUTO: std::sync::Mutex<(String, i64, bool)> = std::sync::Mutex::new((String::new(), 0, false));

/// Auto pick und Auto ban: Stand der laufenden Aktion.
static DRAFT: std::sync::Mutex<Option<crate::draft::Auto>> = std::sync::Mutex::new(None);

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
                    o["rct"] = m["readyCheck"]["timer"].clone();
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

    /// Lobby: Queue, Anzahl Mitglieder, ob du die Gruppe leitest, deine Rollen.
    pub async fn lobby(&self) -> Value {
        let Some(l) = self.call("/lol-lobby/v2/lobby").await else { return Value::Null };
        json!({
            "queue": l["gameConfig"]["queueId"],
            "members": l["members"].as_array().map_or(1, |m| m.len()),
            "leader": l["localMember"]["isLeader"],
            "pos": [l["localMember"]["firstPositionPreference"], l["localMember"]["secondPositionPreference"]],
        })
    }

    /// Suche starten. Ohne Lobby oder allein in einer anderen Queue wird eine neue Lobby geöffnet.
    /// In einer Gruppe ändert Tear die Queue nicht.
    pub async fn queue_start(&self, queue: i64, pos: [String; 2]) -> R<()> {
        let l = self.lobby().await;
        if l.is_null() || l["queue"].as_i64() != Some(queue) {
            if l["members"].as_u64().unwrap_or(1) > 1 {
                return Err("party".into());
            }
            self.req(Method::POST, "/lol-lobby/v2/lobby", Some(&json!({ "queueId": queue }))).await.ok_or("no_lobby")?;
        }
        if [400, 420, 440].contains(&queue) {
            let body = json!({ "firstPreference": pos[0], "secondPreference": pos[1] });
            let _ = self.req(Method::PUT, "/lol-lobby/v2/lobby/members/localMember/position-preferences", Some(&body)).await;
        }
        self.req(Method::POST, "/lol-lobby/v2/lobby/matchmaking/search", None).await.ok_or("no_search")?;
        Ok(())
    }

    /// Champion select verlassen (Dodge), mit der normalen Strafe. Nur auf Klick des Spielers.
    pub async fn dodge(&self) -> bool {
        let args = "%5B%22%22%2C%22teambuilder-draft%22%2C%22quitV2%22%2C%22%22%5D";
        let path = format!("/lol-login/v1/session/invoke?destination=lcdsServiceProxy&method=call&args={args}");
        self.req(Method::POST, &path, None).await.is_some()
    }

    pub async fn queue_stop(&self) -> bool {
        self.req(Method::DELETE, "/lol-lobby/v2/lobby/matchmaking/search", None).await.is_some()
    }

    /// Auto pick und Auto ban: den ersten freien Champion aus deiner Liste erst hovern, dann bestätigen
    /// (Ablauf in `draft.rs`). Gibt zurück, was bestätigt wurde, oder `off`, wenn Auto pick aussetzt,
    /// weil du nicht deine Hauptrolle hast. `main` gilt nur, wenn die Lobby sie nicht nennt.
    pub async fn cs_auto(&self, picks: &[i64], bans: &[i64], last: bool, main: &str) -> Value {
        let Some(s) = self.call("/lol-champ-select/v1/session").await else { return Value::Null };
        let mut off = Value::Null;
        let mut picks = picks;
        if !picks.is_empty() {
            let l = self.lobby().await;
            if let Some(pos) = crate::draft::off_role(&s, l["pos"][0].as_str().filter(|p| !p.is_empty()).unwrap_or(main)) {
                off = json!({ "kind": "off", "pos": pos });
                picks = &[];
            }
        }
        let pickable: Vec<i64> = match crate::draft::my_turn(&s) {
            Some(a) if a["type"] == "pick" && !picks.is_empty() => {
                self.call("/lol-champ-select/v1/pickable-champion-ids").await.and_then(|v| serde_json::from_value(v).ok()).unwrap_or_default()
            }
            _ => Vec::new(),
        };
        let step = DRAFT.lock().unwrap().get_or_insert_default().step(&s, picks, bans, last, &pickable, now_ms());
        let Some(st) = step else { return off };
        let body = if st.lock { json!({ "championId": st.champ, "completed": true }) } else { json!({ "championId": st.champ }) };
        let ok = self.req(Method::PATCH, &format!("/lol-champ-select/v1/session/actions/{}", st.action), Some(&body)).await.is_some();
        DRAFT.lock().unwrap().get_or_insert_default().result(&st, ok, now_ms());
        if ok && st.lock { json!({ "kind": if st.ban { "ban" } else { "pick" }, "champ": st.champ }) } else { off }
    }

    /// Wahl vom Handy: Champion zeigen (hover) oder mit `lock` bestätigen.
    pub async fn phone_champ(&self, champ: i64, kind: &str, lock: bool) -> R<()> {
        let s = self.call("/lol-champ-select/v1/session").await.ok_or("no_client")?;
        let id = crate::draft::phone_action(&s, kind, lock).ok_or("turn")?;
        let body = if lock { json!({ "championId": champ, "completed": true }) } else { json!({ "championId": champ }) };
        self.req(Method::PATCH, &format!("/lol-champ-select/v1/session/actions/{id}"), Some(&body)).await.map(|_| ()).ok_or_else(|| "rejected".into())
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

    /// Auto copy: Main-Account aus den Einstellungen (`copy_auto`), sonst keiner.
    pub fn auto_main(&self) -> Option<String> {
        self.db.kv_get("copy_auto").and_then(|(v, _)| v.as_str().map(String::from)).filter(|s| !s.is_empty())
    }

    pub fn set_auto_main(&self, main: Option<String>) {
        self.db.kv_set("copy_auto", &json!(main.unwrap_or_default()), now_ms());
    }

    /// Auto copy, bei jedem Aufruf von `me` mit dem eingeloggten Account:
    /// Ist es der Main, werden seine Einstellungen gemerkt. Ist es ein anderer, bekommt er sie einmal pro Login.
    /// Erst nach 10 s Login, damit der Client seine eigenen Einstellungen schon geladen hat.
    /// Gibt `true` zurück, wenn Einstellungen angewendet wurden.
    pub async fn auto_copy(&self, lcu: &Lcu, puuid: &str) -> bool {
        let Some(main) = self.auto_main() else { return false };
        let since = {
            let mut s = AUTO.lock().unwrap();
            if s.0 != puuid {
                *s = (puuid.to_string(), now_ms(), false);
            }
            if s.2 {
                return false;
            }
            s.1
        };
        if now_ms() - since < 10_000 {
            return false;
        }
        if puuid == main {
            let Some((g, i)) = lcu.settings().await else { return false };
            if g.get("General").is_none() || !i.is_object() {
                return false;
            }
            let mut game = Map::new();
            for w in ["k", "g", "i", "s"] {
                for s in sections(w) {
                    if let Some(v) = g.get(*s) {
                        game.insert(s.to_string(), v.clone());
                    }
                }
            }
            let snap = json!({"game": game, "input": i});
            if self.db.kv_get("copy_main").map(|x| x.0) != Some(snap.clone()) {
                self.db.kv_set("copy_main", &snap, now_ms());
            }
            // Main bleibt nicht „fertig“: Änderungen während der Sitzung werden weiter gemerkt
            return false;
        }
        let Some((snap, _)) = self.db.kv_get("copy_main") else { return false };
        if !lcu.apply_settings(&snap["game"], &snap["input"]).await {
            return false;
        }
        AUTO.lock().unwrap().2 = true;
        true
    }

    /// Kein Account im Client eingeloggt: beim nächsten Login wieder kopieren.
    pub fn auto_reset(&self) {
        *AUTO.lock().unwrap() = (String::new(), 0, false);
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
            let (mut kda, mut all, mut form, mut page) = ([0i64; 3], [0i64; 3], Vec::new(), Value::Null);
            for m in self.db.matches(&ids) {
                if m["remake"] == true {
                    continue;
                }
                let Some(me) = m["p"].as_array().and_then(|a| a.iter().find(|x| x["puuid"] == puuid)) else { continue };
                n += 1;
                form.push(me["win"].as_bool().unwrap_or(false));
                let pos = me["pos"].as_str().unwrap_or_default();
                if !pos.is_empty() {
                    *roles.entry(pos.to_string()).or_insert(json!(0)) = json!(roles.get(pos).and_then(|v| v.as_i64()).unwrap_or(0) + 1);
                }
                for (i, k) in ["k", "d", "a"].iter().enumerate() {
                    all[i] += me[*k].as_i64().unwrap_or(0);
                }
                if me["champ"].as_i64() == Some(champ) {
                    if page.is_null() {
                        page = json!({"perks": me["perks"], "styles": me["styles"], "shards": me["shards"]});
                    }
                    g += 1;
                    w += me["win"].as_bool().unwrap_or(false) as i64;
                    for (i, k) in ["k", "d", "a"].iter().enumerate() {
                        kda[i] += me[*k].as_i64().unwrap_or(0);
                    }
                }
            }
            o["roles"] = Value::Object(roles);
            o["games"] = json!(n);
            o["champ"] = json!([g, w]);
            o["kda"] = json!(kda);
            o["all"] = json!(all);
            o["form"] = json!(form);
            // Riot nennt im laufenden Spiel nur den Keystone: Runen aus dem letzten Spiel mit dem Champion
            o["page"] = page;
        }
        Ok(o)
    }
}

/// Laufendes Spiel auf diesem PC: Riots offizielle Live Client Data API (nur lokal, nur lesen).
/// Spielzeit, Rollen aller Spieler und deine eigene vollständige Runenseite.
pub async fn live_client() -> R<Value> {
    static HTTP: std::sync::OnceLock<reqwest::Client> = std::sync::OnceLock::new();
    let http = HTTP.get_or_init(|| {
        reqwest::Client::builder()
            .danger_accept_invalid_certs(true)
            .redirect(reqwest::redirect::Policy::none())
            .timeout(std::time::Duration::from_millis(1500))
            .no_proxy()
            .build()
            .unwrap_or_default()
    });
    let d: Value = http
        .get("https://127.0.0.1:2999/liveclientdata/allgamedata")
        .send()
        .await
        .map_err(|_| "no_game".to_string())?
        .json()
        .await
        .map_err(|_| "no_game".to_string())?;
    let players: Vec<Value> = d["allPlayers"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|p| {
            let raw = p["rawChampionName"].as_str().unwrap_or_default();
            json!({ "champ": raw.rsplit('_').next().unwrap_or_default(), "pos": p["position"] })
        })
        .collect();
    let ids = |v: &Value| -> Vec<i64> { v.as_array().into_iter().flatten().filter_map(|x| x["id"].as_i64()).collect() };
    let r = &d["activePlayer"]["fullRunes"];
    Ok(json!({
        "t": d["gameData"]["gameTime"],
        "p": players,
        "perks": ids(&r["generalRunes"]),
        "shards": ids(&r["statRunes"]),
    }))
}
