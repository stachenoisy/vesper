mod glass;
mod monitors;
mod power;
mod settings;
mod state;
mod tray;

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use tauri::window::{ProgressBarState, ProgressBarStatus};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, Position, State, WindowEvent};
use tokio::time::MissedTickBehavior;

use monitors::{evaluate_smart_trigger, SmartTriggerEval, SystemMonitor};
use settings::UserSettings;
use state::{
    AppState, AppStateSnapshot, PowerAction, ProcessInfo, SmartTriggerConfig, TelemetrySnapshot,
    TickOutcome, TimerPhase, TriggerMode,
};

pub type SharedState = Arc<Mutex<AppState>>;
pub type SharedSettings = Arc<Mutex<UserSettings>>;

pub struct TelemetryActiveFlag(pub AtomicBool);
pub struct EngineGeneration(pub AtomicU64);

pub(crate) fn bump_generation(app: &AppHandle) -> u64 {
    app.try_state::<EngineGeneration>()
        .map(|gen| gen.0.fetch_add(1, Ordering::SeqCst).wrapping_add(1))
        .unwrap_or(0)
}

fn current_generation(app: &AppHandle) -> u64 {
    app.try_state::<EngineGeneration>()
        .map(|gen| gen.0.load(Ordering::SeqCst))
        .unwrap_or(0)
}

const EVENT_STATE_SYNC: &str = "vesper://state-sync";
const EVENT_TELEMETRY: &str = "vesper://telemetry";
const EVENT_SETTINGS_SYNC: &str = "vesper://settings-sync";

fn position_pill_window(app: &AppHandle) {
    let Some(pill) = app.get_webview_window("pill") else {
        return;
    };
    let Ok(Some(monitor)) = pill.primary_monitor() else {
        return;
    };

    let scale = monitor.scale_factor();
    let work_area = monitor.work_area();
    let pill_width_px = (320.0 * scale).round() as i32;
    let top_margin_px = (12.0 * scale).round() as i32;

    let x = work_area.position.x + ((work_area.size.width as i32 - pill_width_px) / 2);
    let y = work_area.position.y + top_margin_px;
    let _ = pill.set_position(Position::Physical(PhysicalPosition::new(x, y)));
}

fn position_snooze_window(app: &AppHandle) {
    let Some(snooze) = app.get_webview_window("snooze") else {
        return;
    };
    let Ok(Some(monitor)) = snooze.primary_monitor() else {
        return;
    };

    let scale = monitor.scale_factor();
    let work_area = monitor.work_area();
    let snooze_width_px = (420.0 * scale).round() as i32;
    let snooze_height_px = (150.0 * scale).round() as i32;
    let bottom_margin_px = (14.0 * scale).round() as i32;

    let x = work_area.position.x + ((work_area.size.width as i32 - snooze_width_px) / 2);
    let y =
        work_area.position.y + work_area.size.height as i32 - snooze_height_px - bottom_margin_px;
    let _ = snooze.set_position(Position::Physical(PhysicalPosition::new(x, y)));
}

fn update_taskbar_progress(app: &AppHandle, snapshot: &AppStateSnapshot) {
    let Some(main_win) = app.get_webview_window("main") else {
        return;
    };

    let pb_state = match snapshot.phase {
        TimerPhase::Idle | TimerPhase::Executed => ProgressBarState {
            status: Some(ProgressBarStatus::None),
            progress: None,
        },
        TimerPhase::Monitoring => ProgressBarState {
            status: Some(ProgressBarStatus::Indeterminate),
            progress: None,
        },
        TimerPhase::Countdown | TimerPhase::SnoozeWarning => {
            let total = snapshot.total_seconds.max(1);
            let elapsed = total.saturating_sub(snapshot.remaining_seconds);
            let pct = ((elapsed * 100) / total).clamp(1, 100);

            let status = if snapshot.is_paused {
                ProgressBarStatus::Paused
            } else if snapshot.phase == TimerPhase::SnoozeWarning
                || snapshot.remaining_seconds <= 60
            {
                ProgressBarStatus::Error
            } else if snapshot.remaining_seconds.saturating_mul(100) <= total.saturating_mul(25) {
                ProgressBarStatus::Paused
            } else {
                ProgressBarStatus::Normal
            };

            ProgressBarState {
                status: Some(status),
                progress: Some(pct),
            }
        }
    };

    let _ = main_win.set_progress_bar(pb_state);
}

