//! Ảnh đại diện của cảnh: ảnh nhỏ do cửa sổ cài đặt thu sẵn, lưu ngay trong dữ liệu cảnh
//! dưới dạng `data:` URL. Nhờ vậy nó đi cùng file sao lưu và không để lại file mồ côi.

use serde::{Deserialize, Deserializer, Serialize};

use crate::domain::shared::errors::ParseError;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(transparent)]
pub struct SceneAvatar(String);

impl SceneAvatar {
    /// Ảnh 128×128 thường dưới 20 KB. Trần này giữ cho mỗi lần lưu cảnh vẫn nhẹ.
    pub const MAX_LEN: usize = 96 * 1024;
    const PREFIXES: [&'static str; 2] = ["data:image/webp;base64,", "data:image/png;base64,"];

    pub fn parse(s: &str) -> Result<Self, ParseError> {
        let body = Self::PREFIXES.iter().find_map(|p| s.strip_prefix(p));
        let ok = s.len() <= Self::MAX_LEN
            && body.is_some_and(|b| {
                !b.is_empty()
                    && b.bytes()
                        .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'+' | b'/' | b'='))
            });
        if ok {
            Ok(Self(s.to_owned()))
        } else {
            // Không chép cả ảnh vào câu lỗi.
            let head: String = s.chars().take(40).collect();
            Err(ParseError::new("SceneAvatar", head))
        }
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// Ảnh hỏng trong file đã lưu thì coi như không có: đừng vì nó mà mất cả cảnh.
    pub(super) fn lenient<'de, D: Deserializer<'de>>(d: D) -> Result<Option<Self>, D::Error> {
        let raw = serde_json::Value::deserialize(d)?;
        Ok(raw.as_str().and_then(|s| Self::parse(s).ok()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_only_small_inline_images() {
        assert!(SceneAvatar::parse("data:image/webp;base64,AAAA+/=").is_ok());
        assert!(SceneAvatar::parse("data:image/png;base64,AAAA").is_ok());
        for bad in [
            "",
            "https://example.com/a.png",
            "data:image/svg+xml;base64,AAAA",
            "data:image/png;base64,",
            "data:image/png;base64,AA\"><script>",
        ] {
            assert!(SceneAvatar::parse(bad).is_err(), "{bad}");
        }
        let big = format!("data:image/png;base64,{}", "A".repeat(SceneAvatar::MAX_LEN));
        let e = SceneAvatar::parse(&big).unwrap_err();
        assert!(e.value.len() <= 40);
    }
}
