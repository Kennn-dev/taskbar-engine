//! Tín hiệu `brightness` (spec mục 5): `{ supported, value }` (`value` 0–100 hoặc `null`),
//! gửi lúc bắt đầu và mỗi khi đổi. Màn hình rời thường không hỗ trợ (`supported: false`).
//!
//! Trên Windows đọc `WmiMonitorBrightness` (namespace `ROOT\WMI`) mỗi giây và chỉ gửi khi
//! khác lần trước. (Plan định dùng `WmiMonitorBrightnessEvent`; vòng lặp đọc định kỳ dừng
//! được ngay khi `stop`, còn iterator sự kiện của crate `wmi` chặn tới sự kiện kế.)

use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, specta::Type)]
pub struct BrightnessPayload {
    pub supported: bool,
    pub value: Option<u8>,
}

/// `None` (không đọc được) → không hỗ trợ. Giá trị trên 100 bị kẹp.
pub fn payload_from(v: Option<u8>) -> BrightnessPayload {
    match v {
        Some(v) => BrightnessPayload {
            supported: true,
            value: Some(v.min(100)),
        },
        None => BrightnessPayload {
            supported: false,
            value: None,
        },
    }
}

/// Mô tả tín hiệu `brightness` (dùng chung cho provider thật và bản không hỗ trợ).
pub fn descriptor() -> crate::domain::signal::descriptor::SignalDescriptor {
    crate::domain::signal::descriptor::SignalDescriptor {
        name: crate::domain::signal::name::SignalName::parse("brightness").expect("tên hợp lệ"),
        permission_label: crate::domain::shared::localized::LocalizedText::Map {
            vi: Some("Biết độ sáng màn hình".into()),
            en: Some("Know the screen brightness".into()),
        },
        max_rate_hz: 2,
    }
}

#[cfg(windows)]
pub use provider::BrightnessProvider;

#[cfg(windows)]
mod provider {
    use std::sync::mpsc::{self, RecvTimeoutError, Sender};
    use std::thread::{self, JoinHandle};
    use std::time::Duration;

    use serde::Deserialize;

    use super::*;
    use crate::application::ports::SignalProvider;
    use crate::application::signal_registry::SignalEmitter;

    #[derive(Deserialize)]
    #[serde(rename = "WmiMonitorBrightness")]
    #[serde(rename_all = "PascalCase")]
    struct WmiMonitorBrightness {
        current_brightness: u8,
    }

    fn read(con: Option<&wmi::WMIConnection>) -> Option<u8> {
        let rows: Vec<WmiMonitorBrightness> = con?
            .raw_query("SELECT CurrentBrightness FROM WmiMonitorBrightness WHERE Active = TRUE")
            .map_err(|e| tracing::trace!(error = %e, "không đọc được độ sáng"))
            .ok()?;
        rows.first().map(|r| r.current_brightness)
    }

    /// Thread riêng giữ kết nối WMI (không `Send`, COM khởi tạo theo thread).
    #[derive(Default)]
    pub struct BrightnessProvider {
        stop: Option<Sender<()>>,
        handle: Option<JoinHandle<()>>,
    }

    impl SignalProvider for BrightnessProvider {
        fn descriptor(&self) -> crate::domain::signal::descriptor::SignalDescriptor {
            super::descriptor()
        }

        fn start(&mut self, emit: SignalEmitter) {
            self.stop();
            let (tx, rx) = mpsc::channel::<()>();
            let spawned = thread::Builder::new()
                .name("signal-brightness".into())
                .spawn(move || {
                    let con = wmi::WMIConnection::with_namespace_path("ROOT\\WMI")
                        .map_err(|e| tracing::info!(error = %e, "không mở được WMI, độ sáng không hỗ trợ"))
                        .ok();
                    let mut last: Option<BrightnessPayload> = None;
                    loop {
                        let p = payload_from(read(con.as_ref()));
                        if last != Some(p) && emit.send(&p) {
                            last = Some(p);
                        }
                        match rx.recv_timeout(Duration::from_secs(1)) {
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
                Err(e) => tracing::error!(error = %e, "không tạo được thread độ sáng"),
            }
        }

        fn stop(&mut self) {
            if let Some(tx) = self.stop.take() {
                let _ = tx.send(());
            }
            if let Some(h) = self.handle.take() {
                if h.join().is_err() {
                    tracing::error!("thread độ sáng panic");
                }
            }
        }
    }

    impl Drop for BrightnessProvider {
        fn drop(&mut self) {
            self.stop();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn brightness_none_unsupported() {
        let p = payload_from(None);
        assert!(!p.supported);
        assert_eq!(
            serde_json::to_value(p).unwrap(),
            serde_json::json!({ "supported": false, "value": null })
        );
    }

    #[test]
    fn brightness_value_passthrough() {
        assert_eq!(
            payload_from(Some(42)),
            BrightnessPayload {
                supported: true,
                value: Some(42)
            }
        );
        assert_eq!(payload_from(Some(0)).value, Some(0));
        assert_eq!(payload_from(Some(250)).value, Some(100));
    }
}
