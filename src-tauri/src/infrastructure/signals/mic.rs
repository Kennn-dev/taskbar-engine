//! Tín hiệu `mic` (spec mục 5): `{ supported, active, level }`. `active` là có app nào đang
//! thu micro không, `level` 0–1 là độ to (cùng thang dB với `audio.level`), luôn 0 khi
//! không ai thu.
//!
//! App **không mở micro và không đọc âm thanh**: chỉ hỏi Windows xem phiên thu nào đang chạy
//! và số chỉ của đồng hồ đo mức (`infrastructure/win32/mic.rs`). Phần quyết định (`MicPoller`)
//! là code thuần, test được trên mọi máy.

use std::time::{Duration, Instant};

use serde::Serialize;

use super::audio::to_unit;

/// Nhịp đọc độ to khi có người dùng micro.
pub const POLL_ACTIVE: Duration = Duration::from_millis(40);
/// Nhịp kiểm có ai bắt đầu dùng micro không.
pub const SESSIONS_EVERY: Duration = Duration::from_millis(250);
/// Nhịp liệt kê lại micro (cắm, rút, đổi thiết bị; mở lại thiết bị vừa lỗi).
pub const DEVICES_EVERY: Duration = Duration::from_secs(2);

#[derive(Debug, Clone, Copy, PartialEq, Serialize, specta::Type)]
pub struct MicPayload {
    pub supported: bool,
    pub active: bool,
    #[specta(type = specta_typescript::Number)]
    pub level: f32,
}

/// Nguồn đọc micro thô. Bản thật gọi Core Audio, bản giả dùng trong test.
pub trait MicSource {
    /// Liệt kê lại micro. `false` khi máy không có micro nào hoặc không đọc được.
    fn refresh_devices(&mut self) -> bool;
    /// Có phiên thu nào đang chạy trên các micro đó không.
    fn refresh_sessions(&mut self) -> bool;
    /// Biên độ đỉnh (tuyến tính 0–1) của các micro đang được thu.
    fn peak(&mut self) -> f32;
}

/// Khi nào hỏi lại thứ gì. Hỏi thiết bị và phiên thu tốn hơn đọc đồng hồ nên làm thưa hơn.
#[derive(Debug)]
pub struct MicPoller {
    next_devices: Instant,
    next_sessions: Instant,
    supported: bool,
    active: bool,
}

impl MicPoller {
    pub fn new(now: Instant) -> Self {
        Self {
            next_devices: now,
            next_sessions: now,
            supported: false,
            active: false,
        }
    }

    pub fn poll(&mut self, now: Instant, source: &mut impl MicSource) -> MicPayload {
        if now >= self.next_devices {
            self.next_devices = now + DEVICES_EVERY;
            self.supported = source.refresh_devices();
            // Danh sách thiết bị vừa mới: trạng thái phiên thu cũ không còn đúng.
            self.next_sessions = now;
        }
        if now >= self.next_sessions {
            self.next_sessions = now + SESSIONS_EVERY;
            self.active = self.supported && source.refresh_sessions();
        }
        let level = if self.active { source.peak() } else { 0.0 };
        MicPayload {
            supported: self.supported,
            active: self.active,
            // Hai chữ số là đủ, và bớt gửi những thay đổi không ai thấy.
            level: (to_unit(level) * 100.0).round() / 100.0,
        }
    }

    /// Chờ bao lâu tới lần đọc kế tiếp.
    pub fn wait(&self) -> Duration {
        if self.active {
            POLL_ACTIVE
        } else {
            SESSIONS_EVERY
        }
    }
}

/// Mô tả tín hiệu `mic` (dùng chung cho provider thật và bản không hỗ trợ).
pub fn descriptor() -> crate::domain::signal::descriptor::SignalDescriptor {
    crate::domain::signal::descriptor::SignalDescriptor {
        name: crate::domain::signal::name::SignalName::parse("mic").expect("tên hợp lệ"),
        permission_label: crate::domain::shared::localized::LocalizedText::Map {
            vi: Some("Biết khi micro đang được dùng và độ to (không nghe được nội dung)".into()),
            en: Some(
                "Know when the microphone is in use and how loud it is (not what is said)".into(),
            ),
        },
        max_rate_hz: 30,
    }
}

#[cfg(windows)]
pub use provider::MicProvider;

#[cfg(windows)]
mod provider {
    use std::sync::mpsc::{self, RecvTimeoutError, Sender};
    use std::thread::{self, JoinHandle};
    use std::time::Instant;

    use super::super::on_change::OnChange;
    use super::{MicPoller, MicSource};
    use crate::application::ports::SignalProvider;
    use crate::application::signal_registry::SignalEmitter;
    use crate::infrastructure::win32::mic::CaptureMeters;

    impl MicSource for CaptureMeters {
        fn refresh_devices(&mut self) -> bool {
            CaptureMeters::refresh_devices(self)
        }
        fn refresh_sessions(&mut self) -> bool {
            CaptureMeters::refresh_sessions(self)
        }
        fn peak(&mut self) -> f32 {
            CaptureMeters::peak(self)
        }
    }

    /// Thread riêng giữ các đối tượng COM (không `Send`).
    #[derive(Default)]
    pub struct MicProvider {
        stop: Option<Sender<()>>,
        handle: Option<JoinHandle<()>>,
    }

    impl SignalProvider for MicProvider {
        fn descriptor(&self) -> crate::domain::signal::descriptor::SignalDescriptor {
            super::descriptor()
        }

