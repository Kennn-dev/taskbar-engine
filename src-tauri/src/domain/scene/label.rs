//! Tên riêng của một instance, để phân biệt nhiều bản của cùng một plugin (ví dụ mỗi bản
//! một bức ảnh). Không có thì UI dùng tên plugin.

use serde::{Deserialize, Deserializer, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(transparent)]
pub struct InstanceLabel(String);

impl InstanceLabel {
    pub const MAX_CHARS: usize = 40;

    /// Bỏ ký tự điều khiển và khoảng trắng thừa, cắt cho vừa. Không còn gì thì `None`.
    pub fn new(s: &str) -> Option<Self> {
        let clean: String = s
            .chars()
            .map(|c| if c.is_control() { ' ' } else { c })
            .collect();
        let short: String = clean.trim().chars().take(Self::MAX_CHARS).collect();
        let short = short.trim_end();
        (!short.is_empty()).then(|| Self(short.to_owned()))
    }

    /// Tên file bỏ phần đuôi.
    pub fn from_file_name(name: &str) -> Option<Self> {
        Self::new(name.rsplit_once('.').map_or(name, |(stem, _)| stem))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// Tên hỏng trong file đã lưu thì coi như không có.
    pub(super) fn lenient<'de, D: Deserializer<'de>>(d: D) -> Result<Option<Self>, D::Error> {
        let raw = serde_json::Value::deserialize(d)?;
        Ok(raw.as_str().and_then(Self::new))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn label_is_clean_and_short() {
        let of = |s: &str| InstanceLabel::from_file_name(s).map(|l| l.as_str().to_owned());
        assert_eq!(of("Mèo đi bộ.gif").as_deref(), Some("Mèo đi bộ"));
        assert_eq!(of("a.b.png").as_deref(), Some("a.b"));
        assert_eq!(of(".png"), None);
        assert_eq!(of("a\nb.png").as_deref(), Some("a b"));
        assert_eq!(of(&"đ".repeat(99)).unwrap().chars().count(), 40);
    }
}
