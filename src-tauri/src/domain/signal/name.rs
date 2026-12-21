//! Tên tín hiệu (spec mục 5.1): `^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)*$`.

use serde::{Deserialize, Serialize};
use std::fmt;

use crate::domain::shared::errors::ParseError;

#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct SignalName(String);

impl SignalName {
    pub fn parse(s: &str) -> Result<Self, ParseError> {
        let segment_ok = |seg: &str| {
            let mut chars = seg.chars();
            chars.next().is_some_and(|c| c.is_ascii_lowercase())
                && chars.all(|c| c.is_ascii_alphanumeric())
        };
        if !s.is_empty() && s.split('.').all(segment_ok) {
            Ok(Self(s.to_owned()))
        } else {
            Err(ParseError::new("SignalName", s))
        }
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl TryFrom<String> for SignalName {
    type Error = ParseError;
    fn try_from(s: String) -> Result<Self, Self::Error> {
        Self::parse(&s)
    }
}

impl From<SignalName> for String {
    fn from(n: SignalName) -> Self {
        n.0
    }
}

impl fmt::Display for SignalName {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_names_with_namespace() {
        for ok in ["cursor", "media.nowPlaying", "sys.cpu2", "a.b.c"] {
            assert!(SignalName::parse(ok).is_ok(), "{ok}");
        }
    }

    #[test]
    fn rejects_bad_signal_name() {
        for bad in [
            "",
            "Cursor",
            "2d",
            "media.",
            ".x",
            "media..x",
            "a-b",
            "a_b",
            "media.NowPlaying",
        ] {
            assert!(SignalName::parse(bad).is_err(), "{bad}");
        }
    }
}
