//! Khi nào overlay hiện, tạm dừng, và được vẽ phần tràn (spec mục 2, plan Task 10).
//! Hàm thuần: adapter Win32 đọc trạng thái hệ thống thành `SystemSnapshot`, mọi quyết định ở đây.

use super::geometry::{ScreenRect, TaskbarGeometry};
use crate::domain::scene::global_settings::{GlobalSettings, OverflowMode};

/// Trạng thái hệ thống quanh taskbar tại một thời điểm.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SystemSnapshot {
    pub taskbar: TaskbarGeometry,
    /// Có app toàn màn hình (video, game, trình chiếu) trên màn hình chính.
    pub fullscreen: bool,
    /// Taskbar tự ẩn và đang ẩn.
    pub taskbar_hidden: bool,
    pub on_battery: bool,
    /// Có cửa sổ chạm vào vùng overlay ngay trên taskbar (xem `is_touching`).
    pub window_touching: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Decision {
    pub visible: bool,
    /// Plugin nhận `pause`: dừng vẽ, dừng tín hiệu.
    pub paused: bool,
    pub overflow_allowed: bool,
}

pub struct VisibilityPolicy;

impl VisibilityPolicy {
    pub fn decide(s: &SystemSnapshot, g: &GlobalSettings) -> Decision {
        let visible = g.enabled && !s.fullscreen && !s.taskbar_hidden;
        // Ẩn thì plugin không cần chạy; chạy pin thì vẫn hiện nhưng dừng (nếu người dùng bật).
        let paused = !visible || (s.on_battery && g.pause_on_battery);
        let overflow_allowed = match g.overflow_mode {
            OverflowMode::Always => true,
            OverflowMode::Never => false,
            OverflowMode::Auto => !s.window_touching,
        };
        Decision {
            visible,
            paused,
            overflow_allowed,
        }
    }
}

/// Một cửa sổ top-level, đã đọc sẵn từ Win32.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct WindowInfo {
    /// Khung nhìn thấy (không tính viền trong suốt), pixel vật lý.
    pub rect: ScreenRect,
    pub visible: bool,
    pub minimized: bool,
    /// Bị DWM ẩn (app UWP chạy nền, desktop ảo khác).
    pub cloaked: bool,
    /// Cửa sổ phụ (tooltip, menu): `WS_EX_TOOLWINDOW`.
    pub tool_window: bool,
    /// Cửa sổ của shell hoặc của chính app (taskbar, desktop, overlay): luôn bỏ qua.
    pub ignored: bool,
}

/// `true` nếu cửa sổ chạm vùng overlay: đang hiện, không thu nhỏ, không bị cloak,
/// mép dưới tới sát taskbar (`bottom >= taskbar.top - 2`) và giao với rect overlay.
pub fn is_touching(w: &WindowInfo, taskbar: &ScreenRect, overlay: &ScreenRect) -> bool {
    if !w.visible || w.minimized || w.cloaked || w.tool_window || w.ignored {
        return false;
    }
    let r = &w.rect;
    if r.w <= 0 || r.h <= 0 {
        return false;
    }
    let bottom = r.y + r.h;
    bottom >= taskbar.y - 2 && intersects(r, overlay)
}

/// `true` nếu cửa sổ phủ kín màn hình (app toàn màn hình, F11, video phóng to).
pub fn covers_monitor(win: &ScreenRect, monitor: &ScreenRect) -> bool {
    win.x <= monitor.x
        && win.y <= monitor.y
        && win.x + win.w >= monitor.x + monitor.w
        && win.y + win.h >= monitor.y + monitor.h
}

/// Trạng thái thông báo của shell (`SHQueryUserNotificationState`), đã rút gọn.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NotificationState {
    Normal,
    /// App toàn màn hình (video, trình chiếu PowerPoint…).
    Busy,
    /// Game Direct3D toàn màn hình độc quyền.
    D3dFullscreen,
    /// Người dùng bật chế độ trình chiếu: áp cho mọi màn hình.
    Presentation,
}