fn current_show_snooze_warning(app: &AppHandle) -> bool {
    app.try_state::<SharedSettings>()
        .map(|s| {
            s.lock()
                .expect("UserSettings mutex poisoned")
                .show_snooze_warning
        })
        .unwrap_or(true)
}

pub(crate) fn sync_ui_and_tray(app: &AppHandle, snapshot: &AppStateSnapshot) {
    update_taskbar_progress(app, snapshot);
    let show_snooze_enabled = current_show_snooze_warning(app);

    if let Some(snooze_win) = app.get_webview_window("snooze") {
        let currently_visible = snooze_win.is_visible().unwrap_or(false);
        let should_show = snapshot.snooze_visible && show_snooze_enabled;
        if should_show {
            if !currently_visible {
                position_snooze_window(app);
                let _ = snooze_win.show();
                let _ = snooze_win.set_focus();
            }
        } else if currently_visible {
            let _ = snooze_win.hide();
        }
    }

    if let Some(pill_win) = app.get_webview_window("pill") {
        let currently_visible = pill_win.is_visible().unwrap_or(false);
        if snapshot.pill_visible && !currently_visible {
            let _ = pill_win.show();
        } else if !snapshot.pill_visible && currently_visible {
            let _ = pill_win.hide();
        }
    }

    let _ = app.emit(EVENT_STATE_SYNC, snapshot);
    tray::update_tray_status(app, snapshot);
}

fn spawn_engine_loop(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut monitor = SystemMonitor::new();
        let mut interval = tokio::time::interval(Duration::from_secs(1));
        interval.set_missed_tick_behavior(MissedTickBehavior::Delay);
        interval.tick().await;
        let mut last_sample_at = Instant::now();
        let mut was_sampling = false;

        loop {
            interval.tick().await;
            let now = Instant::now();
            let elapsed_secs = now.duration_since(last_sample_at).as_secs_f64();
            last_sample_at = now;

            let telemetry_view_active = app
                .try_state::<TelemetryActiveFlag>()
                .map(|flag| flag.0.load(Ordering::Relaxed))
                .unwrap_or(false);

            let (is_monitoring, watch_process, is_countdown_active) = {
                let state_handle = app.state::<SharedState>();
                let guard = state_handle.lock().expect("AppState mutex poisoned");
                let monitoring = guard.phase == TimerPhase::Monitoring;
                let watch = if monitoring && guard.smart_config.process_enabled {
                    guard.smart_config.target_process_name.clone()
                } else {
                    None
                };
                let countdown = matches!(
                    guard.phase,
                    TimerPhase::Countdown | TimerPhase::SnoozeWarning
                ) && !guard.is_paused;
                (monitoring, watch, countdown)
            };

            let should_sample = telemetry_view_active || is_monitoring;
            let show_snooze_warning = current_show_snooze_warning(&app);

            if !should_sample {
                was_sampling = false;

                if !is_countdown_active {
                    continue;
                }

                let tick_outcome = {
                    let state_handle = app.state::<SharedState>();
                    let mut guard = state_handle.lock().expect("AppState mutex poisoned");
                    guard.tick_one_second(show_snooze_warning)
                };

                handle_tick_outcome(&app, tick_outcome);
                continue;
            }

            if !was_sampling {
                monitor.prime_baseline();
                was_sampling = true;
            }

            let sample = monitor.sample(elapsed_secs, watch_process.as_deref());

            let (tick_outcome, telemetry, snapshot_after_tick) = {
                let state_handle = app.state::<SharedState>();
                let mut guard = state_handle.lock().expect("AppState mutex poisoned");

                let eval = evaluate_smart_trigger(&mut guard, &sample, show_snooze_warning);
                let (streak, required, outcome) = match eval {
                    SmartTriggerEval::Idle { streak, required } => {
                        (streak, required, guard.tick_one_second(show_snooze_warning))
                    }
                    SmartTriggerEval::EnteredSnoozeWarning { streak, required } => {
                        (streak, required, TickOutcome::EnteredSnoozeWarning)
                    }
                    SmartTriggerEval::ExecuteImmediately {
                        action,
                        force_close,
                        dry_run,
                    } => (
                        0,
                        0,
                        TickOutcome::TriggerAction {
                            action,
                            force_close,
                            dry_run,
                        },
                    ),
                };

                let telemetry = TelemetrySnapshot {
                    network_rx_kbps: sample.rx_kbps,
                    network_tx_kbps: sample.tx_kbps,
                    network_total_kbps: sample.total_kbps,
                    cpu_usage_percent: sample.cpu_usage_percent,
                    gpu_usage_percent: sample.gpu_usage_percent,
                    target_process_running: sample.target_process_running,
                    idle_streak_seconds: streak,
                    idle_required_seconds: required,
                    network_idle_streak: guard.network_idle_streak,
                    cpu_idle_streak: guard.cpu_idle_streak,
                };

                (outcome, telemetry, guard.snapshot())
            };

            let _ = app.emit(EVENT_TELEMETRY, &telemetry);

            match tick_outcome {
                TickOutcome::NoOp => {}
                TickOutcome::Ticked | TickOutcome::EnteredSnoozeWarning => {
                    sync_ui_and_tray(&app, &snapshot_after_tick);
                }
                TickOutcome::TriggerAction { .. } => {
                    handle_tick_outcome(&app, tick_outcome);
                }
            }
        }
    });
}

