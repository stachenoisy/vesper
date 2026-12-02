# Architecture Overview

Vesper is structured around a strict **Rust-authoritative state machine** inside a Tauri v2 desktop shell targeting **Windows 11 x64**. The React 19 frontend acts purely as a hardware-accelerated glassmorphic presentation layer that invokes typed Tauri commands and reacts to broadcast events (`vesper://state-sync`, `vesper://telemetry`, `vesper://settings-sync`), ensuring countdown precision, system monitoring, and Win32 power execution never stall when UI windows are hidden or minimized to the system tray.

## System Topology

```mermaid
flowchart LR
    subgraph Frontend ["React 19 + Motion + Tailwind v4 (3 Windows)"]
        Main["main (460x580)\nSetup, Clock, Smart, Settings"]
        Pill["pill (320x64)\nAlways-on-top Capsule"]
        Snooze["snooze (420x150)\n60s Warning Overlay"]
    end

    subgraph IPC ["Tauri v2 IPC & Events"]
        Cmds["#[tauri::command] Handlers"]
        Events["vesper://state-sync\nvesper://telemetry\nvesper://settings-sync"]
    end

    subgraph RustCore ["Rust Backend (src-tauri/src/)"]
        State["state.rs\nAppState & Generation Counter"]
        Engine["lib.rs\n1 Hz Tokio Engine Loop"]
        Monitors["monitors.rs\nsysinfo + Win32 PDH GPU"]
        Power["power.rs\nRAII Privileges & Detached OS Thread"]
        Glass["glass.rs\nSWCA Acrylic + DWM Chrome"]
        Tray["tray.rs & settings.rs\nSystem Tray & settings.json"]
    end

    Main -->|invoke| Cmds
    Pill -->|invoke| Cmds
    Snooze -->|invoke| Cmds
    Cmds --> State
    Engine -->|tick & evaluate| State
    Engine --> Monitors
    State -->|sync_ui_and_tray| Events
    Events --> Main
    Events --> Pill
    Events --> Snooze
    Engine -->|dispatch_power_trigger| Power
    Engine --> Tray
    Glass --> Main
```

## Execution State Machine

1. **Idle (`TimerPhase::Idle`):** No active timer or monitor. Telemetry polling is paused unless the user is viewing the **Smart** tab (`set_telemetry_active(true)`).
2. **Countdown (`TimerPhase::Countdown`):** Driven by a `1 Hz` `tokio::time::interval` loop (`MissedTickBehavior::Delay`) used by both **Timer** and **Clock** schedules. Updates Windows 11 taskbar progress (`ProgressBarStatus::Normal` or `Paused`) and tray status text.
3. **Monitoring (`TimerPhase::Monitoring`):** Samples network I/O, CPU utilization, Windows PDH GPU utilization, and target process liveness once per second.
4. **Snooze Warning (`TimerPhase::SnoozeWarning`):** Triggered automatically at `60` seconds remaining (when `showSnoozeWarning` is enabled in preferences) or immediately when a Smart Trigger fires. Displays the always-on-top `snooze` window with a crimson taskbar alert (`ProgressBarStatus::Error`).
5. **Dispatch & Reset (`dispatch_power_trigger`):** Atomically resets `AppState` to `Idle`, emits `vesper://state-sync`, hides the `snooze` overlay, clears taskbar progress, and spawns a detached OS thread (`vesper-power-action`) protected by an atomic `generation` counter so late thread errors cannot corrupt a newer timer run.

## Key Modules (`src-tauri/src/`)

