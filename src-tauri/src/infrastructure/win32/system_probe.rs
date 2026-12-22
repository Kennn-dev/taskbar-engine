//! Đọc vị trí taskbar, DPI và màn hình chứa nó; và trạng thái quanh taskbar
//! (fullscreen, pin, taskbar tự ẩn, cửa sổ chạm overlay). Chỉ đọc; quyết định ở domain.

use windows::core::w;
use windows::Win32::Foundation::{HWND, LPARAM, RECT};
use windows::Win32::Graphics::Dwm::{
    DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS,
};
use windows::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromRect, MonitorFromWindow, HMONITOR, MONITORINFO,
    MONITOR_DEFAULTTONEAREST, MONITOR_DEFAULTTOPRIMARY,
};
use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
use windows::Win32::System::Threading::GetCurrentProcessId;
use windows::Win32::UI::HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI};
use windows::Win32::UI::Shell::{
    SHAppBarMessage, SHQueryUserNotificationState, ABM_GETSTATE, ABM_GETTASKBARPOS, ABS_AUTOHIDE,
    APPBARDATA, QUNS_BUSY, QUNS_PRESENTATION_MODE, QUNS_RUNNING_D3D_FULL_SCREEN,
};
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, FindWindowW, GetClassNameW, GetForegroundWindow, GetWindowLongPtrW, GetWindowRect,
    GetWindowThreadProcessId, IsIconic, IsWindowVisible, IsZoomed, GWL_EXSTYLE, GWL_STYLE,
    WS_CAPTION, WS_EX_TOOLWINDOW,
};

use crate::application::ports::SystemProbe;
use crate::domain::display::geometry::{Dpi, OverlayLayout, ScreenRect, TaskbarGeometry};
use crate::domain::display::visibility_policy::{
    autohide_taskbar_hidden, is_fullscreen, is_touching, ForegroundInfo, NotificationState,
    SystemSnapshot, WindowInfo,
};
use crate::domain::scene::global_settings::GlobalSettings;

/// Lớp cửa sổ của shell: không bao giờ tính là app đang chạm hay toàn màn hình.
const SHELL_CLASSES: [&str; 7] = [
    "Shell_TrayWnd",
    "Shell_SecondaryTrayWnd",
    "Progman",
    "WorkerW",
    "Windows.UI.Core.CoreWindow",
    // Alt-Tab, Task View (Windows 11) phủ kín màn hình và thành foreground.
    "XamlExplorerHostIslandWindow",
    "ForegroundStaging",
];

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
                // Nằm trên đường poll 500 ms: coordinator log một lần khi mất taskbar.
                tracing::debug!("không tìm thấy Shell_TrayWnd");
                None
            }
        }
    }
}

fn class_name(h: HWND) -> String {
    let mut buf = [0u16; 128];
    // SAFETY: `buf` là bộ đệm trên stack, API ghi tối đa `buf.len()` ký tự.
    let n = unsafe { GetClassNameW(h, &mut buf) };
    String::from_utf16_lossy(&buf[..n.max(0) as usize])
}

fn is_shell(h: HWND) -> bool {
    SHELL_CLASSES.contains(&class_name(h).as_str())
}

fn own_process(h: HWND) -> bool {
    let mut pid = 0u32;
    // SAFETY: `pid` trên stack; `h` có thể đã đóng, khi đó API trả 0 và pid = 0.
    unsafe { GetWindowThreadProcessId(h, Some(&mut pid)) };
    // SAFETY: không có tham số.
    pid == unsafe { GetCurrentProcessId() }
}

/// Khung nhìn thấy của cửa sổ (không tính viền trong suốt của Windows 10/11).
fn visible_frame(h: HWND) -> Option<ScreenRect> {
    let mut r = RECT::default();
    // SAFETY: `r` là RECT trên stack, đúng kích thước truyền vào.
    let dwm = unsafe {
        DwmGetWindowAttribute(
            h,
            DWMWA_EXTENDED_FRAME_BOUNDS,
            (&mut r as *mut RECT).cast(),
            std::mem::size_of::<RECT>() as u32,
        )
    };
    if dwm.is_err() {
        // SAFETY: như trên.
        unsafe { GetWindowRect(h, &mut r) }.ok()?;
    }
    Some(to_rect(r))
}

fn cloaked(h: HWND) -> bool {
    let mut v = 0u32;
    // SAFETY: `v` là u32 trên stack, đúng kích thước DWMWA_CLOAKED trả về.
    let ok = unsafe {
        DwmGetWindowAttribute(
            h,
            DWMWA_CLOAKED,
            (&mut v as *mut u32).cast(),
            std::mem::size_of::<u32>() as u32,
        )
    };
    ok.is_ok() && v != 0
}

fn window_info(h: HWND) -> Option<WindowInfo> {
    // SAFETY: các API chỉ đọc trạng thái của `h`; handle đã đóng thì trả FALSE/0.
    let (visible, minimized, ex) = unsafe {
        (
            IsWindowVisible(h).as_bool(),
            IsIconic(h).as_bool(),
            GetWindowLongPtrW(h, GWL_EXSTYLE),
        )
    };
    if !visible {
        // Phần lớn cửa sổ top-level là ẩn: bỏ qua sớm, khỏi gọi DWM.
        return None;
    }
    Some(WindowInfo {
        rect: visible_frame(h)?,
        visible,
        minimized,
        cloaked: cloaked(h),
        tool_window: ex & WS_EX_TOOLWINDOW.0 as isize != 0,
        ignored: own_process(h) || is_shell(h),
    })
}

