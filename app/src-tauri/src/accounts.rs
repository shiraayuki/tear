//! Eigene Accounts: speichern über die „Stay signed in“-Sitzung des Riot Clients, wechseln,
//! und der LP-Verlauf, den Tear selbst aufzeichnet (Riot liefert keinen).

use crate::riot::{platform, Prio};
use crate::riotclient::{self, Game, RiotClient};
use crate::service::{now_ms, Service};
use crate::{secret, slim};
use serde_json::{json, Value};
use std::time::Duration;
use tauri::Emitter;

type R<T> = Result<T, String>;

/// League wird gerade im Hintergrund gestartet (nach einem Wechsel).
pub static LAUNCHING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// Nur ein Vorgang an der Sitzungsdatei gleichzeitig (Wechsel, neuer Login, Auffrischen).
static SESSION: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

/// So viele Abfragen (alle 500 ms) ohne Anmeldung in Folge heißt: Riot hat die Sitzung abgelehnt.
const REJECTED: u8 = 4;

const TIERS: [&str; 10] = ["IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM", "EMERALD", "DIAMOND", "MASTER", "GRANDMASTER", "CHALLENGER"];

/// Rang als eine Zahl: 400 je Stufe, 100 je Division, darüber LP. Ab Master zählen nur LP.
pub fn abs_lp(tier: &str, div: &str, lp: i64) -> Option<i64> {
    let t = TIERS.iter().position(|x| *x == tier)? as i64;
    if t >= 7 {
        return Some(2800 + lp);
    }
    let d = ["IV", "III", "II", "I"].iter().position(|x| *x == div)? as i64;
    Some(t * 400 + d * 100 + lp)
}

impl Service {
    /// Alle eigenen Accounts mit Rang, Bild und LP-Verlauf.
    pub fn accounts(&self) -> Value {
        let list: Vec<Value> = self
            .db
            .accounts()
            .into_iter()
            .map(|mut a| {
                let id = a["puuid"].as_str().unwrap_or_default().to_string();
                let p = self.db.player(&id);
                a["icon"] = json!(p.as_ref().map(|p| p.icon).unwrap_or(0));
                a["level"] = json!(p.as_ref().map(|p| p.level).unwrap_or(0));
                a["ranks"] = self.db.ranks(&id).map(|r| r.0).unwrap_or(json!([]));
                a["solo"] = Value::Array(self.db.lp_hist(&id, "solo"));
                a["flex"] = Value::Array(self.db.lp_hist(&id, "flex"));
                a["lp"] = self.db.match_lp(&id);
                a["prov"] = self.db.kv_get(&format!("prov:{id}")).map(|x| x.0).unwrap_or(Value::Null);
                a
            })
            .collect();
        Value::Array(list)
    }

    /// Fragt die Ränge eines Accounts ab und schreibt neue Stände in den Verlauf.
    /// Hat sich genau ein Spiel geändert, bekommt das neueste Ranglistenspiel die LP-Änderung.
    pub async fn record_lp(&self, puuid: &str, code: &str) -> R<()> {
        let p = platform(code).ok_or("bad_platform")?;
        let src = self.src()?.clone();
        let raw = src.league(p, puuid, Prio::Low).await.map_err(|e| e.code())?;
        let t = now_ms();
        self.db.set_ranks(puuid, &slim::slim_ranks(&raw), t);
        for e in raw.as_array().into_iter().flatten() {
            let q = match e["queueType"].as_str() {
                Some("RANKED_SOLO_5x5") => "solo",
                Some("RANKED_FLEX_SR") => "flex",
                _ => continue,
            };
            let Some(abs) = abs_lp(e["tier"].as_str().unwrap_or_default(), e["rank"].as_str().unwrap_or_default(), e["leaguePoints"].as_i64().unwrap_or(0)) else { continue };
            let (w, l) = (e["wins"].as_i64().unwrap_or(0), e["losses"].as_i64().unwrap_or(0));
            let last = self.db.lp_last(puuid, q);
            if last.is_some_and(|(a, lw, ll, _)| a == abs && lw == w && ll == l) {
                continue;
            }
            self.db.lp_add(puuid, q, t, abs, w, l);
            // Genau ein neues Spiel: LP-Änderung dem neuesten Spiel dieser Queue zuordnen
            if let Some((a0, w0, l0, t0)) = last {
                if (w + l) - (w0 + l0) == 1 {
                    let queue = if q == "solo" { 420 } else { 440 };
                    if let Ok(ids) = src.match_ids(p, puuid, 0, 3).await {
                        let ids: Vec<String> = serde_json::from_value(ids).unwrap_or_default();
                        let _ = self.fetch_matches(p, puuid, &ids).await;
                        let hit = self.db.matches(&ids).into_iter().find(|m| m["queue"] == queue && m["start"].as_i64().unwrap_or(0) + m["dur"].as_i64().unwrap_or(0) * 1000 >= t0 - 60_000);
                        if let Some(m) = hit {
                            self.db.set_match_lp(m["id"].as_str().unwrap_or_default(), puuid, abs - a0);
                        }
                    }
                }
            }
        }
        Ok(())
    }

