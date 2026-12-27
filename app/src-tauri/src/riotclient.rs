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

/// Spiele, die Tear starten kann. `id` nutzt die Oberfläche, `product` der Riot Client.
pub struct Game {
    pub id: &'static str,
    product: &'static str,
    procs: &'static [&'static str],
}

pub const GAMES: [Game; 3] = [
    Game { id: "lol", product: "league_of_legends", procs: &["LeagueClientUxRender.exe", "LeagueClientUx.exe", "LeagueClient.exe"] },
    Game { id: "tft", product: "teamfighttactics", procs: &["TFTClient-Win64-Shipping.exe", "TFTClient.exe"] },
    Game { id: "val", product: "valorant", procs: &["VALORANT-Win64-Shipping.exe", "VALORANT.exe"] },
];

/// Spiel zur ID, sonst League.
pub fn game(id: &str) -> &'static Game {
    GAMES.iter().find(|g| g.id == id).unwrap_or(&GAMES[0])
}

impl Game {
    /// Installiert? Der Riot Client merkt sich den Ordner in seinen Installationsdaten.
    pub fn installed(&self) -> bool {
        let p = self.product;
        std::fs::read_to_string(format!(r"C:\ProgramData\Riot Games\Metadata\{p}.live\{p}.live.product_settings.yaml"))
            .ok()
            .and_then(|s| s.lines().find_map(|l| l.trim().strip_prefix("product_install_full_path:").map(|v| v.trim().trim_matches('"').to_string())))
            .is_some_and(|d| !d.is_empty() && PathBuf::from(d).exists())
    }

    pub fn close(&self) {
        for p in self.procs {
            let _ = hidden(Command::new("taskkill").args(["/F", "/IM", p])).output();
        }
    }
}

/// Programme des Riot Clients, die beim Wechsel nach den Spielen geschlossen werden.
const PROCS: [&str; 3] = ["Riot Client.exe", "RiotClientUx.exe", "RiotClientServices.exe"];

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

    /// Spiel über den laufenden, eingeloggten Riot Client starten.
    pub async fn launch(&self, g: &Game) -> bool {
        self.req(reqwest::Method::POST, &format!("/product-launcher/v1/products/{}/patchlines/live", g.product)).await.is_some()
    }

    /// IDs der Spiele, die gerade laufen (laut Riot Client).
    pub async fn running_games(&self) -> Vec<&'static str> {
        let s = self.req(reqwest::Method::GET, "/product-session/v1/sessions").await.unwrap_or(Value::Null);
        running_in(&s)
    }

    /// Gehört diese Sitzungsdatei dem eingeloggten Account? Ohne „Stay signed in“ kann darin noch
    /// die Sitzung eines anderen stehen. Lässt es sich nicht feststellen, gilt sie als passend.
    pub async fn owns(&self, session: &[u8]) -> bool {
        let Some(sub) = session_sub(session) else { return true };
        let a = self.req(reqwest::Method::GET, "/rso-auth/v1/authorization").await;
        a.as_ref().and_then(|a| a["subject"].as_str()).is_none_or(|s| s == sub)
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

/// Account-ID aus dem id_token der Sitzungsdatei. Das Token wird nur gelesen, nicht geprüft.
fn session_sub(session: &[u8]) -> Option<String> {
    use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
    let s = std::str::from_utf8(session).ok()?;
    let t = s.lines().find_map(|l| l.trim().strip_prefix("id_token:"))?.trim().trim_matches('"');
    let body = URL_SAFE_NO_PAD.decode(t.split('.').nth(1)?.trim_end_matches('=')).ok()?;
    serde_json::from_slice::<Value>(&body).ok()?["sub"].as_str().map(String::from)
}

fn running_in(sessions: &Value) -> Vec<&'static str> {
    let has = |p: &str| sessions.as_object().is_some_and(|o| o.values().any(|s| s["productId"] == p));
    GAMES.iter().filter(|g| has(g.product)).map(|g| g.id).collect()
}

#[cfg(test)]
mod tests {
    #[test]
    fn session_account() {
        // Inhalt: {"sub":"abc-123"}
        let y = b"psl:\n    authorization:\n        riot-client:\n            id_token: \"x.eyJzdWIiOiJhYmMtMTIzIn0.y\"\n";
        assert_eq!(super::session_sub(y).as_deref(), Some("abc-123"));
        assert_eq!(super::session_sub(b"id_token: \"\"\n"), None);
        assert_eq!(super::session_sub(b"tdid: x\n"), None);
    }

    #[test]
    fn games_running() {
        let s = serde_json::json!({"a": {"productId": "riot_client"}, "b": {"productId": "valorant"}});
        assert_eq!(super::running_in(&s), ["val"]);
        assert!(super::running_in(&serde_json::Value::Null).is_empty());
        assert_eq!(super::game("tft").product, "teamfighttactics");
        assert_eq!(super::game("?").id, "lol");
    }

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

/// Wann die Sitzungsdatei zuletzt geschrieben wurde.
pub fn session_time() -> Option<std::time::SystemTime> {
    std::fs::metadata(session_file()).and_then(|m| m.modified()).ok()
}

/// Schließt Spiele, League-Client und Riot Client und wartet, bis sie weg sind.
pub async fn close_all() {
    for g in &GAMES {
        g.close();
    }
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

/// Startet den Riot Client mit einem Spiel.
pub fn start(g: &Game) -> bool {
    hidden(Command::new(exe()).args([format!("--launch-product={}", g.product).as_str(), "--launch-patchline=live"])).spawn().is_ok()
}