struct TouchScan {
    taskbar: ScreenRect,
    overlay: ScreenRect,
    found: bool,
}

unsafe extern "system" fn touch_cb(h: HWND, lp: LPARAM) -> windows::core::BOOL {
    // SAFETY: `lp` là con trỏ tới `TouchScan` trên stack của `any_window_touching`,
    // sống suốt lời gọi `EnumWindows` (callback chạy đồng bộ trên cùng thread).
    let scan = unsafe { &mut *(lp.0 as *mut TouchScan) };
    if let Some(w) = window_info(h) {
        if is_touching(&w, &scan.taskbar, &scan.overlay) {
            scan.found = true;
            return false.into(); // dừng duyệt
        }
    }
    true.into()
}

fn any_window_touching(taskbar: ScreenRect, overlay: ScreenRect) -> bool {
    let mut scan = TouchScan {
        taskbar,
        overlay,
        found: false,
    };
    // SAFETY: callback chỉ dùng `scan` trong lúc EnumWindows chạy. EnumWindows trả
    // lỗi khi callback dừng sớm, nên không coi lỗi là thất bại.
    let _ = unsafe { EnumWindows(Some(touch_cb), LPARAM(&mut scan as *mut TouchScan as isize)) };
    scan.found
}

fn monitor_rect(hmon: HMONITOR) -> Option<ScreenRect> {
    let mut info = MONITORINFO {
        cbSize: std::mem::size_of::<MONITORINFO>() as u32,
        ..Default::default()
    };
    // SAFETY: `info` hợp lệ, `cbSize` đúng; `hmon` sai thì API trả FALSE.
    unsafe { GetMonitorInfoW(hmon, &mut info) }
        .as_bool()
        .then(|| to_rect(info.rcMonitor))
}

fn notification_state() -> NotificationState {
    // SAFETY: không có tham số; trả Result.
    match unsafe { SHQueryUserNotificationState() } {
        Ok(s) if s == QUNS_PRESENTATION_MODE => NotificationState::Presentation,
        Ok(s) if s == QUNS_RUNNING_D3D_FULL_SCREEN => NotificationState::D3dFullscreen,
        Ok(s) if s == QUNS_BUSY => NotificationState::Busy,
        Ok(_) => NotificationState::Normal,
        Err(e) => {
            tracing::debug!(error = %e, "SHQueryUserNotificationState lỗi");
            NotificationState::Normal
        }
    }
}

fn foreground_info() -> Option<ForegroundInfo> {
    // SAFETY: không có tham số.
    let fg = unsafe { GetForegroundWindow() };
    if fg.is_invalid() {
        return None;
    }
    // SAFETY: chỉ đọc; handle đã đóng thì trả monitor gần nhất / FALSE.
    let (hmon, zoomed, style) = unsafe {
        (
            MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST),
            IsZoomed(fg).as_bool(),
            GetWindowLongPtrW(fg, GWL_STYLE),
        )
    };
    let caption = WS_CAPTION.0 as isize;
    Some(ForegroundInfo {
        rect: visible_frame(fg)?,
        monitor: monitor_rect(hmon)?,
        zoomed,
        has_caption: style & caption == caption,
        cloaked: cloaked(fg),
        ignored: is_shell(fg) || own_process(fg),
    })
}

pub(crate) fn on_battery() -> bool {
    let mut st = SYSTEM_POWER_STATUS::default();
    // SAFETY: `st` là struct trên stack.
    if let Err(e) = unsafe { GetSystemPowerStatus(&mut st) } {
        tracing::debug!(error = %e, "GetSystemPowerStatus lỗi");
        return false;
    }
    st.ACLineStatus == 0
}

impl SystemProbe for Win32SystemProbe {
    fn snapshot(&self, global: &GlobalSettings) -> Option<SystemSnapshot> {
        let taskbar = self.taskbar()?;
        let taskbar_hidden = taskbar.autohide
            && Self::tray_window()
                .and_then(visible_frame)
                .is_some_and(|r| autohide_taskbar_hidden(&r, &taskbar.monitor));
        let overlay = OverlayLayout::compute(&taskbar, global).screen;
        Some(SystemSnapshot {
            taskbar,
            fullscreen: is_fullscreen(
                notification_state(),
                foreground_info().as_ref(),
                &taskbar.monitor,
            ),
            taskbar_hidden,
            on_battery: on_battery(),
            window_touching: any_window_touching(taskbar.rect, overlay),
        })
    }

    fn taskbar(&self) -> Option<TaskbarGeometry> {
        let tray = Self::tray_window()?;
        let mut data = APPBARDATA {
            cbSize: std::mem::size_of::<APPBARDATA>() as u32,
            hWnd: tray,
            ..Default::default()
        };
        // SAFETY: `data` là APPBARDATA hợp lệ, `cbSize` đúng, sống suốt lời gọi.
        if unsafe { SHAppBarMessage(ABM_GETTASKBARPOS, &mut data) } == 0 {
            tracing::debug!("ABM_GETTASKBARPOS thất bại");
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
