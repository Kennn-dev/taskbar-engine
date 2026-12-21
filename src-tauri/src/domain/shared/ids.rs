//! Định danh và đường dẫn trong gói plugin.

use serde::{Deserialize, Serialize};
use std::fmt;

use super::errors::ParseError;

/// Id của plugin, dạng `tácgiả.tên`. Regex: `^[a-z0-9][a-z0-9.-]{1,63}$`.
#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct PluginId(String);

impl PluginId {
    pub fn parse(s: &str) -> Result<Self, ParseError> {
        let bytes = s.as_bytes();
        let ok_len = (2..=64).contains(&bytes.len());
        let ok_first = bytes
            .first()
            .is_some_and(|c| c.is_ascii_lowercase() || c.is_ascii_digit());
        let ok_rest = bytes
            .iter()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || *c == b'.' || *c == b'-');
        if ok_len && ok_first && ok_rest {
            Ok(Self(s.to_owned()))
        } else {
            Err(ParseError::new("PluginId", s))
        }
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl TryFrom<String> for PluginId {
    type Error = ParseError;
    fn try_from(s: String) -> Result<Self, Self::Error> {
        Self::parse(&s)
    }
}

impl From<PluginId> for String {
    fn from(id: PluginId) -> Self {
        id.0
    }
}

impl fmt::Display for PluginId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

/// Đường dẫn tương đối bên trong gói plugin, đã chuẩn hóa về dấu `/`.
/// Không tuyệt đối, không có `..`, `.` hay đoạn rỗng, không có ký tự điều khiển.
#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct AssetPath(String);

impl AssetPath {
    pub fn parse(s: &str) -> Result<Self, ParseError> {
        let err = || ParseError::new("AssetPath", s);
        let norm = s.replace('\\', "/");
        if norm.is_empty()
            || norm.starts_with('/')
            || norm.contains(':')
            || norm.chars().any(char::is_control)
        {
            return Err(err());
        }
        if norm
            .split('/')
            .any(|seg| seg.is_empty() || seg == "." || seg == "..")
        {
            return Err(err());
        }
        Ok(Self(norm))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl TryFrom<String> for AssetPath {
    type Error = ParseError;
    fn try_from(s: String) -> Result<Self, Self::Error> {
        Self::parse(&s)
    }
}

impl From<AssetPath> for String {
    fn from(p: AssetPath) -> Self {
        p.0
    }
}

impl fmt::Display for AssetPath {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

/// Id dạng UUID. Domain không tự sinh: application truyền vào (`from_uuid`).
/// Chỉ nhận dạng gạch nối chữ thường `xxxxxxxx-xxxx-…`, để một id chỉ có một cách
/// viết (id nằm trong URL `/u/<id>/…` và trong tên thư mục).
macro_rules! uuid_id {
    ($name:ident) => {
        #[derive(
            Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize,
        )]
        #[serde(try_from = "String", into = "String")]
        pub struct $name(uuid::Uuid);

        impl $name {
            pub fn from_uuid(u: uuid::Uuid) -> Self {
                Self(u)
            }

            pub fn parse(s: &str) -> Result<Self, ParseError> {
                let u =
                    uuid::Uuid::try_parse(s).map_err(|_| ParseError::new(stringify!($name), s))?;
                if u.hyphenated().to_string() == s {
                    Ok(Self(u))
                } else {
                    Err(ParseError::new(stringify!($name), s))
                }
            }
        }

        impl TryFrom<String> for $name {
            type Error = ParseError;
            fn try_from(s: String) -> Result<Self, Self::Error> {
                Self::parse(&s)
            }
        }

        impl From<$name> for String {
            fn from(id: $name) -> Self {
                id.to_string()
            }
        }

        impl fmt::Display for $name {
            fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
                write!(f, "{}", self.0.hyphenated())
            }
        }
    };
}

uuid_id!(InstanceId);
uuid_id!(SceneId);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plugin_id_accepts_author_dot_name() {
        for ok in ["nhat.snowfall", "a1", "x-y.z-1", "0abc"] {
            assert!(PluginId::parse(ok).is_ok(), "{ok}");
        }
    }

    #[test]
    fn plugin_id_rejects_bad_chars_and_length() {
        let long = "a".repeat(65);
        for bad in ["", "a", "-ab", ".ab", "Ab", "a_b", "a b", long.as_str()] {
            assert!(PluginId::parse(bad).is_err(), "{bad}");
        }
        assert!(PluginId::parse(&"a".repeat(64)).is_ok());
    }

    #[test]
    fn asset_path_rejects_dotdot() {
        for bad in [
            "..",
            "../x.html",
            "a/../../x",
            "a/..",
            "/etc/passwd",
            "\\win\\x",
            "C:/x",
            "a//b",
            "./a",
            "",
            "a\0b",
        ] {
            assert!(AssetPath::parse(bad).is_err(), "{bad:?}");
        }
    }

    #[test]
    fn asset_path_normalizes_backslash() {
        assert_eq!(
            AssetPath::parse("img\\a.png").unwrap().as_str(),
            "img/a.png"
        );
        assert_eq!(
            AssetPath::parse("index.html").unwrap().as_str(),
            "index.html"
        );
        assert!(AssetPath::parse("a..b/c.png").is_ok());
    }

    #[test]
    fn instance_id_has_one_canonical_form() {
        let s = "67e55044-10b1-426f-9247-bb680e5fe0c8";
        assert_eq!(InstanceId::parse(s).unwrap().to_string(), s);
        for bad in [
            "67E55044-10B1-426F-9247-BB680E5FE0C8",
            "67e5504410b1426f9247bb680e5fe0c8",
            "{67e55044-10b1-426f-9247-bb680e5fe0c8}",
            "../x",
        ] {
            assert!(InstanceId::parse(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn deserialize_validates() {
        assert!(serde_json::from_str::<PluginId>("\"BAD\"").is_err());
        assert!(serde_json::from_str::<AssetPath>("\"../x\"").is_err());
        let id: PluginId = serde_json::from_str("\"nhat.snow\"").unwrap();
        assert_eq!(id.as_str(), "nhat.snow");
    }
}
