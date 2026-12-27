//! Cài đặt chung của app (không thuộc cảnh nào).

use serde::{Deserialize, Serialize};

use crate::domain::shared::localized::Lang;
use crate::domain::shared::ratio::Ratio;

/// Khi nào overlay được vẽ phần tràn lên trên taskbar.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum OverflowMode {
    /// Tràn khi phía trên taskbar trống (không có cửa sổ phóng to che).
    #[default]
    Auto,
    Always,
    Never,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct GlobalSettings {
    pub overflow_mode: OverflowMode,
    pub overflow_max_ratio: Ratio,
    pub pause_on_battery: bool,
    pub autostart: bool,
    pub language: Lang,
    /// Công tắc tổng: tắt thì ẩn overlay.
    pub enabled: bool,
    /// Tắt thì mọi click đi xuyên overlay xuống taskbar.
    pub allow_clicks: bool,
    /// Tắt thì không plugin nào phát được tiếng.
    pub allow_sound: bool,
}

/// Các mục cần đổi; `None` là giữ nguyên. Đổi từng mục để hai thao tác liền nhau không
/// ghi đè nhau bằng bản cũ.
#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct GlobalPatch {
    pub overflow_mode: Option<OverflowMode>,
    pub overflow_max_ratio: Option<Ratio>,
    pub pause_on_battery: Option<bool>,
    pub autostart: Option<bool>,
    pub language: Option<Lang>,
    pub enabled: Option<bool>,
    pub allow_clicks: Option<bool>,
    pub allow_sound: Option<bool>,
}

impl GlobalSettings {
    pub fn patched(self, p: &GlobalPatch) -> Self {
        Self {
            overflow_mode: p.overflow_mode.unwrap_or(self.overflow_mode),
            overflow_max_ratio: p.overflow_max_ratio.unwrap_or(self.overflow_max_ratio),
            pause_on_battery: p.pause_on_battery.unwrap_or(self.pause_on_battery),
            autostart: p.autostart.unwrap_or(self.autostart),
            language: p.language.unwrap_or(self.language),
            enabled: p.enabled.unwrap_or(self.enabled),
            allow_clicks: p.allow_clicks.unwrap_or(self.allow_clicks),
            allow_sound: p.allow_sound.unwrap_or(self.allow_sound),
        }
    }
}

impl Default for GlobalSettings {
    fn default() -> Self {
        Self {
            overflow_mode: OverflowMode::Auto,
            overflow_max_ratio: Ratio::default(),
            pause_on_battery: true,
            autostart: false,
            language: Lang::Vi,
            enabled: true,
            allow_clicks: true,
            allow_sound: true,
        }
    }
}