    /// Ohne Riot-Schlüssel: Bild, Level und Rang des eingeloggten Accounts aus dem League-Client
    /// übernehmen und neue LP-Stände in den Verlauf schreiben.
    pub async fn record_lcu(&self, lcu: &crate::lcu::Lcu, puuid: &str, code: &str) {
        let (s, r) = tokio::join!(lcu.call("/lol-summoner/v1/current-summoner"), lcu.call("/lol-ranked/v1/current-ranked-stats"));
        if let Some(s) = s {
            if let Some(mut p) = self.db.player(puuid) {
                let (icon, level) = (s["profileIconId"].as_i64().unwrap_or(p.icon), s["summonerLevel"].as_i64().unwrap_or(p.level));
                // `updated` gesetzt, damit Bild und Rang auch ohne Riot-Daten angezeigt werden
                if icon != p.icon || level != p.level || p.updated == 0 {
                    p.icon = icon;
                    p.level = level;
                    p.updated = now_ms();
                    self.db.save_player(&p);
                }
            }
        }
        let Some(r) = r else { return };
        let t = now_ms();
        let mut ranks = Vec::new();
        for (q, key) in [("solo", "RANKED_SOLO_5x5"), ("flex", "RANKED_FLEX_SR")] {
            let e = &r["queueMap"][key];
            let tier = e["tier"].as_str().unwrap_or_default();
            let div = e["division"].as_str().unwrap_or_default();
            let lp = e["leaguePoints"].as_i64().unwrap_or(0);
            let (w, l) = (e["wins"].as_i64().unwrap_or(0), e["losses"].as_i64().unwrap_or(0));
            let Some(abs) = abs_lp(tier, div, lp) else { continue };
            ranks.push(json!({"q": q, "tier": tier, "div": div, "lp": lp, "w": w, "l": l}));
            if !self.db.lp_last(puuid, q).is_some_and(|(a, lw, ll, _)| a == abs && lw == w && ll == l) {
                self.db.lp_add(puuid, q, t, abs, w, l);
            }
        }
        let _ = code;
        self.db.set_ranks(puuid, &Value::Array(ranks), t);
    }

    /// LP aller Accounts aufzeichnen (im Hintergrund, alle paar Minuten).
    pub async fn record_all(&self) {
        for a in self.db.accounts() {
            let (id, pl) = (a["puuid"].as_str().unwrap_or_default(), a["platform"].as_str().unwrap_or_default());
            let _ = self.record_lp(id, pl).await;
        }
    }

    /// Sicherung der ursprünglichen Sitzung, bevor Tear sie zum ersten Mal ändert.
    fn backup_session(&self) {
        if self.db.kv_get("rc_backup").is_none() {
            if let Some(b) = riotclient::read_session().and_then(|b| secret::protect(&b)) {
                self.db.kv_set("rc_backup", &json!(b), now_ms());
            }
        }
    }

