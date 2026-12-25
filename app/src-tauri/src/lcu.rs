//! League-Client auf diesem PC: nur lesen, wer eingeloggt ist.
//!
//! Der Client schreibt beim Start eine `lockfile` in seinen Ordner mit Port und Passwort für
//! seine lokale Schnittstelle. Tear liest sie, fragt den eingeloggten Account ab und sonst nichts.
//! Kein Spielspeicher, keine Riot-Passwörter.

use serde_json::{json, Value};
use std::path::PathBuf;
use std::time::Duration;

/// Ordner des League-Clients: aus Riots Installationsdaten, sonst der übliche Pfad.
fn install_dir() -> PathBuf {
    let meta = r"C:\ProgramData\Riot Games\Metadata\league_of_legends.live\league_of_legends.live.product_settings.yaml";
    std::fs::read_to_string(meta)
        .ok()
        .and_then(|s| {
            s.lines()
                .find_map(|l| l.trim().strip_prefix("product_install_full_path:").map(|v| v.trim().trim_matches('"').to_string()))
        })
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(r"C:\Riot Games\League of Legends"))
}

/// Port und Passwort aus der lockfile, wenn der Client läuft.
fn lockfile() -> Option<(u16, String)> {
    let s = std::fs::read_to_string(install_dir().join("lockfile")).ok()?;
    // Name:PID:Port:Passwort:Protokoll
    let p: Vec<&str> = s.trim().split(':').collect();
    if p.len() < 5 {
        return None;
    }
    Some((p[2].parse().ok()?, p[3].to_string()))
}

/// Läuft der League-Client? Die Lockfile bleibt nach dem Schließen manchmal liegen,
/// darum zusätzlich prüfen, ob der Port antwortet.
pub fn running() -> bool {
    lockfile().is_some_and(|(port, _)| port_open(port))
}

pub fn port_open(port: u16) -> bool {
    std::net::TcpStream::connect_timeout(&std::net::SocketAddr::from(([127, 0, 0, 1], port)), std::time::Duration::from_millis(150)).is_ok()
}

/// Region des Clients auf den Routing-Wert der Riot-API.
pub fn platform_of(region: &str) -> Option<&'static str> {
    let r = region.to_ascii_uppercase();
    let code = match r.as_str() {
        "EUW" => "euw1",
        "EUNE" => "eun1",
        "NA" => "na1",
        "KR" => "kr",
        "BR" => "br1",
        "LA1" | "LAN" => "la1",
        "LA2" | "LAS" => "la2",
        "OC1" | "OCE" => "oc1",
        "TR" => "tr1",
        "RU" => "ru",
        "JP" => "jp1",
        "ME1" | "ME" => "me1",
        "SG2" | "SG" | "PH2" | "TH2" | "SEA" => "sg2",
        "TW2" | "TW" => "tw2",
        "VN2" | "VN" => "vn2",
        // Der Riot Client meldet auch schon den Routing-Wert, etwa „EUW1“
        _ => return crate::riot::platform(&r.to_ascii_lowercase()).map(|p| p.code),
    };
    Some(code)
}

pub struct Lcu {
    http: reqwest::Client,
}

impl Lcu {
    pub fn new() -> Option<Self> {
        // Der Client nutzt ein eigenes Zertifikat. Dieser Zugang spricht nur mit 127.0.0.1.
        let http = reqwest::Client::builder()
            .danger_accept_invalid_certs(true)
            .timeout(Duration::from_millis(1500))
            .no_proxy()
            .build()
            .ok()?;
        Some(Self { http })
    }

    /// Anfrage an den League-Client. Some(Null) bei Erfolg ohne Inhalt.
    pub async fn req(&self, m: reqwest::Method, path: &str, body: Option<&Value>) -> Option<Value> {
        let (port, pass) = lockfile()?;
        let mut q = self.http.request(m, format!("https://127.0.0.1:{port}{path}")).basic_auth("riot", Some(pass));
        if let Some(b) = body {
            q = q.json(b);
        }
        let r = q.send().await.ok()?;
        if !r.status().is_success() {
            return None;
        }
        Some(r.json().await.unwrap_or(Value::Null))
    }

    pub async fn call(&self, path: &str) -> Option<Value> {
        self.req(reqwest::Method::GET, path, None).await
    }

    async fn get(&self, port: u16, pass: &str, path: &str) -> Option<Value> {
        let r = self
            .http
            .get(format!("https://127.0.0.1:{port}{path}"))
            .basic_auth("riot", Some(pass))
            .send()
            .await
            .ok()?;
        if !r.status().is_success() {
            return None;
        }
        r.json().await.ok()
    }

    /// Eingeloggter Account als {puuid, platform, name, tag}, wenn der Client läuft.
    pub async fn me(&self) -> Option<Value> {
        let (port, pass) = lockfile()?;
        let (s, loc) = tokio::join!(
            self.get(port, &pass, "/lol-summoner/v1/current-summoner"),
            self.get(port, &pass, "/riotclient/region-locale")
        );
        let s = s?;
        let puuid = s["puuid"].as_str().filter(|p| !p.is_empty())?;
        let platform = loc.as_ref().and_then(|l| l["region"].as_str()).and_then(platform_of)?;
        Some(json!({
            "puuid": puuid,
            "platform": platform,
            "name": s["gameName"].as_str().unwrap_or_default(),
            "tag": s["tagLine"].as_str().unwrap_or_default(),
        }))
    }
}

#[cfg(test)]
mod tests {
    use super::platform_of;

    #[test]
    fn regions() {
        assert_eq!(platform_of("EUW"), Some("euw1"));
        assert_eq!(platform_of("la2"), Some("la2"));
        assert_eq!(platform_of("XX"), None);
        assert_eq!(platform_of("EUW1"), Some("euw1"));
    }
}
