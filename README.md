# Vesper

Native Windows 11 power timer, hardware telemetry watchdog, and Liquid Glass desktop controller built with Rust and Tauri v2.

<p>
  <a href="https://github.com/stachenoisy/vesper/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/stachenoisy/vesper/ci.yml?branch=main&style=flat-square&label=CI&color=16a34a&labelColor=1e293b" alt="CI" height="18" /></a>
  <a href="https://github.com/stachenoisy/vesper/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/stachenoisy/vesper/release.yml?style=flat-square&label=Release&color=b91c1c&labelColor=1e293b" alt="Release" height="18" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-334155?style=flat-square&labelColor=1e293b" alt="License: MIT" height="18" /></a>
  <img src="https://img.shields.io/badge/Platform-Windows%2011%20x64-0f172a?style=flat-square&labelColor=1e293b" alt="Windows 11 x64" height="18" />
  <img src="https://img.shields.io/badge/Backend-Tauri%20v2%20%2B%20Rust-991b1b?style=flat-square&labelColor=1e293b" alt="Tauri v2 + Rust" height="18" />
  <img src="https://img.shields.io/badge/Frontend-React%2019%20%2B%20TypeScript-334155?style=flat-square&labelColor=1e293b" alt="React 19 + TypeScript" height="18" />
</p>

![Vesper Hero Banner](docs/assets/hero-banner.png)

Vesper combines frameless Windows 11 Acrylic translucency with an authoritative `1 Hz` Rust state machine, Windows PDH GPU telemetry, and non-blocking Win32 power execution, packaged into a standalone portable binary with no installer required.

---

## Interface Showcase

<table>
  <tr>
    <td align="center" width="33%">
      <strong>Countdown Timer</strong><br />
      <sub>Presets, scroll-wheel H/M/S digits &amp; Fine slider</sub><br /><br />
      <img src="docs/assets/preview-timer.png" alt="Vesper Countdown Timer View" width="250" />
    </td>
    <td align="center" width="33%">
      <strong>Wall-Clock Schedule</strong><br />
      <sub>Today/tomorrow calculation &amp; quick time offsets</sub><br /><br />
      <img src="docs/assets/preview-clock.png" alt="Vesper Wall-Clock Schedule View" width="250" />
    </td>
    <td align="center" width="33%">
      <strong>Smart Watchdog Triggers</strong><br />
      <sub>Network idle, CPU/GPU load &amp; .exe process exit</sub><br /><br />
      <img src="docs/assets/preview-smart.png" alt="Vesper Smart Watchdog View" width="250" />
    </td>
  </tr>
</table>

<p align="center">
  <strong>Always-On-Top Floating Pill</strong>: collapses cleanly at rest and expands on hover for <code>+15m</code>, pause/resume, cancel, and window restore.<br /><br />
  <img src="docs/assets/preview-pill.png" alt="Vesper Floating Pill Overlay" width="260" />
</p>

---

## Core Capabilities

- **Windows 11 Native Glass Compositing:** Uses Win32 `SetWindowCompositionAttribute` Acrylic blur and DWM rounded corners (`glass.rs`), paired with a persistent **Low GPU Mode** toggle in Preferences that switches to flat DWM chrome when gaming, rendering, or running on battery.
- **Rust-Authoritative Multi-Window Engine:** Three frameless transparent webviews (`main` `460x580`, top-center `pill` `320x64`, bottom-center `snooze` `420x150`) stay synchronized via `vesper://state-sync` even when the main window is hidden to the System Tray.
- **6 Direct Win32 Power Actions + Force Close:** Executes **Shut Down**, **Restart**, **Sleep**, **Lock**, **Screen Off**, and **Hibernate** directly on a detached OS thread (`vesper-power-action`) via Win32 APIs (`InitiateSystemShutdownExW`, `SetSuspendState`, `LockWorkStation`, `PostMessageW`) with zero shell subprocesses, plus debug-only `Dry Run` safety (`cfg!(debug_assertions)`).
- **Real-Time Smart Watchdogs (`monitors.rs`):** Evaluates **Network Idle** (`Total` / `Download` / `Upload` in `KB/s`), **Hardware Load** (`CPU` / `GPU` / `Both` via `sysinfo` and Windows PDH `\GPU Engine(*)\Utilization Percentage`), and **App Exit Watchdog** (live `.exe` process picker).
- **Last 60s Snooze Overlay & Taskbar Progress:** Surfaces an always-on-top warning banner when `60` seconds remain (`Space` to snooze `+15m`, `Esc` to cancel) alongside Windows 11 taskbar progress indicators (`Normal`, `Paused`, `Indeterminate`, `Error`).

---

## Documentation & Guides

| Document | Audience | Contents |
| :--- | :--- | :--- |
| [Architecture Overview](docs/ARCHITECTURE.md) | Contributors & Reviewers | Multi-window IPC topology, Rust `1 Hz` state machine, Win32 privilege/glass internals, and module layout. |
| [User Guide](docs/USAGE.md) | Desktop Users | Timer/Clock/Smart workflows, thresholds & grace windows, Floating Pill, Snooze hotkeys, and Tray controls. |
| [Build & Release Guide](docs/BUILD_AND_RELEASE.md) | Developers & Maintainers | Prerequisites, debug `Dry Run` workflow, local verification gates, portable builds, and CI/CD pipelines. |
| [Changelog](CHANGELOG.md) | All Users | Release history and feature additions. |
| [Contributing Guide](CONTRIBUTING.md) | Contributors | Development setup, coding conventions, and PR expectations. |
| [Security Policy](SECURITY.md) | Security Researchers | Responsible disclosure, Win32 privilege model, and Tauri capability boundaries. |
| [Code of Conduct](CODE_OF_CONDUCT.md) | Community | Participation standards for issues and pull requests. |

---

## Download & Run (Portable)

Grab the latest standalone release from [GitHub Releases](https://github.com/stachenoisy/vesper/releases/latest):

1. Download **`Vesper.exe`** (standalone portable executable) or **`Vesper-v*-win64-portable.zip`**.
2. Optionally verify integrity against **`SHA256SUMS.txt`**:
   ```powershell
   Get-FileHash .\Vesper.exe -Algorithm SHA256
   ```
3. Run `Vesper.exe` directly on **Windows 11 (64-bit)**.

> **Requirement:** Windows 11 (x64) with Microsoft Edge WebView2 Runtime (pre-installed on Windows 11).

---

## Development & Verification

```powershell
# Install dependencies
npm ci

# Start local dev shell (debug builds enable Dry Run safety)
npm run tauri dev

# Frontend verification
npx tsc --noEmit
npm run build

# Rust verification (inside src-tauri/)
cd src-tauri
cargo fmt --all -- --check
cargo clippy --all-targets -- -D warnings
cargo test --locked
cd ..

# Standalone portable release executable (src-tauri/target/release/Vesper.exe)
npm run tauri build -- --no-bundle
```

See [Build & Release Guide](docs/BUILD_AND_RELEASE.md) for CI/CD release workflows ([`ci.yml`](.github/workflows/ci.yml), [`release.yml`](.github/workflows/release.yml), [`tag-release.yml`](.github/workflows/tag-release.yml)).

---

## License

Released under the [MIT License](LICENSE). Copyright (c) 2026 [StacheNoisy](https://github.com/stachenoisy).
