//! DTO cho cửa sổ cài đặt (sinh sang TS). Đổi từ domain, không mang logic.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use super::backup_service::{BackupPreview, BackupStatus};
use super::catalog_service::{ImportPreview, PluginCard, PluginIcon};
use super::plugin_transfer::ImportDone;
use super::ports::{InnerPackage, RestoreOutcome};
use super::scene_resolver::LayoutDto;
use super::scene_service::AddedImages;
use crate::domain::catalog::capabilities::Capability;
use crate::domain::catalog::manifest::LayoutKind;
use crate::domain::catalog::plugin::PluginSource;
use crate::domain::catalog::setting_schema::{SettingDef, SettingKind};
use crate::domain::scene::global_settings::{GlobalPatch, GlobalSettings, OverflowMode};
use crate::domain::scene::instance::{Instance, InstanceStatus};
use crate::domain::scene::scene_book::SceneBook;
use crate::domain::shared::localized::{Lang, LocalizedText};
use crate::domain::shared::ratio::Ratio;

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
    pub author: Option<String>,
    pub description: Option<LocalizedDto>,
    /// Biểu tượng dạng URL `data:`, dùng thẳng cho `<img>`.
    pub icon: Option<String>,
    pub capabilities: Vec<CapabilityDto>,
    /// Bản này đang che plugin có sẵn cùng id: gỡ nó thì bản có sẵn chạy lại.
    pub hides_builtin: bool,
    pub version: String,
    /// `"builtin"`, `"installed"` hoặc `"dev"`.
    pub source: String,
    /// Plugin nhận click (`manifest.interactive`).
    pub interactive: bool,
    /// Bố cục được phép: `"full"`, `"region"`.
    pub layouts: Vec<String>,
    /// Đoạn plugin muốn đứng khi chọn `"region"`.
    pub default_region: Option<RegionDto>,
    pub settings: Vec<SettingDefDto>,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, specta::Type)]
pub struct RegionDto {
    #[specta(type = specta_typescript::Number)]
    pub from: f64,
    #[specta(type = specta_typescript::Number)]
    pub to: f64,
}

impl From<&PluginCard> for PluginDto {
    fn from(c: &PluginCard) -> Self {
        let p = &c.plugin;
        let m = p.manifest();
        Self {
            id: p.id().as_str().to_owned(),
            name: m.name().into(),
            author: m.author().map(str::to_owned),
            description: m.description().map(LocalizedDto::from),
            icon: c.icon.as_ref().map(data_url),
            capabilities: p.capabilities().iter().map(CapabilityDto::from).collect(),
            hides_builtin: c.hides_builtin,
            version: m.version().to_string(),
            source: match p.source() {
                PluginSource::Builtin => "builtin",
                PluginSource::Installed => "installed",
                PluginSource::DevFolder => "dev",
            }
            .to_owned(),
            interactive: m.interactive(),
            layouts: m
                .layout()
                .allowed()
                .iter()
                .map(|k| match k {
                    LayoutKind::Full => "full".to_owned(),
                    LayoutKind::Region => "region".to_owned(),
                })
                .collect(),
            default_region: m.layout().default_region().map(|r| RegionDto {
                from: r.from.get(),
                to: r.to.get(),
            }),
            settings: m
                .settings()
                .defs()
                .iter()
                .map(SettingDefDto::from)
                .collect(),
        }
    }
}

fn data_url(icon: &PluginIcon) -> String {
    super::data_url::data_url(icon.mime, &icon.bytes)
}

#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct InstanceDto {
    pub id: String,
    /// Tên riêng của bản này; không có thì dùng tên plugin.
    pub label: Option<String>,
    pub plugin_id: String,
    pub enabled: bool,
    /// Người dùng cho phép plugin nhận click.
    pub interactive: bool,
    /// Người dùng cho phép plugin phát tiếng.
    pub sound: bool,
    pub layout: LayoutDto,
    #[specta(type = specta_typescript::Number)]
    pub opacity: f32,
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
            label: i.label().map(|l| l.as_str().to_owned()),
            plugin_id: i.plugin_id().as_str().to_owned(),
            enabled: i.enabled(),
            interactive: i.interactive(),
            sound: i.sound(),
            layout: i.layout().into(),
            opacity: i.opacity().get(),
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

/// Kết quả `add_images`.
#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct AddedImagesDto {
    pub ids: Vec<String>,
    /// Tên những file không thêm được.
    pub failed: Vec<String>,
}

impl From<AddedImages> for AddedImagesDto {
    fn from(a: AddedImages) -> Self {
        Self {
            ids: a.ids.iter().map(ToString::to_string).collect(),
            failed: a.failed,
        }
    }
}