/// Cửa sổ foreground, đủ để xét toàn màn hình.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ForegroundInfo {
    /// Khung nhìn thấy, pixel vật lý.
    pub rect: ScreenRect,
    /// Màn hình chứa cửa sổ (rcMonitor).
    pub monitor: ScreenRect,
    /// Đang phóng to (`IsZoomed`).
    pub zoomed: bool,
    /// Có thanh tiêu đề (`WS_CAPTION`): cửa sổ app thường, không phải popup không viền.
    pub has_caption: bool,
    pub cloaked: bool,
    /// Shell (Alt-Tab, Task View, desktop, taskbar) hoặc của chính app.
    pub ignored: bool,
}

/// `true` nếu overlay trên màn `monitor` phải nhường cho app toàn màn hình.
/// - Chế độ trình chiếu: luôn đúng.
/// - Busy / D3D: chỉ khi foreground nằm trên màn có taskbar (game ở màn phụ thì thôi).
/// - Còn lại: foreground phủ kín màn, trừ cửa sổ app thường đang phóng to (có thanh
///   tiêu đề): khi taskbar tự ẩn nó cũng phủ kín màn nhưng không phải toàn màn hình.
///   Popup không viền phóng to (game borderless) vẫn tính là toàn màn hình.
pub fn is_fullscreen(
    quns: NotificationState,
    fg: Option<&ForegroundInfo>,
    monitor: &ScreenRect,
) -> bool {
    if quns == NotificationState::Presentation {
        return true;
    }
    let Some(fg) = fg else {
        return false;
    };
    if fg.ignored || fg.cloaked || fg.monitor != *monitor {
        return false;
    }
    match quns {
        NotificationState::Busy | NotificationState::D3dFullscreen => true,
        _ => !(fg.zoomed && fg.has_caption) && covers_monitor(&fg.rect, monitor),
    }
}

/// `true` nếu taskbar tự ẩn đang ẩn: cửa sổ taskbar gần như đã trượt khỏi màn hình
/// (Windows để lại dải 2 px ở mép dưới).
pub fn autohide_taskbar_hidden(tray_window: &ScreenRect, monitor: &ScreenRect) -> bool {
    const VISIBLE_STRIP: i32 = 4;
    monitor.y + monitor.h - tray_window.y <= VISIBLE_STRIP
}