        fn start(&mut self, emit: SignalEmitter) {
            self.stop();
            let (tx, rx) = mpsc::channel::<()>();
            let spawned = thread::Builder::new()
                .name("signal-mic".into())
                .spawn(move || {
                    let mut meters = CaptureMeters::new();
                    let mut poller = MicPoller::new(Instant::now());
                    let mut last = OnChange::default();
                    loop {
                        last.offer(poller.poll(Instant::now(), &mut meters), |p| emit.send(p));
                        match rx.recv_timeout(poller.wait()) {
                            Err(RecvTimeoutError::Timeout) => {}
                            _ => break,
                        }
                    }
                });
            match spawned {
                Ok(h) => {
                    self.stop = Some(tx);
                    self.handle = Some(h);
                }
                Err(e) => tracing::error!(error = %e, "không tạo được thread micro"),
            }
        }

        fn stop(&mut self) {
            if let Some(tx) = self.stop.take() {
                let _ = tx.send(());
            }
            if let Some(h) = self.handle.take() {
                if h.join().is_err() {
                    tracing::error!("thread micro panic");
                }
            }
        }
    }

    impl Drop for MicProvider {
        fn drop(&mut self) {
            self.stop();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Default)]
    struct Fake {
        has_mic: bool,
        in_use: bool,
        peak: f32,
        device_calls: u32,
        session_calls: u32,
        peak_calls: u32,
    }

    impl MicSource for Fake {
        fn refresh_devices(&mut self) -> bool {
            self.device_calls += 1;
            self.has_mic
        }
        fn refresh_sessions(&mut self) -> bool {
            self.session_calls += 1;
            self.in_use
        }
        fn peak(&mut self) -> f32 {
            self.peak_calls += 1;
            self.peak
        }
    }

    const MS: Duration = Duration::from_millis(1);

    #[test]
    fn mic_reports_unsupported_without_a_microphone() {
        let t0 = Instant::now();
        let mut src = Fake {
            in_use: true,
            peak: 1.0,
            ..Fake::default()
        };
        let mut p = MicPoller::new(t0);
        let off = MicPayload {
            supported: false,
            active: false,
            level: 0.0,
        };
        assert_eq!(p.poll(t0, &mut src), off);
        assert_eq!(src.session_calls + src.peak_calls, 0);
        // Cắm micro vào: thấy ở lần liệt kê kế tiếp, kèm luôn trạng thái đang dùng.
        src.has_mic = true;
        assert_eq!(p.poll(t0 + 1999 * MS, &mut src), off);
        let on = p.poll(t0 + 2000 * MS, &mut src);
        assert!(on.supported && on.active && on.level == 1.0, "{on:?}");
        // Rút ra: tắt ngay, không giữ mức cũ.
        src.has_mic = false;
        assert_eq!(p.poll(t0 + 4000 * MS, &mut src), off);
    }

    #[test]
    fn mic_level_is_zero_and_unread_when_nobody_records() {
        let t0 = Instant::now();
        let mut src = Fake {
            has_mic: true,
            peak: 0.9,
            ..Fake::default()
        };
        let mut p = MicPoller::new(t0);
        let idle = p.poll(t0, &mut src);
        assert!(idle.supported && !idle.active && idle.level == 0.0);
        assert_eq!(src.peak_calls, 0);
        assert_eq!(p.wait(), SESSIONS_EVERY);

        src.in_use = true;
        let on = p.poll(t0 + 250 * MS, &mut src);
        assert!(on.active && on.level > 0.9, "{on:?}");
        assert_eq!(p.wait(), POLL_ACTIVE);

        src.in_use = false;
        let off = p.poll(t0 + 500 * MS, &mut src);
        assert!(!off.active && off.level == 0.0, "{off:?}");
    }

    #[test]
    fn mic_reads_loudness_often_but_devices_and_sessions_rarely() {
        let t0 = Instant::now();
        let mut src = Fake {
            has_mic: true,
            in_use: true,
            peak: 0.1,
            ..Fake::default()
        };
        let mut p = MicPoller::new(t0);
        for i in 0..200u32 {
            p.poll(t0 + 10 * i * MS, &mut src);
        }
        assert_eq!(src.peak_calls, 200);
        assert_eq!(src.device_calls, 1);
        assert_eq!(src.session_calls, 8);
    }

    #[test]
    fn mic_level_uses_the_decibel_scale_of_audio() {
        let t0 = Instant::now();
        let level = |peak: f32| {
            let mut src = Fake {
                has_mic: true,
                in_use: true,
                peak,
                ..Fake::default()
            };
            MicPoller::new(t0).poll(t0, &mut src).level
        };
        assert_eq!(level(0.0), 0.0);
        assert_eq!(level(f32::NAN), 0.0);
        assert_eq!(level(1.0), 1.0);
        assert_eq!(level(7.0), 1.0);
        // −20 dB và −40 dB trên thang −70..0.
        assert_eq!(level(0.1), 0.71);
        assert_eq!(level(0.01), 0.43);
    }

    #[test]
    fn mic_payload_field_names_match_the_spec() {
        let v = serde_json::to_value(MicPayload {
            supported: true,
            active: true,
            level: 0.5,
        })
        .unwrap();
        assert_eq!(
            v,
            serde_json::json!({ "supported": true, "active": true, "level": 0.5 })
        );
    }
}
