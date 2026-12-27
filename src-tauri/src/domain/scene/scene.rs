//! Một cảnh: danh sách instance theo thứ tự vẽ (sau đè trước).

use std::collections::HashSet;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use thiserror::Error;

use super::asset_ref::AssetRef;
use super::avatar::SceneAvatar;
use super::instance::{Instance, InstanceStatus, Opacity};
use super::label::InstanceLabel;
use super::layout::Layout;
use super::preset::InstancePresetData;
use super::setting_values::SettingValues;
use crate::domain::catalog::plugin::Plugin;
use crate::domain::catalog::setting_schema::{SchemaError, SettingSchema};
use crate::domain::shared::errors::ParseError;
use crate::domain::shared::ids::{InstanceId, SceneId};

/// Số instance bật trong một cảnh mà quá thì UI cảnh báo (không chặn).
pub const SOFT_INSTANCE_LIMIT: usize = 8;

#[derive(Debug, Clone, PartialEq, Error)]
pub enum SceneError {
    #[error("không tìm thấy instance")]
    InstanceNotFound,
    #[error("không tìm thấy cảnh")]
    SceneNotFound,
    #[error("không thể xóa cảnh cuối cùng")]
    LastSceneCannotBeDeleted,
    #[error("vùng không hợp lệ: cần 0 ≤ from < to ≤ 1")]
    BadRegion,
    #[error("plugin không cho phép bố cục này")]
    LayoutNotAllowed,
    #[error("thứ tự mới phải chứa đúng mỗi instance một lần")]
    BadOrder,
    #[error(transparent)]
    Schema(#[from] SchemaError),
    #[error("dữ liệu cảnh không hợp lệ: {0}")]
    Invalid(String),
}

/// Tên cảnh: bỏ khoảng trắng hai đầu, 1–40 ký tự.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct SceneName(String);

impl SceneName {
    pub const MAX_CHARS: usize = 40;

