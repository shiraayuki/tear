//! Tear-Server: sammelt Ranglistenspiele und liefert Champion-Werte (Winrate, Counter, Build).
//!
//! Läuft auf einem kleinen Rechner (etwa einem Raspberry Pi). Der Riot-Schlüssel liegt nur hier,
//! in der Umgebung oder in einer `.env` neben dem Programm, nie in der App.

#![allow(non_snake_case)]

mod api;
mod collect;
mod db;
mod lp;
mod riot;

use std::sync::Arc;

pub struct Conf {
    pub key: String,
    pub platform: String,
    pub region: String,
    pub db: String,
    pub port: u16,
    /// Anfragen pro Sekunde. Unter dem Limit des Schlüssels, damit die App daneben Platz hat.
    pub rate: f64,
    /// Ab welchem Rang gesammelt wird.
    pub tiers: Vec<String>,
}

/// Liest `KEY=wert` aus der Umgebung, sonst aus `.env` im Arbeitsordner.
fn var(k: &str) -> Option<String> {
    if let Ok(v) = std::env::var(k) {
        if !v.trim().is_empty() {
            return Some(v.trim().to_string());
        }
    }
    let text = std::fs::read_to_string(".env").ok()?;
    text.lines().find_map(|l| l.trim().strip_prefix(&format!("{k}=")).map(|v| v.trim().trim_matches('"').to_string())).filter(|v| !v.is_empty())
}

#[tokio::main]
async fn main() {
    let Some(key) = var("RIOT_API_KEY") else {
        eprintln!("RIOT_API_KEY fehlt (Umgebung oder .env)");
        std::process::exit(1);
    };
    let conf = Arc::new(Conf {
        key,
        platform: var("TEAR_PLATFORM").unwrap_or("euw1".into()),
        region: var("TEAR_REGION").unwrap_or("europe".into()),
        db: var("TEAR_DB").unwrap_or("tear-server.db".into()),
        port: var("TEAR_PORT").and_then(|p| p.parse().ok()).unwrap_or(8484),
        rate: var("TEAR_RATE").and_then(|p| p.parse().ok()).unwrap_or(0.6),
        tiers: var("TEAR_TIERS").unwrap_or("EMERALD,DIAMOND,MASTER,GRANDMASTER,CHALLENGER".into()).split(',').map(|s| s.trim().to_uppercase()).collect(),
    });
    let db = Arc::new(db::Db::open(&conf.db).expect("Datenbank"));
    let riot = Arc::new(riot::Riot::new(&conf));
    let state = Arc::new(api::State::new(db.clone()));
    tokio::spawn(lp::run(db.clone(), riot.clone()));
    tokio::spawn(collect::run(conf.clone(), db.clone(), riot, state.clone()));
    let addr = format!("0.0.0.0:{}", conf.port);
    println!("Tear-Server auf {addr}, {} ab {}", conf.platform, conf.tiers[0]);
    let l = tokio::net::TcpListener::bind(&addr).await.expect("Port belegt");
    axum::serve(l, api::router(state)).await.unwrap();
}
