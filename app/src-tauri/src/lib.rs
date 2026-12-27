mod accounts;
mod db;
mod ddragon;
mod draft;
mod game;
mod lcu;
mod phone;
mod riotclient;
mod secret;
mod riot;
mod service;
mod slim;
mod stats;
mod tray;

use serde_json::{json, Value};
use service::Service;
use std::sync::{Arc, OnceLock};
use std::time::Instant;
use tauri::{Manager, State};

static START: OnceLock<Instant> = OnceLock::new();

struct App {
    svc: Service,
    http: reqwest::Client,
    lcu: Option<lcu::Lcu>,
    rc: Option<riotclient::RiotClient>,
    stats: stats::Stats,
    phone: phone::Phone,
}

type R<T> = Result<T, String>;

/// Wert aus einer `.env`: im Arbeitsordner oder darüber, sonst neben der Programmdatei oder darüber
/// (damit die eigene Version auch über das Startmenü oder den Autostart ihre `.env` findet).
pub(crate) fn dotenv(name: &str) -> Option<String> {
    let starts = [std::env::current_dir().ok(), std::env::current_exe().ok().and_then(|e| e.parent().map(|p| p.to_path_buf()))];
    for start in starts.into_iter().flatten() {
        let mut dir = start;
        for _ in 0..6 {
            if let Ok(text) = std::fs::read_to_string(dir.join(".env")) {
                let pre = format!("{name}=");
                if let Some(v) = text.lines().find_map(|l| l.trim().strip_prefix(pre.as_str()).map(|v| v.trim().trim_matches('"').to_string())) {
                    if !v.is_empty() {
                        return Some(v);
                    }
                }
            }
            if !dir.pop() {
                break;
            }
        }
    }
    None
}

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

/// Eigener Account: live aus dem League-Client, sonst der zuletzt eingeloggte.
#[tauri::command]
async fn me(app: State<'_, App>) -> R<Option<Value>> {
    if let Some(l) = &app.lcu {
        if let Some(mut m) = l.me().await {
            // Der Client kennt die rohe PUUID, Riots Schnittstelle eine je Schlüssel verschlüsselte.
            // Darum über Name#Tag nachschlagen (danach aus dem Zwischenspeicher).
            let (name, tag, platform) = (m["name"].as_str().unwrap_or_default().to_string(), m["tag"].as_str().unwrap_or_default().to_string(), m["platform"].as_str().unwrap_or_default().to_string());
            let old = app.svc.db.kv_get("me").map(|x| x.0);
            let same = old.as_ref().is_some_and(|o| o["name"] == m["name"] && o["tag"] == m["tag"] && o["platform"] == m["platform"]);
            match app.svc.lookup(&name, &tag, &platform).await {
                Ok(puuid) => m["puuid"] = json!(puuid),
                // Ohne Netz: die schon bekannte ID weiter nutzen
                Err(_) if same => m["puuid"] = old.unwrap()["puuid"].clone(),
                Err(_) => return Ok(None),
            }
            app.svc.db.kv_set("me", &m, service::now_ms());
            m["live"] = json!(true);
            // Ohne Riot-Schlüssel: Rang und Bild aus dem League-Client, höchstens einmal pro Minute
            if !app.svc.has_riot() {
                if let Some(id) = m["puuid"].as_str() {
                    static LAST: std::sync::atomic::AtomicI64 = std::sync::atomic::AtomicI64::new(0);
                    let now = service::now_ms();
                    if now - LAST.load(std::sync::atomic::Ordering::Relaxed) > 60_000 {
                        LAST.store(now, std::sync::atomic::Ordering::Relaxed);
                        app.svc.record_lcu(l, id, m["platform"].as_str().unwrap_or("euw1")).await;
                    }
                }
            }
            // Platzierungsspiele aus dem Client merken (Riots Schnittstelle kennt sie nicht)
            if let (Some(id), Some(r)) = (m["puuid"].as_str(), l.call("/lol-ranked/v1/current-ranked-stats").await) {
                let q = &r["queueMap"]["RANKED_SOLO_5x5"];
                if let (Some(left), Some(n)) = (q["provisionalGamesRemaining"].as_i64(), q["provisionalGameThreshold"].as_i64()) {
                    app.svc.db.kv_set(&format!("prov:{id}"), &json!([n - left, n]), service::now_ms());
                }
            }
            // Vorgemerkte Einstellungen (Copy settings) für diesen Account
            if let Some(id) = m["puuid"].as_str() {
                // Auto copy vom Main zuerst, gezielt vorgemerkte Einstellungen danach
                if app.svc.auto_copy(l, id).await {
                    use tauri::Emitter;
                    let _ = app.svc.app.emit("settings-copied", id);
                }
                if app.svc.apply_pending(l, id).await {
                    use tauri::Emitter;
                    let _ = app.svc.app.emit("settings-copied", id);
                }
            }
            return Ok(Some(m));
        }
    }
    // League läuft nicht oder niemand ist eingeloggt
    app.svc.auto_reset();
    // League läuft nicht: dann den im Riot Client eingeloggten Account
    if let Some(rc) = &app.rc {
        if let Some(cur) = rc.current().await {
            let (name, tag) = (cur["name"].as_str().unwrap_or_default(), cur["tag"].as_str().unwrap_or_default());
            let platform = cur["platform"].as_str().unwrap_or("euw1");
            if let Ok(puuid) = app.svc.lookup(name, tag, platform).await {
                let m = json!({"puuid": puuid, "platform": platform, "name": name, "tag": tag});
                app.svc.db.kv_set("me", &m, service::now_ms());
                let mut m = m;
                m["live"] = json!(true);
                return Ok(Some(m));
            }
        }
    }
    Ok(app.svc.db.kv_get("me").map(|(mut m, _)| {
        m["live"] = json!(false);
        m
    }))
}

