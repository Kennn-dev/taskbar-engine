//! Cửa sổ overlay: kiểu cửa sổ, vị trí, topmost, hiện/ẩn. Chỉ làm theo lệnh.

use std::sync::{Mutex, PoisonError};

use windows::Win32::Foundation::{
    GetLastError, SetLastError, ERROR_INVALID_PARAMETER, HWND, WIN32_ERROR,
};
use windows::Win32::System::Threading::AttachThreadInput;
use windows::Win32::UI::WindowsAndMessaging::{
    GetWindowLongPtrW, GetWindowThreadProcessId, SetWindowLongPtrW, SetWindowPos, ShowWindowAsync,
    GWLP_HWNDPARENT, GWL_EXSTYLE, HWND_TOPMOST, SWP_ASYNCWINDOWPOS, SWP_FRAMECHANGED,
    SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOOWNERZORDER, SWP_NOSIZE, SWP_NOZORDER, SW_HIDE,
    SW_SHOWNOACTIVATE, WS_EX_APPWINDOW, WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    WS_EX_TRANSPARENT,
};

use crate::application::ports::OverlaySurface;
use crate::domain::display::geometry::OverlayGeometry;
use crate::infrastructure::win32::system_probe::taskbar_window;

/// `Coordinator` nhớ thứ nó đã đặt và không đặt lại khi không đổi, nên lệnh tới trước khi
/// có cửa sổ phải được giữ lại, nếu không overlay sẽ không bao giờ hiện.
#[derive(Default)]
struct Window {
    /// Dạng số để struct `Send + Sync` (HWND là con trỏ thô). `None` là chưa gắn cửa sổ.
    hwnd: Option<isize>,
    place: Option<OverlayGeometry>,
    show: Option<bool>,
}

/// Không gắn được cửa sổ thì mọi lệnh chỉ được ghi nhớ: app vẫn chạy.
#[derive(Default)]
pub struct Win32OverlaySurface {
    window: Mutex<Window>,
}

impl Win32OverlaySurface {
    pub fn detached() -> Self {
        Self::default()
    }

    /// `hwnd` lấy từ cửa sổ `overlay` của Tauri. Đặt luôn các ex-style cố định, và cho
    /// click xuyên qua (`InteractionTracker` bật nhận click sau).
    ///
    /// Không gọi `SetLayeredWindowAttributes`: Tauri/WebView2 vẽ cửa sổ trong suốt qua
    /// DirectComposition, và đã kiểm trên máy thật (QA M1 6.1) là overlay hiện đúng.
    /// Đặt alpha cho cả cửa sổ có thể làm mất phần trong suốt từng điểm ảnh.
    pub fn attach(&self, hwnd: isize) {
        let (place, show) = {
            let mut w = self.window.lock().unwrap_or_else(PoisonError::into_inner);
            w.hwnd = Some(hwnd);
            (w.place.take(), w.show.take())
        };
        self.update_ex_style(
            (WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE).0 as isize,
            // Tauri đặt APPWINDOW; overlay không được có nút trên taskbar.
            WS_EX_APPWINDOW.0 as isize,
        );
        self.set_click_through(true);
        if let Some(g) = place {
            self.place(&g);
        }
        if let Some(visible) = show {
            self.show(visible);
        }
    }

    fn hwnd(&self) -> Option<HWND> {
        self.hwnd_or(|_| {})
    }

    /// Chưa có cửa sổ thì chạy `keep` để ghi nhớ lệnh. Khóa được nhả trước khi gọi Win32.
    fn hwnd_or(&self, keep: impl FnOnce(&mut Window)) -> Option<HWND> {
        let mut w = self.window.lock().unwrap_or_else(PoisonError::into_inner);
        if w.hwnd.is_none() {
            keep(&mut w);
        }
        w.hwnd.map(|h| HWND(h as *mut core::ffi::c_void))
    }

