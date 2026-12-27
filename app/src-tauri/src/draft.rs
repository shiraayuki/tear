//! Auto pick und Auto ban: entscheidet aus der Champion-select-Sitzung, was als Nächstes zu tun ist.
//! Reine Logik ohne Netz, damit sie sich testen lässt. Die Anfragen stellt `Lcu::cs_auto`.

use serde_json::Value;
use std::collections::HashMap;

/// So lange steht der Champion als Hover da, bevor Tear bestätigt.
const HOVER_MS: i64 = 1500;
/// „Last second“: bei so viel Restzeit bestätigen (Abfrage alle 500 ms).
const LAST_MS: i64 = 2000;
/// Nach einer Ablehnung kurz warten, nach zwei Ablehnungen den Champion nicht mehr versuchen.
const RETRY_MS: i64 = 400;
const MAX_FAILS: u8 = 2;

#[derive(Default)]
pub struct Auto {
    action: Option<(i64, i64)>,
    hover: i64,
    at: i64,
    next: i64,
    fails: HashMap<i64, u8>,
    /// Zuletzt gemeldete Restzeit und seit wann sie so gemeldet wird. Läuft auch dann weiter,
    /// wenn der Client denselben Wert mehrmals liefert.
    timer: (String, i64, i64),
}

#[derive(Debug, PartialEq)]
pub struct Step {
    pub action: i64,
    pub champ: i64,
    pub ban: bool,
    pub lock: bool,
}

fn actions(s: &Value) -> impl Iterator<Item = &Value> {
    s["actions"].as_array().into_iter().flatten().flat_map(|x| x.as_array().into_iter().flatten())
}

/// Deine Aktion, wenn sie wirklich dran ist. Der Client führt den Bann schon in der Vorbereitung
/// (`PLANNING`) als laufend, lehnt ihn dort aber ab. Darum zählt erst die Phase `BAN_PICK`.
pub fn my_turn(s: &Value) -> Option<&Value> {
    if s["timer"]["phase"] != "BAN_PICK" {
        return None;
    }
    let me = s["localPlayerCellId"].as_i64()?;
    actions(s).find(|a| {
        a["actorCellId"].as_i64() == Some(me) && a["isInProgress"] == true && a["completed"] != true && (a["type"] == "ban" || a["type"] == "pick")
    })
}

/// Zugeteilte Rolle, wenn es nicht deine erste Wahl ist (zweite Rolle oder Autofill), sonst None.
/// Ohne feste Rollen (ARAM, eigene Spiele) oder mit Fill als erster Wahl gibt es keine falsche Rolle.
pub fn off_role<'a>(s: &'a Value, main: &str) -> Option<&'a str> {
    let me = s["localPlayerCellId"].as_i64()?;
    let pos = s["myTeam"].as_array()?.iter().find(|p| p["cellId"].as_i64() == Some(me))?["assignedPosition"].as_str()?;
    let any = matches!(main.to_ascii_uppercase().as_str(), "" | "FILL" | "UNSELECTED");
    (!any && !pos.is_empty() && !pos.eq_ignore_ascii_case(main)).then_some(pos)
}

/// Deine nächste offene Aktion fürs Handy: läuft sie gerade, sonst der spätere Pick (nur zum Vorzeigen).
fn next_action(s: &Value) -> Option<(&Value, bool)> {
    if let Some(a) = my_turn(s) {
        return Some((a, true));
    }
    let me = s["localPlayerCellId"].as_i64()?;
    actions(s).find(|a| a["actorCellId"].as_i64() == Some(me) && a["type"] == "pick" && a["completed"] != true).map(|a| (a, false))
}

/// Was das Handy zeigt: kind = worum es geht, turn = nur gesetzt, wenn du bestätigen darfst.
pub fn phone_view(s: &Value) -> Value {
    match next_action(s) {
        Some((a, now)) => serde_json::json!({"kind": a["type"], "turn": if now { a["type"].clone() } else { Value::Null }, "champ": a["championId"]}),
        None => serde_json::json!({}),
    }
}

/// Aktion für eine Wahl vom Handy. Passt `kind` nicht mehr (aus Bann wurde Pick), passiert nichts,
/// sonst würde ein verspäteter Tipp den gebannten Champion wählen.
pub fn phone_action(s: &Value, kind: &str, lock: bool) -> Option<i64> {
    let (a, now) = next_action(s)?;
    (a["type"] == kind && (now || !lock)).then(|| a["id"].as_i64())?
}

