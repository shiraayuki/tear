//! Warteschlange für Riots Anfrage-Limits.
//!
//! Riot zählt die Limits je Routing-Wert (euw1, europe, ...). Jeder Host bekommt deshalb
//! eigene Fenster. Start mit den Werten des persönlichen Schlüssels (20/1 s, 100/120 s),
//! danach gelten die Werte, die Riot in den Antwort-Headern meldet.

use std::collections::{HashMap, VecDeque};
use std::sync::Mutex;
use std::time::Duration;
use tokio::time::Instant;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Prio {
    /// Was der Spieler gerade ansieht.
    High,
    /// Nebensachen wie Ränge im Scoreboard. Lässt im langen Fenster Platz für High.
    Low,
}

struct Window {
    limit: u32,
    span: Duration,
    sent: VecDeque<Instant>,
}

struct Bucket {
    windows: Vec<Window>,
    paused_until: Option<Instant>,
}

impl Bucket {
    fn new(spec: &[(u32, u64)]) -> Self {
        Self {
            windows: spec
                .iter()
                .map(|&(limit, secs)| Window { limit, span: Duration::from_secs(secs), sent: VecDeque::new() })
                .collect(),
            paused_until: None,
        }
    }
}

/// Puffer gegen Laufzeitunterschiede: Riot zählt bei Ankunft, wir beim Absenden.
fn pad(span: Duration) -> Duration {
    span + if span <= Duration::from_secs(10) { Duration::from_millis(150) } else { Duration::from_secs(1) }
}

pub struct Limiter {
    default: Vec<(u32, u64)>,
    hosts: Mutex<HashMap<String, Bucket>>,
}

impl Limiter {
    pub fn personal_key() -> Self {
        Self { default: vec![(20, 1), (100, 120)], hosts: Mutex::new(HashMap::new()) }
    }

    /// Wartet, bis eine Anfrage an `host` erlaubt ist, und bucht sie.
    pub async fn acquire(&self, host: &str, prio: Prio) {
        loop {
            let wait = {
                let mut hosts = self.hosts.lock().unwrap();
                let b = hosts.entry(host.to_string()).or_insert_with(|| Bucket::new(&self.default));
                let now = Instant::now();
                match b.paused_until {
                    Some(t) if t > now => t - now,
                    _ => {
                        b.paused_until = None;
                        let mut wait = Duration::ZERO;
                        for w in &mut b.windows {
                            let span = pad(w.span);
                            while w.sent.front().is_some_and(|&t| now.duration_since(t) >= span) {
                                w.sent.pop_front();
                            }
                            // Niedrige Priorität lässt in langen Fenstern ein Fünftel frei.
                            let reserve = if prio == Prio::Low && w.span > Duration::from_secs(10) { w.limit / 5 } else { 0 };
                            let cap = w.limit.saturating_sub(reserve).max(1) as usize;
                            if w.sent.len() >= cap {
                                let oldest = w.sent[w.sent.len() - cap];
                                wait = wait.max(span.saturating_sub(now.duration_since(oldest)));
                            }
                        }
                        if wait.is_zero() {
                            for w in &mut b.windows {
                                w.sent.push_back(now);
                            }
                            return;
                        }
                        wait
                    }
                }
            };
            tokio::time::sleep(wait.max(Duration::from_millis(5))).await;
        }
    }

    /// Übernimmt Limits und Zählerstände aus Riots Antwort.
    pub fn observe(&self, host: &str, limits: Option<&str>, counts: Option<&str>) {
        let parse = |s: &str| -> Vec<(u32, u64)> {
            s.split(',')
                .filter_map(|p| {
                    let (a, b) = p.trim().split_once(':')?;
                    Some((a.parse().ok()?, b.parse().ok()?))
                })
                .collect()
        };
        let mut hosts = self.hosts.lock().unwrap();
        let Some(b) = hosts.get_mut(host) else { return };
        if let Some(spec) = limits.map(parse).filter(|s| !s.is_empty()) {
            let same = spec.len() == b.windows.len()
                && spec.iter().zip(&b.windows).all(|(&(l, s), w)| w.limit == l && w.span.as_secs() == s);
            if !same {
                let old: Vec<Instant> = b.windows.iter().max_by_key(|w| w.sent.len()).map(|w| w.sent.iter().copied().collect()).unwrap_or_default();
                *b = Bucket::new(&spec);
                for w in &mut b.windows {
                    w.sent = old.iter().copied().collect();
                }
            }
        }
        // Riot kennt auch Anfragen aus einem früheren Start: deren Zahl übernehmen.
        if let Some(cs) = counts.map(parse) {
            let now = Instant::now();
            for (count, secs) in cs {
                if let Some(w) = b.windows.iter_mut().find(|w| w.span.as_secs() == secs) {
                    while (w.sent.len() as u32) < count {
                        w.sent.push_front(now);
                    }
                }
            }
        }
    }

    /// Riot hat 429 gemeldet: Host bis zum Ablauf der Wartezeit sperren.
    pub fn pause(&self, host: &str, wait: Duration) {
        let mut hosts = self.hosts.lock().unwrap();
        let b = hosts.entry(host.to_string()).or_insert_with(|| Bucket::new(&self.default));
        let until = Instant::now() + wait;
        if b.paused_until.is_none_or(|t| t < until) {
            b.paused_until = Some(until);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn short_window_holds() {
        let l = Limiter { default: vec![(3, 1), (5, 120)], hosts: Mutex::new(HashMap::new()) };
        let t0 = tokio::time::Instant::now();
        for _ in 0..3 {
            l.acquire("x", Prio::High).await;
        }
        assert!(t0.elapsed() < Duration::from_millis(10));
        l.acquire("x", Prio::High).await;
        assert!(t0.elapsed() >= Duration::from_secs(1));
    }

    #[tokio::test]
    async fn low_keeps_reserve() {
        let l = Limiter { default: vec![(100, 1000), (10, 120)], hosts: Mutex::new(HashMap::new()) };
        for _ in 0..8 {
            l.acquire("x", Prio::High).await;
        }
        // 8 von 10 belegt, Low darf nur bis 8 (10 - 10/5): muss warten.
        let r = tokio::time::timeout(Duration::from_millis(50), l.acquire("x", Prio::Low)).await;
        assert!(r.is_err());
        // High darf noch.
        let r = tokio::time::timeout(Duration::from_millis(50), l.acquire("x", Prio::High)).await;
        assert!(r.is_ok());
    }

    #[test]
    fn counts_from_headers() {
        let l = Limiter::personal_key();
        l.pause("x", Duration::ZERO);
        l.observe("x", Some("20:1,100:120"), Some("1:1,57:120"));
        let h = l.hosts.lock().unwrap();
        assert_eq!(h["x"].windows[1].sent.len(), 57);
    }
}
