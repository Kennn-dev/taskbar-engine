//! Đọc vị trí taskbar, DPI và màn hình chứa nó.

use windows::core::w;
use windows::Win32::Foundation::{HWND, RECT};
use windows::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromRect, MONITORINFO, MONITOR_DEFAULTTOPRIMARY,
};
use windows::Win32::UI::HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI};
use windows::Win32::UI::Shell::{
    SHAppBarMessage, ABM_GETSTATE, ABM_GETTASKBARPOS, ABS_AUTOHIDE, APPBARDATA,
};
use windows::Win32::UI::WindowsAndMessaging::FindWindowW;

use crate::application::ports::SystemProbe;
use crate::domain::display::geometry::{Dpi, ScreenRect, TaskbarGeometry};

#[derive(Default)]
pub struct Win32SystemProbe;

fn to_rect(r: RECT) -> ScreenRect {
    ScreenRect::new(r.left, r.top, r.right - r.left, r.bottom - r.top)
}

impl Win32SystemProbe {
    fn tray_window() -> Option<HWND> {
        // SAFETY: chuỗi hằng kết thúc bằng NUL (macro `w!`); FindWindowW không giữ con trỏ.
        match unsafe { FindWindowW(w!("Shell_TrayWnd"), None) } {
            Ok(h) if !h.is_invalid() => Some(h),
            _ => {
                tracing::warn!("không tìm thấy Shell_TrayWnd");
                None
            }
        }
    }
}

impl SystemProbe for Win32SystemProbe {
    fn taskbar(&self) -> Option<TaskbarGeometry> {
        let tray = Self::tray_window()?;
        let mut data = APPBARDATA {
            cbSize: std::mem::size_of::<APPBARDATA>() as u32,
            hWnd: tray,
            ..Default::default()
        };
        // SAFETY: `data` là APPBARDATA hợp lệ, `cbSize` đúng, sống suốt lời gọi.
        if unsafe { SHAppBarMessage(ABM_GETTASKBARPOS, &mut data) } == 0 {
            tracing::warn!("ABM_GETTASKBARPOS thất bại");
            return None;
        }
        let rect = data.rc;
        // SAFETY: như trên; ABM_GETSTATE chỉ đọc `cbSize`.
        let state = unsafe { SHAppBarMessage(ABM_GETSTATE, &mut data) };
        let autohide = state & ABS_AUTOHIDE as usize != 0;
        let mut info = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        // SAFETY: `rect` là struct hợp lệ trên stack; API chỉ đọc.
        let hmon = unsafe { MonitorFromRect(&rect, MONITOR_DEFAULTTOPRIMARY) };
        // SAFETY: `hmon` vừa lấy ở trên; `info` hợp lệ, `cbSize` đúng.
        if !unsafe { GetMonitorInfoW(hmon, &mut info) }.as_bool() {
            tracing::warn!("GetMonitorInfoW thất bại");
            return None;
        }
        // DPI của chính màn hình chứa taskbar, không phụ thuộc DPI awareness của Explorer.
        let (mut dpi, mut _dpi_y) = (0u32, 0u32);
        // SAFETY: `hmon` hợp lệ; hai con trỏ trỏ tới biến trên stack.
        if let Err(e) = unsafe { GetDpiForMonitor(hmon, MDT_EFFECTIVE_DPI, &mut dpi, &mut _dpi_y) }
        {
            tracing::warn!(error = %e, "GetDpiForMonitor thất bại, coi như 96 DPI");
        }
        Some(TaskbarGeometry {
            rect: to_rect(rect),
            monitor: to_rect(info.rcMonitor),
            dpi: Dpi::new(dpi),
            autohide,
        })
    }
}
