//! Lỗi gửi lên UI: `AppError { code, detail }`. UI dịch theo `code`.

use serde::Serialize;
use thiserror::Error;

use super::ports::{AssetError, BackupError, PackageError, StorageError};
use crate::domain::catalog::manifest::ManifestError;
use crate::domain::catalog::plugin::CatalogError;
use crate::domain::scene::scene::SceneError;
use crate::domain::shared::errors::ParseError;
use crate::domain::shared::localized::Lang;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, specta::Type)]
pub enum AppErrorCode {
    ZipUnsafePath,
    ZipTooLarge,
    ZipTooManyFiles,
    ZipInvalid,
    ManifestNotAtRoot,
    ManifestInvalid,
    PluginNeedsNewerApp,
    VersionNotHigher,
    PluginNotFound,
    PluginIdConflict,
    PluginBuiltin,
    PreviewNotFound,
    SceneNotFound,
    InstanceNotFound,
    InvalidValue,
    LastSceneCannotBeDeleted,
    StorageQuotaExceeded,
    OriginPoolExhausted,
    RendererKillFailed,
    Io,
    FileTooLarge,
    AutostartFailed,
    BackupInvalid,
    BackupNeedsNewerApp,
    BackupTooLarge,
    NothingToUndo,
    EraseFailed,
    TooManyPackages,
}

impl AppErrorCode {
    pub const ALL: [AppErrorCode; 28] = [
        Self::ZipUnsafePath,
        Self::ZipTooLarge,
        Self::ZipTooManyFiles,
        Self::ZipInvalid,
        Self::ManifestNotAtRoot,
        Self::ManifestInvalid,
        Self::PluginNeedsNewerApp,
        Self::VersionNotHigher,
        Self::PluginNotFound,
        Self::PluginIdConflict,
        Self::PluginBuiltin,
        Self::PreviewNotFound,
        Self::SceneNotFound,
        Self::InstanceNotFound,
        Self::InvalidValue,
        Self::LastSceneCannotBeDeleted,
        Self::StorageQuotaExceeded,
        Self::OriginPoolExhausted,
        Self::RendererKillFailed,
        Self::Io,
        Self::FileTooLarge,
        Self::AutostartFailed,
        Self::BackupInvalid,
        Self::BackupNeedsNewerApp,
        Self::BackupTooLarge,
        Self::NothingToUndo,
        Self::EraseFailed,
        Self::TooManyPackages,
    ];

    /// Câu báo lỗi cho người dùng. UI settings có bản dịch riêng theo `code`;
    /// bản này dùng cho log, tray và nơi không có UI.
    pub fn message(self, lang: Lang) -> &'static str {
        use AppErrorCode::*;
        let (vi, en) = match self {
            ZipUnsafePath => (
                "Gói plugin chứa đường dẫn không an toàn.",
                "The plugin package contains an unsafe path.",
            ),
            ZipTooLarge => (
                "Gói plugin quá lớn (tối đa 50 MB sau giải nén).",
                "The plugin package is too large (50 MB max when extracted).",
            ),
            ZipTooManyFiles => (
                "Gói plugin có quá nhiều file (tối đa 5 000).",
                "The plugin package has too many files (5,000 max).",
            ),
            ZipInvalid => (
                "File này không phải gói zip, hoặc đã bị hỏng.",
                "This file is not a zip package, or it is damaged.",
            ),
            ManifestNotAtRoot => (
                "Không thấy manifest.json ở gốc file zip.",
                "manifest.json is not at the root of the zip.",
            ),
            ManifestInvalid => ("manifest.json không hợp lệ.", "manifest.json is invalid."),
            PluginNeedsNewerApp => (
                "Plugin này cần bản app mới hơn.",
                "This plugin needs a newer version of the app.",
            ),
            VersionNotHigher => (
                "Bản này không mới hơn bản đã cài.",
                "This version is not newer than the installed one.",
            ),
            PluginNotFound => ("Không tìm thấy plugin.", "Plugin not found."),
            SceneNotFound => ("Không tìm thấy cảnh.", "Scene not found."),
            InstanceNotFound => (
                "Không tìm thấy plugin trên cảnh.",
                "Plugin instance not found in the scene.",
            ),
            InvalidValue => ("Giá trị không hợp lệ.", "Invalid value."),
            PluginIdConflict => (
                "Đã có plugin cùng id (bản cài hoặc thư mục dev). Hãy gỡ nó trước.",
                "A plugin with the same id (installed or dev folder) already exists. Remove it first.",
            ),
            PluginBuiltin => (
                "Plugin này đi kèm app nên không gỡ được. Bạn có thể tắt hoặc bỏ nó khỏi cảnh.",
                "This plugin comes with the app and cannot be removed. You can turn it off or take it out of the scene.",
            ),
            PreviewNotFound => (
                "Phiên cài đặt đã hết hạn, hãy chọn lại file.",
                "The import session expired, please pick the file again.",
            ),
            LastSceneCannotBeDeleted => (
                "Không thể xóa cảnh cuối cùng.",
                "The last scene cannot be deleted.",
            ),
            StorageQuotaExceeded => (
                "Plugin đã dùng hết dung lượng lưu trữ.",
                "The plugin ran out of storage space.",
            ),
            OriginPoolExhausted => (
                "Đã chạy quá nhiều plugin khác nhau, hãy khởi động lại app.",
                "Too many different plugins were loaded, please restart the app.",
            ),
            RendererKillFailed => (
                "Không dừng được plugin bị treo.",
                "Could not stop the hung plugin.",
            ),
            Io => ("Lỗi đọc hoặc ghi file.", "File read or write error."),
            FileTooLarge => (
                "File quá lớn (ảnh tối đa 20 MB).",
                "The file is too large (20 MB max for images).",
            ),
            AutostartFailed => (
                "Không đổi được việc khởi động cùng Windows.",
                "Could not change the start with Windows setting.",
            ),
            BackupInvalid => (
                "File này không phải file sao lưu của app, hoặc đã bị hỏng.",
                "This is not a backup made by the app, or it is damaged.",
            ),
            BackupNeedsNewerApp => (
                "File sao lưu này do bản app mới hơn tạo. Hãy cập nhật app rồi thử lại.",
                "This backup was made by a newer version of the app. Update the app and try again.",
            ),
            BackupTooLarge => (
                "Dữ liệu quá lớn để sao lưu (tối đa 1 GB).",
                "The data is too large to back up (1 GB max).",
            ),
            NothingToUndo => (
                "Không còn hoàn tác được việc này.",
                "This can no longer be undone.",
            ),
            TooManyPackages => (
                "File này chứa quá nhiều plugin (tối đa 100). Hãy giải nén rồi cài từng phần.",
                "This file holds too many plugins (100 max). Extract it and install them in parts.",
            ),
            EraseFailed => (
                "Đã gỡ plugin nhưng chưa xóa hết dữ liệu của nó. Cài lại rồi gỡ lần nữa để xóa nốt.",
                "The plugin was uninstalled, but some of its data could not be deleted. Install it again and uninstall it once more to finish.",
            ),
        };
        match lang {
            Lang::Vi => vi,
            Lang::En => en,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type, Error)]
