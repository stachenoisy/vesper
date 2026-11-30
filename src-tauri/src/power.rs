use crate::state::PowerAction;

/// Executes the requested Windows power action via a detached OS thread, or simulates it safely when `dry_run` is true.
#[cfg(test)]
pub fn execute_power_action(
    action: PowerAction,
    force_close: bool,
    dry_run: bool,
) -> Result<String, String> {
    if cfg!(debug_assertions) && dry_run {
        return Ok(format!(
            "[DRY RUN] Simulated {} (force_close={})",
            action.display_label(),
            force_close
        ));
    }

    spawn_power_action_detached(action, force_close, |_| {});
    Ok(format!("Executed {}", action.display_label()))
}

/// Spawns a completely detached OS thread to run the Windows power action without ever
/// blocking Tauri's main window thread, event loop, or timer ticker.
pub fn spawn_power_action_detached<F>(action: PowerAction, force_close: bool, on_error: F)
where
    F: FnOnce(String) + Send + 'static,
{
    let on_error_slot = std::sync::Arc::new(std::sync::Mutex::new(Some(on_error)));
    let thread_error_slot = std::sync::Arc::clone(&on_error_slot);

    let spawn_result = std::thread::Builder::new()
        .name("vesper-power-action".to_string())
        .spawn(move || {
            #[cfg(windows)]
            {
                if let Err(err) = win32::execute(action, force_close) {
                    if let Some(cb) = thread_error_slot.lock().ok().and_then(|mut g| g.take()) {
                        cb(err);
                    }
                }
            }

            #[cfg(not(windows))]
            {
                let _ = (action, force_close);
                if let Some(cb) = thread_error_slot.lock().ok().and_then(|mut g| g.take()) {
                    cb("Vesper power actions are only supported on Windows 11".to_string());
                }
            }
        });

    if let Err(err) = spawn_result {
        if let Some(cb) = on_error_slot.lock().ok().and_then(|mut g| g.take()) {
            cb(format!(
                "Failed to spawn detached power execution thread: {err}"
            ));
        }
    }
}

