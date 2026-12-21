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
}