#[error("{code:?}: {detail:?}")]
pub struct AppError {
    pub code: AppErrorCode,
    pub detail: Option<String>,
}

impl AppError {
    pub fn new(code: AppErrorCode) -> Self {
        Self { code, detail: None }
    }

    pub fn with(code: AppErrorCode, detail: impl Into<String>) -> Self {
        Self {
            code,
            detail: Some(detail.into()),
        }
    }
}

impl From<ManifestError> for AppError {
    fn from(e: ManifestError) -> Self {
        match e {
            ManifestError::InvalidField { field } => {
                Self::with(AppErrorCode::ManifestInvalid, field)
            }
            ManifestError::UnsupportedApi(v) => {
                Self::with(AppErrorCode::PluginNeedsNewerApp, format!("apiVersion {v}"))
            }
            ManifestError::NeedsNewerApp { missing } => {
                Self::with(AppErrorCode::PluginNeedsNewerApp, missing.join(", "))
            }
            ManifestError::MissingFile(f) => {
                Self::with(AppErrorCode::ManifestInvalid, format!("missing file: {f}"))
            }
            ManifestError::DuplicateSettingKey(k) => Self::with(
                AppErrorCode::ManifestInvalid,
                format!("duplicate setting key: {k}"),
            ),
        }
    }
}

impl From<CatalogError> for AppError {
    fn from(e: CatalogError) -> Self {
        match e {
            CatalogError::NotNewer {
                installed,
                incoming,
            } => Self::with(
                AppErrorCode::VersionNotHigher,
                format!("{incoming} <= {installed}"),
            ),
            CatalogError::IdMismatch { incoming, .. } => {
                Self::with(AppErrorCode::ManifestInvalid, format!("id: {incoming}"))
            }
        }
    }
}

impl From<PackageError> for AppError {
    fn from(e: PackageError) -> Self {
        match e {
            PackageError::UnsafePath(p) => Self::with(AppErrorCode::ZipUnsafePath, p),
            PackageError::TooLarge { .. } => Self::new(AppErrorCode::ZipTooLarge),
            PackageError::TooManyFiles { .. } => Self::new(AppErrorCode::ZipTooManyFiles),
            PackageError::TooManyPackages { .. } => Self::new(AppErrorCode::TooManyPackages),
            PackageError::BadZip(d) => Self::with(AppErrorCode::ZipInvalid, d),
            PackageError::ManifestNotAtRoot => Self::new(AppErrorCode::ManifestNotAtRoot),
            PackageError::Manifest(m) => m.into(),
            PackageError::Io(d) => Self::with(AppErrorCode::Io, d),
        }
    }
}