    /// Wer ist im Riot Client eingeloggt, und ist das schon ein gespeicherter Account?
    pub async fn rc_state(&self, rc: &RiotClient) -> R<Value> {
        if !riotclient::running() {
            return Ok(json!({"running": false}));
        }
        let Some(cur) = rc.current().await else { return Ok(json!({"running": true})) };
        let (name, tag) = (cur["name"].as_str().unwrap_or_default(), cur["tag"].as_str().unwrap_or_default());
        let code = cur["platform"].as_str().unwrap_or("euw1");
        let puuid = self.lookup(name, tag, code).await?;
        let saved = self.db.accounts().iter().any(|a| a["puuid"] == puuid.as_str());
        Ok(json!({"running": true, "puuid": puuid, "name": name, "tag": tag, "platform": code, "persist": cur["persist"], "saved": saved}))
    }

    /// Sitzung des eingeloggten, gespeicherten Accounts auffrischen (Riot erneuert sie laufend).
    async fn keep_session(&self, rc: &RiotClient) -> bool {
        if !riotclient::has_saved_login() {
            return false;
        }
        let Ok(st) = self.rc_state(rc).await else { return false };
        let (Some(cur), true) = (st["puuid"].as_str(), st["saved"] == true) else { return false };
        let Some(raw) = riotclient::read_session() else { return false };
        if !rc.owns(&raw).await {
            return false;
        }
        let Some(b) = secret::protect(&raw) else { return false };
        let expired = self.db.accounts().iter().any(|a| a["puuid"] == cur && a["expired"] == true);
        self.db.set_account_session(cur, &b);
        if expired {
            let _ = self.app.emit("accounts-changed", ());
        }
        true
    }

    /// Im Hintergrund: hat der Riot Client seine Sitzung erneuert oder hat sich jemand direkt dort
    /// eingeloggt, die gespeicherte Kopie nachziehen. Sonst wäre sie beim nächsten Wechsel ungültig.
    pub async fn keep_fresh(&self, rc: &RiotClient) {
        static DONE: std::sync::Mutex<Option<std::time::SystemTime>> = std::sync::Mutex::new(None);
        let Ok(_busy) = SESSION.try_lock() else { return };
        let Some(t) = riotclient::session_time() else { return };
        // Frisch geschriebene Datei kurz liegen lassen, der Client ist dann vielleicht noch mitten im Login
        if *DONE.lock().unwrap() == Some(t) || t.elapsed().is_ok_and(|e| e < Duration::from_secs(5)) || !riotclient::running() {
            return;
        }
        if self.keep_session(rc).await {
            *DONE.lock().unwrap() = Some(t);
        }
    }

    /// „Add account“: Riot Client mit leerer Anmeldung starten, damit sich der neue Account einloggen kann.
    /// Nicht abmelden: das würde die gespeicherte Sitzung des bisherigen Accounts ungültig machen.
    pub async fn add_begin(&self, rc: &RiotClient, game: &Game) -> R<Value> {
        let _busy = SESSION.lock().await;
        self.backup_session();
        let st = self.rc_state(rc).await?;
        if st["puuid"].is_string() {
            self.keep_session(rc).await;
        }
        // Auch einen abgemeldeten Client neu starten: er läuft oft nur im Hintergrund, ohne Login-Fenster
        riotclient::close_all().await;
        riotclient::clear_session();
        if !riotclient::start(game) {
            return Err("start".into());
        }
        Ok(st)
    }

    /// Speichert den eingeloggten Account mit seiner Sitzung (verschlüsselt).
    pub async fn add_save(&self, rc: &RiotClient) -> R<Value> {
        let st = self.rc_state(rc).await?;
        let puuid = st["puuid"].as_str().ok_or("no_login")?.to_string();
        if st["persist"] != true || !riotclient::has_saved_login() {
            return Err("no_persist".into());
        }
        let raw = riotclient::read_session().ok_or("no_session")?;
        if !rc.owns(&raw).await {
            return Err("no_persist".into());
        }
        let sess = secret::protect(&raw).ok_or("no_session")?;
        let code = st["platform"].as_str().unwrap_or("euw1").to_string();
        self.db.save_account(&puuid, &code, st["name"].as_str().unwrap_or_default(), st["tag"].as_str().unwrap_or_default(), Some(&sess), now_ms());
        if self.has_riot() {
            let _ = self.refresh(&puuid, &code, false).await;
            let _ = self.record_lp(&puuid, &code).await;
        }
        Ok(st)
    }

