//! Một lần đặt plugin lên cảnh.

use serde::{Deserialize, Serialize};

use super::label::InstanceLabel;
use super::layout::Layout;
use super::setting_values::SettingValues;
use crate::domain::catalog::plugin::Plugin;
use crate::domain::shared::ids::{InstanceId, PluginId};

/// Độ mờ 0–1. Giá trị ngoài khoảng bị kẹp; NaN thành 1.
#[derive(Debug, Clone, Copy, PartialEq, PartialOrd, Serialize, Deserialize)]
#[serde(from = "f32", into = "f32")]
pub struct Opacity(f32);

impl Opacity {
    pub fn new(v: f32) -> Self {
        if v.is_nan() {
            Self(1.0)
        } else {
            Self(v.clamp(0.0, 1.0))
        }
    }

    pub fn get(self) -> f32 {
        self.0
    }
}

impl Default for Opacity {
    fn default() -> Self {
        Self(1.0)
    }
}

impl From<f32> for Opacity {
    fn from(v: f32) -> Self {
        Self::new(v)
    }
}

impl From<Opacity> for f32 {
    fn from(o: Opacity) -> Self {
        o.0
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum InstanceStatus {
    #[default]
    Ok,
    /// Plugin không còn trong catalog.
    Missing,
    /// Plugin treo, lỗi khi chạy, hoặc không cấp được origin. Chỉ `retry` gỡ.
    Failed,
}

fn yes() -> bool {
    true
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Instance {
    id: InstanceId,
    plugin_id: PluginId,
    #[serde(
        default,
        deserialize_with = "InstanceLabel::lenient",
        skip_serializing_if = "Option::is_none"
    )]
    label: Option<InstanceLabel>,
    enabled: bool,
    interactive: bool,
    /// Người dùng cho plugin phát tiếng. Dữ liệu cũ chưa có mục này thì coi là có.
    #[serde(default = "yes")]
    sound: bool,
    layout: Layout,
    #[serde(default)]
    opacity: Opacity,
    #[serde(default)]
    values: SettingValues,
    /// Trạng thái chạy, không lưu: đọc lên thì tính lại bằng `reconcile`.
    #[serde(skip)]
    status: InstanceStatus,
}

impl Instance {
    pub(super) fn new(id: InstanceId, plugin: &Plugin) -> Self {
        let m = plugin.manifest();
        Self {
            id,
            plugin_id: plugin.id().clone(),
            label: None,
            enabled: true,
            interactive: m.interactive(),
            sound: true,
            layout: Layout::default_for(m),
            opacity: Opacity::default(),
            values: SettingValues::defaults(m.settings()),
            status: InstanceStatus::Ok,
        }
    }

    pub fn id(&self) -> &InstanceId {
        &self.id
    }
    pub fn plugin_id(&self) -> &PluginId {
        &self.plugin_id
    }
    /// Tên riêng; không có thì gọi bằng tên plugin.
    pub fn label(&self) -> Option<&InstanceLabel> {
        self.label.as_ref()
    }
    pub fn enabled(&self) -> bool {
        self.enabled
    }
    pub fn interactive(&self) -> bool {
        self.interactive
    }
    pub fn sound(&self) -> bool {
        self.sound
    }
    pub fn layout(&self) -> &Layout {
        &self.layout
    }
    pub fn opacity(&self) -> Opacity {
        self.opacity
    }
    pub fn values(&self) -> &SettingValues {
        &self.values
    }
    pub fn status(&self) -> InstanceStatus {
        self.status
    }

    pub(super) fn values_mut(&mut self) -> &mut SettingValues {
        &mut self.values
    }
    pub(super) fn set_label(&mut self, label: Option<InstanceLabel>) {
        self.label = label;
    }
    pub(super) fn set_enabled(&mut self, v: bool) {
        self.enabled = v;
    }
    pub(super) fn set_interactive(&mut self, v: bool) {
        self.interactive = v;
    }
    pub(super) fn set_sound(&mut self, v: bool) {
        self.sound = v;
    }
    pub(super) fn set_layout(&mut self, l: Layout) {
        self.layout = l;
    }
    pub(super) fn set_opacity(&mut self, o: Opacity) {
        self.opacity = o;
    }
    pub(super) fn set_status(&mut self, s: InstanceStatus) {
        self.status = s;
    }

    /// Đồng bộ với plugin hiện có (hoặc không có) trong catalog.
    pub(super) fn reconcile(&mut self, plugin: Option<&Plugin>) {
        match plugin {
            None => self.status = InstanceStatus::Missing,
            Some(p) => {
                if self.status == InstanceStatus::Missing {
                    self.status = InstanceStatus::Ok;
                }
                let m = p.manifest();
                self.values = self.values.migrate(m.settings());
                if !self.layout.allowed_by(m) {
                    self.layout = Layout::default_for(m);
                }
            }
        }
    }
}
