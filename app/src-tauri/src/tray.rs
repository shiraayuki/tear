//! Tray-Symbol: Accounts zum Wechseln, Tear öffnen, beenden.

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Runtime, Window, WindowEvent};

static KEEP: AtomicBool = AtomicBool::new(true);
const ID: &str = "tear";

pub fn set_keep(v: bool) {
    KEEP.store(v, Ordering::Relaxed);
}

pub fn show<R: Runtime>(app: &AppHandle<R>) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Schließen versteckt das Fenster, solange „Keep running in the tray“ an ist.
pub fn on_window_event<R: Runtime>(w: &Window<R>, e: &WindowEvent) {
    if let WindowEvent::CloseRequested { api, .. } = e {
        if KEEP.load(Ordering::Relaxed) && w.label() == "main" {
            api.prevent_close();
            let _ = w.hide();
        }
    }
}

fn menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let m = Menu::new(app)?;
    let st = app.state::<crate::App>();
    let me = st.svc.db.kv_get("me").and_then(|x| x.0["puuid"].as_str().map(str::to_string));
    let accs = st.svc.db.accounts();
    for a in &accs {
        let id = a["puuid"].as_str().unwrap_or_default();
        let label = format!("{} #{}", a["name"].as_str().unwrap_or_default(), a["tag"].as_str().unwrap_or_default());
        m.append(&CheckMenuItem::with_id(app, format!("sw:{id}"), label, true, me.as_deref() == Some(id), None::<&str>)?)?;
    }
    if !accs.is_empty() {
        m.append(&PredefinedMenuItem::separator(app)?)?;
    }
    m.append(&MenuItem::with_id(app, "open", "Open Tear", true, None::<&str>)?)?;
    m.append(&MenuItem::with_id(app, "quit", "Quit Tear", true, None::<&str>)?)?;
    Ok(m)
}

pub fn rebuild(app: &AppHandle) {
    if let (Some(t), Ok(m)) = (app.tray_by_id(ID), menu(app)) {
        let _ = t.set_menu(Some(m));
    }
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let m = Menu::with_items(app, &[&MenuItem::with_id(app, "open", "Open Tear", true, None::<&str>)?, &MenuItem::with_id(app, "quit", "Quit Tear", true, None::<&str>)?])?;
    TrayIconBuilder::with_id(ID)
        .icon(app.default_window_icon().cloned().ok_or(tauri::Error::InvalidIcon(std::io::Error::other("icon")))?)
        .tooltip("Tear")
        .menu(&m)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, e| match e.id().as_ref() {
            "open" => show(app),
            "quit" => app.exit(0),
            id => {
                if let Some(p) = id.strip_prefix("sw:") {
                    show(app);
                    let _ = app.emit("tray-switch", p.to_string());
                }
                // Häkchen wieder auf den aktiven Account setzen, bis der Wechsel fertig ist
                rebuild(app);
            }
        })
        .on_tray_icon_event(|t, e| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                show(t.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}