#[tauri::command]
fn accounts(app: State<'_, App>) -> Value {
    app.svc.accounts()
}

fn rc<'a>(app: &'a App) -> R<&'a riotclient::RiotClient> {
    app.rc.as_ref().ok_or_else(|| "no_client".to_string())
}

#[tauri::command]
async fn rc_state(app: State<'_, App>) -> R<Value> {
    app.svc.rc_state(rc(&app)?).await
}

#[tauri::command]
async fn account_add_begin(app: State<'_, App>, game: String) -> R<Value> {
    app.svc.add_begin(rc(&app)?, riotclient::game(&game)).await
}

#[tauri::command]
async fn account_add_save(app: State<'_, App>) -> R<Value> {
    app.svc.add_save(rc(&app)?).await
}

#[tauri::command]
async fn account_remove(app: State<'_, App>, puuid: String) -> R<()> {
    let platform = app.svc.db.accounts().into_iter().find(|a| a["puuid"] == puuid.as_str()).and_then(|a| a["platform"].as_str().map(String::from));
    app.svc.remove_account(&puuid);
    if let Some(p) = platform {
        let _ = app.stats.track(&puuid, &p, true).await;
    }
    Ok(())
}

/// Accounts beim eigenen Server anmelden und dessen LP-Verlauf übernehmen (zeichnet auch auf,
/// während Tear nicht läuft).
async fn sync_lp(app: &App) {
    for a in app.svc.db.accounts() {
        let (Some(id), Some(pl)) = (a["puuid"].as_str(), a["platform"].as_str()) else { continue };
        if app.stats.track(id, pl, false).await.is_err() {
            return;
        }
        let Ok(v) = app.stats.lp(id).await else { continue };
        for p in v["lp"].as_array().into_iter().flatten() {
            let n = |i: usize| p[i].as_i64().unwrap_or(0);
            app.svc.db.lp_merge(id, p[1].as_str().unwrap_or(""), n(0), n(2), n(3), n(4));
        }
        for m in v["m"].as_array().into_iter().flatten() {
            if let (Some(mid), Some(d)) = (m[0].as_str(), m[1].as_i64()) {
                app.svc.db.match_lp_merge(mid, id, d);
            }
        }
    }
}

#[tauri::command]
fn account_reorder(app: State<'_, App>, ids: Vec<String>) {
    app.svc.db.reorder(&ids);
}

#[tauri::command]
async fn account_switch(app: State<'_, App>, puuid: String, game: String) -> R<()> {
    app.svc.switch(rc(&app)?, &puuid, riotclient::game(&game)).await
}

#[tauri::command]
async fn record_lp(app: State<'_, App>, puuid: String, platform: String) -> R<()> {
    if !app.svc.has_riot() {
        // Ohne Riot-Schlüssel nur der eingeloggte Account, über den League-Client
        if let Some(l) = &app.lcu {
            if l.me().await.is_some() {
                app.svc.record_lcu(l, &puuid, &platform).await;
            }
        }
        return Ok(());
    }
    app.svc.record_lp(&puuid, &platform).await
}