fn dispatch_power_trigger(
    app: &AppHandle,
    state: &SharedState,
    action: PowerAction,
    force_close: bool,
    dry_run: bool,
) -> AppStateSnapshot {
    let is_dry = cfg!(debug_assertions) && dry_run;
    let generation = current_generation(app);

    // 1) FIRST: Reset global state to Idle before spawning any Win32 action.
    let idle_snapshot = {
        let mut guard = state.lock().expect("AppState mutex poisoned");
        guard.reset_to_idle();
        guard.last_error = None;
        guard.last_execution_message = Some(if is_dry {
            format!(
                "[DRY RUN] Simulated {} (force_close={})",
                action.display_label(),
                force_close
            )
        } else {
            format!("Executed {}", action.display_label())
        });
        guard.snapshot()
    };

    // 2) SECOND: Immediately emit `vesper://state-sync`, hide snooze, and clear taskbar progress.
    sync_ui_and_tray(app, &idle_snapshot);

    // 3) THIRD: Spawn a completely detached OS thread to execute the Win32 power action.
    if !is_dry {
        let app_for_err = app.clone();
        power::spawn_power_action_detached(action, force_close, move |err_msg| {
            if current_generation(&app_for_err) != generation {
                return;
            }
            if let Some(shared) = app_for_err.try_state::<SharedState>() {
                let err_snapshot = {
                    let mut guard = shared.lock().expect("AppState mutex poisoned");
                    guard.last_execution_message = None;
                    guard.last_error = Some(err_msg);
                    guard.snapshot()
                };
                sync_ui_and_tray(&app_for_err, &err_snapshot);
            }
        });
    }

    idle_snapshot
}

fn handle_tick_outcome(app: &AppHandle, tick_outcome: TickOutcome) {
    match tick_outcome {
        TickOutcome::TriggerAction {
            action,
            force_close,
            dry_run,
        } => {
            let state_handle = app.state::<SharedState>();
            dispatch_power_trigger(app, state_handle.inner(), action, force_close, dry_run);
        }
        TickOutcome::Ticked | TickOutcome::EnteredSnoozeWarning => {
            let snapshot = {
                let state_handle = app.state::<SharedState>();
                let guard = state_handle.lock().expect("AppState mutex poisoned");
                guard.snapshot()
            };
            sync_ui_and_tray(app, &snapshot);
        }
        TickOutcome::NoOp => {}
    }
}