impl From<AssetError> for AppError {
    fn from(e: AssetError) -> Self {
        match e {
            AssetError::OriginPoolExhausted => Self::new(AppErrorCode::OriginPoolExhausted),
            AssetError::NotFound | AssetError::Forbidden => {
                Self::with(AppErrorCode::Io, e.to_string())
            }
        }
    }
}

impl From<SceneError> for AppError {
    fn from(e: SceneError) -> Self {
        let code = match &e {
            SceneError::InstanceNotFound => AppErrorCode::InstanceNotFound,
            SceneError::SceneNotFound => AppErrorCode::SceneNotFound,
            SceneError::LastSceneCannotBeDeleted => AppErrorCode::LastSceneCannotBeDeleted,
            SceneError::BadRegion
            | SceneError::LayoutNotAllowed
            | SceneError::BadOrder
            | SceneError::Schema(_)
            | SceneError::Invalid(_) => AppErrorCode::InvalidValue,
        };
        Self::with(code, e.to_string())
    }
}

impl From<ParseError> for AppError {
    fn from(e: ParseError) -> Self {
        Self::with(AppErrorCode::InvalidValue, e.to_string())
    }
}

impl From<crate::application::ports::ImportError> for AppError {
    fn from(e: crate::application::ports::ImportError) -> Self {
        use crate::application::ports::ImportError;
        match e {
            ImportError::TooLarge { .. } => Self::with(AppErrorCode::FileTooLarge, e.to_string()),
            ImportError::Storage(s) => s.into(),
        }
    }
}

impl From<BackupError> for AppError {
    fn from(e: BackupError) -> Self {
        let code = match &e {
            BackupError::NotABackup(_) => AppErrorCode::BackupInvalid,
            BackupError::NewerFormat => AppErrorCode::BackupNeedsNewerApp,
            BackupError::TooLarge => AppErrorCode::BackupTooLarge,
            BackupError::NoPrevious => AppErrorCode::NothingToUndo,
            BackupError::Io(_) => AppErrorCode::Io,
        };
        Self::with(code, e.to_string())
    }
}

impl From<StorageError> for AppError {
    fn from(e: StorageError) -> Self {
        Self::with(AppErrorCode::Io, e.0)
    }
}

#[cfg(test)]
mod import_error_tests {
    use super::*;
    use crate::application::ports::ImportError;

    #[test]
    fn file_too_large_message_matches_limit() {
        // Câu lỗi (Rust và i18n.ts) ghi "20 MB": đổi hằng thì phải sửa cả câu.
        use crate::domain::scene::asset_ref::MAX_USER_IMAGE_BYTES;
        assert_eq!(MAX_USER_IMAGE_BYTES, 20 * 1024 * 1024);
        assert!(AppErrorCode::FileTooLarge
            .message(Lang::Vi)
            .contains("20 MB"));
    }

    #[test]
    fn import_errors_map_to_codes() {
        let e: AppError = ImportError::TooLarge { max_bytes: 5 }.into();
        assert_eq!(e.code, AppErrorCode::FileTooLarge);
        let e: AppError = ImportError::Storage(StorageError("x".into())).into();
        assert_eq!(e.code, AppErrorCode::Io);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_code_has_vi_and_en_message() {
        for code in AppErrorCode::ALL {
            assert!(!code.message(Lang::Vi).is_empty(), "{code:?}");
            assert!(!code.message(Lang::En).is_empty(), "{code:?}");
            assert_ne!(code.message(Lang::Vi), code.message(Lang::En), "{code:?}");
        }
    }

    #[test]
    fn maps_domain_errors_to_codes() {
        let e: AppError = ManifestError::NeedsNewerApp {
            missing: vec!["gps".into()],
        }
        .into();
        assert_eq!(e, AppError::with(AppErrorCode::PluginNeedsNewerApp, "gps"));

        let e: AppError = PackageError::Manifest(ManifestError::field("id")).into();
        assert_eq!(e, AppError::with(AppErrorCode::ManifestInvalid, "id"));

        let e: AppError = CatalogError::NotNewer {
            installed: "2.0.0".into(),
            incoming: "1.0.0".into(),
        }
        .into();
        assert_eq!(e.code, AppErrorCode::VersionNotHigher);

        let e: AppError = PackageError::TooLarge { limit_bytes: 1 }.into();
        assert_eq!(e.code, AppErrorCode::ZipTooLarge);
    }

    #[test]
    fn serializes_code_as_stable_string() {
        let e = AppError::with(AppErrorCode::ZipUnsafePath, "../x");
        assert_eq!(
            serde_json::to_value(&e).unwrap(),
            serde_json::json!({ "code": "ZipUnsafePath", "detail": "../x" })
        );
    }
}
