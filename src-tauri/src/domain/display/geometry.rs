//! Hình học taskbar và overlay. Tọa độ Win32 là pixel vật lý; đổi sang CSS px
//! chỉ ở đây (skill `win32-adapter`, quy tắc 4).

use crate::domain::scene::global_settings::GlobalSettings;

/// Hình chữ nhật trên màn hình, pixel vật lý.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct ScreenRect {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

impl ScreenRect {
    pub const fn new(x: i32, y: i32, w: i32, h: i32) -> Self {
        Self { x, y, w, h }
    }
}

/// DPI của màn hình chứa taskbar. 96 = 100 %.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Dpi(u32);

impl Dpi {
    pub const BASE: u32 = 96;
    pub const DEFAULT: Dpi = Dpi(Self::BASE);

    /// DPI 0 (API lỗi) coi như 96.
    pub fn new(v: u32) -> Self {
        Self(if v == 0 { Self::BASE } else { v })
    }

    pub fn get(self) -> u32 {
        self.0
    }

    /// Hệ số đổi pixel vật lý → CSS px (`devicePixelRatio`).
    pub fn scale(self) -> f64 {
        f64::from(self.0) / f64::from(Self::BASE)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TaskbarGeometry {
    pub rect: ScreenRect,
    /// Màn hình chứa taskbar (để không kéo overlay vượt mép trên).
    pub monitor: ScreenRect,
    pub dpi: Dpi,
    pub autohide: bool,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct OverlaySizeCss {
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct OverlayGeometry {
    /// Vị trí cửa sổ overlay, pixel vật lý.
    pub screen: ScreenRect,
    pub css: OverlaySizeCss,
    /// Khoảng từ mép trên overlay tới mép trên taskbar (phần tràn), CSS px.
    pub taskbar_top_css: f64,
    pub taskbar_height_css: f64,
    pub dpr: f64,
}

impl OverlayGeometry {
    /// Điểm màn hình (pixel vật lý) → toạ độ CSS tính từ góc trên-trái overlay.
    pub fn to_css(&self, pt: (i32, i32)) -> (f64, f64) {
        let dpr = if self.dpr.is_finite() && self.dpr > 0.0 {
            self.dpr
        } else {
            1.0
        };
        (
            f64::from(pt.0 - self.screen.x) / dpr,
            f64::from(pt.1 - self.screen.y) / dpr,
        )
    }
}

pub struct OverlayLayout;

impl OverlayLayout {
    /// Overlay phủ taskbar và kéo lên trên thêm `round(h × ratio)` px vật lý, nhưng
    /// không vượt mép trên màn hình.
    pub fn compute(t: &TaskbarGeometry, g: &GlobalSettings) -> OverlayGeometry {
        let r = t.rect;
        let wanted = (f64::from(r.h) * g.overflow_max_ratio.get()).round() as i32;
        let room = (r.y - t.monitor.y).max(0);
        let extra = wanted.clamp(0, room);
        let screen = ScreenRect::new(r.x, r.y - extra, r.w, r.h + extra);
        let dpr = t.dpi.scale();
        OverlayGeometry {
            screen,
            css: OverlaySizeCss {
                width: f64::from(screen.w) / dpr,
                height: f64::from(screen.h) / dpr,
            },
            taskbar_top_css: f64::from(extra) / dpr,
            taskbar_height_css: f64::from(r.h) / dpr,
            dpr,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::shared::ratio::Ratio;

    fn taskbar(rect: ScreenRect, dpi: u32) -> TaskbarGeometry {
        TaskbarGeometry {
            rect,
            monitor: ScreenRect::new(0, 0, 1920, 1080),
            dpi: Dpi::new(dpi),
            autohide: false,
        }
    }

    fn global(ratio: f64) -> GlobalSettings {
        GlobalSettings {
            overflow_max_ratio: Ratio::new(ratio),
            ..GlobalSettings::default()
        }
    }

    #[test]
    fn overlay_extends_upwards() {
        let t = taskbar(ScreenRect::new(0, 1035, 1920, 45), 96);
        let g = OverlayLayout::compute(&t, &global(1.5));
        assert_eq!(g.screen, ScreenRect::new(0, 967, 1920, 113));
        assert_eq!(g.taskbar_top_css, 68.0);
        assert_eq!(g.taskbar_height_css, 45.0);
        assert_eq!(
            g.css,
            OverlaySizeCss {
                width: 1920.0,
                height: 113.0
            }
        );
        assert_eq!(g.dpr, 1.0);
    }

    #[test]
    fn overlay_clamped_to_screen_top() {
        let mut t = taskbar(ScreenRect::new(0, 60, 1920, 48), 96);
        t.monitor = ScreenRect::new(0, 20, 1920, 1080);
        let g = OverlayLayout::compute(&t, &global(3.0));
        assert_eq!(g.screen, ScreenRect::new(0, 20, 1920, 88));
        assert_eq!(g.taskbar_top_css, 40.0);
    }

    #[test]
    fn top_or_vertical_taskbar_gets_no_overflow() {
        // Taskbar sát mép trên màn hình: không có chỗ tràn, overlay trùng taskbar.
        let mut t = taskbar(ScreenRect::new(0, 0, 1920, 48), 96);
        t.monitor = ScreenRect::new(0, 0, 1920, 1080);
        let g = OverlayLayout::compute(&t, &global(3.0));
        assert_eq!(g.screen, ScreenRect::new(0, 0, 1920, 48));
        assert_eq!(g.taskbar_top_css, 0.0);
        // Taskbar dọc bên trái: cũng không tràn (bố trí theo cạnh: backlog).
        let mut v = taskbar(ScreenRect::new(0, 0, 48, 1080), 96);
        v.monitor = ScreenRect::new(0, 0, 1920, 1080);
        let g = OverlayLayout::compute(&v, &global(3.0));
        assert_eq!(g.screen, ScreenRect::new(0, 0, 48, 1080));
        assert_eq!(g.taskbar_top_css, 0.0);
    }

    #[test]
    fn css_values_at_144_dpi() {
        let t = taskbar(ScreenRect::new(0, 1008, 1920, 72), 144);
        let g = OverlayLayout::compute(&t, &global(1.0));
        assert_eq!(g.dpr, 1.5);
        assert_eq!(g.screen, ScreenRect::new(0, 936, 1920, 144));
        assert_eq!(
            g.css,
            OverlaySizeCss {
                width: 1280.0,
                height: 96.0
            }
        );
        assert_eq!(g.taskbar_top_css, 48.0);
        assert_eq!(g.taskbar_height_css, 48.0);
    }

    #[test]
    fn to_css_scales() {
        let g = |screen, dpr| OverlayGeometry {
            screen,
            css: OverlaySizeCss {
                width: 0.0,
                height: 0.0,
            },
            taskbar_top_css: 0.0,
            taskbar_height_css: 0.0,
            dpr,
        };
        let r = ScreenRect::new(0, 1000, 1920, 80);
        assert_eq!(g(r, 1.0).to_css((960, 1040)), (960.0, 40.0));
        let r = ScreenRect::new(100, 1500, 2880, 120);
        assert_eq!(g(r, 1.5).to_css((400, 1560)), (200.0, 40.0));
        // Chuột ở trên overlay: y âm.
        assert_eq!(g(r, 2.0).to_css((400, 1400)), (150.0, -50.0));
        // dpr hỏng thì coi như 1.
        assert_eq!(g(r, 0.0).to_css((101, 1501)), (1.0, 1.0));
    }

    #[test]
    fn dpi_change_changes_css_geometry() {
        let rect = ScreenRect::new(0, 1032, 1920, 48);
        let a = OverlayLayout::compute(&taskbar(rect, 96), &global(1.5));
        let b = OverlayLayout::compute(&taskbar(rect, 192), &global(1.5));
        assert_eq!(a.screen, b.screen);
        assert_ne!(a.css, b.css);
        assert_eq!(b.css.width, 960.0);
        assert_eq!(b.taskbar_height_css, 24.0);
        // DPI 0 (API lỗi) coi như 96.
        assert_eq!(Dpi::new(0).scale(), 1.0);
    }
}