#[tauri::command]
fn get_state(state: State<'_, SharedState>) -> AppStateSnapshot {
    let guard = state.lock().expect("AppState mutex poisoned");
    guard.snapshot()
}

#[tauri::command]
fn get_settings(settings_state: State<'_, SharedSettings>) -> UserSettings {
    *settings_state.lock().expect("UserSettings mutex poisoned")
}

#[tauri::command]
fn update_settings(
    app: AppHandle,
    settings_state: State<'_, SharedSettings>,
    app_state: State<'_, SharedState>,
    show_snooze_warning: Option<bool>,
    low_gpu_mode: Option<bool>,
) -> Result<UserSettings, String> {
    let updated = {
        let mut guard = settings_state.lock().expect("UserSettings mutex poisoned");
        if let Some(show) = show_snooze_warning {
            guard.show_snooze_warning = show;
        }
        if let Some(low) = low_gpu_mode {
            guard.low_gpu_mode = low;
        }
        *guard
    };

    settings::save_settings(&app, &updated)?;

    if let Some(main_win) = app.get_webview_window("main") {
        if updated.low_gpu_mode {
            let _ = glass::clear_acrylic_effect(&main_win);
            let _ = glass::apply_main_window_chrome_only(&main_win);
        } else {
            let _ = glass::apply_main_window_glass(&main_win);
        }
    }

    if !updated.show_snooze_warning {
        let snapshot = {
            let mut guard = app_state.lock().expect("AppState mutex poisoned");
            if guard.phase == TimerPhase::SnoozeWarning {
                guard.phase = TimerPhase::Countdown;
            }
            guard.snooze_visible = false;
            guard.snapshot()
        };
        sync_ui_and_tray(&app, &snapshot);
    }

    let _ = app.emit(EVENT_SETTINGS_SYNC, updated);
    Ok(updated)
}

#[tauri::command]
fn set_telemetry_active(flag: State<'_, TelemetryActiveFlag>, active: bool) {
    flag.0.store(active, Ordering::Relaxed);
}

#[tauri::command]
fn start_timer(
    app: AppHandle,
    state: State<'_, SharedState>,
    settings_state: State<'_, SharedSettings>,
    duration_seconds: u64,
    action: PowerAction,
    force_close: bool,
) -> AppStateSnapshot {
    bump_generation(&app);
    let show_snooze_warning = settings_state
        .lock()
        .expect("UserSettings mutex poisoned")
        .show_snooze_warning;
    let snapshot = {
        let mut guard = state.lock().expect("AppState mutex poisoned");
        guard.start_countdown(duration_seconds, action, force_close, show_snooze_warning);
        guard.snapshot()
    };
    sync_ui_and_tray(&app, &snapshot);
    snapshot
}

#[tauri::command]
fn start_clock_schedule(
    app: AppHandle,
    state: State<'_, SharedState>,
    settings_state: State<'_, SharedSettings>,
    duration_seconds: u64,
    scheduled_time_label: String,
    action: PowerAction,
    force_close: bool,
) -> AppStateSnapshot {
    bump_generation(&app);
    let show_snooze_warning = settings_state
        .lock()
        .expect("UserSettings mutex poisoned")
        .show_snooze_warning;
    let snapshot = {
        let mut guard = state.lock().expect("AppState mutex poisoned");
        guard.start_clock_schedule(
            duration_seconds,
            scheduled_time_label,
            action,
            force_close,
            show_snooze_warning,
        );
        guard.snapshot()
    };
    sync_ui_and_tray(&app, &snapshot);
    snapshot
}

