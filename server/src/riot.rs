//! Riot-Anfragen mit festem Takt. Bei 429 wird Riots Wartezeit eingehalten.

use crate::Conf;
use serde_json::Value;
use std::time::Duration;
use std::sync::atomic::{AtomicU64, Ordering::Relaxed};
use tokio::sync::Mutex;
use tokio::time::{sleep, Instant};

pub struct Riot {
    http: reqwest::Client,
    key: String,
    gap: Duration,
    next: Mutex<Instant>,
    /// Zähler für die Statuszeile: erfolgreich, 429, andere Fehler, Wartezeit in ms
    pub stat: [AtomicU64; 4],
}

pub enum E {
    NotFound,
    Other(String),
}

impl Riot {
    pub fn new(c: &Conf) -> Self {
        Self {
            http: reqwest::Client::builder().timeout(Duration::from_secs(20)).build().unwrap(),
            key: c.key.clone(),
            gap: Duration::from_secs_f64(1.0 / c.rate.max(0.05)),
            next: Mutex::new(Instant::now()),
            stat: Default::default(),
        }
    }

    async fn slot(&self) {
        let mut n = self.next.lock().await;
        let now = Instant::now();
        if *n > now {
            sleep(*n - now).await;
        }
        *n = Instant::now().max(*n) + self.gap;
    }

    pub async fn get(&self, host: &str, path: &str) -> Result<Value, E> {
        let url = format!("https://{host}.api.riotgames.com{path}");
        for tries in 1..=6u32 {
            self.slot().await;
            let t0 = Instant::now();
            let res = self.http.get(&url).header("X-Riot-Token", &self.key).send().await;
            self.stat[3].fetch_add(t0.elapsed().as_millis() as u64, Relaxed);
            let r = match res {
                Ok(r) => r,
                Err(_) => {
                    self.stat[2].fetch_add(1, Relaxed);
                    sleep(Duration::from_secs(2 * tries as u64)).await;
                    continue;
                }
            };
            match r.status().as_u16() {
                200 => {
                    self.stat[0].fetch_add(1, Relaxed);
                    return r.json().await.map_err(|e| E::Other(e.to_string()));
                }
                404 => {
                    self.stat[0].fetch_add(1, Relaxed);
                    return Err(E::NotFound);
                }
                401 | 403 => {
                    eprintln!("Schlüssel ungültig oder abgelaufen, warte 10 Minuten");
                    sleep(Duration::from_secs(600)).await;
                }
                429 => {
                    self.stat[1].fetch_add(1, Relaxed);
                    let s = r.headers().get("retry-after").and_then(|v| v.to_str().ok()).and_then(|v| v.parse().ok()).unwrap_or(10u64);
                    let mut n = self.next.lock().await;
                    *n = Instant::now() + Duration::from_secs(s);
                }
                s @ 500..=599 => {
                    eprintln!("Riot {s}");
                    sleep(Duration::from_secs(3 * tries as u64)).await;
                }
                s => return Err(E::Other(format!("http {s}"))),
            }
        }
        Err(E::Other("tries".into()))
    }
}
