//! Tín hiệu `time` (spec mục 5): `{ iso, hour, minute, second, weekday, timezone }`, giờ địa phương,
//! gửi mỗi khi sang giây mới.

use std::sync::{Arc, Mutex};
use std::time::Duration;

use chrono::{DateTime, Datelike, Local, TimeZone, Timelike};
use serde::Serialize;

use super::ticker::Ticker;
use crate::application::ports::SignalProvider;
use crate::application::signal_registry::SignalEmitter;
use crate::domain::shared::localized::LocalizedText;
use crate::domain::signal::descriptor::SignalDescriptor;
use crate::domain::signal::name::SignalName;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct TimePayload {
    /// RFC 3339, giờ địa phương kèm độ lệch, tới giây: `2026-12-22T10:18:05+07:00`.
    pub iso: String,
    pub hour: u32,
    pub minute: u32,
    pub second: u32,
    /// 0 = Chủ nhật … 6 = thứ Bảy (giống `Date.getDay()` của JS).
    pub weekday: u32,
    /// Độ lệch so với UTC, dạng `+07:00`.
    pub timezone: String,
}

pub fn payload<Tz: TimeZone>(t: &DateTime<Tz>) -> TimePayload
where
    Tz::Offset: std::fmt::Display,
{
    let iso = t.to_rfc3339_opts(chrono::SecondsFormat::Secs, false);
    let timezone = t.format("%:z").to_string();
    TimePayload {
        iso,
        hour: t.hour(),
        minute: t.minute(),
        second: t.second(),
        weekday: t.weekday().num_days_from_sunday(),
        timezone,
    }
}

/// Mô tả tín hiệu `time`.
pub fn descriptor() -> SignalDescriptor {
    SignalDescriptor {
        name: SignalName::parse("time").expect("tên hợp lệ"),
        permission_label: LocalizedText::Map {
            vi: Some("Đọc giờ hệ thống".into()),
            en: Some("Read the system clock".into()),
        },
        // Gửi một lần mỗi giây; 2 Hz để lần gửi đầu (lúc start) không chặn lần sang giây kế.
        max_rate_hz: 2,
    }
}

#[derive(Default)]
pub struct TimeProvider {
    ticker: Ticker,
}

impl SignalProvider for TimeProvider {
    fn descriptor(&self) -> SignalDescriptor {
        descriptor()
    }

    fn start(&mut self, emit: SignalEmitter) {
        let last = Arc::new(Mutex::new(None::<String>));
        self.ticker
            .start("time", Duration::from_millis(100), move || {
                let p = payload(&Local::now());
                let mut l = last
                    .lock()
                    .unwrap_or_else(std::sync::PoisonError::into_inner);
                if l.as_deref() != Some(p.iso.as_str()) && emit.send(&p) {
                    *l = Some(p.iso);
                }
            });
    }

    fn stop(&mut self) {
        self.ticker.stop();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::FixedOffset;

    #[test]
    fn signal_time_payload_fields() {
        let tz = FixedOffset::east_opt(7 * 3600).unwrap();
        // 2026-12-20 là Chủ nhật.
        let t = tz.with_ymd_and_hms(2026, 12, 20, 9, 5, 7).unwrap();
        let p = payload(&t);
        assert_eq!(p.iso, "2026-12-20T09:05:07+07:00");
        assert_eq!((p.hour, p.minute, p.second), (9, 5, 7));
        assert_eq!(p.weekday, 0);
        assert_eq!(p.timezone, "+07:00");
        let v = serde_json::to_value(&p).unwrap();
        assert_eq!(
            v.as_object().unwrap().keys().cloned().collect::<Vec<_>>(),
            vec!["hour", "iso", "minute", "second", "timezone", "weekday"]
        );
    }

    #[test]
    fn signal_time_negative_offset_and_saturday() {
        let tz = FixedOffset::west_opt(3 * 3600 + 1800).unwrap();
        let t = tz.with_ymd_and_hms(2026, 12, 26, 23, 59, 59).unwrap();
        let p = payload(&t);
        assert_eq!(p.timezone, "-03:30");
        assert_eq!(p.weekday, 6);
        assert_eq!(p.iso, "2026-12-26T23:59:59-03:30");
    }
}