    pub fn parse(s: &str) -> Result<Self, ParseError> {
        let t = s.trim();
        let n = t.chars().count();
        if n == 0 || n > Self::MAX_CHARS {
            return Err(ParseError::new("SceneName", s));
        }
        Ok(Self(t.to_owned()))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl TryFrom<String> for SceneName {
    type Error = ParseError;
    fn try_from(s: String) -> Result<Self, Self::Error> {
        Self::parse(&s)
    }
}

impl From<SceneName> for String {
    fn from(n: SceneName) -> Self {
        n.0
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Scene {
    id: SceneId,
    name: SceneName,
    #[serde(
        default,
        deserialize_with = "SceneAvatar::lenient",
        skip_serializing_if = "Option::is_none"
    )]
    avatar: Option<SceneAvatar>,
    #[serde(default)]
    instances: Vec<Instance>,
}

impl Scene {
    pub fn new(id: SceneId, name: SceneName) -> Self {
        Self {
            id,
            name,
            avatar: None,
            instances: Vec::new(),
        }
    }

    pub fn id(&self) -> &SceneId {
        &self.id
    }
    pub fn name(&self) -> &SceneName {
        &self.name
    }
    pub fn avatar(&self) -> Option<&SceneAvatar> {
        self.avatar.as_ref()
    }
    pub fn instances(&self) -> &[Instance] {
        &self.instances
    }
    pub fn instance(&self, id: &InstanceId) -> Option<&Instance> {
        self.instances.iter().find(|i| i.id() == id)
    }

    pub(super) fn rename(&mut self, name: SceneName) {
        self.name = name;
    }

    pub(super) fn set_avatar(&mut self, avatar: Option<SceneAvatar>) {
        self.avatar = avatar;
    }

    fn get_mut(&mut self, id: &InstanceId) -> Result<&mut Instance, SceneError> {
        self.instances
            .iter_mut()
            .find(|i| i.id() == id)
            .ok_or(SceneError::InstanceNotFound)
    }

    /// Thêm lên trên cùng. Id do application sinh (domain không tự sinh UUID).
    pub fn add_instance(&mut self, plugin: &Plugin, id: InstanceId) {
        self.instances.push(Instance::new(id, plugin));
    }

    /// Thêm lên trên cùng với cấu hình có sẵn. Phần nào plugin không cho phép thì dùng
    /// mặc định. Ảnh (`preset.images`) do service copy rồi đặt bằng `set_image`.
    pub fn add_instance_with_preset(
        &mut self,
        plugin: &Plugin,
        id: InstanceId,
        preset: &InstancePresetData,
    ) {
        let mut inst = Instance::new(id, plugin);
        inst.set_label(preset.label.clone());
        let m = plugin.manifest();
        if let Some(l) = preset.layout.filter(|l| l.allowed_by(m)) {
            inst.set_layout(l);
        }
        if let Some(o) = preset.opacity {
            inst.set_opacity(o);
        }
        inst.values_mut()
            .apply_lenient(&preset.values, m.settings());
        self.instances.push(inst);
    }

    pub fn update_values(
        &mut self,
        id: &InstanceId,
        patch: &Map<String, Value>,
        schema: &SettingSchema,
    ) -> Result<(), SceneError> {
        Ok(self.get_mut(id)?.values_mut().apply_patch(patch, schema)?)
    }

    /// Đặt ảnh cho một tùy chỉnh `image`, trả ảnh cũ (để service xóa file cũ).
    pub fn set_image(
        &mut self,
        id: &InstanceId,
        key: &str,
        r: AssetRef,
        schema: &SettingSchema,
    ) -> Result<Option<AssetRef>, SceneError> {
        Ok(self.get_mut(id)?.values_mut().set_image(key, r, schema)?)
    }

    pub fn set_layout(
        &mut self,
        id: &InstanceId,
        layout: Layout,
        plugin: &Plugin,
    ) -> Result<(), SceneError> {
        if !layout.allowed_by(plugin.manifest()) {
            return Err(SceneError::LayoutNotAllowed);
        }
        self.get_mut(id)?.set_layout(layout);
        Ok(())
    }

    pub fn set_label(
        &mut self,
        id: &InstanceId,
        label: Option<InstanceLabel>,
    ) -> Result<(), SceneError> {
        self.get_mut(id)?.set_label(label);
        Ok(())
    }

    pub fn set_enabled(&mut self, id: &InstanceId, v: bool) -> Result<(), SceneError> {
        self.get_mut(id)?.set_enabled(v);
        Ok(())
    }

    pub fn set_interactive(&mut self, id: &InstanceId, v: bool) -> Result<(), SceneError> {
        self.get_mut(id)?.set_interactive(v);
        Ok(())
    }

    pub fn set_sound(&mut self, id: &InstanceId, v: bool) -> Result<(), SceneError> {
        self.get_mut(id)?.set_sound(v);
        Ok(())
    }

    pub fn set_opacity(&mut self, id: &InstanceId, o: Opacity) -> Result<(), SceneError> {
        self.get_mut(id)?.set_opacity(o);
        Ok(())
    }

    /// `order` phải là một hoán vị của các instance hiện có.
    pub fn reorder(&mut self, order: &[InstanceId]) -> Result<(), SceneError> {
        let unique: HashSet<&InstanceId> = order.iter().collect();
        if order.len() != self.instances.len()
            || unique.len() != order.len()
            || !order.iter().all(|id| self.instance(id).is_some())
        {
            return Err(SceneError::BadOrder);
        }
        let mut old = std::mem::take(&mut self.instances);
        for id in order {
            let pos = old
                .iter()
                .position(|i| i.id() == id)
                .ok_or(SceneError::BadOrder)?;
            self.instances.push(old.swap_remove(pos));
        }
        Ok(())
    }

    pub fn remove_instance(&mut self, id: &InstanceId) -> Result<Instance, SceneError> {
        let pos = self
            .instances
            .iter()
            .position(|i| i.id() == id)
            .ok_or(SceneError::InstanceNotFound)?;
        Ok(self.instances.remove(pos))
    }

    /// Đặt lại instance vừa gỡ vào đúng lớp cũ (danh sách đã ngắn đi thì lên trên cùng).
    /// Id đã có trong cảnh thì không thêm lần nữa.
    pub fn put_back(&mut self, index: usize, inst: Instance) {
        if self.instance(inst.id()).is_none() {
            self.instances.insert(index.min(self.instances.len()), inst);
        }
    }

    /// Đưa mọi tùy chỉnh về mặc định của plugin, trả giá trị cũ. Vị trí, độ rõ, bật/tắt
    /// không đổi.
    pub fn reset_values(
        &mut self,
        id: &InstanceId,
        schema: &SettingSchema,
    ) -> Result<SettingValues, SceneError> {
        let values = self.get_mut(id)?.values_mut();
        Ok(std::mem::replace(values, SettingValues::defaults(schema)))
    }

    /// Đặt lại bộ giá trị cũ (hoàn tác `reset_values`), theo schema hiện tại. Trả bộ bị thay.
    pub fn put_back_values(
        &mut self,
        id: &InstanceId,
        old: &SettingValues,
        schema: &SettingSchema,
    ) -> Result<SettingValues, SceneError> {
        let values = self.get_mut(id)?.values_mut();
        Ok(std::mem::replace(values, old.migrate(schema)))
    }

    /// Đồng bộ với catalog: plugin mất thì `Missing`, có lại thì `Ok`; giá trị theo
    /// schema mới. `Failed` giữ nguyên tới khi `retry`.
    pub fn reconcile(&mut self, plugins: &[Plugin]) {
        for inst in &mut self.instances {
            let p = plugins.iter().find(|p| p.id() == inst.plugin_id());
            inst.reconcile(p);
        }
    }

    pub fn mark_failed(&mut self, id: &InstanceId) -> Result<(), SceneError> {
        self.get_mut(id)?.set_status(InstanceStatus::Failed);
        Ok(())
    }

    pub fn retry(&mut self, id: &InstanceId) -> Result<(), SceneError> {
        let inst = self.get_mut(id)?;
        if inst.status() == InstanceStatus::Failed {
            inst.set_status(InstanceStatus::Ok);
        }
        Ok(())
    }

    pub fn enabled_count(&self) -> usize {
        self.instances.iter().filter(|i| i.enabled()).count()
    }

    pub fn exceeds_soft_limit(&self) -> bool {
        self.enabled_count() > SOFT_INSTANCE_LIMIT
    }
}