fn lc<'a>(app: &'a App) -> R<&'a lcu::Lcu> {
    app.lcu.as_ref().ok_or_else(|| "no_client".to_string())
}

#[tauri::command]
async fn game_state(app: State<'_, App>) -> R<Value> {
    Ok(match &app.lcu {
        Some(l) => l.game_state().await,
        None => json!({"phase": "Closed"}),
    })
}

#[tauri::command]
async fn lobby(app: State<'_, App>) -> R<Value> {
    Ok(lc(&app)?.lobby().await)
}

#[tauri::command]
async fn queue_start(app: State<'_, App>, queue: i64, pos: [String; 2]) -> R<()> {
    lc(&app)?.queue_start(queue, pos).await
}

#[tauri::command]
async fn queue_stop(app: State<'_, App>) -> R<bool> {
    Ok(lc(&app)?.queue_stop().await)
}

#[tauri::command]
async fn cs_dodge(app: State<'_, App>) -> R<bool> {
    Ok(lc(&app)?.dodge().await)
}

#[tauri::command]
async fn cs_auto(app: State<'_, App>, picks: Vec<i64>, bans: Vec<i64>, last: bool, main: String) -> R<Value> {
    Ok(lc(&app)?.cs_auto(&picks, &bans, last, &main).await)
}

#[tauri::command]
async fn ready_accept(app: State<'_, App>) -> R<bool> {
    Ok(lc(&app)?.accept().await)
}

#[tauri::command]
async fn import_runes(app: State<'_, App>, name: String, styles: [i64; 2], perks: Vec<i64>) -> R<()> {
    lc(&app)?.import_runes(&name, styles, &perks).await
}

#[tauri::command]
async fn copy_settings(app: State<'_, App>, targets: Vec<String>, what: Vec<String>) -> R<()> {
    app.svc.copy_settings(lc(&app)?, &targets, &what).await
}

#[tauri::command]
fn copy_cancel(app: State<'_, App>, targets: Vec<String>) {
    app.svc.copy_cancel(&targets);
}

/// Was ohne Weiteres geht: Riot-Daten (Schlüssel) und der eigene Server (Counter, Werte aller Spieler).
#[tauri::command]
fn caps(app: State<'_, App>) -> Value {
    json!({"riot": app.svc.has_riot(), "server": app.stats.enabled()})
}

#[tauri::command]
fn copy_auto(app: State<'_, App>) -> Option<String> {
    app.svc.auto_main()
}

#[tauri::command]
fn copy_auto_set(app: State<'_, App>, main: Option<String>) {
    app.svc.set_auto_main(main);
}

#[tauri::command]
async fn champ_stats(app: State<'_, App>, id: i64, pos: Option<String>) -> R<Value> {
    app.stats.champ(id, pos).await
}

#[tauri::command]
async fn counters(app: State<'_, App>, list: String) -> R<Value> {
    app.stats.counters(&list).await
}

#[tauri::command]
async fn live_game(app: State<'_, App>, puuid: String, platform: String) -> R<Value> {
    app.svc.live_game(&puuid, &platform).await
}

#[tauri::command]
async fn live_player(app: State<'_, App>, puuid: String, platform: String, champ: i64, deep: bool) -> R<Value> {
    app.svc.live_player(&puuid, &platform, champ, deep).await
}

/// Werte des laufenden Spiels auf diesem PC (Live Client Data API)
#[tauri::command]
async fn live_client() -> R<Value> {
    game::live_client().await
}

/// Spiel starten: über den eingeloggten Riot Client, sonst den Riot Client selbst.
/// Andere laufende Spiele werden vorher geschlossen.
#[tauri::command]
async fn client_start(app: State<'_, App>, game: String) -> R<bool> {
    let g = riotclient::game(&game);
    if let Some(rc) = &app.rc {
        let run = rc.running_games().await;
        for o in riotclient::GAMES.iter().filter(|o| o.id != g.id && run.contains(&o.id)) {
            o.close();
        }
        if run.contains(&g.id) {
            return Ok(true);
        }
        if riotclient::running() && rc.current().await.is_some() {
            return Ok(rc.launch(g).await);
        }
    }
    Ok(riotclient::start(g))
}

/// Steuerung vom Handy: Zustand mit QR-Code, ein- und ausschalten, neuer Code
#[tauri::command]
async fn phone_state(app: State<'_, App>) -> R<Value> {
    Ok(app.phone.view())
}

