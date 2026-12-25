//! Riot Client auf diesem PC: wer eingeloggt ist, und Wechsel über die eigene
//! „Stay signed in“-Sitzung des Clients. Tear sieht nie ein Passwort.
//!
//! Die Sitzung steht in `RiotGamesPrivateSettings.yaml`. Beim Speichern eines Accounts kopiert
//! Tear diese Datei (verschlüsselt, siehe `secret`), beim Wechsel legt es sie zurück und startet
//! den Client neu.

use serde_json::{json, Value};
use std::path::PathBuf;
use std::process::Command;
use std::time::Duration;

fn local() -> PathBuf {
    std::env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_default().join("Riot Games").join("Riot Client")
}

pub fn session_file() -> PathBuf {
    local().join("Data").join("RiotGamesPrivateSettings.yaml")
}

fn lockfile() -> Option<(u16, String)> {
    let s = std::fs::read_to_string(local().join("Config").join("lockfile")).ok()?;
    let p: Vec<&str> = s.trim().split(':').collect();
    if p.len() < 5 {
        return None;
    }
    Some((p[2].parse().ok()?, p[3].to_string()))
}

pub fn running() -> bool {
    lockfile().is_some_and(|(port, _)| crate::lcu::port_open(port))
}

pub fn install_path() -> Option<String> {
    let e = exe();
    e.exists().then(|| e.parent().map(|p| p.display().to_string().replace('/', "\\")).unwrap_or_default())
}

/// Pfad zu RiotClientServices.exe aus Riots Installationsdaten.
fn exe() -> PathBuf {
    std::fs::read_to_string(r"C:\ProgramData\Riot Games\RiotClientInstalls.json")
        .ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|v| v["rc_default"].as_str().or(v["rc_live"].as_str()).map(PathBuf::from))
        .unwrap_or_else(|| PathBuf::from(r"C:\Riot Games\Riot Client\RiotClientServices.exe"))
}

pub struct RiotClient {
    http: reqwest::Client,
}

/// Programme von Riot, die beim Wechsel geschlossen werden.
const PROCS: [&str; 6] = ["LeagueClientUxRender.exe", "LeagueClientUx.exe", "LeagueClient.exe", "Riot Client.exe", "RiotClientUx.exe", "RiotClientServices.exe"];

fn hidden(cmd: &mut Command) -> &mut Command {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    cmd
}

impl RiotClient {
    pub fn new() -> Option<Self> {
        let http = reqwest::Client::builder().danger_accept_invalid_certs(true).timeout(Duration::from_millis(1500)).no_proxy().build().ok()?;
        Some(Self { http })
    }

    async fn req(&self, m: reqwest::Method, path: &str) -> Option<Value> {
        let (port, pass) = lockfile()?;
        let r = self.http.request(m, format!("https://127.0.0.1:{port}{path}")).basic_auth("riot", Some(pass)).send().await.ok()?;
        if !r.status().is_success() {
            return None;
        }
        Some(r.json().await.unwrap_or(Value::Null))
    }

    /// League über den laufenden, eingeloggten Riot Client starten.
    pub async fn launch_league(&self) -> bool {
        self.req(reqwest::Method::POST, "/product-launcher/v1/products/league_of_legends/patchlines/live").await.is_some()
    }

    /// Eingeloggter Account im Riot Client: {name, tag, platform, persist}. None, wenn niemand eingeloggt ist.
    pub async fn current(&self) -> Option<Value> {
        let (a, loc, ses) = tokio::join!(
            self.req(reqwest::Method::GET, "/player-account/aliases/v1/active"),
            self.req(reqwest::Method::GET, "/riotclient/region-locale"),
            self.req(reqwest::Method::GET, "/rso-auth/v1/session")
        );
        let a = a?;
        let name = a["game_name"].as_str().filter(|s| !s.is_empty())?;
        let platform = loc.as_ref().and_then(|l| l["region"].as_str()).and_then(crate::lcu::platform_of);
        Some(json!({
            "name": name,
            "tag": a["tag_line"].as_str().unwrap_or_default(),
            "platform": platform,
            "persist": ses.as_ref().and_then(|s| s["persistLogin"].as_bool()).unwrap_or(false) || has_saved_login(),
        }))
    }

}

/// Liegt eine dauerhafte Anmeldung in der Sitzungsdatei? Ältere Riot Clients legen dafür das
/// Cookie ssid an, neuere ein refresh_token unter rso-authenticator.
pub fn has_saved_login() -> bool {
    std::fs::read_to_string(session_file()).map(|s| saved_login_in(&s)).unwrap_or(false)
}

fn saved_login_in(s: &str) -> bool {
    s.contains("\"ssid\"")
        || s.contains("name: ssid")
        || s.lines().any(|l| l.trim().strip_prefix("refresh_token:").is_some_and(|v| v.trim().trim_matches('"').len() > 20))
}

#[cfg(test)]
mod tests {
    #[test]
    fn saved_login() {
        assert!(super::saved_login_in("rso-authenticator:\n    authorization:\n            refresh_token: \"abcdefghijklmnopqrstuvwxyz\"\n"));
        assert!(!super::saved_login_in("rso-authenticator:\n    authorization:\n            refresh_token: \"\"\n"));
        assert!(super::saved_login_in("cookies:\n  - name: \"ssid\"\n"));
        assert!(!super::saved_login_in("tdid:\n  value: x\n"));
    }
}

pub fn read_session() -> Option<Vec<u8>> {
    std::fs::read(session_file()).ok()
}

/// Sitzungsdatei entfernen: der Riot Client startet dann mit der Anmeldung.
pub fn clear_session() {
    let _ = std::fs::remove_file(session_file());
}

pub fn write_session(b: &[u8]) -> std::io::Result<()> {
    let f = session_file();
    if let Some(d) = f.parent() {
        std::fs::create_dir_all(d)?;
    }
    std::fs::write(f, b)
}

/// Schließt Riot Client und League-Client und wartet, bis sie weg sind.
pub async fn close_all() {
    for p in PROCS {
        let _ = hidden(Command::new("taskkill").args(["/F", "/T", "/IM", p])).output();
    }
    for _ in 0..40 {
        if !running() && !crate::lcu::running() {
            break;
        }
        tokio::time::sleep(Duration::from_millis(250)).await;
    }
    // Die Dateien kurz freigeben lassen
    tokio::time::sleep(Duration::from_millis(400)).await;
}

/// Schließt nur das Fenster des Riot Clients. Sein Hintergrunddienst (RiotClientServices)
/// bleibt, League braucht ihn für die Anmeldung.
pub fn close_window() {
    for p in ["Riot Client.exe", "RiotClientUx.exe", "RiotClientUxRender.exe"] {
        let _ = hidden(Command::new("taskkill").args(["/F", "/IM", p])).output();
    }
}

/// Startet den Riot Client mit League.
pub fn start() -> bool {
    hidden(Command::new(exe()).args(["--launch-product=league_of_legends", "--launch-patchline=live"])).spawn().is_ok()
}
