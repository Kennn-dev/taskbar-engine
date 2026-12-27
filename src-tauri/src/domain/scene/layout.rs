//! Vị trí và kích thước của một instance trên taskbar.

use serde::{Deserialize, Serialize};

use super::scene::SceneError;
use crate::domain::catalog::manifest::{LayoutKind, Manifest};
use crate::domain::shared::ratio::{Fraction, Ratio};

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
#[serde(try_from = "RawLayout")]
pub enum Layout {
    /// Phủ cả chiều ngang taskbar.
    Full { height_ratio: Ratio },
    /// Một đoạn `[from, to)` theo chiều ngang, `0 ≤ from < to ≤ 1`.
    Region {
        from: Fraction,
        to: Fraction,
        height_ratio: Ratio,
    },
}

impl Layout {
    pub fn full(height_ratio: f64) -> Self {
        Self::Full {
            height_ratio: Ratio::new(height_ratio),
        }
    }

    pub fn region(from: f64, to: f64, height_ratio: f64) -> Result<Self, SceneError> {
        let from = Fraction::parse(from).map_err(|_| SceneError::BadRegion)?;
        let to = Fraction::parse(to).map_err(|_| SceneError::BadRegion)?;
        if from.get() >= to.get() {
            return Err(SceneError::BadRegion);
        }
        Ok(Self::Region {
            from,
            to,
            height_ratio: Ratio::new(height_ratio),
        })
    }

    pub fn kind(&self) -> LayoutKind {
        match self {
            Self::Full { .. } => LayoutKind::Full,
            Self::Region { .. } => LayoutKind::Region,
        }
    }

    pub fn height_ratio(&self) -> Ratio {
        match self {
            Self::Full { height_ratio } | Self::Region { height_ratio, .. } => *height_ratio,
        }
    }

    /// Bố cục mặc định theo manifest. Plugin không vẽ phần tràn thì cao bằng taskbar.
    pub fn default_for(m: &Manifest) -> Self {
        let spec = m.layout();
        let hr = if spec.wants_overflow() {
            Ratio::DEFAULT
        } else {
            Ratio::MIN
        };
        match spec.default_kind() {
            LayoutKind::Full => Self::full(hr),
            LayoutKind::Region => {
                let (from, to) = spec
                    .default_region()
                    .map(|r| (r.from.get(), r.to.get()))
                    .unwrap_or((0.0, 0.25));
                Self::region(from, to, hr).unwrap_or_else(|_| Self::full(hr))
            }
        }
    }

    /// Đoạn cùng bề rộng, dời sang phải `n` chỗ; hết chỗ thì quay lại từ mép trái. Để nhiều
    /// bản thêm cùng lúc không nằm đè lên nhau. Bố cục phủ cả thanh thì giữ nguyên.
    pub fn beside(self, n: usize) -> Self {
        let Self::Region {
            from,
            to,
            height_ratio,
        } = self
        else {
            return self;
        };
        let (start, width) = (from.get(), to.get() - from.get());
        let fits = |room: f64| ((room / width + 1e-9).floor() as usize).max(1);
        let right = fits(1.0 - start);
        let at = if n < right {
            start + n as f64 * width
        } else {
            ((n - right) % fits(1.0)) as f64 * width
        };
        Self::region(at, (at + width).min(1.0), height_ratio.get()).unwrap_or(self)
    }

    pub fn allowed_by(&self, m: &Manifest) -> bool {
        m.layout().allowed().contains(&self.kind())
    }
}

/// Dạng thô khi đọc file, để kiểm lại `from < to`.
#[derive(Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
enum RawLayout {
    Full {
        height_ratio: Ratio,
    },
    Region {
        from: Fraction,
        to: Fraction,
        height_ratio: Ratio,
    },
}

impl TryFrom<RawLayout> for Layout {
    type Error = SceneError;
    fn try_from(r: RawLayout) -> Result<Self, Self::Error> {
        match r {
            RawLayout::Full { height_ratio } => Ok(Self::Full { height_ratio }),
            RawLayout::Region {
                from,
                to,
                height_ratio,
            } => Self::region(from.get(), to.get(), height_ratio.get()),
        }
    }
}
