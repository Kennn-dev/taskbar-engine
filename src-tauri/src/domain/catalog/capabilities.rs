//! Những gì app này biết (tín hiệu, loại tùy chỉnh) và những gì plugin xin.

use std::collections::HashSet;

use super::permissions::Hostname;
use crate::domain::signal::name::SignalName;

/// Tín hiệu và loại tùy chỉnh mà bản app đang chạy hỗ trợ. Validator dùng nó để
/// chặn plugin cần tín hiệu chưa có, và đánh dấu loại tùy chỉnh chưa hỗ trợ.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct KnownCapabilities {
    pub signals: HashSet<SignalName>,
    pub setting_types: HashSet<String>,
}

/// Các loại tùy chỉnh của `apiVersion` 1 (spec mục 4).
pub const V1_SETTING_TYPES: [&str; 9] = [
    "text", "textarea", "number", "range", "boolean", "select", "color", "image", "font",
];

/// Bộ tín hiệu đầu tiên (spec mục 5). Khi có `SignalRegistry` (Task 13), danh sách
/// thật lấy từ registry; hằng này chỉ để dựng `KnownCapabilities` trước đó và trong test.
pub const V1_SIGNALS: [&str; 5] = ["cursor", "time", "audio", "brightness", "system"];

impl KnownCapabilities {
    pub fn new(signals: impl IntoIterator<Item = SignalName>) -> Self {
        Self {
            signals: signals.into_iter().collect(),
            setting_types: V1_SETTING_TYPES.iter().map(|s| s.to_string()).collect(),
        }
    }

    pub fn v1_defaults() -> Self {
        Self::new(
            V1_SIGNALS
                .iter()
                .map(|s| SignalName::parse(s).expect("tên tín hiệu v1 hợp lệ")),
        )
    }

    pub fn knows_signal(&self, s: &SignalName) -> bool {
        self.signals.contains(s)
    }

    pub fn knows_setting_type(&self, t: &str) -> bool {
        self.setting_types.contains(t)
    }
}

/// Một quyền plugin xin, để màn hình cài đặt hiện cho người dùng trước khi cài.
#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Capability {
    Signal(SignalName),
    Network(Hostname),
    Interactive,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn v1_defaults_know_first_signal_set_and_types() {
        let k = KnownCapabilities::v1_defaults();
        assert!(k.knows_signal(&SignalName::parse("cursor").unwrap()));
        assert!(!k.knows_signal(&SignalName::parse("gps").unwrap()));
        assert!(k.knows_setting_type("range"));
        assert!(!k.knows_setting_type("map"));
    }
}
