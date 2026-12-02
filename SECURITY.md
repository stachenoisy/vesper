# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `0.1.x` | Yes |

## Reporting a Vulnerability

Do not open public GitHub issues for suspected security vulnerabilities.

1. Report suspected issues privately through **GitHub Security Advisories** ("Report a vulnerability") on [`stachenoisy/vesper`](https://github.com/stachenoisy/vesper).
2. Include the affected module (`src-tauri/src/` or `src/`), Vesper version, Windows 11 build number, and minimal reproduction steps.
3. Maintainers acknowledge reports within 48 hours and coordinate a fix before public disclosure.

## Security Architecture & Privilege Boundaries

Vesper executes OS-level power management operations on Windows 11 x64. Its design separates WebView UI state from privileged Win32 system calls:

1. **Zero Network Telemetry & Offline Execution:**
   - Vesper makes zero outbound network requests, collects no analytics, and runs completely offline.
   - `sysinfo` network throughput and Windows Performance Data Helper (PDH) GPU counters are sampled strictly in-memory for local Smart Trigger evaluation.
2. **Scoped Win32 Privilege Elevation (`src-tauri/src/power.rs`):**
   - `SE_SHUTDOWN_NAME` privilege is requested via `OpenProcessToken` + `AdjustTokenPrivileges` only at the moment a `Shut Down` or `Restart` action executes, verifying `GetLastError() != ERROR_NOT_ALL_ASSIGNED`.
   - `Win32` handles (`HANDLE`) and PDH query handles (`PDH_HQUERY`) are wrapped in RAII `Drop` guards (`OwnedHandle`, `PdhGpuMonitor`) to prevent handle leaks.
   - Power actions run on detached OS threads (`vesper-power-action`) without shell command string interpolation (`InitiateSystemShutdownExW`, `SetSuspendState`, `LockWorkStation`, `PostMessageW`).
3. **Debug Dry-Run Safety (`cfg!(debug_assertions)`):**
   - Development builds default `dry_run` to `true`, simulating power execution safely without shutting down the developer workstation. Release executables disable dry-run simulation unless explicitly invoked in unit tests.
4. **Tauri v2 Capability Scoping (`src-tauri/capabilities/default.json`):**
   - Only the three declared application windows (`main`, `pill`, `snooze`) are granted scoped `core:window:*` and `core:event:*` permissions; no filesystem arbitrary-write or shell-spawn plugins are enabled.
5. **Immutable Release Checksums (`.github/workflows/release.yml`):**
   - Portable releases publish `SHA256SUMS.txt` alongside `Vesper.exe` and `Vesper-<tag>-win64-portable.zip` so users can verify binary integrity locally prior to execution.
