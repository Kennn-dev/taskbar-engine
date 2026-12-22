//! Cửa sổ overlay: kiểu cửa sổ, vị trí, topmost, hiện/ẩn. Chỉ làm theo lệnh.

use windows::Win32::Foundation::{GetLastError, SetLastError, HWND, WIN32_ERROR};
use windows::Win32::UI::WindowsAndMessaging::{
    GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, ShowWindowAsync, GWL_EXSTYLE, HWND_TOPMOST,
    SWP_ASYNCWINDOWPOS, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER,
    SW_HIDE, SW_SHOWNOACTIVATE, WS_EX_APPWINDOW, WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    WS_EX_TRANSPARENT,
};

use crate::application::ports::OverlaySurface;
use crate::domain::display::geometry::OverlayGeometry;

/// Giữ HWND dạng số để struct `Send + Sync` (HWND là con trỏ thô).
pub struct Win32OverlaySurface {
    hwnd: isize,
}

impl Win32OverlaySurface {
    /// `hwnd` lấy từ cửa sổ `overlay` của Tauri. Đặt luôn các ex-style cố định.
    ///
    /// Không gọi `SetLayeredWindowAttributes`: Tauri/WebView2 vẽ cửa sổ trong suốt qua
    /// DirectComposition, và đã kiểm trên máy thật (QA M1 6.1) là overlay hiện đúng.
    /// Đặt alpha cho cả cửa sổ có thể làm mất phần trong suốt từng điểm ảnh.
    pub fn new(hwnd: isize) -> Self {
        let s = Self { hwnd };
        s.update_ex_style(
            (WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE).0 as isize,
            // Tauri đặt APPWINDOW; overlay không được có nút trên taskbar.
            WS_EX_APPWINDOW.0 as isize,
        );
        s
    }

    fn hwnd(&self) -> HWND {
        HWND(self.hwnd as *mut core::ffi::c_void)
    }

    fn update_ex_style(&self, add: isize, remove: isize) {
        // SAFETY: `hwnd` là cửa sổ overlay của app, sống tới khi app thoát. Các API chỉ
        // đọc/ghi một trường style của cửa sổ rồi báo hệ thống đọc lại style đó.
        unsafe {
            // 0 vừa là lỗi vừa là giá trị hợp lệ: xóa last error trước để phân biệt.
            SetLastError(WIN32_ERROR(0));
            let cur = GetWindowLongPtrW(self.hwnd(), GWL_EXSTYLE);
            if cur == 0 && GetLastError() != WIN32_ERROR(0) {
                tracing::warn!(error = ?GetLastError(), "GetWindowLongPtrW overlay thất bại");
                return;
            }
            let next = (cur | add) & !remove;
            if next == cur {
                return;
            }
            SetLastError(WIN32_ERROR(0));
            if SetWindowLongPtrW(self.hwnd(), GWL_EXSTYLE, next) == 0
                && GetLastError() != WIN32_ERROR(0)
            {
                tracing::warn!(error = ?GetLastError(), "SetWindowLongPtrW overlay thất bại");
                return;
            }
            // Một phần style được hệ thống cache (nút taskbar, layered): phải báo đổi.
            if let Err(e) = SetWindowPos(
                self.hwnd(),
                None,
                0,
                0,
                0,
                0,
                SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
            ) {
                tracing::warn!(error = %e, "SetWindowPos(FRAMECHANGED) overlay thất bại");
            }
        }
    }
}

impl OverlaySurface for Win32OverlaySurface {
    fn place(&self, g: &OverlayGeometry) {
        let r = g.screen;
        // SAFETY: xem `update_ex_style`. Không kích hoạt cửa sổ (SWP_NOACTIVATE).
        // Gọi từ thread coordinator: ASYNC để không chờ main thread của Tauri; yêu cầu
        // xếp vào hàng message của cửa sổ, nên thứ tự với `show` vẫn giữ.
        let res = unsafe {
            SetWindowPos(
                self.hwnd(),
                Some(HWND_TOPMOST),
                r.x,
                r.y,
                r.w,
                r.h,
                SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS,
            )
        };
        if let Err(e) = res {
            tracing::warn!(error = %e, "SetWindowPos overlay thất bại");
        }
    }

    fn set_click_through(&self, on: bool) {
        // Đổi cả hai cờ cùng lúc (như `set_ignore_cursor_events` của Tauri). Chỉ bỏ
        // TRANSPARENT mà giữ LAYERED thì click vẫn đi xuyên (đo trên máy thật, Task 14).
        let t = (WS_EX_LAYERED | WS_EX_TRANSPARENT).0 as isize;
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
                SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_ASYNCWINDOWPOS,
            )
        };
        if let Err(e) = res {
            tracing::warn!(error = %e, "reassert_topmost thất bại");
        }
    }

    fn show(&self, visible: bool) {
        let cmd = if visible { SW_SHOWNOACTIVATE } else { SW_HIDE };
        // SAFETY: xem `update_ex_style`. Bản Async không chờ thread sở hữu cửa sổ.
        if !unsafe { ShowWindowAsync(self.hwnd(), cmd) }.as_bool() {
            tracing::warn!(visible, "ShowWindowAsync overlay thất bại");
        }
    }
}
