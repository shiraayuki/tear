//! SQLite: Spieler zum Abfragen, gesammelte Spiele und je Spieler eine Zeile mit Champion,
//! Rolle, Sieg, Gegner auf derselben Rolle, Runen, Items und Zaubern.

use rusqlite::{params, Connection, OptionalExtension};
use std::sync::Mutex;

pub struct Db(Mutex<Connection>);

pub struct Pick {
    pub champ: i64,
    pub pos: String,
    pub win: bool,
    pub opp: i64,
    pub runes: String,
    pub items: String,
    pub spells: String,
}

/// (Gegner oder Wert, Spiele, Siege)
pub type Row = (i64, i64, i64);

impl Db {
    pub fn open(path: &str) -> rusqlite::Result<Self> {
        let c = Connection::open(path)?;
        c.execute_batch(
            "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
             CREATE TABLE IF NOT EXISTS players(puuid TEXT PRIMARY KEY, tier TEXT, checked INTEGER NOT NULL DEFAULT 0);
             CREATE TABLE IF NOT EXISTS pending(id TEXT PRIMARY KEY);
             CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY, patch TEXT NOT NULL, at INTEGER NOT NULL);
             CREATE TABLE IF NOT EXISTS picks(match TEXT NOT NULL, patch TEXT NOT NULL, champ INTEGER NOT NULL, pos TEXT NOT NULL,
               win INTEGER NOT NULL, opp INTEGER NOT NULL, runes TEXT NOT NULL, items TEXT NOT NULL, spells TEXT NOT NULL);
             CREATE TABLE IF NOT EXISTS bans(match TEXT NOT NULL, patch TEXT NOT NULL, champ INTEGER NOT NULL);
             CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT NOT NULL);
             CREATE INDEX IF NOT EXISTS picks_cp ON picks(champ, patch, pos);
             CREATE INDEX IF NOT EXISTS bans_cp ON bans(champ, patch);
             CREATE INDEX IF NOT EXISTS matches_p ON matches(patch);
             CREATE INDEX IF NOT EXISTS players_c ON players(checked);",
        )?;
        Ok(Self(Mutex::new(c)))
    }

    fn c(&self) -> std::sync::MutexGuard<'_, Connection> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn kv(&self, k: &str) -> Option<String> {
        self.c().query_row("SELECT v FROM kv WHERE k=?", [k], |r| r.get(0)).optional().ok().flatten()
    }
    pub fn set_kv(&self, k: &str, v: &str) {
        let _ = self.c().execute("INSERT OR REPLACE INTO kv(k,v) VALUES(?,?)", [k, v]);
    }

    pub fn add_players(&self, L: &[(String, String)]) {
        let mut c = self.c();
        let t = c.transaction().unwrap();
        for (p, tier) in L {
            let _ = t.execute("INSERT INTO players(puuid,tier) VALUES(?,?) ON CONFLICT(puuid) DO UPDATE SET tier=excluded.tier", [p, tier]);
        }
        let _ = t.commit();
    }

    /// Mitspieler aus gesammelten Spielen: aktiv und auf ähnlichem Rang.
    pub fn add_seen(&self, L: &[String]) {
        let mut c = self.c();
        let t = c.transaction().unwrap();
        for p in L {
            let _ = t.execute("INSERT OR IGNORE INTO players(puuid,tier) VALUES(?,'')", [p]);
        }
        let _ = t.commit();
    }

    /// Der am längsten nicht abgefragte Spieler.
    pub fn next_player(&self) -> Option<(String, i64)> {
        self.c().query_row("SELECT puuid, checked FROM players ORDER BY checked, tier<>'' LIMIT 1", [], |r| Ok((r.get(0)?, r.get(1)?))).optional().ok().flatten()
    }
    pub fn checked(&self, puuid: &str, at: i64) {
        let _ = self.c().execute("UPDATE players SET checked=? WHERE puuid=?", params![at, puuid]);
    }

    /// Merkt neue Spiel-IDs vor, bekannte werden übersprungen.
    pub fn queue(&self, ids: &[String]) -> usize {
        let mut c = self.c();
        let t = c.transaction().unwrap();
        let mut n = 0;
        for id in ids {
            let known: bool = t.query_row("SELECT 1 FROM matches WHERE id=?", [id], |_| Ok(true)).optional().ok().flatten().unwrap_or(false);
            if !known {
                n += t.execute("INSERT OR IGNORE INTO pending(id) VALUES(?)", [id]).unwrap_or(0);
            }
        }
        let _ = t.commit();
        n
    }
    pub fn pending(&self) -> i64 {
        self.c().query_row("SELECT count(*) FROM pending", [], |r| r.get(0)).unwrap_or(0)
    }
    pub fn next_pending(&self) -> Option<String> {
        self.c().query_row("SELECT id FROM pending LIMIT 1", [], |r| r.get(0)).optional().ok().flatten()
    }
    pub fn drop_pending(&self, id: &str) {
        let _ = self.c().execute("DELETE FROM pending WHERE id=?", [id]);
    }

    pub fn save_match(&self, id: &str, patch: &str, at: i64, picks: &[Pick], bans: &[i64]) {
        let mut c = self.c();
        let t = c.transaction().unwrap();
        let _ = t.execute("DELETE FROM pending WHERE id=?", [id]);
        if t.execute("INSERT OR IGNORE INTO matches(id,patch,at) VALUES(?,?,?)", params![id, patch, at]).unwrap_or(0) == 1 {
            for p in picks {
                let _ = t.execute(
                    "INSERT INTO picks(match,patch,champ,pos,win,opp,runes,items,spells) VALUES(?,?,?,?,?,?,?,?,?)",
                    params![id, patch, p.champ, p.pos, p.win, p.opp, p.runes, p.items, p.spells],
                );
            }
            for b in bans {
                let _ = t.execute("INSERT INTO bans(match,patch,champ) VALUES(?,?,?)", params![id, patch, b]);
            }
        }
        let _ = t.commit();
    }

    /// Spiele je Patch, neuester zuerst.
    pub fn patches(&self) -> Vec<(String, i64)> {
        let c = self.c();
        let mut s = c.prepare("SELECT patch, count(*) FROM matches GROUP BY patch").unwrap();
        let mut L: Vec<(String, i64)> = s.query_map([], |r| Ok((r.get(0)?, r.get(1)?))).unwrap().flatten().collect();
        let key = |p: &str| p.split('.').map(|x| x.parse::<i64>().unwrap_or(0)).fold(0, |a, x| a * 1000 + x);
        L.sort_by_key(|(p, _)| -key(p));
        L
    }

    /// Löscht alles außer den neuesten `keep` Patches.
    pub fn prune(&self, keep: usize) {
        let old: Vec<String> = self.patches().into_iter().skip(keep).map(|x| x.0).collect();
        let c = self.c();
        for p in old {
            for t in ["picks", "bans", "matches"] {
                let _ = c.execute(&format!("DELETE FROM {t} WHERE patch=?"), [&p]);
            }
        }
    }

    pub fn counts(&self) -> (i64, i64) {
        let c = self.c();
        (
            c.query_row("SELECT count(*) FROM players", [], |r| r.get(0)).unwrap_or(0),
            c.query_row("SELECT count(*) FROM matches", [], |r| r.get(0)).unwrap_or(0),
        )
    }

    fn rows(&self, sql: &str, args: &[&dyn rusqlite::ToSql]) -> Vec<Row> {
        let c = self.c();
        let mut s = c.prepare_cached(sql).unwrap();
        s.query_map(args, |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).unwrap().flatten().collect()
    }
    fn srows(&self, sql: &str, args: &[&dyn rusqlite::ToSql]) -> Vec<(String, i64, i64)> {
        let c = self.c();
        let mut s = c.prepare_cached(sql).unwrap();
        s.query_map(args, |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).unwrap().flatten().collect()
    }

    /// `IN (...)` für die Patches. Patch-Namen kommen nur aus der eigenen Datenbank.
    fn pin(p: &[String]) -> String {
        p.iter().map(|x| format!("'{}'", x.replace('\'', ""))).collect::<Vec<_>>().join(",")
    }

    pub fn total_matches(&self, p: &[String]) -> i64 {
        self.c().query_row(&format!("SELECT count(*) FROM matches WHERE patch IN ({})", Self::pin(p)), [], |r| r.get(0)).unwrap_or(0)
    }
    /// Rollen eines Champions: (Rolle, Spiele, Siege)
    pub fn roles(&self, champ: i64, p: &[String]) -> Vec<(String, i64, i64)> {
        self.srows(&format!("SELECT pos, count(*), sum(win) FROM picks WHERE champ=? AND patch IN ({}) AND pos<>'' GROUP BY pos ORDER BY 2 DESC", Self::pin(p)), &[&champ])
    }
    pub fn bans(&self, champ: i64, p: &[String]) -> i64 {
        self.c().query_row(&format!("SELECT count(DISTINCT match) FROM bans WHERE champ=? AND patch IN ({})", Self::pin(p)), [champ], |r| r.get(0)).unwrap_or(0)
    }
    /// Gegner auf derselben Rolle: (Gegner, Spiele, Siege des Champions)
    pub fn vs(&self, champ: i64, pos: &str, p: &[String]) -> Vec<Row> {
        self.rows(&format!("SELECT opp, count(*), sum(win) FROM picks WHERE champ=? AND pos=? AND opp>0 AND patch IN ({}) GROUP BY opp", Self::pin(p)), &[&champ, &pos])
    }
    pub fn field(&self, champ: i64, pos: &str, f: &str, p: &[String]) -> Vec<(String, i64, i64)> {
        self.srows(&format!("SELECT {f}, count(*), sum(win) FROM picks WHERE champ=? AND pos=? AND patch IN ({}) GROUP BY {f} ORDER BY 2 DESC LIMIT 400", Self::pin(p)), &[&champ, &pos])
    }
}
