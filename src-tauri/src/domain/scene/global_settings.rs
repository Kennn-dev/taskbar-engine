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
        }
    }
}
