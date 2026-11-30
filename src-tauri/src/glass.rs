use tauri::WebviewWindow;

/// Near-clear dark-neutral Acrylic tint for the `main` window so desktop blur
/// remains vibrant and transparent without milky white wash-out.
const MAIN_ACRYLIC_TINT: (u8, u8, u8, u8) = (10, 12, 18, 22);

#[cfg(windows)]
mod win32 {
    use super::MAIN_ACRYLIC_TINT;
    use std::ffi::c_void;
    use std::mem::{size_of, transmute};
    use tauri::WebviewWindow;
    use windows::core::{s, BOOL};
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMSBT_NONE, DWMWA_BORDER_COLOR, DWMWA_SYSTEMBACKDROP_TYPE,
        DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND, DWM_SYSTEMBACKDROP_TYPE,
        DWM_WINDOW_CORNER_PREFERENCE,
    };
    use windows::Win32::System::LibraryLoader::{GetModuleHandleA, GetProcAddress, LoadLibraryA};

    const DWMWA_COLOR_NONE: u32 = 0xFFFFFFFE;
    const WCA_ACCENT_POLICY: u32 = 19;
    const ACCENT_DISABLED: u32 = 0;
    const ACCENT_ENABLE_ACRYLICBLURBEHIND: u32 = 4;

    #[repr(C)]
    struct AccentPolicy {
        accent_state: u32,
        accent_flags: u32,
        gradient_color: u32,
        animation_id: u32,
    }

    #[repr(C)]
    struct WindowCompositionAttribData {
        attrib: u32,
        pv_data: *mut c_void,
        cb_data: usize,
    }

    type SetWindowCompositionAttributeFn =
        unsafe extern "system" fn(HWND, *mut WindowCompositionAttribData) -> BOOL;

    fn extract_hwnd(window: &WebviewWindow) -> Result<HWND, String> {
        window
            .hwnd()
            .map(|raw| HWND(raw.0))
            .map_err(|e| format!("Failed to obtain HWND: {e}"))
    }

    fn resolve_set_window_composition_attribute() -> Option<SetWindowCompositionAttributeFn> {
        // SAFETY: `s!("user32.dll")` and `s!("SetWindowCompositionAttribute")` are static
        // null-terminated ASCII strings; `GetModuleHandleA`/`LoadLibraryA` and `GetProcAddress`
        // return either null or a valid `user32!SetWindowCompositionAttribute` function pointer.
        unsafe {
            let mut module = GetModuleHandleA(s!("user32.dll")).ok();
            if module.is_none() {
                module = LoadLibraryA(s!("user32.dll")).ok();
            }
            let hmodule = module?;
            let proc = GetProcAddress(hmodule, s!("SetWindowCompositionAttribute"))?;
            Some(transmute::<
                unsafe extern "system" fn() -> isize,
                SetWindowCompositionAttributeFn,
            >(proc))
        }
    }

    fn apply_swca_acrylic(hwnd: HWND, color: Option<(u8, u8, u8, u8)>) -> bool {
        let Some(swca) = resolve_set_window_composition_attribute() else {
            return false;
        };

        let (accent_state, gradient_color) = match color {
            Some((r, g, b, a)) => {
                let alpha = a.max(1) as u32;
                let packed = (r as u32) | ((g as u32) << 8) | ((b as u32) << 16) | (alpha << 24);
                (ACCENT_ENABLE_ACRYLICBLURBEHIND, packed)
            }
            None => (ACCENT_DISABLED, 0),
        };

        let mut policy = AccentPolicy {
            accent_state,
            accent_flags: 0,
            gradient_color,
            animation_id: 0,
        };

        let mut data = WindowCompositionAttribData {
            attrib: WCA_ACCENT_POLICY,
            pv_data: &mut policy as *mut AccentPolicy as *mut c_void,
            cb_data: size_of::<AccentPolicy>(),
        };

        // SAFETY: `hwnd` is a valid window handle and `data` points to a stack-allocated
        // `AccentPolicy` valid for the duration of the synchronous Win32 call.
        let ok = unsafe { swca(hwnd, &mut data) };
        ok.as_bool()
    }

    pub fn apply_main_window_chrome_only(window: &WebviewWindow) -> Result<(), String> {
        let hwnd = extract_hwnd(window)?;
        let backdrop_disable: DWM_SYSTEMBACKDROP_TYPE = DWMSBT_NONE;
        let corner_round: DWM_WINDOW_CORNER_PREFERENCE = DWMWCP_ROUND;
        let border_none: u32 = DWMWA_COLOR_NONE;

        // SAFETY: `hwnd` is a valid top-level window handle and each attribute pointer references
        // a properly sized stack value matching its `DWMWA_*` type.
        unsafe {
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_SYSTEMBACKDROP_TYPE,
                &backdrop_disable as *const _ as *const c_void,
                size_of::<DWM_SYSTEMBACKDROP_TYPE>() as u32,
            );
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                &corner_round as *const _ as *const c_void,
                size_of::<DWM_WINDOW_CORNER_PREFERENCE>() as u32,
            );
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_BORDER_COLOR,
                &border_none as *const _ as *const c_void,
                size_of::<u32>() as u32,
            );
        }

        Ok(())
    }

    pub fn apply_main_window_glass(window: &WebviewWindow) -> Result<(), String> {
        apply_main_window_chrome_only(window)?;
        let hwnd = extract_hwnd(window)?;

        if apply_swca_acrylic(hwnd, Some(MAIN_ACRYLIC_TINT)) {
            return Ok(());
        }

        window_vibrancy::apply_acrylic(window, Some(MAIN_ACRYLIC_TINT))
            .map_err(|e| format!("Fallback apply_acrylic failed: {e}"))
    }

    pub fn clear_acrylic_effect(window: &WebviewWindow) -> Result<(), String> {
        let hwnd = extract_hwnd(window)?;
        let _ = apply_swca_acrylic(hwnd, None);
        let _ = window_vibrancy::clear_acrylic(window);
        Ok(())
    }
}

pub fn apply_main_window_chrome_only(window: &WebviewWindow) -> Result<(), String> {
    if window.label() != "main" {
        return Ok(());
    }

    #[cfg(windows)]
    {
        win32::apply_main_window_chrome_only(window)
    }
    #[cfg(not(windows))]
    {
        let _ = window;
        Ok(())
    }
}

pub fn apply_main_window_glass(window: &WebviewWindow) -> Result<(), String> {
    if window.label() != "main" {
        return Ok(());
    }

    #[cfg(windows)]
    {
        win32::apply_main_window_glass(window)
    }
    #[cfg(not(windows))]
    {
        let _ = window;
        Ok(())
    }
}

pub fn clear_acrylic_effect(window: &WebviewWindow) -> Result<(), String> {
    #[cfg(windows)]
    {
        win32::clear_acrylic_effect(window)
    }
    #[cfg(not(windows))]
    {
        let _ = window;
        Ok(())
    }
}