/// Một quyền plugin xin. Nhãn của tín hiệu lấy từ `list_signal_descriptors`.
#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum CapabilityDto {
    Signal {
        name: String,
    },
    Network {
        host: String,
    },
    Interactive,
    /// Việc plugin nhờ host làm, ví dụ `audio.play`.
    Action {
        name: String,
    },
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
            Capability::Action(a) => Self::Action {
                name: a.as_str().to_owned(),
            },
        }
    }
}

/// Gói plugin nằm trong một file zip khác (lệnh `list_inner_packages`).
#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct InnerPackageDto {
    pub index: u32,
    pub name: String,
}

impl From<InnerPackage> for InnerPackageDto {
    fn from(p: InnerPackage) -> Self {
        Self {
            index: p.index,
            name: p.name,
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
    pub description: Option<LocalizedDto>,
    /// Biểu tượng dạng URL `data:`.
    pub icon: Option<String>,
    pub capabilities: Vec<CapabilityDto>,
    /// Bản cập nhật: những quyền bản đang cài chưa có.
    pub new_capabilities: Vec<CapabilityDto>,
    /// Gói kèm cấu hình: thêm vào cảnh thì dùng cấu hình đó.
    pub has_preset: bool,
    /// Máy đã có plugin này: chỉ thêm cấu hình của gói vào cảnh, không cài gì.
    pub setup_only: bool,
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
            description: m.description.as_ref().map(LocalizedDto::from),
            icon: p.icon.as_ref().map(data_url),
            capabilities: p.capabilities.iter().map(CapabilityDto::from).collect(),
            new_capabilities: p.new_capabilities.iter().map(CapabilityDto::from).collect(),
            has_preset: p.has_preset,
            setup_only: p.setup_only,
        }
    }
}

/// Kết quả `confirm_import`.
#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ImportDoneDto {
    pub plugin_id: String,
    pub instance_id: Option<String>,
    /// Đã cài plugin nhưng không thêm được vào cảnh.
    pub add_failed: bool,
}

