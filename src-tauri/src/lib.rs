mod capture;
mod credentials;
pub mod migrations;
mod oauth;

use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Manager, State, WindowEvent};
use tauri_plugin_sql::Builder as SqlBuilder;

const DEFAULT_CAPTURE_SHORTCUT: &str = "Ctrl+Shift+Space";

struct CaptureShortcutState(Mutex<Option<String>>);

pub fn sqlite_plugin(
) -> tauri::plugin::TauriPlugin<tauri::Wry, Option<tauri_plugin_sql::PluginConfig>> {
    SqlBuilder::default()
        .add_migrations("sqlite:aria.db", migrations::get_migrations())
        .build()
}

#[tauri::command]
fn set_capture_shortcut(
    app: tauri::AppHandle,
    state: State<'_, CaptureShortcutState>,
    shortcut: String,
) -> Result<String, String> {
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

    let candidate = shortcut
        .parse::<Shortcut>()
        .map_err(|error| format!("invalid shortcut '{shortcut}': {error:?}"))?;
    let previous_text = state
        .0
        .lock()
        .map_err(|_| "shortcut state poisoned".to_string())?
        .clone();
    if previous_text.as_deref() == Some(shortcut.as_str()) {
        return Ok(shortcut);
    }

    app.global_shortcut()
        .register(candidate)
        .map_err(|error| error.to_string())?;
    if let Some(previous_text) = previous_text {
        let previous = previous_text
            .parse::<Shortcut>()
            .map_err(|error| error.to_string())?;
        if let Err(error) = app.global_shortcut().unregister(previous) {
            let _ = app.global_shortcut().unregister(candidate);
            return Err(error.to_string());
        }
    }
    *state
        .0
        .lock()
        .map_err(|_| "shortcut state poisoned".to_string())? = Some(shortcut.clone());
    Ok(shortcut)
}

#[tauri::command]
fn get_capture_shortcut(state: State<'_, CaptureShortcutState>) -> Result<Option<String>, String> {
    state
        .0
        .lock()
        .map(|value| value.clone())
        .map_err(|_| "shortcut state poisoned".to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(sqlite_plugin())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .manage(CaptureShortcutState(Mutex::new(None)))
        .invoke_handler(tauri::generate_handler![
            capture::capture_save,
            oauth::connect_google_calendar,
            oauth::google_calendar_authenticated,
            oauth::disconnect_google_calendar,
            oauth::get_google_calendar_events,
            oauth::create_google_calendar_event,
            oauth::update_google_calendar_event,
            oauth::delete_google_calendar_event,
            set_capture_shortcut,
            get_capture_shortcut,
        ])
        .setup(|app| {
            #[cfg(desktop)]
            {
                use tauri_plugin_global_shortcut::{
                    Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState,
                };
                let shortcut =
                    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space);
                app.handle().plugin(
                    tauri_plugin_global_shortcut::Builder::new()
                        // The app only ever registers one shortcut (quick capture), so the
                        // handler acts on whichever shortcut is registered instead of
                        // comparing against the compile-time default — that comparison is
                        // what made runtime re-registration impossible.
                        .with_handler(|app, _shortcut, event| {
                            if let ShortcutState::Pressed = event.state() {
                                if let Some(window) = app.get_webview_window("capture") {
                                    let _ = window.show();
                                    let _ = window.set_focus();
                                }
                            }
                        })
                        .build(),
                )?;
                match app.global_shortcut().register(shortcut) {
                    Ok(()) => {
                        if let Ok(mut active) = app.state::<CaptureShortcutState>().0.lock() {
                            *active = Some(DEFAULT_CAPTURE_SHORTCUT.to_string());
                        }
                    }
                    Err(error) => {
                        eprintln!("Quick Capture shortcut unavailable at startup: {error}")
                    }
                }
                app.handle().plugin(tauri_plugin_autostart::init(
                    tauri_plugin_autostart::MacosLauncher::LaunchAgent,
                    None,
                ))?;
            }

            let show_i = MenuItem::with_id(app, "show", "Show Aria", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_i, &quit_i])?;

            let _tray = TrayIconBuilder::with_id("main-tray")
                .tooltip("Aria")
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                        }
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                        }
                    }
                })
                .build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                // Both windows hide instead of close (app stays in tray)
                if window.label() == "main" || window.label() == "capture" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
