mod db;
mod ddragon;
mod riot;
mod service;
mod slim;

use serde_json::{json, Value};
use service::Service;
use std::sync::{Arc, OnceLock};
use std::time::Instant;
use tauri::{Manager, State};

static START: OnceLock<Instant> = OnceLock::new();

struct App {
    svc: Service,
    http: reqwest::Client,
}

type R<T> = Result<T, String>;

#[tauri::command]
fn platforms() -> Value {
    Value::Array(riot::PLATFORMS.iter().map(|p| json!([p.code, p.label])).collect())
}

#[tauri::command]
async fn lookup(app: State<'_, App>, name: String, tag: String, platform: String) -> R<String> {
    app.svc.lookup(&name, &tag, &platform).await
}

#[tauri::command]
fn profile_cached(app: State<'_, App>, puuid: String) -> Option<Value> {
    app.svc.cached(&puuid)
}

#[tauri::command]
async fn profile_refresh(app: State<'_, App>, puuid: String, platform: String, force: bool) -> R<Value> {
    app.svc.refresh(&puuid, &platform, force).await
}

#[tauri::command]
async fn profile_more(app: State<'_, App>, puuid: String, platform: String) -> R<Value> {
    app.svc.more(&puuid, &platform, 10).await
}

#[tauri::command]
async fn timeline(app: State<'_, App>, id: String, platform: String) -> R<Value> {
    app.svc.timeline(&id, &platform).await
}

#[tauri::command]
async fn ranks(app: State<'_, App>, puuids: Vec<String>, platform: String) -> R<Value> {
    app.svc.ranks(puuids, &platform).await
}

#[tauri::command]
fn recent(app: State<'_, App>) -> Value {
    Value::Array(app.svc.db.recent(8))
}

#[tauri::command]
async fn static_data(app: State<'_, App>, net: bool) -> R<Option<Value>> {
    Ok(ddragon::load(&app.svc.db, &app.http, net).await)
}

/// Erster Inhalt ist gezeichnet: Fenster zeigen. Liefert die Zeit seit Programmstart.
#[tauri::command]
fn app_ready(window: tauri::WebviewWindow) -> u128 {
    let _ = window.show();
    let ms = START.get().map(|s| s.elapsed().as_millis()).unwrap_or(0);
    metric_line("startup_ready_ms", ms as f64);
    ms
}

/// Schreibt einen Messwert mit der Zeit seit Programmstart, nur wenn TEAR_METRICS gesetzt ist.
pub fn metric_line(name: &str, v: f64) {
    if let Ok(path) = std::env::var("TEAR_METRICS") {
        use std::io::Write;
        let t = START.get().map(|s| s.elapsed().as_millis()).unwrap_or(0);
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(path) {
            let _ = writeln!(f, "{name}\t{v:.1}\t{t}");
        }
    }
}

/// Messwerte der Oberfläche, nur wenn TEAR_METRICS gesetzt ist.
#[tauri::command]
fn metric(name: String, ms: f64) {
    metric_line(&name, ms);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    START.get_or_init(Instant::now);
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let db = Arc::new(db::Db::open(&dir.join("tear.db"))?);
            let http = reqwest::Client::builder()
                .user_agent(concat!("Tear/", env!("CARGO_PKG_VERSION")))
                .timeout(std::time::Duration::from_secs(15))
                .build()?;
            let src = riot::direct::RiotDirect::from_env(http.clone()).map(|d| Arc::new(d) as Arc<dyn riot::DataSource>);
            let svc = Service::new(db, src, app.handle().clone());
            app.manage(App { svc, http });
            // Falls die Oberfläche nie meldet, das Fenster trotzdem zeigen.
            let w = app.get_webview_window("main");
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(std::time::Duration::from_secs(4)).await;
                if let Some(w) = w {
                    let _ = w.show();
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            platforms,
            lookup,
            profile_cached,
            profile_refresh,
            profile_more,
            timeline,
            ranks,
            recent,
            static_data,
            app_ready,
            metric
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
