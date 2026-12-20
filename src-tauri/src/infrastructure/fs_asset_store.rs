//! Dữ liệu riêng của từng instance trên ổ đĩa.
//!
//! ```text
//! <root>/<instanceId>/files/<tên>    ảnh/font/media người dùng chọn (phục vụ qua `/u/`)
//! <root>/<instanceId>/storage/...    storage của plugin (Task 10)
//! ```

use std::fs;
use std::path::{Path, PathBuf};

use crate::application::ports::{AssetStore, StorageError};
use crate::domain::shared::ids::InstanceId;

/// Đuôi file người dùng được chọn (khớp `is_passive_media` của protocol).
const ALLOWED_EXT: [&str; 14] = [
    "png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "ico", "woff", "woff2", "ttf", "otf",
    "mp3", "mp4",
];

pub struct FsAssetStore {
    root: PathBuf,
}

impl FsAssetStore {
    pub fn new(root: PathBuf) -> Self {
        Self { root }
    }

    /// Thư mục file người dùng của instance (`ProtocolLookup::user_files_dir`).
    pub fn files_dir(&self, instance: &InstanceId) -> PathBuf {
        self.root.join(instance.to_string()).join("files")
    }
}

/// Tên file đơn (không có thư mục, không bắt đầu bằng `.`).
fn plain_name(name: &str) -> bool {
    !name.is_empty()
        && !name.starts_with('.')
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
}

impl AssetStore for FsAssetStore {
    fn import(&self, instance: &InstanceId, src: &Path) -> Result<String, StorageError> {
        let ext = src
            .extension()
            .and_then(|e| e.to_str())
            .map(str::to_ascii_lowercase)
            .filter(|e| ALLOWED_EXT.contains(&e.as_str()))
            .ok_or_else(|| StorageError(format!("loại file không hỗ trợ: {}", src.display())))?;
        let dir = self.files_dir(instance);
        fs::create_dir_all(&dir).map_err(|e| StorageError(e.to_string()))?;
        let name = format!("{}.{ext}", uuid::Uuid::new_v4().simple());
        fs::copy(src, dir.join(&name)).map_err(|e| StorageError(e.to_string()))?;
        Ok(name)
    }

    fn delete(&self, instance: &InstanceId, file: &str) {
        if plain_name(file) {
            let _ = fs::remove_file(self.files_dir(instance).join(file));
        }
    }

    fn remove_instance(&self, instance: &InstanceId) {
        let _ = fs::remove_dir_all(self.root.join(instance.to_string()));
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
