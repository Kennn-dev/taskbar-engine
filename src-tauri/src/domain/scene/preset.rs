//! Cấu hình của một instance mang theo trong gói plugin (`instance.json`), để người nhận
//! mở ra có đúng bố cục và giá trị như người gửi.
//!
//! Gói đến từ người lạ, nên đọc dễ dãi: trường nào sai thì bỏ trường đó và dùng mặc định.

use std::collections::BTreeMap;

use serde_json::{json, Map, Value};

use super::asset_ref::{is_image_file_name, AssetRef};
use super::instance::{Instance, Opacity};
use super::label::InstanceLabel;
use super::layout::Layout;

pub const PRESET_SCHEMA_VERSION: u32 = 1;

#[derive(Debug, Clone, PartialEq, Default)]
pub struct InstancePresetData {
    pub label: Option<InstanceLabel>,
    pub layout: Option<Layout>,
    pub opacity: Option<Opacity>,
    /// Mọi giá trị trừ ảnh người dùng chọn. Chưa kiểm theo schema.
    pub values: Map<String, Value>,
    /// Ảnh người dùng chọn: `key` → tên file đơn, nằm trong thư mục ảnh của gói.
    pub images: BTreeMap<String, String>,
}

impl InstancePresetData {
    pub fn of(i: &Instance) -> Self {
        let (values, images) = split_images(i.values().as_map());
        Self {
            label: i.label().cloned(),
            layout: Some(*i.layout()),
            opacity: Some(i.opacity()),
            values,
            images,
        }
    }

    pub fn to_json(&self) -> Value {
        let mut values = self.values.clone();
        for (k, f) in &self.images {
            values.insert(k.clone(), json!(AssetRef::UserFile(f.clone())));
        }
        let mut out = json!({ "schemaVersion": PRESET_SCHEMA_VERSION, "values": values });
        if let Some(l) = &self.label {
            out["label"] = json!(l);
        }
        if let Some(l) = self.layout {
            out["layout"] = json!(l);
        }
        if let Some(o) = self.opacity {
            out["opacity"] = json!(o);
        }
        out
    }

    pub fn from_json(v: &Value) -> Self {
        let (values, images) = v
            .get("values")
            .and_then(Value::as_object)
            .map(split_images)
            .unwrap_or_default();
        Self {
            label: v
                .get("label")
                .and_then(Value::as_str)
                .and_then(InstanceLabel::new),
            layout: field(v, "layout"),
            opacity: field(v, "opacity"),
            values,
            images,
        }
    }
}

fn field<T: serde::de::DeserializeOwned>(v: &Value, key: &str) -> Option<T> {
    serde_json::from_value(v.get(key)?.clone()).ok()
}

/// Tên file ảnh đơn: không thư mục, không ổ đĩa, không file ẩn.
fn safe_image_name(name: &str) -> bool {
    is_image_file_name(name)
        && !name.starts_with('.')
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

fn split_images(all: &Map<String, Value>) -> (Map<String, Value>, BTreeMap<String, String>) {
    let mut values = Map::new();
    let mut images = BTreeMap::new();
    for (k, v) in all {
        match serde_json::from_value::<AssetRef>(v.clone()) {
            Ok(AssetRef::UserFile(f)) => {
                if safe_image_name(&f) {
                    images.insert(k.clone(), f);
                }
            }
            _ => {
                values.insert(k.clone(), v.clone());
            }
        }
    }
    (values, images)
}
