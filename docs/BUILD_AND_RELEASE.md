# Building & Releasing Vesper

Vesper is engineered exclusively for **Windows 11 x64** because its glass compositing (`SetWindowCompositionAttribute`, DWM rounded corners), GPU engine telemetry (`PDH`), and power triggers (`InitiateSystemShutdownExW`, `SetSuspendState`) depend directly on Windows Win32 APIs.

---

## 1. Prerequisites

| Tool | Requirement | Notes |
| :--- | :--- | :--- |
| **OS** | Windows 11 (64-bit) | Required for Win32 Acrylic & Power APIs at runtime. |
| **Node.js** | 22+ | Used for Vite 8, React 19, and Tailwind CSS v4 builds. |
| **Rust** | Stable toolchain (`rustc`, `cargo`, `rustfmt`, `clippy`) | Target: `x86_64-pc-windows-msvc`. |
| **Build Tools** | Visual Studio C++ Build Tools + WebView2 Runtime | WebView2 ships pre-installed on Windows 11. |

---

## 2. Local Development & Safe Dry-Run Testing

Install JavaScript dependencies and launch the Tauri development shell:

```powershell
npm ci
npm run tauri dev
```

In debug builds (`cfg!(debug_assertions)`), Vesper exposes a **Dry Run** safeguard in state/UI so you can test Countdown expiration, Smart Trigger firing, and the 60-second Snooze Overlay end-to-end without shutting down or sleeping your workstation. Release builds compile `cfg!(debug_assertions)` to `false`, guaranteeing real Win32 power actions execute in production.

---

## 3. Quality Gates & Verification

These exact checks mirror [`.github/workflows/ci.yml`](../.github/workflows/ci.yml):

```powershell
# Frontend TypeScript & Vite production bundle
npx tsc --noEmit
npm run build

# Rust formatting, strict lints, and unit tests
Set-Location src-tauri
cargo fmt --all -- --check
cargo clippy --all-targets -- -D warnings
cargo test --locked
```

---

## 4. Portable Binary Build (`Vesper.exe`)

To build a standalone release executable without an installer:

```powershell
npm run tauri build -- --no-bundle
```

Output path:

```text
src-tauri/target/release/Vesper.exe
```

Release optimization flags in [`src-tauri/Cargo.toml`](../src-tauri/Cargo.toml) (`opt-level = "s"`, `lto = true`, `codegen-units = 1`, `panic = "abort"`, `strip = true`) produce a compact standalone executable with zero installer overhead.

---

## 5. GitHub Actions CI/CD Workflows

| Workflow | Trigger | Purpose |
| :--- | :--- | :--- |
| [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) | Pull requests & pushes to `main` | Runs frontend checks (`tsc`, `vite build`, manifest version parity check between `package.json`, `tauri.conf.json`, and `Cargo.toml`) on `ubuntu-latest`, plus `cargo fmt --check`, `cargo clippy -D warnings`, and `cargo test --locked` on `windows-latest`. |
| [`.github/workflows/release.yml`](../.github/workflows/release.yml) | Version tags `v*` or manual dispatch | Builds standalone `Vesper.exe` + `Vesper-<tag>-win64-portable.zip`, generates `SHA256SUMS.txt`, and publishes a GitHub Release. |
| [`.github/workflows/tag-release.yml`](../.github/workflows/tag-release.yml) | Manual workflow dispatch | Bumps `patch` / `minor` / `major` (or custom SemVer) across `package.json`, `package-lock.json`, `tauri.conf.json`, `Cargo.toml`, and `Cargo.lock`, commits + tags, and triggers `release.yml`. |
