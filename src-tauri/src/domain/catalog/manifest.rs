//! `manifest.json` (spec mục 3): dạng thô đọc từ JSON và dạng đã kiểm tra.

use semver::Version;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::BTreeSet;
use std::fmt;
use thiserror::Error;

use super::capabilities::HostAction;
use super::permissions::Permissions;
use super::setting_schema::SettingSchema;
use crate::domain::shared::ids::{AssetPath, PluginId};
use crate::domain::shared::localized::LocalizedText;
use crate::domain::shared::ratio::Fraction;
use crate::domain::signal::name::SignalName;

#[derive(Debug, Clone, PartialEq, Eq, Error)]
pub enum ManifestError {
    #[error("trường `{field}` của manifest không hợp lệ")]
    InvalidField { field: String },
    #[error("apiVersion {0} chưa được hỗ trợ")]
    UnsupportedApi(u32),
    #[error("cần bản app mới hơn, thiếu: {missing:?}")]
    NeedsNewerApp { missing: Vec<String> },
    #[error("thiếu file trong gói: {0}")]
    MissingFile(String),
    #[error("trùng key tùy chỉnh: {0}")]
    DuplicateSettingKey(String),
}

impl ManifestError {
    pub(crate) fn field(f: impl Into<String>) -> Self {
        Self::InvalidField { field: f.into() }
    }
}

/// Manifest vừa đọc từ JSON, chưa kiểm tra gì ngoài việc có đủ trường bắt buộc.
/// Mỗi trường giữ nguyên `Value` để validator báo đúng tên trường khi sai kiểu.
#[derive(Debug, Clone, PartialEq)]
pub struct RawManifest {
    pub(super) fields: Map<String, Value>,
}

/// Manifest lớn hơn mức này bị từ chối: giá trị mặc định trong đó đi vào `app-data.json`.
const MAX_MANIFEST_BYTES: usize = 1024 * 1024;

const REQUIRED: [&str; 6] = ["id", "name", "version", "apiVersion", "entry", "layout"];

impl RawManifest {
    pub fn from_value(v: Value) -> Result<Self, ManifestError> {
        let Value::Object(fields) = v else {
            return Err(ManifestError::field("manifest"));
        };
        if let Some(missing) = REQUIRED.iter().find(|k| !fields.contains_key(**k)) {
            return Err(ManifestError::field(*missing));
        }
        Ok(Self { fields })
    }

    pub fn from_json(bytes: &[u8]) -> Result<Self, ManifestError> {
        if bytes.len() > MAX_MANIFEST_BYTES {
            return Err(ManifestError::field("manifest"));
        }
        let v: Value =
            serde_json::from_slice(bytes).map_err(|_| ManifestError::field("manifest"))?;
        Self::from_value(v)
    }

    /// `id` như ghi trong file, chưa kiểm tra (để adapter so với tên thư mục).
    pub fn id_str(&self) -> Option<&str> {
        self.get("id").as_str()
    }

    pub(super) fn get(&self, key: &str) -> &Value {
        self.fields.get(key).unwrap_or(&Value::Null)
    }
}

/// Version semver của plugin. So sánh theo semver (bản cài lại phải cao hơn).
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct PluginVersion(Version);

impl PluginVersion {
    pub fn parse(s: &str) -> Option<Self> {
        Version::parse(s).ok().map(Self)
    }
}

impl fmt::Display for PluginVersion {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.0.fmt(f)
    }
}

/// `apiVersion` mà app này hỗ trợ.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct ApiVersion(u32);

impl ApiVersion {
    pub const SUPPORTED: [u32; 1] = [1];

    pub fn new(v: u32) -> Result<Self, ManifestError> {
        if Self::SUPPORTED.contains(&v) {
            Ok(Self(v))
        } else {
            Err(ManifestError::UnsupportedApi(v))
        }
    }

    pub fn get(self) -> u32 {
        self.0
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LayoutKind {
    Full,
    Region,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct RegionSpec {
    pub from: Fraction,
    pub to: Fraction,
}

#[derive(Debug, Clone, PartialEq)]
pub struct LayoutSpec {
    pub(super) default: LayoutKind,
    pub(super) allowed: Vec<LayoutKind>,
    pub(super) default_region: Option<RegionSpec>,
    pub(super) wants_overflow: bool,
}

impl LayoutSpec {
    pub fn default_kind(&self) -> LayoutKind {
        self.default
    }
    pub fn allowed(&self) -> &[LayoutKind] {
        &self.allowed
    }
    pub fn default_region(&self) -> Option<RegionSpec> {
        self.default_region
    }
    pub fn wants_overflow(&self) -> bool {
        self.wants_overflow
    }
}

/// Manifest đã kiểm tra. Chỉ `ManifestValidator` tạo được, nên mọi giá trị đều hợp lệ.
#[derive(Debug, Clone, PartialEq)]
pub struct Manifest {
    pub(super) id: PluginId,
    pub(super) name: LocalizedText,
    pub(super) version: PluginVersion,
    pub(super) api_version: ApiVersion,
    pub(super) author: Option<String>,
    pub(super) description: Option<LocalizedText>,
    pub(super) entry: AssetPath,
    pub(super) icon: Option<AssetPath>,
    pub(super) layout: LayoutSpec,
    pub(super) signals: BTreeSet<SignalName>,
    pub(super) optional_signals: BTreeSet<SignalName>,
    pub(super) interactive: bool,
    pub(super) actions: BTreeSet<HostAction>,
    pub(super) permissions: Permissions,
    pub(super) settings: SettingSchema,
}

impl Manifest {
    pub fn id(&self) -> &PluginId {
        &self.id
    }
    pub fn name(&self) -> &LocalizedText {
        &self.name
    }
    pub fn version(&self) -> &PluginVersion {
        &self.version
    }
    pub fn api_version(&self) -> ApiVersion {
        self.api_version
    }
    pub fn author(&self) -> Option<&str> {
        self.author.as_deref()
    }
    pub fn description(&self) -> Option<&LocalizedText> {
        self.description.as_ref()
    }
    pub fn entry(&self) -> &AssetPath {
        &self.entry
    }
    pub fn icon(&self) -> Option<&AssetPath> {
        self.icon.as_ref()
    }
    pub fn layout(&self) -> &LayoutSpec {
        &self.layout
    }
    /// Tín hiệu bắt buộc (app đều có, nếu không validator đã chặn).
    pub fn signals(&self) -> &BTreeSet<SignalName> {
        &self.signals
    }
    /// Tín hiệu tùy chọn mà app này có (tên app chưa biết đã bị bỏ).
    pub fn optional_signals(&self) -> &BTreeSet<SignalName> {
        &self.optional_signals
    }
    pub fn interactive(&self) -> bool {
        self.interactive
    }
    /// Việc plugin nhờ host làm: bắt buộc và tùy chọn gộp lại (tên app chưa biết đã bị bỏ).
    pub fn actions(&self) -> &BTreeSet<HostAction> {
        &self.actions
    }
    pub fn permissions(&self) -> &Permissions {
        &self.permissions
    }
    pub fn settings(&self) -> &SettingSchema {
        &self.settings
    }
}
