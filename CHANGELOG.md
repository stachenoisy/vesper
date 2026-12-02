# Changelog

All notable changes to **Vesper** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-02

### Added
- **Multi-Window Tauri v2 + React 19 UI:**
  - Frameless `main` window (`460x580`) with Timer, Clock, and Smart trigger tabs morphing into an active circular countdown view.
  - Always-on-top `pill` floating capsule (`320x64`) with hover expansion, quick `+15m`, pause/resume, cancel, and window restore.
  - Bottom-center `snooze` warning glass overlay (`420x150`) appearing automatically at `<= 60s` with `Space` (`+15m`) and `Esc` (`Cancel`) shortcuts.
- **Native Windows 11 Liquid Glass (`src-tauri/src/glass.rs`):**
  - Win32 `SetWindowCompositionAttribute` Acrylic blur composition paired with DWM rounded corners (`DWMWCP_ROUND`) and persisted `Low GPU Mode`.
- **Detached Win32 Power Execution (`src-tauri/src/power.rs`):**
  - Non-blocking execution for `Shut Down`, `Restart`, `Sleep`, `Hibernate`, `Lock`, and `Display Off` with optional `Force Close` and debug `dry_run` safety.
- **Real-Time Rust Telemetry & Smart Triggers (`src-tauri/src/monitors.rs`):**
  - `Network Idle` (Total / Download / Upload `KB/s`), `CPU / GPU Idle` (via `sysinfo` and Windows PDH `\GPU Engine(*)\Utilization Percentage`), and `App Exit Watchdog` (`.exe` process monitor).
- **System Integration & CI/CD:**
  - System tray quick presets and controls (`tray.rs`), Windows 11 taskbar progress bar states, single-instance focus handoff, `settings.json` persistence, and automated portable release workflows (`ci.yml`, `release.yml`, `tag-release.yml`).
