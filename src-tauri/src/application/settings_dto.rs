//! DTO cho cửa sổ cài đặt (sinh sang TS). Đổi từ domain, không mang logic.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use super::catalog_service::ImportPreview;
use super::plugin_transfer::ImportDone;
use crate::domain::catalog::capabilities::Capability;
use crate::domain::catalog::plugin::{Plugin, PluginSource};
use crate::domain::catalog::setting_schema::{SettingDef, SettingKind};
use crate::domain::scene::instance::{Instance, InstanceStatus};
use crate::domain::scene::scene_book::SceneBook;
use crate::domain::shared::localized::{Lang, LocalizedText};

/// Chuỗi hai thứ tiếng. UI chọn theo ngôn ngữ, thiếu thì lấy bản kia, rồi tới `key`.
#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
pub struct LocalizedDto {
    pub vi: Option<String>,
    pub en: Option<String>,
}

impl From<&LocalizedText> for LocalizedDto {
    fn from(t: &LocalizedText) -> Self {
        match t {
            LocalizedText::Plain(s) => Self {
                vi: Some(s.clone()),
                en: Some(s.clone()),
            },
            LocalizedText::Map { vi, en } => Self {
                vi: vi.clone().filter(|s| !s.is_empty()),
                en: en.clone().filter(|s| !s.is_empty()),
            },
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
pub struct SelectOptionDto {
    pub value: String,
    pub label: LocalizedDto,
}

/// Một tùy chỉnh và các thuộc tính form cần (spec mục 4).
#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum SettingKindDto {
    Text {
        default: String,
        max_length: Option<u32>,
        placeholder: Option<LocalizedDto>,
    },
    Textarea {
        default: String,
        max_length: Option<u32>,
    },
    Number {
        #[specta(type = specta_typescript::Number)]
        default: f64,
        #[specta(type = Option<specta_typescript::Number>)]
        min: Option<f64>,
        #[specta(type = Option<specta_typescript::Number>)]
        max: Option<f64>,
        #[specta(type = Option<specta_typescript::Number>)]
        step: Option<f64>,
    },
    Range {
        #[specta(type = specta_typescript::Number)]
        default: f64,
        #[specta(type = specta_typescript::Number)]
        min: f64,
        #[specta(type = specta_typescript::Number)]
        max: f64,
        #[specta(type = specta_typescript::Number)]
        step: f64,
    },
    Boolean {
        default: bool,
    },
    Select {
        default: String,
        options: Vec<SelectOptionDto>,
    },
    Color {
        default: String,
    },
    Image {
        default: Option<String>,
    },
    Font {
        default: String,
    },
    /// Loại app chưa biết: form hiện thông báo, plugin luôn nhận `default`.
    Unsupported {
        type_name: String,
        #[specta(type = specta_typescript::Unknown)]
        default: Value,
    },
}

#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
pub struct SettingDefDto {
    pub key: String,
    pub label: LocalizedDto,
    pub description: Option<LocalizedDto>,
    pub kind: SettingKindDto,
}

impl From<&SettingDef> for SettingDefDto {
    fn from(d: &SettingDef) -> Self {
        let kind = match d.kind() {
            SettingKind::Text {
                default,
                max_length,
                placeholder,
            } => SettingKindDto::Text {
                default: default.clone(),
                max_length: *max_length,
                placeholder: placeholder.as_ref().map(LocalizedDto::from),
            },
            SettingKind::Textarea {
                default,
                max_length,
            } => SettingKindDto::Textarea {
                default: default.clone(),
                max_length: *max_length,
            },
            SettingKind::Number {
                default,
                min,
                max,
                step,
            } => SettingKindDto::Number {
                default: *default,
                min: *min,
                max: *max,
                step: *step,
            },
            SettingKind::Range {
                default,
                min,
                max,
                step,
            } => SettingKindDto::Range {
                default: *default,
                min: *min,
                max: *max,
                step: *step,
            },
            SettingKind::Boolean { default } => SettingKindDto::Boolean { default: *default },
            SettingKind::Select { default, options } => SettingKindDto::Select {
                default: default.clone(),
                options: options
                    .iter()
                    .map(|o| SelectOptionDto {
                        value: o.value.clone(),
                        label: (&o.label).into(),
                    })
                    .collect(),
            },
            SettingKind::Color { default } => SettingKindDto::Color {
                default: default.clone(),
            },
            SettingKind::Image { default } => SettingKindDto::Image {
                default: default.as_ref().map(|p| p.as_str().to_owned()),
            },
            SettingKind::Font { default } => SettingKindDto::Font {
                default: default.clone(),
            },
            SettingKind::Unsupported { type_name, default } => SettingKindDto::Unsupported {
                type_name: type_name.clone(),
                default: default.clone(),
            },
        };
        Self {
            key: d.key().to_owned(),
            label: d.label().into(),
            description: d.description().map(LocalizedDto::from),
            kind,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct PluginDto {
    pub id: String,
    pub name: LocalizedDto,
    pub version: String,
    /// `"builtin"`, `"installed"` hoặc `"dev"`.
    pub source: String,
    pub settings: Vec<SettingDefDto>,
}

impl From<&Plugin> for PluginDto {
    fn from(p: &Plugin) -> Self {
        let m = p.manifest();
        Self {
            id: p.id().as_str().to_owned(),
            name: m.name().into(),
            version: m.version().to_string(),
            source: match p.source() {
                PluginSource::Builtin => "builtin",
                PluginSource::Installed => "installed",
                PluginSource::DevFolder => "dev",
            }
            .to_owned(),
            settings: m
                .settings()
                .defs()
                .iter()
                .map(SettingDefDto::from)
                .collect(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct InstanceDto {
    pub id: String,
    pub plugin_id: String,
    pub enabled: bool,
    /// `"ok"`, `"missing"` hoặc `"failed"`.
    pub status: String,
    /// Giá trị đang lưu. Ảnh là `{ kind: "bundled" | "userFile", path }`.
    #[specta(type = std::collections::HashMap<String, specta_typescript::Unknown>)]
    pub values: Map<String, Value>,
}

impl From<&Instance> for InstanceDto {
    fn from(i: &Instance) -> Self {
        Self {
            id: i.id().to_string(),
            plugin_id: i.plugin_id().as_str().to_owned(),
            enabled: i.enabled(),
            status: match i.status() {
                InstanceStatus::Ok => "ok",
                InstanceStatus::Missing => "missing",
                InstanceStatus::Failed => "failed",
            }
            .to_owned(),
            values: i.values().as_map().clone(),
        }
    }
}

/// Một quyền plugin xin. Nhãn của tín hiệu lấy từ `list_signal_descriptors`.
#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum CapabilityDto {
    Signal { name: String },
    Network { host: String },
    Interactive,
}

impl From<&Capability> for CapabilityDto {
    fn from(c: &Capability) -> Self {
        match c {
            Capability::Signal(n) => Self::Signal {
                name: n.to_string(),
            },
            Capability::Network(h) => Self::Network {
                host: h.as_str().to_owned(),
            },
            Capability::Interactive => Self::Interactive,
        }
    }
}

/// Thông tin gói trước khi cài (lệnh `preview_import`).
#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ImportPreviewDto {
    pub preview_id: String,
    pub plugin_id: String,
    pub name: LocalizedDto,
    pub author: Option<String>,
    pub version: String,
    /// Bản đang cài, nếu đây là bản cập nhật.
    pub current_version: Option<String>,
    pub capabilities: Vec<CapabilityDto>,
    /// Gói kèm cấu hình: cài xong thì cảnh đang chạy có thêm một instance.
    pub has_preset: bool,
}

impl From<&ImportPreview> for ImportPreviewDto {
    fn from(p: &ImportPreview) -> Self {
        let m = &p.manifest_summary;
        Self {
            preview_id: p.preview_id.clone(),
            plugin_id: m.id.clone(),
            name: (&m.name).into(),
            author: m.author.clone(),
            version: m.version.clone(),
            current_version: p.current_version.clone(),
            capabilities: p.capabilities.iter().map(CapabilityDto::from).collect(),
            has_preset: p.has_preset,
        }
    }
}

/// Kết quả `confirm_import`.
#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ImportDoneDto {
    pub plugin_id: String,
    pub instance_id: Option<String>,
    /// Đã cài plugin nhưng không thêm được cấu hình kèm gói vào cảnh.
    pub preset_failed: bool,
}

impl From<ImportDone> for ImportDoneDto {
    fn from(d: ImportDone) -> Self {
        Self {
            plugin_id: d.plugin_id,
            instance_id: d.instance_id.map(|i| i.to_string()),
            preset_failed: d.preset_failed,
        }
    }
}

/// Một tín hiệu app hỗ trợ (lệnh `list_signal_descriptors`), lấy từ registry.
#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SignalDescriptorDto {
    pub name: String,
    pub permission_label: LocalizedDto,
    pub max_rate_hz: u32,
}

impl From<&crate::domain::signal::descriptor::SignalDescriptor> for SignalDescriptorDto {
    fn from(d: &crate::domain::signal::descriptor::SignalDescriptor) -> Self {
        Self {
            name: d.name.to_string(),
            permission_label: LocalizedDto::from(&d.permission_label),
            max_rate_hz: d.max_rate_hz,
        }
    }
}

/// Các giá trị cần đổi của một instance (`key → giá trị JSON`).
#[derive(Debug, Clone, PartialEq, Deserialize, specta::Type)]
#[serde(transparent)]
pub struct ValuesPatch(
    #[specta(type = std::collections::HashMap<String, specta_typescript::Unknown>)]
    pub  Map<String, Value>,
);

/// Cảnh đang chạy, đủ cho tab Cảnh tối giản (Task 9).
#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SceneBookDto {
    pub active_scene_id: String,
    pub active_scene_name: String,
    /// `"vi"` hoặc `"en"`.
    pub language: String,
    /// Thứ tự mảng là thứ tự lớp: phần tử cuối nằm trên cùng.
    pub instances: Vec<InstanceDto>,
}

impl From<&SceneBook> for SceneBookDto {
    fn from(b: &SceneBook) -> Self {
        let s = b.active_scene();
        Self {
            active_scene_id: s.id().to_string(),
            active_scene_name: s.name().as_str().to_owned(),
            language: match b.global().language {
                Lang::Vi => "vi",
                Lang::En => "en",
            }
            .to_owned(),
            instances: s.instances().iter().map(InstanceDto::from).collect(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn setting_kind_serializes_with_type_tag_and_camel_case() {
        let k = SettingKindDto::Text {
            default: "a".into(),
            max_length: Some(3),
            placeholder: None,
        };
        let v = serde_json::to_value(&k).unwrap();
        assert_eq!(v["type"], "text");
        assert_eq!(v["maxLength"], 3);
        let u = SettingKindDto::Unsupported {
            type_name: "slider3d".into(),
            default: Value::from(1),
        };
        assert_eq!(serde_json::to_value(&u).unwrap()["typeName"], "slider3d");
    }

    #[test]
    fn plain_text_fills_both_languages() {
        let d = LocalizedDto::from(&LocalizedText::Plain("Tốc độ".into()));
        assert_eq!(d.vi.as_deref(), Some("Tốc độ"));
        assert_eq!(d.en.as_deref(), Some("Tốc độ"));
    }
}
