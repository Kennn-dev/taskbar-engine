//! Trạng thái overlay gửi xuống trang overlay (event `overlay-state`). Đơn vị CSS px.
//! Số thực ở đây luôn hữu hạn (đã kẹp), nên bên TS là `number`, không phải `number | null`.

use serde::Serialize;

use crate::domain::display::geometry::OverlayGeometry;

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
