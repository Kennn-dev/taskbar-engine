//! Tỉ lệ dùng trong bố cục.

use serde::{Deserialize, Serialize};

use super::errors::ParseError;

/// Một vị trí theo chiều ngang taskbar, từ 0 đến 1. Giá trị ngoài khoảng là lỗi
/// (đến từ manifest hoặc file dữ liệu, không phải từ thanh trượt).
#[derive(Debug, Clone, Copy, PartialEq, PartialOrd, Serialize, Deserialize)]
#[serde(try_from = "f64", into = "f64")]
pub struct Fraction(f64);

impl Fraction {
    pub fn parse(v: f64) -> Result<Self, ParseError> {
        if v.is_finite() && (0.0..=1.0).contains(&v) {
            Ok(Self(v))
        } else {
            Err(ParseError::new("Fraction", v.to_string()))
        }
    }

    pub fn get(self) -> f64 {
        self.0
    }
}

impl TryFrom<f64> for Fraction {
    type Error = ParseError;
    fn try_from(v: f64) -> Result<Self, Self::Error> {
        Self::parse(v)
    }
}

impl From<Fraction> for f64 {
    fn from(f: Fraction) -> Self {
        f.0
    }
}

/// Tỉ lệ chiều cao overlay so với taskbar (phần tràn). Người dùng chỉnh bằng
/// thanh trượt, nên giá trị ngoài khoảng 1.0–3.0 được kẹp lại.
#[derive(Debug, Clone, Copy, PartialEq, PartialOrd, Serialize, Deserialize)]
#[serde(from = "f64", into = "f64")]
pub struct Ratio(f64);

impl Ratio {
    pub const MIN: f64 = 1.0;
    pub const MAX: f64 = 3.0;
    pub const DEFAULT: f64 = 1.5;

    pub fn new(v: f64) -> Self {
        if v.is_finite() {
            Self(v.clamp(Self::MIN, Self::MAX))
        } else {
            Self(Self::DEFAULT)
        }
    }

    pub fn get(self) -> f64 {
        self.0
    }
}

impl Default for Ratio {
    fn default() -> Self {
        Self(Self::DEFAULT)
    }
}

impl From<f64> for Ratio {
    fn from(v: f64) -> Self {
        Self::new(v)
    }
}

impl From<Ratio> for f64 {
    fn from(r: Ratio) -> Self {
        r.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fraction_rejects_out_of_range() {
        assert!(Fraction::parse(-0.1).is_err());
        assert!(Fraction::parse(1.01).is_err());
        assert!(Fraction::parse(f64::NAN).is_err());
        assert_eq!(Fraction::parse(0.4).unwrap().get(), 0.4);
    }

    #[test]
    fn ratio_clamps() {
        assert_eq!(Ratio::new(0.5).get(), 1.0);
        assert_eq!(Ratio::new(9.0).get(), 3.0);
        assert_eq!(Ratio::new(f64::NAN).get(), 1.5);
        assert_eq!(Ratio::default().get(), 1.5);
    }
}
