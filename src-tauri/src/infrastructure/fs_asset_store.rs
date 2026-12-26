//! Dữ liệu riêng của từng instance trên ổ đĩa.
//!
//! ```text
//! <root>/<instanceId>/files/<tên>    ảnh/font/media người dùng chọn (phục vụ qua `/u/`)
//! <root>/<instanceId>/storage/...    storage của plugin (Task 10)
//! ```

use std::fs;
use std::path::{Path, PathBuf};

use crate::application::ports::{AssetStore, ImportError, StorageError};
use crate::domain::scene::asset_ref::MAX_USER_IMAGE_BYTES;
use crate::domain::shared::ids::InstanceId;

/// Đuôi file adapter chịu copy (khớp `is_passive_media` của protocol), gồm cả font và
/// media cho các loại tùy chỉnh sau này. Không phải danh sách cho `image`: loại nào
/// nhận đuôi nào là việc của application (`IMAGE_EXTENSIONS` trong domain).
const ALLOWED_EXT: [&str; 14] = [
    "png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "ico", "woff", "woff2", "ttf", "otf",
    "mp3", "mp4",
];

pub struct FsAssetStore {
    root: PathBuf,
    max_bytes: u64,
}

impl FsAssetStore {
    pub fn new(root: PathBuf) -> Self {
        Self::with_limit(root, MAX_USER_IMAGE_BYTES)
    }

    pub fn with_limit(root: PathBuf, max_bytes: u64) -> Self {
        Self { root, max_bytes }
    }

    /// Thư mục file người dùng của instance (`ProtocolLookup::user_files_dir`).
    pub fn files_dir(&self, instance: &InstanceId) -> PathBuf {
        self.root.join(instance.to_string()).join("files")
    }
}

/// Tên file đơn (không có thư mục, không bắt đầu bằng `.`).
pub(crate) fn plain_name(name: &str) -> bool {
    !name.is_empty()
        && !name.starts_with('.')
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
}

impl AssetStore for FsAssetStore {
    fn import(&self, instance: &InstanceId, src: &Path) -> Result<String, ImportError> {
        let ext = src
            .extension()
            .and_then(|e| e.to_str())
            .map(str::to_ascii_lowercase)
            .filter(|e| ALLOWED_EXT.contains(&e.as_str()))
            .ok_or_else(|| StorageError(format!("loại file không hỗ trợ: {}", src.display())))?;
        let len = fs::metadata(src)
            .map_err(|e| StorageError(e.to_string()))?
            .len();
        if len > self.max_bytes {
            return Err(ImportError::TooLarge {
                max_bytes: self.max_bytes,
            });
        }
        let dir = self.files_dir(instance);
        fs::create_dir_all(&dir).map_err(|e| StorageError(e.to_string()))?;
        let name = format!("{}.{ext}", uuid::Uuid::new_v4().simple());
        fs::copy(src, dir.join(&name)).map_err(|e| StorageError(e.to_string()))?;
        Ok(name)
    }

    fn path_of(&self, instance: &InstanceId, file: &str) -> Option<PathBuf> {
        let p = self.files_dir(instance).join(file);
        (plain_name(file) && p.is_file()).then_some(p)
    }

    fn delete(&self, instance: &InstanceId, file: &str) {
        if plain_name(file) {
            let _ = fs::remove_file(self.files_dir(instance).join(file));
        }
    }

    fn remove_instance(&self, instance: &InstanceId) {
        if let Err(e) = fs::remove_dir_all(self.root.join(instance.to_string())) {
            if e.kind() != std::io::ErrorKind::NotFound {
                tracing::warn!(%instance, error = %e, "không xóa hết dữ liệu của instance");
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infrastructure::test_support::{tree, TempDir};

    fn iid() -> InstanceId {
        InstanceId::from_uuid(uuid::Uuid::from_bytes([7; 16]))
    }

    #[test]
    fn import_rejects_file_over_limit_and_leaves_nothing() {
        let tmp = TempDir::new("assets-big");
        let src = tmp.path().join("big.png");
        fs::write(&src, vec![0u8; 11]).unwrap();
        let store = FsAssetStore::with_limit(tmp.path().join("inst"), 10);
        assert_eq!(
            store.import(&iid(), &src).unwrap_err(),
            ImportError::TooLarge { max_bytes: 10 }
        );
        assert!(!store.files_dir(&iid()).exists());
    }

    #[test]
    fn import_copies_with_fresh_name_and_delete_removes() {
        let tmp = TempDir::new("assets");
        let src = tmp.path().join("Ảnh Mèo.PNG");
        fs::write(&src, "png").unwrap();
        let store = FsAssetStore::new(tmp.path().join("inst"));
        let name = store.import(&iid(), &src).unwrap();
        assert!(name.ends_with(".png") && plain_name(&name), "{name}");
        assert_eq!(
            fs::read(store.files_dir(&iid()).join(&name)).unwrap(),
            b"png"
        );
        store.delete(&iid(), "../../Ảnh Mèo.PNG");
        assert!(src.exists());
        store.delete(&iid(), &name);
        assert!(!store.files_dir(&iid()).join(&name).exists());
    }

    #[test]
    fn rejects_script_files() {
        let tmp = TempDir::new("assets-js");
        let src = tmp.path().join("x.js");
        fs::write(&src, "alert(1)").unwrap();
        let store = FsAssetStore::new(tmp.path().join("inst"));
        assert!(store.import(&iid(), &src).is_err());
    }

    #[test]
    fn remove_instance_deletes_whole_dir() {
        let tmp = TempDir::new("assets-rm");
        let store = FsAssetStore::new(tmp.path().to_path_buf());
        let storage = tmp.path().join(iid().to_string()).join("storage");
        fs::create_dir_all(&storage).unwrap();
        fs::write(storage.join("kv.json"), "{}").unwrap();
        store.remove_instance(&iid());
        assert!(tree(tmp.path()).is_empty());
    }
}
