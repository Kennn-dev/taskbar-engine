//! Trạng thái overlay gửi xuống trang overlay (event `overlay-state`). Đơn vị CSS px.
//! Số thực ở đây luôn hữu hạn (đã kẹp), nên bên TS là `number`, không phải `number | null`.

use serde::Serialize;

use crate::application::ports::SystemProbe;
use crate::domain::display::geometry::{
    Dpi, OverlayGeometry, OverlayLayout, ScreenRect, TaskbarGeometry,
};
use crate::domain::scene::global_settings::{GlobalSettings, OverflowMode};

#[derive(Debug, Clone, Copy, PartialEq, Serialize, specta::Type)]
pub struct OverlaySize {
    #[specta(type = specta_typescript::Number)]
    pub width: f64,
    #[specta(type = specta_typescript::Number)]
    pub height: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct OverlayState {
    pub visible: bool,
    pub paused: bool,
    pub overflow_allowed: bool,
    pub overlay: OverlaySize,
    /// Khoảng từ mép trên overlay tới mép trên taskbar.
    #[specta(type = specta_typescript::Number)]
    pub taskbar_top: f64,
    #[specta(type = specta_typescript::Number)]
    pub taskbar_height: f64,
    #[specta(type = specta_typescript::Number)]
    pub dpr: f64,
}

impl OverlayState {
    pub fn new(g: &OverlayGeometry, visible: bool, paused: bool, overflow_allowed: bool) -> Self {
        Self {
            visible,
            paused,
            overflow_allowed,
            overlay: OverlaySize {
                width: g.css.width,
                height: g.css.height,
            },
            taskbar_top: g.taskbar_top_css,
            taskbar_height: g.taskbar_height_css,
            dpr: g.dpr,
        }
    }
}

/// Taskbar giả định khi không đọc được taskbar thật (1080p, cao 48 px, 96 DPI),
/// để overlay vẫn dựng được thay vì trắng.
const FALLBACK_TASKBAR: TaskbarGeometry = TaskbarGeometry {
    rect: ScreenRect::new(0, 1032, 1920, 48),
    monitor: ScreenRect::new(0, 0, 1920, 1080),
    dpi: Dpi::DEFAULT,
    autohide: false,
};

/// Trạng thái overlay lúc này theo taskbar và cài đặt chung. Task 10
/// (`OverlayCoordinator`) thêm `paused` theo fullscreen/pin và quyết định tràn ở `Auto`.
pub fn current(probe: &dyn SystemProbe, global: &GlobalSettings) -> OverlayState {
    let taskbar = probe.taskbar().unwrap_or_else(|| {
        tracing::warn!("không đọc được taskbar, dùng kích thước giả định");
        FALLBACK_TASKBAR
    });
    let g = OverlayLayout::compute(&taskbar, global);
    OverlayState::new(
        &g,
        global.enabled,
        false,
        global.overflow_mode != OverflowMode::Never,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::display::geometry::{OverlaySizeCss, ScreenRect};

    #[test]
    fn new_copies_css_geometry_and_flags() {
        let g = OverlayGeometry {
            screen: ScreenRect::new(0, 1000, 1920, 80),
            css: OverlaySizeCss {
                width: 1536.0,
                height: 64.0,
            },
            taskbar_top_css: 25.6,
            taskbar_height_css: 38.4,
            dpr: 1.25,
        };
        let s = OverlayState::new(&g, true, false, true);
        assert_eq!(
            s.overlay,
            OverlaySize {
                width: 1536.0,
                height: 64.0
            }
        );
        assert_eq!((s.taskbar_top, s.taskbar_height, s.dpr), (25.6, 38.4, 1.25));
        assert!(s.visible && !s.paused && s.overflow_allowed);
        let json = serde_json::to_value(s).unwrap();
        assert!(json.get("overflowAllowed").is_some() && json.get("taskbarTop").is_some());
    }
}