| Module | Responsibility |
| :--- | :--- |
| [`lib.rs`](../src-tauri/src/lib.rs) | App bootstrap, `#[tauri::command]` endpoints, single-instance guard, `1 Hz` Tokio engine loop, taskbar progress sync, and multi-window orchestration. |
| [`state.rs`](../src-tauri/src/state.rs) | `AppState`, `PowerAction`, `TriggerMode`, `TimerPhase`, `SmartTriggerConfig`, `TelemetrySnapshot`, and unit-tested transition rules. |
| [`monitors.rs`](../src-tauri/src/monitors.rs) | `SystemMonitor` using `sysinfo` (CPU, NIC RX/TX bytes, `.exe` process list) plus a safe RAII `PdhGpuMonitor` querying `\GPU Engine(*)\Utilization Percentage` across LUID engines. |
| [`power.rs`](../src-tauri/src/power.rs) | Win32 power execution (`InitiateSystemShutdownExW`, `SetSuspendState`, `LockWorkStation`, `PostMessageW`), RAII `OwnedHandle` cleanup for `SE_SHUTDOWN_NAME` / `SeShutdownPrivilege`, and debug-only `dry_run` simulation. |
| [`glass.rs`](../src-tauri/src/glass.rs) | Native Windows 11 Acrylic compositing via `SetWindowCompositionAttribute` (`ACCENT_ENABLE_ACRYLICBLURBEHIND`, tint `(10, 12, 18, 22)`) with `window_vibrancy::apply_acrylic` fallback, plus `DWMWA_WINDOW_CORNER_PREFERENCE` (`DWMWCP_ROUND`) and `Low GPU Mode` toggling. |
| [`tray.rs`](../src-tauri/src/tray.rs) | Persistent system tray icon (`vesper-tray`) with live tooltip/status text, quick `15m` / `30m` / `1h` presets, pill toggle, timer cancel, and quit controls. |
| [`settings.rs`](../src-tauri/src/settings.rs) | Persistent `UserSettings` (`show_snooze_warning`, `low_gpu_mode`) stored as JSON under Tauri's `app_config_dir()/settings.json`. |

## Multi-Window Architecture

| Window Label | Dimensions | Role & Window Attributes |
| :--- | :--- | :--- |
| `main` | `460 x 580` | Primary frameless, transparent, centered control panel (`index.html`). Uses `startWindowDrag` on non-interactive headers/drag pills. |
| `pill` | `320 x 64` | Always-on-top (`skipTaskbar: true`) mini capsule (`index.html?window=pill`) anchored top-center (`12px` scaled margin). Collapses to `172 x 42` at rest and expands smoothly to `302 x 46` on pointer hover. |
| `snooze` | `420 x 150` | Always-on-top (`skipTaskbar: true`) 60-second warning overlay (`index.html?window=snooze`) positioned dynamically bottom-center above the taskbar (`14px` scaled margin) with `Space` (`+15m`) and `Esc` (`Cancel`) hotkeys. |

## Security & Privilege Model

- **Zero Shell Spawning:** System power state transitions call typed Win32 APIs directly via the `windows` crate (never `cmd.exe`, `powershell.exe`, or `shutdown.exe` subprocesses).
- **Scoped Capabilities:** [`src-tauri/capabilities/default.json`](../src-tauri/capabilities/default.json) grants minimal Tauri core/event/window permissions strictly to `["main", "pill", "snooze"]`.
- **Single-Instance Enforcement:** `tauri-plugin-single-instance` prevents duplicate background timers from colliding on the same machine and refocuses the active window on secondary launches.
- **Safe Debug Dry-Run:** `cfg!(debug_assertions) && dry_run` guarantees release binaries (`Vesper.exe`) execute real power actions when triggered while debug builds safely simulate actions in memory.

## Directory Layout

```text
vesper/
├── src/                        # React 19 + TypeScript + Tailwind v4 UI
│   ├── components/
│   │   ├── main/               # MainWindow, TimerTab, ClockTab, SmartTab, ActiveView
│   │   ├── pill/               # FloatingPillWindow compact capsule
│   │   ├── snooze/             # SnoozeOverlayWindow 60s alert dialog
│   │   └── ui/                 # GlassPrimitives (switches, sliders, tooltips)
│   ├── hooks/useVesperState.ts # Shared IPC state + telemetry listener hook
│   └── lib/                    # Action metadata, formatting utils, Tauri invoke wrappers
├── src-tauri/
│   ├── capabilities/           # Scoped Tauri v2 capability manifest
│   ├── icons/                  # Windows .ico and multi-resolution PNG assets
│   └── src/                    # Rust engine (lib, state, monitors, power, glass, tray, settings)
├── docs/                       # Documentation and UI preview assets
└── .github/workflows/          # CI verification and automated Windows release pipelines
```