    fn update_ex_style(&self, add: isize, remove: isize) {
        let Some(hwnd) = self.hwnd() else { return };
        // SAFETY: `hwnd` là cửa sổ overlay của app, sống tới khi app thoát. Các API chỉ
        // đọc/ghi một trường style của cửa sổ rồi báo hệ thống đọc lại style đó.
        unsafe {
            // 0 vừa là lỗi vừa là giá trị hợp lệ: xóa last error trước để phân biệt.
            SetLastError(WIN32_ERROR(0));
            let cur = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            if cur == 0 && GetLastError() != WIN32_ERROR(0) {
                tracing::warn!(error = ?GetLastError(), "GetWindowLongPtrW overlay thất bại");
                return;
            }
            let next = (cur | add) & !remove;
            if next == cur {
                return;
            }
            SetLastError(WIN32_ERROR(0));
            if SetWindowLongPtrW(hwnd, GWL_EXSTYLE, next) == 0 && GetLastError() != WIN32_ERROR(0) {
                tracing::warn!(error = ?GetLastError(), "SetWindowLongPtrW overlay thất bại");
                return;
            }
            // Một phần style được hệ thống cache (nút taskbar, layered): phải báo đổi.
            if let Err(e) = SetWindowPos(
                hwnd,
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

/// Đặt taskbar làm owner của overlay. Khi mở Start hay Search, Windows đưa taskbar lên một
/// lớp cửa sổ (band) cao hơn, nơi `HWND_TOPMOST` không với tới; cửa sổ có taskbar là owner
/// thì được đưa lên và đưa về cùng taskbar (đo trên Windows 11 26H2).
///
/// Explorer thoát thì Windows gỡ owner mà không báo; `TaskbarCreated` dẫn tới `place`, và
/// `place` gắn lại. Không gọi khi foreground đổi: gắn lúc Start đang mở thì overlay kẹt ở
/// band cao tới khi tắt app.
///
/// `false` khi chưa gắn được: taskbar đang ở band cao (Windows trả lỗi 87) hoặc chưa có.
fn own_by_taskbar(hwnd: HWND) -> bool {
    let Some(taskbar) = taskbar_window() else {
        return false;
    };
    // SAFETY: `hwnd` là cửa sổ overlay của app (xem `update_ex_style`); `taskbar` chỉ được
    // dùng như giá trị handle, Explorer đã đóng nó thì API trả lỗi.
    unsafe {
        // Không dùng `GetWindow(GW_OWNER)`: nó trả 0 khi taskbar đang ở band cao, dù owner
        // vẫn còn (đo trên máy thật).
        if GetWindowLongPtrW(hwnd, GWLP_HWNDPARENT) != taskbar.0 as isize {
            // Giá trị trả về là owner cũ, 0 khi chưa có: xóa last error trước để phân biệt.
            SetLastError(WIN32_ERROR(0));
            if SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, taskbar.0 as isize) == 0
                && GetLastError() != WIN32_ERROR(0)
            {
                // Được gọi lại tới khi xong: coordinator log một lần.
                tracing::debug!(error = ?GetLastError(), "chưa gắn được overlay vào taskbar");
                return false;
            }
        }
    }
    detach_input(hwnd, taskbar);
    true
}

/// Đặt owner khác tiến trình thì Windows gộp hàng đợi input của hai thread. Gỡ ra và giữ
/// owner, để app bận không ảnh hưởng tới click trên taskbar.
fn detach_input(hwnd: HWND, taskbar: HWND) {
    // SAFETY: chỉ đọc thread sở hữu của hai handle; handle đã đóng thì trả 0.
    let (ours, theirs) = unsafe {
        (
            GetWindowThreadProcessId(hwnd, None),
            GetWindowThreadProcessId(taskbar, None),
        )
    };
    if ours == 0 || theirs == 0 {
        return;
    }
    // SAFETY: hai id thread vừa đọc; id sai thì API trả lỗi.
    if let Err(e) = unsafe { AttachThreadInput(ours, theirs, false) }.ok() {
        // INVALID_PARAMETER: không có gì để gỡ, là trạng thái bình thường.
        if e.code() != ERROR_INVALID_PARAMETER.to_hresult() {
            tracing::warn!(error = %e, "không tách được input của overlay khỏi taskbar");
        }
    }
}

impl OverlaySurface for Win32OverlaySurface {
    fn place(&self, g: &OverlayGeometry) -> bool {
        // Chưa có cửa sổ: `attach` đặt ngay, coordinator gọi lại để chắc đã gắn.
        let Some(hwnd) = self.hwnd_or(|w| w.place = Some(*g)) else {
            return false;
        };
        let owned = own_by_taskbar(hwnd);
        let r = g.screen;
        // SAFETY: xem `update_ex_style`. Không kích hoạt cửa sổ (SWP_NOACTIVATE).
        // Gọi từ thread coordinator: ASYNC để không chờ main thread của Tauri; yêu cầu
        // xếp vào hàng message của cửa sổ, nên thứ tự với `show` vẫn giữ.
        // NOOWNERZORDER: không đổi thứ tự Z của taskbar (owner).
        let res = unsafe {
            SetWindowPos(
                hwnd,
                Some(HWND_TOPMOST),
                r.x,
                r.y,
                r.w,
                r.h,
                SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_ASYNCWINDOWPOS,
            )
        };
        if let Err(e) = res {
            tracing::warn!(error = %e, "SetWindowPos overlay thất bại");
        }
        owned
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
        let Some(hwnd) = self.hwnd() else { return };
        // SAFETY: xem `place`; chỉ đổi thứ tự Z.
        let res = unsafe {
            SetWindowPos(
                hwnd,
                Some(HWND_TOPMOST),
                0,
                0,
                0,
                0,
                SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_NOMOVE | SWP_NOSIZE | SWP_ASYNCWINDOWPOS,
            )
        };
        if let Err(e) = res {
            tracing::warn!(error = %e, "reassert_topmost thất bại");
        }
    }

    fn show(&self, visible: bool) {
        let Some(hwnd) = self.hwnd_or(|w| w.show = Some(visible)) else {
            return;
        };
        let cmd = if visible { SW_SHOWNOACTIVATE } else { SW_HIDE };
        // SAFETY: xem `update_ex_style`. Bản Async không chờ thread sở hữu cửa sổ.
        if !unsafe { ShowWindowAsync(hwnd, cmd) }.as_bool() {
            tracing::warn!(visible, "ShowWindowAsync overlay thất bại");
        }
    }
}

#[cfg(test)]
mod tests {
    use windows::core::w;
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DestroyWindow, GetWindow, GW_OWNER, WS_POPUP,
    };

    use super::*;
    use crate::domain::display::geometry::{Dpi, OverlayLayout, ScreenRect, TaskbarGeometry};
    use crate::domain::scene::global_settings::GlobalSettings;

    #[test]
    fn show_before_attach_is_kept_for_later() {
        let s = Win32OverlaySurface::detached();
        s.show(true);
        s.show(false);
        s.set_click_through(true);
        s.reassert_topmost();
        assert_eq!(s.window.lock().unwrap().show, Some(false));
    }

    /// Cửa sổ thử, không hiện, tự hủy khi test xong.
    struct TestWindow(HWND);

    impl TestWindow {
        fn new() -> Self {
            // SAFETY: lớp STATIC có sẵn của hệ thống; không có cha, menu hay dữ liệu tạo.
            let h = unsafe {
                CreateWindowExW(
                    WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
                    w!("STATIC"),
                    w!("overlay-owner-test"),
                    WS_POPUP,
                    0,
                    0,
                    1,
                    1,
                    None,
                    None,
                    None,
                    None,
                )
            };
            Self(h.expect("tạo cửa sổ thử"))
        }

        fn owner(&self) -> Option<HWND> {
            // SAFETY: chỉ đọc quan hệ của cửa sổ thử.
            unsafe { GetWindow(self.0, GW_OWNER) }.ok()
        }
    }

    impl Drop for TestWindow {
        fn drop(&mut self) {
            // SAFETY: cửa sổ do chính thread này tạo.
            let _ = unsafe { DestroyWindow(self.0) };
        }
    }

    fn geometry() -> OverlayGeometry {
        let taskbar = TaskbarGeometry {
            rect: ScreenRect::new(0, 1032, 1920, 48),
            monitor: ScreenRect::new(0, 0, 1920, 1080),
            dpi: Dpi::new(96),
            autohide: false,
        };
        OverlayLayout::compute(&taskbar, &GlobalSettings::default())
    }

    /// Menu Start đưa taskbar lên band cao hơn; chỉ cửa sổ có taskbar là owner mới lên theo.
    #[test]
    fn overlay_is_owned_by_the_taskbar_and_owner_is_restored() {
        // Máy không có Explorer (CI tối giản) thì không có gì để gắn.
        let Some(taskbar) = taskbar_window() else {
            eprintln!("bỏ qua: không có Shell_TrayWnd");
            return;
        };
        let win = TestWindow::new();
        let s = Win32OverlaySurface::detached();
        s.attach(win.0 .0 as isize);
        s.place(&geometry());
        assert_eq!(win.owner(), Some(taskbar), "sau place");

        // Explorer sập thì Windows tự gỡ owner về 0 (đo trên máy thật).
        // SAFETY: cửa sổ của thread này.
        unsafe { SetWindowLongPtrW(win.0, GWLP_HWNDPARENT, 0) };
        assert_eq!(win.owner(), None);
        // Foreground đổi có thể là do Start đang mở: không gắn lại lúc đó.
        s.reassert_topmost();
        assert_eq!(win.owner(), None, "reassert_topmost không đụng owner");
        s.place(&geometry());
        assert_eq!(win.owner(), Some(taskbar), "gắn lại ở place");

        // Owner cũ còn sống nhưng không phải taskbar hiện tại.
        let other = TestWindow::new();
        // SAFETY: hai cửa sổ của thread này.
        unsafe { SetWindowLongPtrW(win.0, GWLP_HWNDPARENT, other.0 .0 as isize) };
        assert_eq!(win.owner(), Some(other.0));
        s.place(&geometry());
        assert_eq!(win.owner(), Some(taskbar), "thay owner cũ");
    }

    /// Còn gộp hàng đợi input thì app bận là click vào taskbar bị kẹt.
    #[test]
    fn taskbar_input_is_not_tied_to_the_overlay_thread() {
        let Some(taskbar) = taskbar_window() else {
            eprintln!("bỏ qua: không có Shell_TrayWnd");
            return;
        };
        let win = TestWindow::new();
        let s = Win32OverlaySurface::detached();
        s.attach(win.0 .0 as isize);
        s.place(&geometry());
        // SAFETY: chỉ đọc thread sở hữu; gỡ một liên kết không có thì API trả lỗi.
        let still_attached = unsafe {
            AttachThreadInput(
                GetWindowThreadProcessId(win.0, None),
                GetWindowThreadProcessId(taskbar, None),
                false,
            )
        }
        .as_bool();
        assert!(!still_attached);
    }

    #[test]
    fn place_before_attach_still_sets_owner() {
        let Some(taskbar) = taskbar_window() else {
            eprintln!("bỏ qua: không có Shell_TrayWnd");
            return;
        };
        let win = TestWindow::new();
        let s = Win32OverlaySurface::detached();
        s.place(&geometry());
        s.attach(win.0 .0 as isize);
        assert_eq!(win.owner(), Some(taskbar));
    }
}
