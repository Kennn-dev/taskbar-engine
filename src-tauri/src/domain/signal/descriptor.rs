//! Mô tả một tín hiệu: tên, nhãn quyền hiện cho người dùng, tần suất tối đa.

use crate::domain::shared::localized::LocalizedText;

use super::name::SignalName;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SignalDescriptor {
    pub name: SignalName,
    pub permission_label: LocalizedText,
    /// Số lần gửi tối đa mỗi giây. `SignalEmitter` throttle theo số này (tối thiểu 1).
    pub max_rate_hz: u32,
}

impl SignalDescriptor {
    /// Khoảng cách tối thiểu giữa hai lần gửi, mili giây.
    pub fn min_interval_ms(&self) -> u64 {
        1000 / u64::from(self.max_rate_hz.max(1))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d(hz: u32) -> SignalDescriptor {
        SignalDescriptor {
            name: SignalName::parse("cursor").unwrap(),
            permission_label: LocalizedText::Plain("x".into()),
            max_rate_hz: hz,
        }
    }

    #[test]
    fn signal_min_interval_from_rate() {
        assert_eq!(d(60).min_interval_ms(), 16);
        assert_eq!(d(1).min_interval_ms(), 1000);
        // 0 Hz là lỗi khai báo: coi như 1 Hz, không chia cho 0.
        assert_eq!(d(0).min_interval_ms(), 1000);
    }
}
