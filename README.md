<div align="center">
  <img src="src/assets/vesper-icon.png" alt="Vesper" width="96" height="96" />
  <h1>Vesper</h1>
  <p><strong>Windows 11 Liquid Glass Power Timer &amp; Smart Watchdog</strong></p>
  <p>
    <a href="https://github.com/stachenoisy/vesper/actions/workflows/ci.yml">
      <img src="https://github.com/stachenoisy/vesper/actions/workflows/ci.yml/badge.svg" alt="CI" />
    </a>
    <a href="https://github.com/stachenoisy/vesper/actions/workflows/release.yml">
      <img src="https://github.com/stachenoisy/vesper/actions/workflows/release.yml/badge.svg" alt="Release" />
    </a>
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" />
    </a>
    <img src="https://img.shields.io/badge/Platform-Windows%2011%20x64-0078D4" alt="Windows 11 x64" />
    <img src="https://img.shields.io/badge/Built%20with-Tauri%20v2%20%2B%20Rust-orange" alt="Tauri v2 + Rust" />
  </p>
</div>

---

**Vesper** is a lightweight, native Windows 11 power automation timer built with **Tauri v2 (Rust)** and **React 19**. It combines frameless Windows 11 Acrylic translucency with an iOS 26 Liquid Glass interface, Rust-driven countdown precision, and automated hardware/process watchdogs.

## Features

- **Authentic Windows 11 Liquid Glass:**
  - Frameless translucent main window using native Win32 Acrylic composition, Windows 11 rounded DWM corners, and zero custom region hacks.
  - Persistent **Low GPU Mode** toggle that swaps native Acrylic and motion effects for a flat low-overhead shell when running on battery or alongside games/renders.
- **Multi-Window Experience:**
  - **Main Window (`460x580`):** Setup (`Timer`, `Clock`, `Smart` tabs) morphing smoothly into an active circular progress view.
  - **Dynamic Floating Pill (`320x64`):** Always-on-top compact capsule showing live status/countdown that expands on hover for quick `+15m`, pause/resume, cancel, and window restore.
  - **Last 60s Snooze Overlay (`420x150`):** Bottom-center warning glass banner appearing automatically at `<= 60s` with keyboard shortcuts (`Space` to snooze `+15m`, `Esc` to cancel). Can be toggled off in Settings.
- **6 Non-Blocking Power Actions:**
  - **Shut Down**, **Restart**, **Sleep**, **Hibernate**, **Lock**, and **Display Off** (plus optional **Force Close** for hung apps).
  - Every Win32 execution runs on a detached OS thread (with asynchronous `PostMessageW` for Display Off), resetting app state cleanly beforehand so timers never stall or freeze.
  - **Dry Run Safety:** Enabled automatically in debug builds (`cfg!(debug_assertions)`) and disabled in release executables.
- **Smart Triggers (Real-Time Rust Telemetry):**
  - **Network Idle:** Monitors aggregate Total, Download-only, or Upload-only throughput (`KB/s`) with a configurable grace window.
  - **CPU / GPU Idle:** Tracks global CPU% and Windows PDH GPU Engine utilization% with grace timers.
  - **Process Watchdog:** Watches any running `.exe` process and triggers as soon as it exits.
- **System Tray, Taskbar Progress & Single Instance:**
  - Minimize hides to the system tray while keeping timers, monitors, and the Floating Pill active; closing (`X` / `Alt+F4`) quits cleanly.
  - Windows 11 taskbar progress indicator reflects active, warning (`<= 25%` / final 60s), and paused states.
  - Single-instance protection focuses the existing window if launched again.

## Download & Run (Portable)

No installer is required. Grab the latest release from [GitHub Releases](https://github.com/stachenoisy/vesper/releases/latest):

1. Download **`Vesper.exe`** (single standalone portable executable, ~3.8 MB) or **`Vesper-v*-win64-portable.zip`**.
2. Optionally verify integrity against **`SHA256SUMS.txt`**:
   ```powershell
   Get-FileHash .\Vesper.exe -Algorithm SHA256
   ```
3. Run `Vesper.exe` anywhere on Windows 11 (64-bit).

> **Requirement:** Windows 11 (x64) with Microsoft Edge WebView2 Runtime (pre-installed on Windows 11).

## Development & Building Locally

### Prerequisites
- Windows 11 (64-bit)
- [Node.js 22+](https://nodejs.org/)
- [Rust toolchain (stable)](https://rustup.rs/) with `rustfmt` and `clippy`

### Commands

```powershell
# Install frontend dependencies
npm ci

# Start development mode (runs with Dry Run safety enabled)
npm run tauri dev

# Run frontend typecheck & production bundle check
npx tsc --noEmit
npm run build

# Run Rust formatting, Clippy lints & unit tests
cd src-tauri
cargo fmt --all -- --check
cargo clippy --all-targets -- -D warnings
cargo test --locked
cd ..

# Build standalone portable release executable (src-tauri/target/release/Vesper.exe)
npm run tauri build -- --no-bundle
```

## CI/CD & Automated Releases

This repository includes preconfigured GitHub Actions workflows in `.github/workflows/`:

| Workflow | Trigger | What It Does |
| --- | --- | --- |
| [`ci.yml`](.github/workflows/ci.yml) | Push / PR to `main` | Verifies manifest version alignment, TypeScript typecheck, Vite build, `cargo fmt`, `cargo clippy -D warnings`, and `cargo test --locked`. |
| [`release.yml`](.github/workflows/release.yml) | Tag push matching `v*.*.*` | Re-runs full verification, compiles standalone `Vesper.exe`, packages `Vesper-<tag>-win64-portable.zip` + `SHA256SUMS.txt`, and publishes a GitHub Release with categorized notes. |
| [`tag-release.yml`](.github/workflows/tag-release.yml) | Manual `workflow_dispatch` | Bumps `patch` / `minor` / `major` (or custom SemVer) across `package.json`, `package-lock.json`, `tauri.conf.json`, `Cargo.toml`, and `Cargo.lock`, pushes commit + tag, and invokes `release.yml`. |

### Creating a New Release

- **Option A — One-Click on GitHub:** Open **Actions -> Tag & Release -> Run workflow**, choose `patch` / `minor` / `major` / `custom`, and run.
- **Option B — From Local Git:**
  1. Ensure `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml` share the target version (e.g. `0.2.0`).
  2. Tag and push:
     ```powershell
     git tag -a v0.2.0 -m "Vesper v0.2.0"
     git push origin main v0.2.0
     ```

## License

Licensed under the [MIT License](LICENSE).
