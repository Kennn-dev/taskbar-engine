//! Tín hiệu `cursor` (spec mục 5): `{ x, y, vx, vy, inside }`. Rust gửi toạ độ CSS tính từ góc
//! trên-trái **overlay**; overlay dịch về toạ độ từng instance và tính lại `inside`.

use serde::Serialize;

/// Một lần đọc chuột: toạ độ CSS của overlay và thời điểm (ms).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Sample {
    pub x: f64,
    pub y: f64,
    pub t_ms: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, specta::Type)]
pub struct CursorPayload {
    #[specta(type = specta_typescript::Number)]
    pub x: f64,
    #[specta(type = specta_typescript::Number)]
    pub y: f64,
    /// px CSS mỗi giây.
    #[specta(type = specta_typescript::Number)]
    pub vx: f64,
    #[specta(type = specta_typescript::Number)]
    pub vy: f64,
    /// Chuột trong overlay (overlay tính lại theo từng instance).
    pub inside: bool,
}

/// Vận tốc px/giây giữa hai lần đọc. `dt` bằng 0 (hoặc đồng hồ lùi) thì trả `(0, 0)`.
pub fn velocity(prev: Sample, cur: Sample) -> (f64, f64) {
    if cur.t_ms <= prev.t_ms {
        return (0.0, 0.0);
    }
    let dt = (cur.t_ms - prev.t_ms) as f64 / 1000.0;
    ((cur.x - prev.x) / dt, (cur.y - prev.y) / dt)
}

/// Payload từ lần đọc trước (nếu có) và lần đọc này. `size` là kích thước CSS của overlay.
pub fn payload(prev: Option<Sample>, cur: Sample, size: (f64, f64)) -> CursorPayload {
    let (vx, vy) = prev.map_or((0.0, 0.0), |p| velocity(p, cur));
    CursorPayload {
        x: cur.x,
        y: cur.y,
        vx,
        vy,
        inside: cur.x >= 0.0 && cur.y >= 0.0 && cur.x < size.0 && cur.y < size.1,
    }
}

/// Chỉ gửi khi chuột đổi chỗ, và một lần nữa khi vừa dừng (để vận tốc về 0).
#[derive(Debug, Default)]
pub struct Motion {
    prev: Option<Sample>,
    moving: bool,
}

impl Motion {
    /// `send` trả `false` (bị throttle) thì giữ mốc cũ, lần sau gửi bù.
    pub fn step(
        &mut self,
        cur: Sample,
        size: (f64, f64),
        send: impl FnOnce(&CursorPayload) -> bool,
    ) {
        let changed = self.prev.is_none_or(|p| p.x != cur.x || p.y != cur.y);
        if changed || self.moving {
            if !send(&payload(self.prev, cur, size)) {
                return;
            }
            self.moving = changed;
        }
        self.prev = Some(cur);
    }
}

/// Mô tả tín hiệu `cursor` (dùng chung cho provider thật và bản không hỗ trợ).
pub fn descriptor() -> crate::domain::signal::descriptor::SignalDescriptor {
    crate::domain::signal::descriptor::SignalDescriptor {
        name: crate::domain::signal::name::SignalName::parse("cursor").expect("tên hợp lệ"),
        permission_label: crate::domain::shared::localized::LocalizedText::Map {
            vi: Some("Biết vị trí con trỏ chuột".into()),
            en: Some("Know the mouse pointer position".into()),
        },
        max_rate_hz: 60,
    }
}

/// Provider thật: đọc `GetCursorPos` mỗi 16 ms, chỉ gửi khi chuột đổi chỗ, và một lần nữa
/// khi chuột dừng (để vận tốc về 0).
#[cfg(windows)]
pub struct CursorProvider {
    overlay: std::sync::Arc<dyn crate::application::ports::OverlayGeometrySource>,
    clock: std::sync::Arc<dyn crate::application::ports::Clock>,
    ticker: super::ticker::Ticker,
}

#[cfg(windows)]
impl CursorProvider {
    pub fn new(
        overlay: std::sync::Arc<dyn crate::application::ports::OverlayGeometrySource>,
        clock: std::sync::Arc<dyn crate::application::ports::Clock>,
    ) -> Self {
        Self {
            overlay,
            clock,
            ticker: super::ticker::Ticker::default(),
        }
    }
}

#[cfg(windows)]
impl crate::application::ports::SignalProvider for CursorProvider {
    fn descriptor(&self) -> crate::domain::signal::descriptor::SignalDescriptor {
        descriptor()
    }

    fn start(&mut self, emit: crate::application::signal_registry::SignalEmitter) {
        let overlay = self.overlay.clone();
        let clock = self.clock.clone();
        let mut motion = Motion::default();
        self.ticker
            .start("cursor", std::time::Duration::from_millis(16), move || {
                let (Some(g), Some(pt)) = (
                    overlay.geometry(),
                    crate::infrastructure::win32::cursor::position(),
                ) else {
                    return;
                };
                let (x, y) = g.to_css(pt);
                let cur = Sample {
                    x,
                    y,
                    t_ms: clock.now_ms(),
                };
                motion.step(cur, (g.css.width, g.css.height), |p| emit.send(p));
            });
    }

    fn stop(&mut self) {
        self.ticker.stop();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn s(x: f64, y: f64, t_ms: u64) -> Sample {
        Sample { x, y, t_ms }
    }

    #[test]
    fn signal_velocity_px_per_s() {
        assert_eq!(
            velocity(s(0.0, 0.0, 1000), s(10.0, -5.0, 1100)),
            (100.0, -50.0)
        );
    }

    #[test]
    fn signal_velocity_zero_dt_safe() {
        assert_eq!(velocity(s(0.0, 0.0, 1000), s(10.0, 5.0, 1000)), (0.0, 0.0));
        assert_eq!(velocity(s(0.0, 0.0, 1000), s(10.0, 5.0, 900)), (0.0, 0.0));
    }

    #[test]
    fn signal_cursor_sends_while_moving_then_once_at_rest() {
        let mut m = Motion::default();
        let mut sent = Vec::new();
        for (x, t) in [
            (0.0, 0),
            (0.0, 16),
            (0.0, 32),
            (8.0, 48),
            (8.0, 64),
            (8.0, 80),
        ] {
            m.step(s(x, 0.0, t), (100.0, 50.0), |p| {
                sent.push((t, p.vx));
                true
            });
        }
        assert_eq!(sent, vec![(0, 0.0), (16, 0.0), (48, 500.0), (64, 0.0)]);
        // Bị throttle: mốc cũ được giữ nên lần sau vẫn gửi đủ quãng đường.
        m.step(s(16.0, 0.0, 96), (100.0, 50.0), |_| false);
        let mut vx = 0.0;
        m.step(s(24.0, 0.0, 112), (100.0, 50.0), |p| {
            vx = p.vx;
            true
        });
        assert_eq!(vx, 500.0);
    }

    #[test]
    fn signal_cursor_payload_inside_and_first_sample() {
        let p = payload(None, s(5.0, 5.0, 10), (100.0, 50.0));
        assert_eq!((p.vx, p.vy, p.inside), (0.0, 0.0, true));
        let p = payload(Some(s(5.0, 5.0, 10)), s(5.0, -1.0, 20), (100.0, 50.0));
        assert!(!p.inside);
        assert_eq!(p.vy, -600.0);
        let p = payload(None, s(100.0, 0.0, 10), (100.0, 50.0));
        assert!(!p.inside, "mép phải là ngoài");
    }
}