impl Auto {
    fn left(&mut self, s: &Value, now: i64) -> i64 {
        let t = &s["timer"];
        let Some(raw) = t["adjustedTimeLeftInPhase"].as_f64().filter(|_| t["isInfinite"] != true) else { return i64::MAX };
        let (ph, raw) = (t["phase"].as_str().unwrap_or_default(), raw as i64);
        if self.timer.0 != ph || self.timer.1 != raw {
            self.timer = (ph.to_string(), raw, now);
        }
        raw - (now - self.timer.2)
    }

    /// Nächster Schritt. `pickable` leer heißt: unbekannt, dann entscheidet der Client.
    pub fn step(&mut self, s: &Value, picks: &[i64], bans: &[i64], last: bool, pickable: &[i64], now: i64) -> Option<Step> {
        let left = self.left(s, now);
        let a = my_turn(s)?;
        let id = a["id"].as_i64()?;
        let ban = a["type"] == "ban";
        let list = if ban { bans } else { picks };
        if list.is_empty() {
            return None;
        }
        let key = (s["gameId"].as_i64().unwrap_or(0), id);
        if self.action != Some(key) {
            self.action = Some(key);
            (self.hover, self.at, self.next) = (0, 0, 0);
            self.fails.clear();
        }
        if now < self.next {
            return None;
        }
        let me = s["localPlayerCellId"].as_i64();
        let done: Vec<i64> = actions(s).filter(|x| x["completed"] == true).filter_map(|x| x["championId"].as_i64()).collect();
        let mates: Vec<i64> = s["myTeam"].as_array().into_iter().flatten().filter(|p| p["cellId"].as_i64() != me)
            .flat_map(|p| [p["championId"].as_i64().unwrap_or(0), p["championPickIntent"].as_i64().unwrap_or(0)]).collect();
        let free = |c: i64| c > 0 && !done.contains(&c) && (ban || pickable.is_empty() || pickable.contains(&c)) && self.fails.get(&c).copied().unwrap_or(0) < MAX_FAILS;
        let end = left <= LAST_MS;
        let step = |champ, lock| Some(Step { action: id, champ, ban, lock });

        // Der Spieler hat selbst etwas anderes gewählt: nicht überschreiben, höchstens am Ende bestätigen
        let cur = a["championId"].as_i64().unwrap_or(0);
        if cur > 0 && cur != self.hover && !list.contains(&cur) {
            return if last && end && free(cur) { step(cur, true) } else { None };
        }
        // Einen Champion aus der eigenen Liste, den der Spieler anklickt, übernimmt Tear
        if cur > 0 && cur != self.hover && free(cur) {
            (self.hover, self.at) = (cur, now);
        }
        let ok = |c: i64| free(c) && !(ban && mates.contains(&c));
        let c = if ok(self.hover) { self.hover } else { list.iter().copied().find(|&c| ok(c))? };
        if end || (c == self.hover && !last && now - self.at >= HOVER_MS) {
            return step(c, true);
        }
        if c != self.hover { step(c, false) } else { None }
    }

