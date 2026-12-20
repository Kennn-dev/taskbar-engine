//! Cửa sổ overlay: kiểu cửa sổ, vị trí, topmost, hiện/ẩn. Chỉ làm theo lệnh.

use windows::Win32::Foundation::HWND;
use windows::Win32::UI::WindowsAndMessaging::{
    GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, ShowWindow, GWL_EXSTYLE, HWND_TOPMOST,
    SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SW_HIDE, SW_SHOWNOACTIVATE, WS_EX_APPWINDOW,
    WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
};

use crate::application::ports::OverlaySurface;
use crate::domain::display::geometry::OverlayGeometry;

/// Giữ HWND dạng số để struct `Send + Sync` (HWND là con trỏ thô).
pub struct Win32OverlaySurface {
    hwnd: isize,
}

impl Win32OverlaySurface {
    /// `hwnd` lấy từ cửa sổ `overlay` của Tauri. Đặt luôn các ex-style cố định.
    pub fn new(hwnd: isize) -> Self {
        let s = Self { hwnd };
        s.update_ex_style(
            (WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE).0 as isize,
            // Tauri đặt APPWINDOW; overlay không được có nút trên taskbar.
            WS_EX_APPWINDOW.0 as isize,
        );
        s
    }

    fn hwnd(&self) -> HWND {
        HWND(self.hwnd as *mut core::ffi::c_void)
    }

    fn update_ex_style(&self, add: isize, remove: isize) {
        // SAFETY: `hwnd` là cửa sổ overlay của app, sống tới khi app thoát. Hai API chỉ
        // đọc/ghi một trường style của cửa sổ.
        unsafe {
            let cur = GetWindowLongPtrW(self.hwnd(), GWL_EXSTYLE);
            let next = (cur | add) & !remove;
            if next != cur {
                SetWindowLongPtrW(self.hwnd(), GWL_EXSTYLE, next);
            }
        }
    }
}

impl OverlaySurface for Win32OverlaySurface {
    fn place(&self, g: &OverlayGeometry) {
        let r = g.screen;
        // SAFETY: xem `update_ex_style`. Không kích hoạt cửa sổ (SWP_NOACTIVATE).
        let res = unsafe {
            SetWindowPos(
                self.hwnd(),
                Some(HWND_TOPMOST),
                r.x,
                r.y,
                r.w,
                r.h,
                SWP_NOACTIVATE,
            )
        };
        if let Err(e) = res {
            tracing::warn!(error = %e, "SetWindowPos overlay thất bại");
        }
    }

    fn set_click_through(&self, on: bool) {
        let t = WS_EX_TRANSPARENT.0 as isize;
        if on {
            self.update_ex_style(t, 0);
        } else {
            self.update_ex_style(0, t);
        }
    }

    fn reassert_topmost(&self) {
        // SAFETY: xem `place`; chỉ đổi thứ tự Z.
        let res = unsafe {
            SetWindowPos(
                self.hwnd(),
                Some(HWND_TOPMOST),
                0,
                0,
                0,
                0,
                SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE,
            )
        };
        if let Err(e) = res {
            tracing::warn!(error = %e, "reassert_topmost thất bại");
        }
    }

    fn show(&self, visible: bool) {
        let cmd = if visible { SW_SHOWNOACTIVATE } else { SW_HIDE };
        // SAFETY: xem `update_ex_style`. Giá trị trả về là trạng thái cũ, không phải lỗi.
        let _ = unsafe { ShowWindow(self.hwnd(), cmd) };
    }
}
