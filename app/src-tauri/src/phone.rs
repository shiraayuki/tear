//! Steuerung vom Handy: eine kleine Webseite im eigenen WLAN. Standardmäßig aus.
//!
//! Der QR-Code in Settings enthält einen zufälligen Schlüssel hinter dem `#`. Ihn schickt die Seite bei
//! jeder Anfrage mit, ohne ihn geht nichts. Anfragen von außerhalb privater Netze (auch Tailscale) lehnt
//! Tear ab. Logins, Account-Wechsel und Einstellungen sind über das Handy nicht erreichbar.

use crate::service::now_ms;
use crate::{draft, secret, App};
use axum::extract::{ConnectInfo, DefaultBodyLimit, Request, State};
use axum::http::{header, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::Deserialize;
use serde_json::{json, Value};
use std::net::{IpAddr, Ipv4Addr, SocketAddr, UdpSocket};
use std::sync::{Arc, Mutex, RwLock};
use tauri::{AppHandle, Manager};

const PAGE: &str = include_str!("phone.html");
const PORT: u16 = 47800;
const CSP: &str = "default-src 'none'; img-src https://ddragon.leagueoflegends.com; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/// Gültiger Schlüssel, None = Steuerung aus. Gilt auch für schon offene Verbindungen.
type Gate = Arc<RwLock<Option<String>>>;

#[derive(Default)]
pub struct Phone {
    gate: Gate,
    run: Mutex<Option<(u16, tauri::async_runtime::JoinHandle<()>)>>,
}

fn new_token() -> Option<String> {
    let mut b = [0u8; 16];
    getrandom::fill(&mut b).ok()?;
    Some(b.iter().map(|x| format!("{x:02x}")).collect())
}

/// Nur Geräte aus dem eigenen Netz und dieser PC.
fn local_peer(ip: IpAddr) -> bool {
    match ip.to_canonical() {
        IpAddr::V4(v) => v.is_private() || v.is_loopback(),
        IpAddr::V6(v) => v.is_loopback(),
    }
}

/// Adresse dieses PCs im WLAN. Es wird nichts gesendet, Windows wählt nur die passende Netzwerkkarte.
fn lan_ip() -> Option<Ipv4Addr> {
    let s = UdpSocket::bind("0.0.0.0:0").ok()?;
    s.connect("1.1.1.1:80").ok()?;
    match s.local_addr().ok()?.ip() {
        IpAddr::V4(v) if v.is_private() => Some(v),
        _ => None,
    }
}

fn same(a: &str, b: &str) -> bool {
    a.len() == b.len() && a.bytes().zip(b.bytes()).fold(0, |d, (x, y)| d | (x ^ y)) == 0
}

async fn guard(State(gate): State<Gate>, ConnectInfo(peer): ConnectInfo<SocketAddr>, req: Request, next: Next) -> Response {
    let on = gate.read().unwrap().clone();
    let Some(token) = on.filter(|_| local_peer(peer.ip())) else { return StatusCode::FORBIDDEN.into_response() };
    if req.uri().path() != "/" {
        let sent = req.headers().get(header::AUTHORIZATION).and_then(|v| v.to_str().ok()).and_then(|v| v.strip_prefix("Bearer "));
        if !sent.is_some_and(|s| same(s, &token)) {
            return StatusCode::UNAUTHORIZED.into_response();
        }
    }
    let mut r = next.run(req).await;
    let h = r.headers_mut();
    for (k, v) in [(header::CACHE_CONTROL, "no-store"), (header::CONTENT_SECURITY_POLICY, CSP), (header::REFERRER_POLICY, "no-referrer"), (header::X_CONTENT_TYPE_OPTIONS, "nosniff")] {
        h.insert(k, header::HeaderValue::from_static(v));
    }
    r
}

fn secured(gate: Gate, api: Router) -> Router {
    Router::new()
        .route("/", get(|| async { axum::response::Html(PAGE) }))
        .merge(api)
        .layer(DefaultBodyLimit::max(4096))
        .layer(middleware::from_fn_with_state(gate, guard))
}

fn api(app: AppHandle) -> Router {
    Router::new()
        .route("/api/state", get(state))
        .route("/api/champs", get(champs))
        .route("/api/queue", post(queue))
        .route("/api/stop", post(stop))
        .route("/api/accept", post(accept))
        .route("/api/champ", post(champ))
        .route("/api/dodge", post(dodge))
        .with_state(app)
}

type Reply = Json<Value>;
fn done(r: Result<(), String>) -> Reply {
    Json(match r {
        Ok(()) => json!({"ok": true}),
        Err(e) => json!({"ok": false, "err": e}),
    })
}
fn worked(ok: bool) -> Result<(), String> {
    ok.then_some(()).ok_or_else(|| "rejected".into())
}

async fn state(State(h): State<AppHandle>) -> Reply {
    let a = h.state::<App>();
    let Some(l) = &a.lcu else { return Json(json!({"phase": "Closed"})) };
    let mut o = l.game_state().await;
    match o["phase"].as_str().unwrap_or_default() {
        "None" | "Lobby" => o["lobby"] = l.lobby().await,
        "ChampSelect" => {
            let (s, p, b) = tokio::join!(
                l.call("/lol-champ-select/v1/session"),
                l.call("/lol-champ-select/v1/pickable-champion-ids"),
                l.call("/lol-champ-select/v1/bannable-champion-ids")
            );
            if let Some(s) = s {
                o["act"] = draft::phone_view(&s);
            }
            o["pickable"] = p.unwrap_or(Value::Null);
            o["bannable"] = b.unwrap_or(Value::Null);
        }
        _ => {}
    }
    Json(o)
}

/// Champions als [ID, Data-Dragon-Name, Name] und die Version für die Bilder
async fn champs(State(h): State<AppHandle>) -> Reply {
    let a = h.state::<App>();
    let d = crate::ddragon::load(&a.svc.db, &a.http, true).await.unwrap_or(Value::Null);
    let l: Vec<Value> = d["champs"].as_object().into_iter().flatten().filter_map(|(k, c)| Some(json!([k.parse::<i64>().ok()?, c[0], c[1]]))).collect();
    Json(json!({"version": d["version"], "champs": l}))
}

#[derive(Deserialize)]
struct Queue {
    queue: i64,
    pos: [String; 2],
}

async fn queue(State(h): State<AppHandle>, Json(q): Json<Queue>) -> Reply {
    const POS: [&str; 7] = ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY", "FILL", "UNSELECTED"];
    if ![400, 420, 440, 450].contains(&q.queue) || !q.pos.iter().all(|p| POS.contains(&p.as_str())) {
        return done(Err("bad".into()));
    }
    let a = h.state::<App>();
    let Some(l) = &a.lcu else { return done(Err("no_client".into())) };
    done(l.queue_start(q.queue, q.pos).await)
}

async fn stop(State(h): State<AppHandle>) -> Reply {
    let a = h.state::<App>();
    let Some(l) = &a.lcu else { return done(Err("no_client".into())) };
    done(worked(l.queue_stop().await))
}

async fn accept(State(h): State<AppHandle>) -> Reply {
    let a = h.state::<App>();
    let Some(l) = &a.lcu else { return done(Err("no_client".into())) };
    done(worked(l.accept().await))
}

#[derive(Deserialize)]
struct Champ {
    champ: i64,
    /// Was das Handy gerade zeigt: „ban“ oder „pick“
    kind: String,
    lock: bool,
}

async fn champ(State(h): State<AppHandle>, Json(c): Json<Champ>) -> Reply {
    let a = h.state::<App>();
    let Some(l) = &a.lcu else { return done(Err("no_client".into())) };
    done(l.phone_champ(c.champ, &c.kind, c.lock).await)
}

async fn dodge(State(h): State<AppHandle>) -> Reply {
    let a = h.state::<App>();
    let Some(l) = &a.lcu else { return done(Err("no_client".into())) };
    if l.call("/lol-gameflow/v1/gameflow-phase").await.is_none_or(|p| p != "ChampSelect") {
        return done(Err("turn".into()));
    }
    done(worked(l.dodge().await))
}

impl Phone {
    fn load(app: &App) -> (bool, Option<String>) {
        let v = app.svc.db.kv_get("phone").map(|x| x.0).unwrap_or(Value::Null);
        let t = serde_json::from_value::<Vec<u8>>(v["token"].clone()).ok().and_then(|b| secret::unprotect(&b)).and_then(|b| String::from_utf8(b).ok());
        (v["on"] == true, t)
    }

    /// Ein- oder ausschalten. `fresh` macht alle bisherigen QR-Codes ungültig.
    pub fn set(&self, h: &AppHandle, on: bool, fresh: bool) -> Result<(), String> {
        let app = h.state::<App>();
        let token = Self::load(&app).1.filter(|_| !fresh).or_else(new_token).ok_or("token")?;
        let mut run = self.run.lock().unwrap();
        if on && run.is_none() {
            // In der Entwicklung nur auf diesem PC, dann fragt die Windows-Firewall nicht
            #[cfg(debug_assertions)]
            let ip = if std::env::var_os("TEAR_PHONE_LOCAL").is_some() { Ipv4Addr::LOCALHOST } else { Ipv4Addr::UNSPECIFIED };
            #[cfg(not(debug_assertions))]
            let ip = Ipv4Addr::UNSPECIFIED;
            let l = (PORT..PORT + 10).find_map(|p| std::net::TcpListener::bind((ip, p)).ok()).ok_or("port")?;
            l.set_nonblocking(true).map_err(|_| "port")?;
            let port = l.local_addr().map_err(|_| "port")?.port();
            let r = secured(self.gate.clone(), api(h.clone()));
            let task = tauri::async_runtime::spawn(async move {
                if let Ok(l) = tokio::net::TcpListener::from_std(l) {
                    let _ = axum::serve(l, r.into_make_service_with_connect_info::<SocketAddr>()).await;
                }
            });
            *run = Some((port, task));
        }
        if !on {
            if let Some((_, t)) = run.take() {
                t.abort();
            }
        }
        *self.gate.write().unwrap() = on.then(|| token.clone());
        if let Some(b) = secret::protect(token.as_bytes()) {
            app.svc.db.kv_set("phone", &json!({"on": on, "token": b}), now_ms());
        }
        Ok(())
    }

    /// Nach dem Programmstart wieder einschalten, wenn es an war.
    pub fn resume(&self, h: &AppHandle) {
        if Self::load(&h.state::<App>()).0 {
            let _ = self.set(h, true, false);
        }
    }

    /// Für Settings: an, Adresse und QR-Code. Ohne Netzwerk fehlt die Adresse.
    pub fn view(&self) -> Value {
        let port = self.run.lock().unwrap().as_ref().map(|r| r.0);
        let token = self.gate.read().unwrap().clone();
        let (Some(port), Some(token)) = (port, token) else { return json!({"on": false}) };
        let Some(ip) = lan_ip() else { return json!({"on": true}) };
        let qr = qrcode::QrCode::new(format!("http://{ip}:{port}/#{token}")).ok().map(|c| {
            c.render::<qrcode::render::svg::Color>().min_dimensions(180, 180).dark_color(qrcode::render::svg::Color("#09090D")).light_color(qrcode::render::svg::Color("#fff")).build()
        });
        json!({"on": true, "host": format!("{ip}:{port}"), "qr": qr})
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_home_network() {
        for (ip, ok) in [("192.168.178.20", true), ("10.0.0.4", true), ("127.0.0.1", true), ("::ffff:192.168.1.2", true), ("100.101.102.103", false), ("8.8.8.8", false), ("2a02::1", false)] {
            assert_eq!(local_peer(ip.parse().unwrap()), ok, "{ip}");
        }
    }

    #[test]
    fn tokens() {
        let (a, b) = (new_token().unwrap(), new_token().unwrap());
        assert_eq!(a.len(), 32);
        assert_ne!(a, b);
        assert!(same(&a, &a) && !same(&a, &b) && !same(&a, &a[..31]));
    }

    #[tokio::test]
    async fn needs_token() {
        let gate: Gate = Arc::new(RwLock::new(Some("secret".into())));
        let r = secured(gate.clone(), Router::new().route("/api/x", post(|| async { "done" })));
        let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}", l.local_addr().unwrap());
        tokio::spawn(async move { axum::serve(l, r.into_make_service_with_connect_info::<SocketAddr>()).await });
        let c = reqwest::Client::builder().no_proxy().build().unwrap();
        let code = |t: &'static str| { let q = c.post(format!("{url}/api/x")).bearer_auth(t); async move { q.send().await.unwrap().status().as_u16() } };
        assert_eq!(c.get(&url).send().await.unwrap().status(), 200);
        assert_eq!(c.post(format!("{url}/api/x")).send().await.unwrap().status(), 401);
        assert_eq!(code("wrong1").await, 401);
        assert_eq!(code("secret").await, 200);
        // Neuer Code: der alte gilt sofort nicht mehr. Aus: gar nichts mehr
        *gate.write().unwrap() = Some("other0".into());
        assert_eq!(code("secret").await, 401);
        *gate.write().unwrap() = None;
        assert_eq!(code("other0").await, 403);
        assert_eq!(c.get(&url).send().await.unwrap().status(), 403);
    }
}