    pub fn remove_account(&self, puuid: &str) {
        self.db.remove_account(puuid);
    }

    /// Wechsel: Sitzung des aktiven Accounts sichern, Clients schließen, Sitzung des Ziels
    /// zurücklegen, Riot Client starten. Meldet die Schritte als Event "switch-step".
    pub async fn switch(&self, rc: &RiotClient, puuid: &str, game: &'static Game) -> R<()> {
        let _busy = SESSION.lock().await;
        let target = self.db.accounts().into_iter().find(|a| a["puuid"] == puuid).ok_or("unknown")?;
        let sess = self.db.account_session(puuid).and_then(|b| secret::unprotect(&b)).ok_or("expired")?;
        self.backup_session();
        let step = |i: u8| {
            let _ = self.app.emit("switch-step", i);
        };
        step(0);
        // Aktuelle Sitzung sichern: Riot erneuert sie, die gespeicherte wäre sonst bald alt
        self.keep_session(rc).await;
        riotclient::close_all().await;
        step(1);
        riotclient::write_session(&sess).map_err(|_| "write")?;
        step(2);
        if !riotclient::start(game) {
            return Err("start".into());
        }
        // Warten, bis der Client eingeloggt ist. Lehnt Riot die Sitzung ab (zum Beispiel, weil man sich
        // im Riot Client abgemeldet hat), löscht der Client sie sofort aus seiner Datei.
        let mut gone = 0;
        for _ in 0..90 {
            tokio::time::sleep(Duration::from_millis(500)).await;
            if let Some(cur) = rc.current().await {
                let ok = cur["name"].as_str().map(str::to_lowercase) == target["name"].as_str().map(str::to_lowercase);
                if ok {
                    self.db.set_expired(puuid, false);
                    if game.id != "lol" {
                        tauri::async_runtime::spawn(async move {
                            let Some(rc) = RiotClient::new() else { return };
                            for _ in 0..15 {
                                if rc.running_games().await.contains(&game.id) || rc.launch(game).await {
                                    break;
                                }
                                tokio::time::sleep(Duration::from_secs(3)).await;
                            }
                        });
                        return Ok(());
                    }
                    // League im Hintergrund starten, bis der Client da ist (der Riot Client nimmt den
                    // Befehl erst nach dem Login an). Der Wechsel selbst ist hier schon fertig.
                    LAUNCHING.store(true, std::sync::atomic::Ordering::Relaxed);
                    tauri::async_runtime::spawn(async move {
                        let Some(rc) = RiotClient::new() else { return LAUNCHING.store(false, std::sync::atomic::Ordering::Relaxed) };
                        for _ in 0..15 {
                            if crate::lcu::running() {
                                // Läuft League, braucht es das Fenster des Riot Clients nicht mehr
                                tokio::time::sleep(Duration::from_secs(2)).await;
                                riotclient::close_window();
                                break;
                            }
                            rc.launch(game).await;
                            tokio::time::sleep(Duration::from_secs(3)).await;
                        }
                        LAUNCHING.store(false, std::sync::atomic::Ordering::Relaxed);
                    });
                    return Ok(());
                }
            } else if riotclient::running() && !riotclient::has_saved_login() {
                gone += 1;
                if gone >= REJECTED {
                    self.db.set_expired(puuid, true);
                    return Err("expired".into());
                }
            } else {
                gone = 0;
            }
        }
        Err("timeout".into())
    }
}

#[cfg(test)]
mod tests {
    use super::abs_lp;
    #[test]
    fn abs() {
        assert_eq!(abs_lp("IRON", "IV", 0), Some(0));
        assert_eq!(abs_lp("DIAMOND", "IV", 61), Some(2461));
        assert_eq!(abs_lp("MASTER", "I", 120), Some(2920));
        assert_eq!(abs_lp("X", "I", 1), None);
    }
}
