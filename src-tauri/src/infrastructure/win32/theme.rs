//! Chế độ sáng/tối của app và màu nhấn, cho tín hiệu `system`.

use std::ffi::c_void;

use windows::core::{w, BOOL};
use windows::Win32::Graphics::Dwm::DwmGetColorizationColor;
use windows::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_DWORD};

/// `AppsUseLightTheme` trong registry. Không đọc được (Windows cũ, key chưa có) thì coi là sáng.
pub fn apps_use_light_theme() -> bool {
    let mut data: u32 = 1;
    let mut size = std::mem::size_of::<u32>() as u32;
    // SAFETY: `data`/`size` trên stack, đúng kích thước một DWORD như RRF_RT_REG_DWORD yêu cầu.
    let r = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            w!("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize"),
            w!("AppsUseLightTheme"),
            RRF_RT_REG_DWORD,
            None,
            Some(&mut data as *mut u32 as *mut c_void),
            Some(&mut size),
        )
    };
    if r.is_err() {
        tracing::debug!(code = r.0, "không đọc được AppsUseLightTheme");
        return true;
    }
    data != 0
}

/// Màu DWM `0xAARRGGBB`. Lỗi thì trả xanh mặc định của Windows (`#0078d4`).
pub fn colorization_color() -> u32 {
    let mut color = 0u32;
    let mut opaque = BOOL::default();
    // SAFETY: hai con trỏ tới biến trên stack.
    match unsafe { DwmGetColorizationColor(&mut color, &mut opaque) } {
        Ok(()) => color,
        Err(e) => {
            tracing::debug!(error = %e, "DwmGetColorizationColor lỗi");
            0xff00_78d4
        }
    }
}
