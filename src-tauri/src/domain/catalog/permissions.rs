//! Quyền mạng của plugin (`permissions.network`).

use serde::{Deserialize, Serialize};
use std::fmt;

use crate::domain::shared::errors::ParseError;

/// Tên miền đầy đủ, ví dụ `api.open-meteo.com`. Không có scheme, cổng, đường dẫn
/// hay ký tự đại diện; có ít nhất hai nhãn; nhãn cuối có chữ cái (không nhận IP).
#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct Hostname(String);

impl Hostname {
    pub fn parse(s: &str) -> Result<Self, ParseError> {
        let err = || ParseError::new("Hostname", s);
        if s.is_empty() || s.len() > 253 {
            return Err(err());
        }
        let labels: Vec<&str> = s.split('.').collect();
        if labels.len() < 2 {
            return Err(err());
        }
        let label_ok = |l: &&str| {
            !l.is_empty()
                && l.len() <= 63
                && !l.starts_with('-')
                && !l.ends_with('-')
                && l.bytes()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-')
        };
        if !labels.iter().all(label_ok) {
            return Err(err());
        }
        // `*.localhost` là origin của chính app (`tdpN.localhost`): không cho plugin
        // xin quyền mạng tới đó.
        if !labels
            .last()
            .is_some_and(|tld| tld.bytes().any(|c| c.is_ascii_lowercase()) && *tld != "localhost")
        {
            return Err(err());
        }
        Ok(Self(s.to_owned()))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl TryFrom<String> for Hostname {
    type Error = ParseError;
    fn try_from(s: String) -> Result<Self, Self::Error> {
        Self::parse(&s)
    }
}

impl From<Hostname> for String {
    fn from(h: Hostname) -> Self {
        h.0
    }
}

impl fmt::Display for Hostname {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Permissions {
    network: Vec<Hostname>,
}

impl Permissions {
    pub fn new(network: Vec<Hostname>) -> Self {
        let mut network = network;
        network.sort();
        network.dedup();
        Self { network }
    }

    pub fn network(&self) -> &[Hostname] {
        &self.network
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hostname_accepts_plain_domains() {
        for ok in ["api.open-meteo.com", "a.io", "x1.example.co.uk"] {
            assert!(Hostname::parse(ok).is_ok(), "{ok}");
        }
    }

    #[test]
    fn hostname_rejects_urls_wildcards_ips() {
        for bad in [
            "https://a.com",
            "a.com/x",
            "a.com:443",
            "*.a.com",
            "localhost",
            "1.2.3.4",
            "-a.com",
            "a-.com",
            "A.com",
            "a..com",
            "",
        ] {
            assert!(Hostname::parse(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn permissions_dedup() {
        let h = Hostname::parse("a.com").unwrap();
        let p = Permissions::new(vec![h.clone(), h]);
        assert_eq!(p.network().len(), 1);
    }
}
