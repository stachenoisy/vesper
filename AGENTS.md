# Vesper — Windows 11 Liquid Glass Power Timer (Tauri v2 + React)

## 1. Project Overview
- **Target OS:** Windows 11 ONLY (64-bit). Do not add macOS/Linux fallbacks that complicate Win32 native calls.
- **Stack:** Tauri v2 (Rust backend) + React 19 + TypeScript + Vite + Tailwind CSS v4.
- **UI & Motion Libraries:** `motion` (Framer Motion), `@number-flow/react`, `lucide-react`, `@radix-ui/react-switch`, `@radix-ui/react-slider`, `@radix-ui/react-tooltip`.
- **Visual Language:** Authentic Apple iOS 26 "Liquid Glass" (layered translucent glass, `backdrop-blur-2xl backdrop-saturate-180`, 1px directional specular inner rim highlights, concentric border radii, spring physics morphing).

## 2. Architecture & Multi-Window Setup (Tauri v2)
Configure 3 dedicated frameless, transparent windows in `src-tauri/tauri.conf.json`:
1. **`main` (`460x580`, resizable: false, decorations: false, transparent: true):** Main setup & active countdown interface.
2. **`pill` (`320x64` max canvas, alwaysOnTop: true, skipTaskbar: true, decorations: false, transparent: true):** Dynamic Floating Pill mini-widget. Compact visual state (~164x40) expands smoothly on hover (~300x52) inside the transparent window bounds so resizing never stutters.
3. **`snooze` (`420x150`, alwaysOnTop: true, skipTaskbar: true, decorations: false, transparent: true):** Last 60-second urgent glass overlay positioned bottom-center above the Windows 11 taskbar.

## 3. Core Features (All Mandatory)
### A. Extended Power Actions (Rust `src-tauri/src/power.rs`)
Support all 6 actions + optional `force_close: bool`:
- **Shut Down:** Win32 `InitiateSystemShutdownExW` (with `SE_SHUTDOWN_NAME` privilege) or `shutdown /s /t 0` (+ `/f` when `force_close` is true).
- **Restart:** `shutdown /r /t 0` (+ `/f` when `force_close` is true).
- **Sleep:** Win32 `SetSuspendState(false, force_close, false)`.
- **Hibernate:** Win32 `SetSuspendState(true, force_close, false)`.
- **Lock:** Win32 `LockWorkStation()`.
- **Display Off:** Win32 `SendMessageW(HWND_BROADCAST, WM_SYSCOMMAND, SC_MONITORPOWER, 2)`.
- Include a `dry_run: bool` development flag in state so testing never accidentally turns off the developer's PC during dev mode.

### B. Smart Triggers (Rust `src-tauri/src/monitors.rs` using `sysinfo` crate)
Background async Tokio task emitting real-time telemetry events (`vesper://telemetry`) every 1 second:
- **Network Idle (Download Finish):** Track aggregate RX+TX throughput (KB/s). Trigger when throughput stays below user threshold (e.g., 100 KB/s) for N consecutive seconds (grace window to avoid false triggers).
- **CPU/GPU Idle (Render Finish):** Track global CPU usage (%) (and optional GPU load via Windows PDH / DXGI if available, clean fallback to CPU). Trigger when load stays below threshold (e.g., 10%) for N consecutive seconds.
- **Process Exit:** Enumerate running user `.exe` processes (deduplicated, sorted by memory/name). Trigger when selected process name no longer exists in the process list.
- When any Smart Trigger condition is met, immediately transition into the **60-Second Snooze Warning** before executing the power action.

### C. Windows 11 Taskbar Progress Bar
- Use Tauri v2 `window.set_progress_bar(ProgressBarState { status, progress })`.
- Update progress percentage every second during countdown:
  - Normal (green): remaining time above 25%
  - Paused (yellow): when user pauses countdown
  - Error (red): final 60 seconds warning phase
  - None: when idle or cancelled.

### D. System Tray Mode
- Use Tauri v2 `TrayIconBuilder` (`tray-icon` feature).
- Minimizing the main window (`-`) hides it to the system tray while keeping active timers/triggers/pill running; clicking Close (`X`) or pressing `Alt+F4` quits Vesper completely.
- Left-click tray icon toggles `main` window visibility.
- Right-click context menu: Status label (e.g., "Shut Down in 42:10"), Quick Presets (`15m`, `30m`, `1h`), `Toggle Floating Pill`, `Cancel Active Timer`, `Quit`.

### E. Dynamic Floating Pill & Last 60s Snooze Overlay
- Both stay synced via Rust shared state (`Arc<Mutex<AppState>>`) and Tauri events (`vesper://state-sync`).
- Snooze overlay auto-shows when remaining time hits `<= 60` seconds and offers one-click `+15m Snooze` and `Cancel`.

## 4. Coding Rules
- Keep ALL timer ticks, smart trigger evaluation, and power execution in Rust — NEVER rely on JS `setInterval` as the source of truth (WebView timers throttle when hidden).
- Use `window-vibrancy` (`apply_acrylic` or `apply_mica` for Win11) carefully; disable native acrylic on `pill` and `snooze` if transparent shaped corners need pure CSS liquid glass without square OS borders.
- Every interactive region inside a `data-tauri-drag-region` MUST stop drag propagation (`data-tauri-drag-region="false"` or non-drag wrapper) so buttons remain clickable.
- Keep `html, body, #root { background: transparent; overflow: hidden; user-select: none; }`.