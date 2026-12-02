# Contributing to Vesper

Contributions are welcome for bug fixes, Windows 11 DWM/Acrylic refinements, Rust telemetry improvements, and documentation updates.

## Prerequisites

- **OS:** Windows 11 (x64) with Microsoft Edge WebView2 Runtime
- **Node.js:** 22+
- **Rust:** Stable toolchain via `rustup` with `rustfmt` and `clippy` components

## Development Setup

```powershell
git clone https://github.com/stachenoisy/vesper.git
cd vesper
npm ci
npm run tauri dev
```

Development mode runs with `dry_run` enabled (`cfg!(debug_assertions)`) so triggering countdowns and Smart Triggers logs simulated power actions instead of shutting down your workstation.

## Coding Guidelines

- **Rust as Source of Truth:** Keep timer ticks, Smart Trigger evaluation, and power execution inside `src-tauri/src/`. Do not rely on WebView `setInterval` timers for countdown state, as hidden WebViews throttle background timers.
- **Win32 Safety:** Any `unsafe` Win32 API call in `src-tauri/src/` must wrap raw handles in RAII `Drop` types and carry an explicit `// SAFETY:` comment explaining every invariant.
- **Drag Regions:** Every interactive button, toggle, or input inside a `data-tauri-drag-region` container must stop drag propagation so click/hover interactions stay responsive.
- **Manifest Alignment:** Keep `version` identical across `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml`.

## Verification Checklist

Run all checks locally before opening a pull request:

```powershell
npx tsc --noEmit
npm run build

cd src-tauri
cargo fmt --all -- --check
cargo clippy --all-targets -- -D warnings
cargo test --locked
```

## Pull Request Process

1. Branch from `main` using a descriptive prefix (`feat/`, `fix/`, `docs/`, `refactor/`).
2. Complete the pull request template with manual Windows 11 verification notes for UI/multi-window changes.
3. Ensure the `CI` workflow passes on both frontend and Windows Rust jobs.