#[tauri::command]
async fn phone_set(h: tauri::AppHandle, app: State<'_, App>, on: bool, fresh: bool) -> R<Value> {
    app.phone.set(&h, on, fresh)?;
    Ok(app.phone.view())
}

/// Installierte und laufende Spiele
#[tauri::command]
async fn games(app: State<'_, App>) -> R<Value> {
    let have: Vec<&str> = riotclient::GAMES.iter().filter(|g| g.installed()).map(|g| g.id).collect();
    let run = match &app.rc {
        Some(rc) => rc.running_games().await,
        None => Vec::new(),
    };
    Ok(json!({"have": have, "run": run}))
}

/// Riot Client: Pfad, wenn gefunden
#[tauri::command]
fn client_path() -> Option<String> {
    riotclient::install_path()
}

/// Tray: Accounts im Menü neu aufbauen, Schließen-Verhalten setzen
#[tauri::command]
fn tray_update(app: tauri::AppHandle, keep: bool) {
    tray::set_keep(keep);
    tray::rebuild(&app);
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
        // Nur eine Tear: ein zweiter Start holt das offene Fenster nach vorn
        .plugin(tauri_plugin_single_instance::init(|app, _, _| tray::show(app)))
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--tray"])))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .on_window_event(tray::on_window_event)
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            // Nur in der Entwicklung: leerer Datenordner (TEAR_DATA_DIR) und ohne League-Client (TEAR_NO_CLIENT)
            #[cfg(debug_assertions)]
            let dir = std::env::var_os("TEAR_DATA_DIR").map(std::path::PathBuf::from).unwrap_or(dir);
            #[cfg(debug_assertions)]
            let no_client = std::env::var_os("TEAR_NO_CLIENT").is_some();
            #[cfg(not(debug_assertions))]
            let no_client = false;
            std::fs::create_dir_all(&dir)?;
            let db = Arc::new(db::Db::open(&dir.join("tear.db"))?);
            let http = reqwest::Client::builder()
                .user_agent(concat!("Tear/", env!("CARGO_PKG_VERSION")))
                .timeout(std::time::Duration::from_secs(15))
                .build()?;
            let src = riot::direct::RiotDirect::from_env(http.clone()).map(|d| Arc::new(d) as Arc<dyn riot::DataSource>);
            // Nur in der Entwicklung: so tun, als gäbe es keinen Riot-Schlüssel (öffentliche Version testen)
            #[cfg(debug_assertions)]
            let src = if std::env::var_os("TEAR_NO_RIOT").is_some() { None } else { src };
            let svc = Service::new(db, src, app.handle().clone());
            tray::create(app.handle())?;
            app.manage(App { svc, http, lcu: if no_client { None } else { lcu::Lcu::new() }, rc: if no_client { None } else { riotclient::RiotClient::new() }, stats: stats::Stats::new(), phone: Default::default() });
            app.state::<App>().phone.resume(app.handle());
            // LP-Verlauf: alle 5 Minuten die Ränge der eigenen Accounts
            let h = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(std::time::Duration::from_secs(20)).await;
                loop {
                    let a = h.state::<App>();
                    a.svc.record_all().await;
                    sync_lp(&a).await;
                    tokio::time::sleep(std::time::Duration::from_secs(300)).await;
                }
            });
            // Gespeicherte Sitzung des eingeloggten Accounts aktuell halten
            let h = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                loop {
                    tokio::time::sleep(std::time::Duration::from_secs(10)).await;
                    let a = h.state::<App>();
                    if let Some(rc) = &a.rc {
                        a.svc.keep_fresh(rc).await;
                    }
                }
            });
            // Falls die Oberfläche nie meldet, das Fenster trotzdem zeigen.
            let w = app.get_webview_window("main");
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(std::time::Duration::from_secs(4)).await;
                if let Some(w) = w {
                    // Beim Autostart bleibt Tear im Tray
                    if !std::env::args().any(|a| a == "--tray") {
                        let _ = w.show();
                    }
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
            me,
            accounts,
            rc_state,
            account_add_begin,
            account_add_save,
            account_remove,
            account_reorder,
            account_switch,
            record_lp,
            static_data,
            app_ready,
            metric,
            game_state,
            ready_accept,
            lobby,
            queue_start,
            queue_stop,
            cs_dodge,
            cs_auto,
            import_runes,
            copy_settings,
            copy_cancel,
            copy_auto,
            caps,
            copy_auto_set,
            live_game,
            live_player,
            live_client,
            champ_stats,
            counters,
            client_start,
            games,
            phone_state,
            phone_set,
            client_path,
            tray_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