    /// Antwort des Clients auf einen Schritt merken.
    pub fn result(&mut self, st: &Step, ok: bool, now: i64) {
        if ok {
            if !st.lock {
                (self.hover, self.at) = (st.champ, now);
            }
        } else {
            *self.fails.entry(st.champ).or_default() += 1;
            self.next = now + RETRY_MS;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn cs(phase: &str, kind: &str, champ: i64, left: i64) -> Value {
        json!({
            "gameId": 1, "localPlayerCellId": 2,
            "timer": {"phase": phase, "adjustedTimeLeftInPhase": left},
            "myTeam": [{"cellId": 1, "championId": 0, "championPickIntent": 50}, {"cellId": 2}],
            "actions": [
                [{"id": 1, "actorCellId": 7, "type": "ban", "completed": true, "championId": 10}],
                [{"id": 5, "actorCellId": 2, "type": kind, "isInProgress": true, "completed": false, "championId": champ}],
            ],
        })
    }
    fn st(champ: i64, ban: bool, lock: bool) -> Option<Step> {
        Some(Step { action: 5, champ, ban, lock })
    }

    #[test]
    fn no_ban_while_planning() {
        let mut a = Auto::default();
        for t in 0..20 {
            assert_eq!(a.step(&cs("PLANNING", "ban", 0, 20_000), &[], &[11], false, &[], t * 1000), None);
        }
        assert_eq!(a.step(&cs("BAN_PICK", "ban", 0, 27_000), &[], &[11], false, &[], 20_000), st(11, true, false));
    }

    #[test]
    fn hover_then_lock() {
        let mut a = Auto::default();
        let s = a.step(&cs("BAN_PICK", "pick", 0, 27_000), &[10, 20, 30], &[], false, &[20, 30], 0);
        assert_eq!(s, st(20, false, false)); // 10 ist gebannt
        a.result(&s.unwrap(), true, 0);
        assert_eq!(a.step(&cs("BAN_PICK", "pick", 0, 26_500), &[10, 20, 30], &[], false, &[20, 30], 500), None);
        assert_eq!(a.step(&cs("BAN_PICK", "pick", 20, 25_400), &[10, 20, 30], &[], false, &[20, 30], 1600), st(20, false, true));
    }

    #[test]
    fn rejected_stops() {
        let mut a = Auto::default();
        let mut n = 0;
        for t in 0..60 {
            if let Some(s) = a.step(&cs("BAN_PICK", "ban", 0, 60_000), &[], &[11, 12], false, &[], t * 500) {
                n += 1;
                a.result(&s, false, t * 500);
            }
        }
        assert_eq!(n, 4); // zwei Champions, je zwei Versuche
    }

    #[test]
    fn last_second() {
        let mut a = Auto::default();
        let s = a.step(&cs("BAN_PICK", "ban", 0, 27_000), &[], &[11], true, &[], 0);
        assert_eq!(s, st(11, true, false));
        a.result(&s.unwrap(), true, 0);
        assert_eq!(a.step(&cs("BAN_PICK", "ban", 11, 20_000), &[], &[11], true, &[], 7000), None);
        assert_eq!(a.step(&cs("BAN_PICK", "ban", 11, 1900), &[], &[11], true, &[], 25_100), st(11, true, true));
        // Meldet der Client immer dieselbe Restzeit, zählt Tear selbst weiter
        let mut b = Auto { hover: 11, action: Some((1, 5)), ..Default::default() };
        assert_eq!(b.step(&cs("BAN_PICK", "ban", 11, 27_000), &[], &[11], true, &[], 0), None);
        assert_eq!(b.step(&cs("BAN_PICK", "ban", 11, 27_000), &[], &[11], true, &[], 25_500), st(11, true, true));
    }

    #[test]
    fn own_choice_stays() {
        let mut a = Auto::default();
        assert_eq!(a.step(&cs("BAN_PICK", "pick", 99, 1000), &[20], &[], false, &[], 0), None);
        assert_eq!(a.step(&cs("BAN_PICK", "pick", 99, 9000), &[20], &[], true, &[], 0), None);
        assert_eq!(a.step(&cs("BAN_PICK", "pick", 99, 1000), &[20], &[], true, &[], 8000), st(99, false, true));
    }

    #[test]
    fn phone() {
        let s = |phase: &str, ban_done: bool| json!({"localPlayerCellId": 2, "timer": {"phase": phase}, "actions": [
            [{"id": 1, "actorCellId": 2, "type": "ban", "isInProgress": !ban_done, "completed": ban_done, "championId": 10}],
            [{"id": 2, "actorCellId": 2, "type": "pick", "isInProgress": ban_done, "completed": false, "championId": 0}]]});
        // Vorbereitung: Pick nur vorzeigen
        assert_eq!(phone_action(&s("PLANNING", false), "pick", false), Some(2));
        assert_eq!(phone_action(&s("PLANNING", false), "pick", true), None);
        assert_eq!(phone_action(&s("BAN_PICK", false), "ban", true), Some(1));
        // Verspäteter Bann darf nicht als Pick durchgehen
        assert_eq!(phone_action(&s("BAN_PICK", true), "ban", true), None);
        assert_eq!(phone_action(&s("BAN_PICK", true), "pick", true), Some(2));
        assert_eq!(phone_view(&s("PLANNING", false))["turn"], Value::Null);
    }

    #[test]
    fn only_main_role() {
        let s = |pos: &str| json!({"localPlayerCellId": 2, "myTeam": [{"cellId": 1, "assignedPosition": "top"}, {"cellId": 2, "assignedPosition": pos}]});
        assert_eq!(off_role(&s("middle"), "MIDDLE"), None);
        assert_eq!(off_role(&s("jungle"), "MIDDLE"), Some("jungle"));
        assert_eq!(off_role(&s("utility"), "MIDDLE"), Some("utility"));
        assert_eq!(off_role(&s("utility"), "FILL"), None);
        assert_eq!(off_role(&s(""), "MIDDLE"), None); // ARAM
        assert_eq!(off_role(&s("top"), "UNSELECTED"), None);
    }

    #[test]
    fn no_ban_of_mates_champion() {
        let mut a = Auto::default();
        assert_eq!(a.step(&cs("BAN_PICK", "ban", 0, 27_000), &[], &[50, 12], false, &[], 0), st(12, true, false));
    }
}