fn intersects(a: &ScreenRect, b: &ScreenRect) -> bool {
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::display::geometry::Dpi;

    fn snap() -> SystemSnapshot {
        SystemSnapshot {
            taskbar: TaskbarGeometry {
                rect: ScreenRect::new(0, 1032, 1920, 48),
                monitor: ScreenRect::new(0, 0, 1920, 1080),
                dpi: Dpi::DEFAULT,
                autohide: false,
            },
            fullscreen: false,
            taskbar_hidden: false,
            on_battery: false,
            window_touching: false,
        }
    }

    fn global(mode: OverflowMode) -> GlobalSettings {
        GlobalSettings {
            overflow_mode: mode,
            ..GlobalSettings::default()
        }
    }

    const SHOWN: Decision = Decision {
        visible: true,
        paused: false,
        overflow_allowed: true,
    };

    #[test]
    fn disabled_hides() {
        let g = GlobalSettings {
            enabled: false,
            ..GlobalSettings::default()
        };
        let d = VisibilityPolicy::decide(&snap(), &g);
        assert!(!d.visible);
        assert!(d.paused, "ẩn thì plugin không cần chạy");
    }

    #[test]
    fn fullscreen_hides_and_pauses() {
        let s = SystemSnapshot {
            fullscreen: true,
            ..snap()
        };
        let d = VisibilityPolicy::decide(&s, &GlobalSettings::default());
        assert!(!d.visible && d.paused);
    }

    #[test]
    fn autohide_hidden_hides() {
        let s = SystemSnapshot {
            taskbar_hidden: true,
            ..snap()
        };
        let d = VisibilityPolicy::decide(&s, &GlobalSettings::default());
        assert!(!d.visible && d.paused);
    }

    #[test]
    fn battery_pauses_only_when_on() {
        let s = SystemSnapshot {
            on_battery: true,
            ..snap()
        };
        let on = VisibilityPolicy::decide(&s, &GlobalSettings::default());
        assert!(on.visible && on.paused, "pin: vẫn hiện, chỉ dừng");
        let off = VisibilityPolicy::decide(
            &s,
            &GlobalSettings {
                pause_on_battery: false,
                ..GlobalSettings::default()
            },
        );
        assert_eq!(off, SHOWN);
        assert_eq!(
            VisibilityPolicy::decide(&snap(), &GlobalSettings::default()),
            SHOWN,
            "cắm sạc thì chạy bình thường"
        );
    }

    #[test]
    fn auto_clips_when_touching() {
        let s = SystemSnapshot {
            window_touching: true,
            ..snap()
        };
        let d = VisibilityPolicy::decide(&s, &global(OverflowMode::Auto));
        assert!(d.visible && !d.paused && !d.overflow_allowed);
    }

    #[test]
    fn auto_overflows_when_clear() {
        assert_eq!(
            VisibilityPolicy::decide(&snap(), &global(OverflowMode::Auto)),
            SHOWN
        );
    }

    #[test]
    fn always_ignores_touching() {
        let s = SystemSnapshot {
            window_touching: true,
            ..snap()
        };
        assert_eq!(
            VisibilityPolicy::decide(&s, &global(OverflowMode::Always)),
            SHOWN
        );
    }

    #[test]
    fn never_never_overflows() {
        let d = VisibilityPolicy::decide(&snap(), &global(OverflowMode::Never));
        assert!(d.visible && !d.overflow_allowed);
    }

    // ---- is_touching -----------------------------------------------------------

    const TASKBAR: ScreenRect = ScreenRect::new(0, 1032, 1920, 48);
    const OVERLAY: ScreenRect = ScreenRect::new(0, 960, 1920, 120);

    fn win(rect: ScreenRect) -> WindowInfo {
        WindowInfo {
            rect,
            visible: true,
            minimized: false,
            cloaked: false,
            tool_window: false,
            ignored: false,
        }
    }

    #[test]
    fn maximized_window_touches() {
        assert!(is_touching(
            &win(ScreenRect::new(0, 0, 1920, 1032)),
            &TASKBAR,
            &OVERLAY
        ));
    }

    #[test]
    fn window_ending_within_two_px_of_taskbar_touches() {
        assert!(is_touching(
            &win(ScreenRect::new(200, 300, 800, 730)),
            &TASKBAR,
            &OVERLAY
        ));
        assert!(
            !is_touching(
                &win(ScreenRect::new(200, 300, 800, 700)),
                &TASKBAR,
                &OVERLAY
            ),
            "kết thúc 32 px trên taskbar: chưa chạm"
        );
    }

    #[test]
    fn window_outside_overlay_columns_does_not_touch() {
        let other_monitor = ScreenRect::new(1920, 0, 1920, 1080);
        assert!(!is_touching(&win(other_monitor), &TASKBAR, &OVERLAY));
    }

    #[test]
    fn hidden_minimized_cloaked_tool_or_ignored_windows_never_touch() {
        let r = ScreenRect::new(0, 0, 1920, 1032);
        for w in [
            WindowInfo {
                visible: false,
                ..win(r)
            },
            WindowInfo {
                minimized: true,
                ..win(r)
            },
            WindowInfo {
                cloaked: true,
                ..win(r)
            },
            WindowInfo {
                tool_window: true,
                ..win(r)
            },
            WindowInfo {
                ignored: true,
                ..win(r)
            },
        ] {
            assert!(!is_touching(&w, &TASKBAR, &OVERLAY), "{w:?}");
        }
    }

    const MONITOR: ScreenRect = ScreenRect::new(0, 0, 1920, 1080);

    #[test]
    fn covering_window_is_fullscreen_maximized_is_not() {
        assert!(covers_monitor(&MONITOR, &MONITOR));
        assert!(covers_monitor(
            &ScreenRect::new(-8, -8, 1936, 1096),
            &MONITOR
        ));
        assert!(!covers_monitor(
            &ScreenRect::new(0, 0, 1920, 1032),
            &MONITOR
        ));
        assert!(!covers_monitor(
            &ScreenRect::new(1920, 0, 1920, 1080),
            &MONITOR
        ));
    }

    #[test]
    fn autohide_taskbar_hidden_when_slid_off_screen() {
        assert!(autohide_taskbar_hidden(
            &ScreenRect::new(0, 1078, 1920, 48),
            &MONITOR
        ));
        assert!(!autohide_taskbar_hidden(
            &ScreenRect::new(0, 1032, 1920, 48),
            &MONITOR
        ));
        // Đang trượt lên được nửa đường: coi như đang hiện.
        assert!(!autohide_taskbar_hidden(
            &ScreenRect::new(0, 1056, 1920, 48),
            &MONITOR
        ));
    }

    #[test]
    fn empty_window_does_not_touch() {
        assert!(!is_touching(
            &win(ScreenRect::new(500, 1031, 0, 0)),
            &TASKBAR,
            &OVERLAY
        ));
    }

    const MON: ScreenRect = ScreenRect {
        x: 0,
        y: 0,
        w: 1920,
        h: 1080,
    };

    fn fg(rect: ScreenRect) -> ForegroundInfo {
        ForegroundInfo {
            rect,
            monitor: MON,
            zoomed: false,
            has_caption: false,
            cloaked: false,
            ignored: false,
        }
    }

    #[test]
    fn maximized_borderless_popup_is_fullscreen() {
        // Game "borderless windowed" phóng to một cửa sổ WS_POPUP: không có thanh tiêu đề.
        let f = ForegroundInfo {
            zoomed: true,
            ..fg(MON)
        };
        assert!(is_fullscreen(NotificationState::Normal, Some(&f), &MON));
    }

    #[test]
    fn maximized_under_autohide_is_not_fullscreen() {
        // Taskbar tự ẩn: work area = cả màn hình, cửa sổ phóng to phủ kín màn.
        let f = ForegroundInfo {
            zoomed: true,
            has_caption: true,
            ..fg(MON)
        };
        assert!(!is_fullscreen(NotificationState::Normal, Some(&f), &MON));
    }

    #[test]
    fn borderless_window_covering_monitor_is_fullscreen() {
        assert!(is_fullscreen(
            NotificationState::Normal,
            Some(&fg(MON)),
            &MON
        ));
        let smaller = fg(ScreenRect::new(0, 0, 1920, 1000));
        assert!(!is_fullscreen(
            NotificationState::Normal,
            Some(&smaller),
            &MON
        ));
    }

    #[test]
    fn busy_or_d3d_counts_only_on_taskbar_monitor() {
        let other = ForegroundInfo {
            monitor: ScreenRect::new(1920, 0, 1920, 1080),
            ..fg(ScreenRect::new(1920, 0, 1920, 1080))
        };
        for q in [NotificationState::Busy, NotificationState::D3dFullscreen] {
            assert!(!is_fullscreen(q, Some(&other), &MON), "{q:?} ở màn khác");
            let here = fg(ScreenRect::new(100, 100, 800, 600));
            assert!(is_fullscreen(q, Some(&here), &MON), "{q:?} ở màn taskbar");
        }
    }

    #[test]
    fn presentation_mode_is_always_fullscreen() {
        assert!(is_fullscreen(NotificationState::Presentation, None, &MON));
    }

    #[test]
    fn shell_or_cloaked_foreground_is_not_fullscreen() {
        // Alt-Tab / Task View phủ kín màn hình nhưng là shell.
        let shell = ForegroundInfo {
            ignored: true,
            ..fg(MON)
        };
        let cloaked = ForegroundInfo {
            cloaked: true,
            ..fg(MON)
        };
        for f in [shell, cloaked] {
            assert!(!is_fullscreen(NotificationState::Busy, Some(&f), &MON));
            assert!(!is_fullscreen(NotificationState::Normal, Some(&f), &MON));
        }
        assert!(!is_fullscreen(NotificationState::Normal, None, &MON));
    }
}