#[tauri::command]
fn start_smart_trigger(
    app: AppHandle,
    state: State<'_, SharedState>,
    mode: TriggerMode,
    action: PowerAction,
    force_close: bool,
    config: SmartTriggerConfig,
) -> Result<AppStateSnapshot, String> {
    let snapshot = {
        let mut guard = state.lock().expect("AppState mutex poisoned");
        guard.start_smart_trigger(mode, action, force_close, config)?;
        guard.snapshot()
    };
    bump_generation(&app);
    sync_ui_and_tray(&app, &snapshot);
    Ok(snapshot)
}

#[tauri::command]
fn pause_resume_timer(app: AppHandle, state: State<'_, SharedState>) -> AppStateSnapshot {
    let snapshot = {
        let mut guard = state.lock().expect("AppState mutex poisoned");
        guard.toggle_pause();
        guard.snapshot()
    };
    sync_ui_and_tray(&app, &snapshot);
    snapshot
}

#[tauri::command]
fn extend_timer(
    app: AppHandle,
    state: State<'_, SharedState>,
    settings_state: State<'_, SharedSettings>,
    extra_seconds: u64,
) -> AppStateSnapshot {
    let show_snooze_warning = settings_state
        .lock()
        .expect("UserSettings mutex poisoned")
        .show_snooze_warning;
    let snapshot = {
        let mut guard = state.lock().expect("AppState mutex poisoned");
        guard.snooze(extra_seconds, show_snooze_warning);
        guard.snapshot()
    };
    sync_ui_and_tray(&app, &snapshot);
    snapshot
}

#[tauri::command]
fn cancel_timer(app: AppHandle, state: State<'_, SharedState>) -> AppStateSnapshot {
    bump_generation(&app);
    let snapshot = {
        let mut guard = state.lock().expect("AppState mutex poisoned");
        guard.cancel();
        guard.snapshot()
    };
    sync_ui_and_tray(&app, &snapshot);
    snapshot
}

#[tauri::command]
fn update_preferences(
    app: AppHandle,
    state: State<'_, SharedState>,
    action: Option<PowerAction>,
    force_close: Option<bool>,
    dry_run: Option<bool>,
    smart_config: Option<SmartTriggerConfig>,
) -> AppStateSnapshot {
    let snapshot = {
        let mut guard = state.lock().expect("AppState mutex poisoned");
        if let Some(act) = action {
            guard.action = act;
        }
        if let Some(fc) = force_close {
            guard.force_close = fc;
        }
        if cfg!(debug_assertions) {
            if let Some(dr) = dry_run {
                guard.dry_run = dr;
            }
        }
        if let Some(cfg) = smart_config {
            guard.smart_config = cfg;
        }
        guard.snapshot()
    };
    sync_ui_and_tray(&app, &snapshot);
    snapshot
}

#[tauri::command]
fn toggle_pill_window(
    app: AppHandle,
    state: State<'_, SharedState>,
    visible: Option<bool>,
) -> AppStateSnapshot {
    let snapshot = {
        let mut guard = state.lock().expect("AppState mutex poisoned");
        guard.pill_visible = visible.unwrap_or(!guard.pill_visible);
        guard.snapshot()
    };
    sync_ui_and_tray(&app, &snapshot);
    snapshot
}

#[tauri::command]
fn hide_to_tray(app: AppHandle) {
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.hide();
    }
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.set_progress_bar(ProgressBarState {
            status: Some(ProgressBarStatus::None),
            progress: None,
        });
    }
    for label in ["pill", "snooze"] {
        if let Some(win) = app.get_webview_window(label) {
            let _ = win.hide();
        }
    }
    app.exit(0);
}

pub(crate) fn reveal_main_window(app: &AppHandle) {
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.unminimize();
        let _ = main_win.show();
        let low_gpu = app
            .try_state::<SharedSettings>()
            .map(|s| s.lock().expect("UserSettings mutex poisoned").low_gpu_mode)
            .unwrap_or(false);
        if low_gpu {
            let _ = glass::apply_main_window_chrome_only(&main_win);
        } else {
            let _ = glass::apply_main_window_glass(&main_win);
        }
        let _ = main_win.set_focus();
    }
}