impl From<ImportDone> for ImportDoneDto {
    fn from(d: ImportDone) -> Self {
        Self {
            plugin_id: d.plugin_id,
            instance_id: d.instance_id.map(|i| i.to_string()),
            add_failed: d.add_failed,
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

#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SceneSummaryDto {
    pub id: String,
    pub name: String,
    /// Plugin của từng instance trong cảnh (lặp lại nếu dùng nhiều lần).
    /// Ảnh đại diện dạng `data:` URL.
    pub avatar: Option<String>,
    pub plugin_ids: Vec<String>,
}

/// File sao lưu trước khi khôi phục (lệnh `preview_backup`).
#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct BackupPreviewDto {
    pub preview_id: String,
    /// Mili giây Unix.
    #[specta(type = specta_typescript::Number)]
    pub created_ms: u64,
    pub scenes: u32,
    pub plugins: u32,
}

impl From<&BackupPreview> for BackupPreviewDto {
    fn from(p: &BackupPreview) -> Self {
        let n = |v: usize| u32::try_from(v).unwrap_or(u32::MAX);
        Self {
            preview_id: p.preview_id.clone(),
            created_ms: p.created_ms,
            scenes: n(p.scenes),
            plugins: n(p.plugins),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct BackupStatusDto {
    /// Lần sao lưu gần nhất, mili giây Unix.
    #[specta(type = Option<specta_typescript::Number>)]
    pub last_backup_ms: Option<u64>,
    /// Quay về được dữ liệu trước lần khôi phục gần nhất.
    pub can_go_back: bool,
}

impl From<BackupStatus> for BackupStatusDto {
    fn from(s: BackupStatus) -> Self {
        Self {
            last_backup_ms: s.last_backup_ms,
            can_go_back: s.can_go_back,
        }
    }
}

/// App vừa khởi động lại để thay dữ liệu, và kết quả.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub enum RestoreOutcomeDto {
    Restored,
    WentBack,
    Failed,
    Stuck,
}

impl From<RestoreOutcome> for RestoreOutcomeDto {
    fn from(o: RestoreOutcome) -> Self {
        match o {
            RestoreOutcome::Restored => Self::Restored,
            RestoreOutcome::WentBack => Self::WentBack,
            RestoreOutcome::Failed => Self::Failed,
            RestoreOutcome::Stuck => Self::Stuck,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub enum OverflowModeDto {
    Auto,
    Always,
    Never,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "lowercase")]
pub enum LangDto {
    Vi,
    En,
}

/// Cài đặt chung (tab Cài đặt chung).
#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct GlobalDto {
    pub overflow_mode: OverflowModeDto,
    #[specta(type = specta_typescript::Number)]
    pub overflow_max_ratio: f64,
    pub pause_on_battery: bool,
    pub autostart: bool,
    pub language: LangDto,
    pub enabled: bool,
    pub allow_clicks: bool,
    pub allow_sound: bool,
}

impl From<&GlobalSettings> for GlobalDto {
    fn from(g: &GlobalSettings) -> Self {
        Self {
            overflow_mode: match g.overflow_mode {
                OverflowMode::Auto => OverflowModeDto::Auto,
                OverflowMode::Always => OverflowModeDto::Always,
                OverflowMode::Never => OverflowModeDto::Never,
            },
            overflow_max_ratio: g.overflow_max_ratio.get(),
            pause_on_battery: g.pause_on_battery,
            autostart: g.autostart,
            language: match g.language {
                Lang::Vi => LangDto::Vi,
                Lang::En => LangDto::En,
            },
            enabled: g.enabled,
            allow_clicks: g.allow_clicks,
            allow_sound: g.allow_sound,
        }
    }
}

/// Các mục cần đổi của cài đặt chung; thiếu hoặc `null` là giữ nguyên.
#[derive(Debug, Clone, PartialEq, Default, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase", default)]
pub struct GlobalPatchDto {
    pub overflow_mode: Option<OverflowModeDto>,
    #[specta(type = Option<specta_typescript::Number>)]
    pub overflow_max_ratio: Option<f64>,
    pub pause_on_battery: Option<bool>,
    pub autostart: Option<bool>,
    pub language: Option<LangDto>,
    pub enabled: Option<bool>,
    pub allow_clicks: Option<bool>,
    pub allow_sound: Option<bool>,
}

impl From<&GlobalPatchDto> for GlobalPatch {
    fn from(p: &GlobalPatchDto) -> Self {
        Self {
            overflow_mode: p.overflow_mode.map(|m| match m {
                OverflowModeDto::Auto => OverflowMode::Auto,
                OverflowModeDto::Always => OverflowMode::Always,
                OverflowModeDto::Never => OverflowMode::Never,
            }),
            overflow_max_ratio: p.overflow_max_ratio.map(Ratio::new),
            pause_on_battery: p.pause_on_battery,
            autostart: p.autostart,
            language: p.language.map(|l| match l {
                LangDto::Vi => Lang::Vi,
                LangDto::En => Lang::En,
            }),
            enabled: p.enabled,
            allow_clicks: p.allow_clicks,
            allow_sound: p.allow_sound,
        }
    }
}

/// Mọi cảnh, chi tiết cảnh đang chạy, và cài đặt chung.
#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SceneBookDto {
    pub active_scene_id: String,
    pub active_scene_name: String,
    /// `"vi"` hoặc `"en"`.
    pub language: String,
    pub scenes: Vec<SceneSummaryDto>,
    pub global: GlobalDto,
    /// Cảnh đang chạy bật nhiều plugin hơn mức nên dùng (chỉ cảnh báo).
    pub too_many: bool,
    /// Lần này là lần đầu mở app trên máy.
    pub first_run: bool,
    /// Thứ tự mảng là thứ tự lớp: phần tử cuối nằm trên cùng.
    pub instances: Vec<InstanceDto>,
}

impl SceneBookDto {
    pub fn new(b: &SceneBook, first_run: bool) -> Self {
        let s = b.active_scene();
        Self {
            active_scene_id: s.id().to_string(),
            active_scene_name: s.name().as_str().to_owned(),
            language: match b.global().language {
                Lang::Vi => "vi",
                Lang::En => "en",
            }
            .to_owned(),
            scenes: b
                .scenes()
                .iter()
                .map(|s| SceneSummaryDto {
                    id: s.id().to_string(),
                    name: s.name().as_str().to_owned(),
                    avatar: s.avatar().map(|a| a.as_str().to_owned()),
                    plugin_ids: s
                        .instances()
                        .iter()
                        .map(|i| i.plugin_id().as_str().to_owned())
                        .collect(),
                })
                .collect(),
            global: b.global().into(),
            too_many: s.exceeds_soft_limit(),
            first_run,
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
    fn icon_becomes_a_data_url() {
        let icon = PluginIcon {
            mime: "image/png",
            bytes: b"foo".to_vec(),
        };
        assert_eq!(super::data_url(&icon), "data:image/png;base64,Zm9v");
    }

    #[test]
    fn plain_text_fills_both_languages() {
        let d = LocalizedDto::from(&LocalizedText::Plain("Tốc độ".into()));
        assert_eq!(d.vi.as_deref(), Some("Tốc độ"));
        assert_eq!(d.en.as_deref(), Some("Tốc độ"));
    }
}
