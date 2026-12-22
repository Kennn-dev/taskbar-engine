//! Giá trị tùy chỉnh của một instance, luôn khớp `SettingSchema` của plugin.
//!
//! Tùy chỉnh `image` lưu một `AssetRef` (dạng JSON `{ kind, path }`), không lưu URL:
//! URL do `plugin_protocol` dựng lúc gửi xuống overlay.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use super::asset_ref::AssetRef;
use crate::domain::catalog::setting_schema::{SchemaError, SettingKind, SettingSchema};

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(transparent)]
pub struct SettingValues(Map<String, Value>);

impl SettingValues {
    /// Giá trị mặc định theo schema. Ảnh có `default` thành `AssetRef::Bundled`.
    pub fn defaults(schema: &SettingSchema) -> Self {
        let mut map = Map::new();
        for def in schema.defs() {
            let v = match def.kind() {
                SettingKind::Image { default } => default.as_ref().map_or(Value::Null, |p| {
                    image_value(&AssetRef::Bundled(p.as_str().to_owned()))
                }),
                _ => def.default_value(),
            };
            map.insert(def.key().to_owned(), v);
        }
        Self(map)
    }

    pub fn get(&self, key: &str) -> Option<&Value> {
        self.0.get(key)
    }

    pub fn as_map(&self) -> &Map<String, Value> {
        &self.0
    }

    pub fn image_ref(&self, key: &str) -> Option<AssetRef> {
        self.0
            .get(key)
            .and_then(|v| serde_json::from_value(v.clone()).ok())
    }

    /// Mọi ảnh người dùng chọn (để xóa file khi gỡ instance).
    pub fn user_files(&self) -> Vec<String> {
        self.0
            .values()
            .filter_map(|v| match serde_json::from_value(v.clone()) {
                Ok(AssetRef::UserFile(f)) => Some(f),
                _ => None,
            })
            .collect()
    }

    /// Áp một patch: kiểm hết rồi mới ghi, lỗi một key thì không đổi gì.
    /// Ảnh không đổi qua đây (phải qua `set_image`, có copy file).
    pub(super) fn apply_patch(
        &mut self,
        patch: &Map<String, Value>,
        schema: &SettingSchema,
    ) -> Result<(), SchemaError> {
        let mut coerced = Vec::with_capacity(patch.len());
        for (key, value) in patch {
            if let Some(def) = schema.get(key) {
                if matches!(def.kind(), SettingKind::Image { .. }) {
                    return Err(SchemaError::WrongType {
                        key: key.clone(),
                        expected: "ảnh (đổi qua set_image)",
                    });
                }
            }
            coerced.push((key.clone(), schema.coerce(key, value)?));
        }
        for (k, v) in coerced {
            self.0.insert(k, v);
        }
        Ok(())
    }

    /// Áp các giá trị từ nguồn không tin được (preset trong gói): giá trị nào không hợp
    /// schema thì bỏ qua. Ảnh không đổi qua đây.
    pub(super) fn apply_lenient(&mut self, values: &Map<String, Value>, schema: &SettingSchema) {
        for def in schema.defs() {
            if matches!(def.kind(), SettingKind::Image { .. }) {
                continue;
            }
            if let Some(v) = values.get(def.key()) {
                if let Ok(v) = schema.coerce(def.key(), v) {
                    self.0.insert(def.key().to_owned(), v);
                }
            }
        }
    }

    /// Đặt ảnh, trả ảnh cũ.
    pub(super) fn set_image(
        &mut self,
        key: &str,
        r: AssetRef,
        schema: &SettingSchema,
    ) -> Result<Option<AssetRef>, SchemaError> {
        match schema.get(key).map(|d| d.kind()) {
            Some(SettingKind::Image { .. }) => {
                let old = self.image_ref(key);
                self.0.insert(key.to_owned(), image_value(&r));
                Ok(old)
            }
            Some(_) => Err(SchemaError::WrongType {
                key: key.to_owned(),
                expected: "image",
            }),
            None => Err(SchemaError::UnknownKey(key.to_owned())),
        }
    }

    /// Đưa giá trị về schema mới (plugin vừa cập nhật): giữ giá trị cũ nếu còn hợp
    /// lệ (đã kẹp), key mới lấy mặc định, key bị bỏ thì xóa.
    pub(super) fn migrate(&self, schema: &SettingSchema) -> Self {
        let defaults = Self::defaults(schema);
        let mut out = Map::new();
        for def in schema.defs() {
            let key = def.key();
            let fallback = defaults.0.get(key).cloned().unwrap_or(Value::Null);
            let v = match (self.0.get(key), def.kind()) {
                (None, _) => fallback,
                (Some(old), SettingKind::Image { .. }) => {
                    if serde_json::from_value::<AssetRef>(old.clone()).is_ok() {
                        old.clone()
                    } else {
                        fallback
                    }
                }
                (Some(old), _) => schema.coerce(key, old).unwrap_or(fallback),
            };
            out.insert(key.to_owned(), v);
        }
        Self(out)
    }
}

fn image_value(r: &AssetRef) -> Value {
    serde_json::to_value(r).unwrap_or(Value::Null)
}