#[tauri::command]
fn show_main_window(app: AppHandle) {
    reveal_main_window(&app);
}

#[tauri::command]
async fn list_running_processes() -> Result<Vec<ProcessInfo>, String> {
    tokio::task::spawn_blocking(monitors::list_running_processes)
        .await
        .map_err(|e| format!("Failed to list processes: {e}"))
}

#[tauri::command]
fn trigger_power_now(
    app: AppHandle,
    state: State<'_, SharedState>,
    action: PowerAction,
    force_close: bool,
) -> Result<AppStateSnapshot, String> {
    bump_generation(&app);
    let dry_run = {
        let guard = state.lock().expect("AppState mutex poisoned");
        cfg!(debug_assertions) && guard.dry_run
    };

    Ok(dispatch_power_trigger(
        &app,
        state.inner(),
        action,
        force_close,
        dry_run,
    ))
}

#[tauri::command]
fn set_native_vibrancy(app: AppHandle, enabled: bool) -> Result<(), String> {
    let Some(main_win) = app.get_webview_window("main") else {
        return Err("Main window not found".to_string());
    };

    if enabled {
        glass::apply_main_window_glass(&main_win)?;
    } else {
        glass::clear_acrylic_effect(&main_win)?;
    }

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let shared_state: SharedState = Arc::new(Mutex::new(AppState::default()));

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            reveal_main_window(app);
        }))
        .manage(shared_state)
        .manage(TelemetryActiveFlag(AtomicBool::new(false)))
        .manage(EngineGeneration(AtomicU64::new(0)))
        .setup(|app| {
            let app_handle = app.handle();
            let initial_settings = settings::load_settings(app_handle);
            let shared_settings: SharedSettings = Arc::new(Mutex::new(initial_settings));
            app.manage(shared_settings);

            position_pill_window(app_handle);
            position_snooze_window(app_handle);

            if let Some(main_win) = app_handle.get_webview_window("main") {
                if initial_settings.low_gpu_mode {
                    let _ = glass::apply_main_window_chrome_only(&main_win);
                    let _ = glass::clear_acrylic_effect(&main_win);
                } else {
                    let _ = glass::apply_main_window_glass(&main_win);
                }
            }

            tray::setup_tray(app_handle)?;

            let initial_snapshot = {
                let state_handle = app_handle.state::<SharedState>();
                let guard = state_handle.lock().expect("AppState mutex poisoned");
                guard.snapshot()
            };
            sync_ui_and_tray(app_handle, &initial_snapshot);
            spawn_engine_loop(app_handle.clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let label = window.label().to_string();
                let app = window.app_handle();

                if label == "main" {
                    if let Some(main_win) = app.get_webview_window("main") {
                        let _ = main_win.set_progress_bar(ProgressBarState {
                            status: Some(ProgressBarStatus::None),
                            progress: None,
                        });
                    }
                    app.exit(0);
                    return;
                }

                api.prevent_close();
                let _ = window.hide();

                if label == "pill" || label == "snooze" {
                    let snapshot = {
                        let state_handle = app.state::<SharedState>();
                        let mut guard = state_handle.lock().expect("AppState mutex poisoned");
                        if label == "pill" {
                            guard.pill_visible = false;
                        } else {
                            guard.snooze_visible = false;
                        }
                        guard.snapshot()
                    };
                    sync_ui_and_tray(app, &snapshot);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_state,
            get_settings,
            update_settings,
            set_telemetry_active,
            start_timer,
            start_clock_schedule,
            start_smart_trigger,
            pause_resume_timer,
            extend_timer,
            cancel_timer,
            update_preferences,
            toggle_pill_window,
            hide_to_tray,
            quit_app,
            show_main_window,
            list_running_processes,
            trigger_power_now,
            set_native_vibrancy,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Vesper Tauri application");
}