#[cfg(windows)]
mod win32 {
    use super::PowerAction;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{
        CloseHandle, GetLastError, ERROR_NOT_ALL_ASSIGNED, HANDLE, LPARAM, WPARAM,
    };
    use windows::Win32::Security::{
        AdjustTokenPrivileges, LookupPrivilegeValueW, LUID_AND_ATTRIBUTES, SE_PRIVILEGE_ENABLED,
        SE_SHUTDOWN_NAME, TOKEN_ADJUST_PRIVILEGES, TOKEN_PRIVILEGES, TOKEN_QUERY,
    };
    use windows::Win32::System::Power::SetSuspendState;
    use windows::Win32::System::Shutdown::{
        InitiateSystemShutdownExW, LockWorkStation, SHTDN_REASON_FLAG_PLANNED,
        SHTDN_REASON_MAJOR_APPLICATION, SHTDN_REASON_MINOR_OTHER,
    };
    use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};
    use windows::Win32::UI::WindowsAndMessaging::{
        PostMessageW, HWND_BROADCAST, SC_MONITORPOWER, WM_SYSCOMMAND,
    };

    /// RAII wrapper ensuring Win32 `HANDLE` values are always closed when leaving scope.
    struct OwnedHandle(HANDLE);

    impl Drop for OwnedHandle {
        fn drop(&mut self) {
            if !self.0.is_invalid() {
                // SAFETY: `self.0` is a valid, non-invalid handle owned exclusively by this wrapper.
                let _ = unsafe { CloseHandle(self.0) };
            }
        }
    }

    fn enable_shutdown_privilege() -> Result<(), String> {
        let mut raw_token = HANDLE::default();

        // SAFETY: `GetCurrentProcess()` returns the current process pseudo-handle; `raw_token` is a
        // valid out-pointer that receives the opened token handle on success.
        unsafe {
            OpenProcessToken(
                GetCurrentProcess(),
                TOKEN_ADJUST_PRIVILEGES | TOKEN_QUERY,
                &mut raw_token,
            )
        }
        .map_err(|e| format!("OpenProcessToken failed: {e}"))?;

        let token = OwnedHandle(raw_token);
        let mut luid = Default::default();

        // SAFETY: `SE_SHUTDOWN_NAME` is a valid static null-terminated wide string constant, and
        // `luid` is a valid mutable `LUID` out-pointer.
        unsafe { LookupPrivilegeValueW(PCWSTR::null(), SE_SHUTDOWN_NAME, &mut luid) }
            .map_err(|e| format!("LookupPrivilegeValueW failed: {e}"))?;

        let tp = TOKEN_PRIVILEGES {
            PrivilegeCount: 1,
            Privileges: [LUID_AND_ATTRIBUTES {
                Luid: luid,
                Attributes: SE_PRIVILEGE_ENABLED,
            }],
        };

        // SAFETY: `token.0` is an open token handle with `TOKEN_ADJUST_PRIVILEGES`, and `tp` is a
        // valid stack-allocated `TOKEN_PRIVILEGES` struct with `PrivilegeCount == 1`.
        unsafe { AdjustTokenPrivileges(token.0, false, Some(&tp), 0, None, None) }
            .map_err(|e| format!("AdjustTokenPrivileges failed: {e}"))?;

        // `AdjustTokenPrivileges` can succeed while failing to assign the privilege.
        // SAFETY: `GetLastError` reads the calling thread's last-error code set by `AdjustTokenPrivileges`.
        let err = unsafe { GetLastError() };
        if err == ERROR_NOT_ALL_ASSIGNED {
            return Err("Shutdown privilege could not be assigned to this process".to_string());
        }

        Ok(())
    }

    pub fn execute(action: PowerAction, force_close: bool) -> Result<String, String> {
        let reason =
            SHTDN_REASON_MAJOR_APPLICATION | SHTDN_REASON_MINOR_OTHER | SHTDN_REASON_FLAG_PLANNED;

        match action {
            PowerAction::Shutdown => {
                enable_shutdown_privilege()?;
                // SAFETY: Shutdown privilege is enabled; null machine/message strings target the
                // local computer with no display message and immediate (`0` sec) timeout.
                unsafe {
                    InitiateSystemShutdownExW(
                        PCWSTR::null(),
                        PCWSTR::null(),
                        0,
                        force_close,
                        false,
                        reason,
                    )
                }
                .map_err(|e| format!("InitiateSystemShutdownExW (shutdown) failed: {e}"))?;
                Ok("Initiated system shutdown".to_string())
            }
            PowerAction::Restart => {
                enable_shutdown_privilege()?;
                // SAFETY: Shutdown privilege is enabled; `brebootaftershutdown = true` requests a restart.
                unsafe {
                    InitiateSystemShutdownExW(
                        PCWSTR::null(),
                        PCWSTR::null(),
                        0,
                        force_close,
                        true,
                        reason,
                    )
                }
                .map_err(|e| format!("InitiateSystemShutdownExW (restart) failed: {e}"))?;
                Ok("Initiated system restart".to_string())
            }
            PowerAction::Sleep => {
                // SAFETY: `SetSuspendState(false, force_close, false)` transitions the OS to Sleep (S3/Modern Standby).
                let ok = unsafe { SetSuspendState(false, force_close, false) };
                if !ok.as_bool() {
                    return Err("SetSuspendState (sleep) returned false".to_string());
                }
                Ok("Entered sleep state".to_string())
            }
            PowerAction::Hibernate => {
                // SAFETY: `SetSuspendState(true, force_close, false)` transitions the OS to Hibernate (S4).
                let ok = unsafe { SetSuspendState(true, force_close, false) };
                if !ok.as_bool() {
                    return Err("SetSuspendState (hibernate) returned false".to_string());
                }
                Ok("Entered hibernate state".to_string())
            }
            PowerAction::Lock => {
                // SAFETY: `LockWorkStation` takes no pointers and locks the interactive desktop session.
                unsafe { LockWorkStation() }.map_err(|e| format!("LockWorkStation failed: {e}"))?;
                Ok("Locked workstation".to_string())
            }
            PowerAction::DisplayOff => {
                // SAFETY: Asynchronous `PostMessageW` returns immediately without waiting for hung
                // top-level windows (unlike `SendMessageW`), preventing timer freezes.
                unsafe {
                    PostMessageW(
                        HWND_BROADCAST,
                        WM_SYSCOMMAND,
                        WPARAM(SC_MONITORPOWER as usize),
                        LPARAM(2),
                    )
                }
                .map_err(|e| format!("PostMessageW (display off) failed: {e}"))?;
                Ok("Powered off displays".to_string())
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dry_run_safely_simulates_all_actions() {
        let actions = [
            PowerAction::Shutdown,
            PowerAction::Restart,
            PowerAction::Sleep,
            PowerAction::Hibernate,
            PowerAction::Lock,
            PowerAction::DisplayOff,
        ];

        for action in actions {
            let res = execute_power_action(action, true, true);
            assert!(res.is_ok(), "dry run failed for {action:?}: {res:?}");
            let msg = res.unwrap();
            assert!(msg.starts_with("[DRY RUN]"));
            assert!(msg.contains(action.display_label()));
        }
    }
}
