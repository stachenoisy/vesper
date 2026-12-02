use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Wry};

use crate::state::{AppStateSnapshot, PowerAction};
use crate::{SharedSettings, SharedState};

pub const TRAY_ID: &str = "vesper-tray";

pub struct TrayHandles {
    pub status_item: MenuItem<Wry>,
    pub cancel_item: MenuItem<Wry>,
}

pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let status_item = MenuItem::with_id(
        app,
        "tray_status",
        "Idle - No active timer",
        false,
        None::<&str>,
    )?;
    let preset_15m = MenuItem::with_id(app, "preset_15m", "Quick Preset: 15m", true, None::<&str>)?;
    let preset_30m = MenuItem::with_id(app, "preset_30m", "Quick Preset: 30m", true, None::<&str>)?;
    let preset_1h = MenuItem::with_id(app, "preset_1h", "Quick Preset: 1h", true, None::<&str>)?;
    let toggle_pill_item = MenuItem::with_id(
        app,
        "toggle_pill",
        "Toggle Floating Pill",
        true,
        None::<&str>,
    )?;
    let cancel_item = MenuItem::with_id(
        app,
        "cancel_timer",
        "Cancel Active Timer",
        false,
        None::<&str>,
    )?;
    let show_main = MenuItem::with_id(app, "show_main", "Show Vesper", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;

    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let sep3 = PredefinedMenuItem::separator(app)?;

    let menu = Menu::with_items(
        app,
        &[
            &status_item,
            &sep1,
            &preset_15m,
            &preset_30m,
            &preset_1h,
            &sep2,
            &toggle_pill_item,
            &cancel_item,
            &sep3,
            &show_main,
            &quit_item,
        ],
    )?;

    app.manage(TrayHandles {
        status_item,
        cancel_item,
    });

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip("Vesper - Power Timer")
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_main_visibility(tray.app_handle());
            }
        })
        .on_menu_event(|app, event| match event.id().as_ref() {
            "preset_15m" => start_quick_preset(app, 900),
            "preset_30m" => start_quick_preset(app, 1800),
            "preset_1h" => start_quick_preset(app, 3600),
            "toggle_pill" => toggle_pill_visibility(app),
            "cancel_timer" => cancel_active_timer(app),
            "show_main" => show_main_window_internal(app),
            "quit" => app.exit(0),
            _ => {}
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }

    builder.build(app)?;
    Ok(())
}

pub fn update_tray_status(app: &AppHandle, snapshot: &AppStateSnapshot) {
    let status_text = snapshot.tray_status_text();
    let active = snapshot.is_active();

    if let Some(handles) = app.try_state::<TrayHandles>() {
        let _ = handles.status_item.set_text(&status_text);
        let _ = handles.cancel_item.set_enabled(active);
    }

    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let _ = tray.set_tooltip(Some(format!("Vesper - {status_text}")));
    }
}

fn toggle_main_visibility(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let is_visible = window.is_visible().unwrap_or(false);
        let is_minimized = window.is_minimized().unwrap_or(false);
        if is_visible && !is_minimized {
            let _ = window.hide();
        } else {
            crate::reveal_main_window(app);
        }
    }
}

fn show_main_window_internal(app: &AppHandle) {
    crate::reveal_main_window(app);
}

fn start_quick_preset(app: &AppHandle, duration_seconds: u64) {
    crate::bump_generation(app);
    let show_snooze_warning = {
        let settings_handle = app.state::<SharedSettings>();
        let guard = settings_handle.lock().expect("UserSettings mutex poisoned");
        guard.show_snooze_warning
    };
    let snapshot = {
        let state_handle = app.state::<SharedState>();
        let mut guard = state_handle.lock().expect("AppState mutex poisoned");
        let action: PowerAction = guard.action;
        let force_close = guard.force_close;
        guard.start_countdown(duration_seconds, action, force_close, show_snooze_warning);
        guard.snapshot()
    };
    crate::sync_ui_and_tray(app, &snapshot);
}

fn toggle_pill_visibility(app: &AppHandle) {
    let snapshot = {
        let state_handle = app.state::<SharedState>();
        let mut guard = state_handle.lock().expect("AppState mutex poisoned");
        guard.pill_visible = !guard.pill_visible;
        guard.snapshot()
    };
    crate::sync_ui_and_tray(app, &snapshot);
}

fn cancel_active_timer(app: &AppHandle) {
    crate::bump_generation(app);
    let snapshot = {
        let state_handle = app.state::<SharedState>();
        let mut guard = state_handle.lock().expect("AppState mutex poisoned");
        guard.cancel();
        guard.snapshot()
    };
    crate::sync_ui_and_tray(app, &snapshot);
}
