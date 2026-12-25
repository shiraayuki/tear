//! Zugriff auf Riot-Daten.
//!
//! Alles läuft über [`DataSource`]. Heute steckt dahinter [`direct::RiotDirect`], das mit dem
//! Entwickler-Schlüssel direkt bei Riot fragt. Später kann ein eigener Server dieselbe
//! Schnittstelle erfüllen, ohne dass sich der Rest der App ändert.

pub mod direct;
pub mod limit;

use async_trait::async_trait;
use serde_json::Value;
pub use limit::Prio;

#[derive(Debug)]
pub enum RiotError {
    NotFound,
    /// Kein Schlüssel und kein Server: die App hat keine Datenquelle.
    NoSource,
    /// Schlüssel abgelaufen oder ungültig.
    Forbidden,
    Http(u16),
    Net,
}

impl RiotError {
    pub fn code(&self) -> String {
        match self {
            RiotError::NotFound => "not_found".into(),
            RiotError::NoSource => "no_source".into(),
            RiotError::Forbidden => "forbidden".into(),
            RiotError::Http(s) => format!("http_{s}"),
            RiotError::Net => "network".into(),
        }
    }
}

pub type Result<T> = std::result::Result<T, RiotError>;

pub struct Platform {
    /// Routing-Wert des Servers, etwa `euw1`.
    pub code: &'static str,
    /// Anzeige, etwa `EUW`.
    pub label: &'static str,
    /// Routing für MATCH-V5.
    pub region: &'static str,
}

pub const PLATFORMS: &[Platform] = &[
    Platform { code: "euw1", label: "EUW", region: "europe" },
    Platform { code: "eun1", label: "EUNE", region: "europe" },
    Platform { code: "na1", label: "NA", region: "americas" },
    Platform { code: "kr", label: "KR", region: "asia" },
    Platform { code: "br1", label: "BR", region: "americas" },
    Platform { code: "la1", label: "LAN", region: "americas" },
    Platform { code: "la2", label: "LAS", region: "americas" },
    Platform { code: "oc1", label: "OCE", region: "sea" },
    Platform { code: "tr1", label: "TR", region: "europe" },
    Platform { code: "ru", label: "RU", region: "europe" },
    Platform { code: "jp1", label: "JP", region: "asia" },
    Platform { code: "me1", label: "ME", region: "europe" },
    Platform { code: "sg2", label: "SEA", region: "sea" },
    Platform { code: "tw2", label: "TW", region: "sea" },
    Platform { code: "vn2", label: "VN", region: "sea" },
];

pub fn platform(code: &str) -> Option<&'static Platform> {
    PLATFORMS.iter().find(|p| p.code == code)
}

/// ACCOUNT-V1 kennt nur americas, asia und europe.
pub fn account_region(p: &Platform) -> &'static str {
    match p.region {
        "sea" => "asia",
        r => r,
    }
}

#[async_trait]
pub trait DataSource: Send + Sync {
    async fn account_by_riot_id(&self, p: &Platform, name: &str, tag: &str) -> Result<Value>;
    async fn account_by_puuid(&self, p: &Platform, puuid: &str) -> Result<Value>;
    async fn summoner(&self, p: &Platform, puuid: &str) -> Result<Value>;
    async fn league(&self, p: &Platform, puuid: &str, prio: Prio) -> Result<Value>;
    async fn mastery(&self, p: &Platform, puuid: &str) -> Result<Value>;
    async fn match_ids(&self, p: &Platform, puuid: &str, start: u32, count: u32) -> Result<Value>;
    async fn match_detail(&self, p: &Platform, id: &str) -> Result<Value>;
    async fn timeline(&self, p: &Platform, id: &str) -> Result<Value>;
    /// Laufendes Spiel eines Spielers (Spectator-V5)
    async fn active_game(&self, p: &Platform, puuid: &str) -> Result<Value>;
    async fn mastery_champ(&self, p: &Platform, puuid: &str, champ: i64) -> Result<Value>;
}
