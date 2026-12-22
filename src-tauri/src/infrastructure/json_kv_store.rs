//! Storage của plugin trên ổ đĩa: `<root>/<instanceId>/storage/kv.json`.
//!
//! Nằm trong thư mục của instance, nên `AssetStore::remove_instance` xóa luôn.
//! File có dạng `{ "schema_version": 1, "data": { key: value } }`. File hỏng hoặc của
//! bản app mới hơn được đổi thành `.bak` (không ghi đè `.bak` cũ) và coi như rỗng.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use serde_json::{json, Map, Value};

use crate::application::ports::{KvStore, StorageError};
use crate::domain::shared::ids::InstanceId;

pub const KV_SCHEMA_VERSION: u64 = 1;

pub struct JsonKvStore {
    root: PathBuf,
}

impl JsonKvStore {
    /// `root` là thư mục `instances/` (cùng gốc với `FsAssetStore`).
    pub fn new(root: PathBuf) -> Self {
        Self { root }
    }

    pub fn file(&self, instance: &InstanceId) -> PathBuf {
        self.root
            .join(instance.to_string())
            .join("storage")
            .join("kv.json")
    }
}

fn parse(bytes: &[u8]) -> Result<Map<String, Value>, String> {
    let raw: Value = serde_json::from_slice(bytes).map_err(|e| e.to_string())?;
    let version = raw
        .get("schema_version")
        .and_then(Value::as_u64)
        .ok_or("thiếu schema_version")?;
    if version != KV_SCHEMA_VERSION {
        return Err(format!("schema_version {version} không hỗ trợ"));
    }
    match raw.get("data") {
        Some(Value::Object(m)) => Ok(m.clone()),
        _ => Err("thiếu data".into()),
    }
}

/// Đổi file sang tên dự phòng chưa có (`.bak`, `.bak.1`, …).
fn back_up(path: &Path, why: &str) {
    let base = path.with_extension("json.bak");
    let mut target = base.clone();
    let mut n = 1;
    while target.exists() {
        target = PathBuf::from(format!("{}.{n}", base.display()));
        n += 1;
    }
    match fs::rename(path, &target) {
        Ok(()) => tracing::warn!(file = %target.display(), %why, "storage plugin hỏng, đã giữ lại"),
        Err(e) => tracing::error!(error = %e, %why, "không giữ lại được storage plugin hỏng"),
    }
}

fn storage(e: io::Error) -> StorageError {
    StorageError(e.to_string())
}

impl KvStore for JsonKvStore {
    fn load(&self, instance: &InstanceId) -> Result<Map<String, Value>, StorageError> {
        let path = self.file(instance);
        let bytes = match fs::read(&path) {
            Ok(b) => b,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Map::new()),
            // Không đọc được (bị khóa, thiếu quyền): báo lỗi, không xóa dữ liệu của plugin.
            Err(e) => return Err(storage(e)),
        };
        match parse(&bytes) {
            Ok(m) => Ok(m),
            Err(why) => {
                back_up(&path, &why);
                Ok(Map::new())
            }
        }
    }

    fn save(&self, instance: &InstanceId, data: &Map<String, Value>) -> Result<(), StorageError> {
        let path = self.file(instance);
        let doc = json!({ "schema_version": KV_SCHEMA_VERSION, "data": data });
        let bytes = serde_json::to_vec(&doc).map_err(|e| StorageError(e.to_string()))?;
        if let Some(dir) = path.parent() {
            fs::create_dir_all(dir).map_err(storage)?;
        }
        let tmp = path.with_extension("json.tmp");
        fs::write(&tmp, bytes).map_err(storage)?;
        fs::rename(&tmp, &path).map_err(storage)
    }

    fn discard(&self, instance: &InstanceId) {
        let dir = self.root.join(instance.to_string());
        if let Err(e) = fs::remove_dir_all(dir.join("storage")) {
            if e.kind() != io::ErrorKind::NotFound {
                tracing::warn!(%instance, error = %e, "không xóa được storage của instance đã gỡ");
            }
        }
        // Chỉ xóa được khi rỗng: không đụng file khác của instance.
        let _ = fs::remove_dir(dir);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::application::ports::AssetStore;
    use crate::infrastructure::fs_asset_store::FsAssetStore;
    use crate::infrastructure::test_support::{tree, TempDir};

    fn iid(n: u8) -> InstanceId {
        InstanceId::parse(&format!("00000000-0000-4000-8000-0000000000{n:02}")).unwrap()
    }

    #[test]
    fn kv_discard_removes_storage_but_not_other_files() {
        let tmp = TempDir::new("kv-discard");
        let kv = JsonKvStore::new(tmp.path().to_path_buf());
        kv.discard(&iid(1)); // chưa có gì: bỏ qua
        kv.save(&iid(1), &Map::new()).unwrap();
        kv.discard(&iid(1));
        assert!(!tmp.path().join(iid(1).to_string()).exists());
        kv.save(&iid(2), &Map::new()).unwrap();
        let other = tmp.path().join(iid(2).to_string()).join("x.png");
        fs::write(&other, b"x").unwrap();
        kv.discard(&iid(2));
        assert!(other.exists() && !kv.file(&iid(2)).exists());
    }

    fn map(v: Value) -> Map<String, Value> {
        v.as_object().unwrap().clone()
    }

    #[test]
    fn kv_missing_file_is_empty() {
        let tmp = TempDir::new("kv-empty");
        let kv = JsonKvStore::new(tmp.path().to_path_buf());
        assert!(kv.load(&iid(1)).unwrap().is_empty());
        assert!(tree(tmp.path()).is_empty());
    }

    #[test]
    fn kv_roundtrip_on_disk_with_schema_version() {
        let tmp = TempDir::new("kv-rt");
        let kv = JsonKvStore::new(tmp.path().to_path_buf());
        let data = map(json!({ "n": 1, "s": "tiếng Việt", "o": { "a": [true, null] } }));
        kv.save(&iid(1), &data).unwrap();
        assert_eq!(kv.load(&iid(1)).unwrap(), data);
        let id = iid(1).to_string();
        assert_eq!(
            tree(tmp.path()),
            vec![
                id.clone(),
                format!("{id}/storage"),
                format!("{id}/storage/kv.json")
            ]
        );
        let raw: Value = serde_json::from_slice(&fs::read(kv.file(&iid(1))).unwrap()).unwrap();
        assert_eq!(raw["schema_version"], json!(1));
    }

    #[test]
    fn kv_instances_use_separate_files() {
        let tmp = TempDir::new("kv-iso");
        let kv = JsonKvStore::new(tmp.path().to_path_buf());
        kv.save(&iid(1), &map(json!({ "k": 1 }))).unwrap();
        kv.save(&iid(2), &map(json!({ "k": 2 }))).unwrap();
        assert_eq!(kv.load(&iid(1)).unwrap()["k"], json!(1));
        assert_eq!(kv.load(&iid(2)).unwrap()["k"], json!(2));
    }

    #[test]
    fn kv_corrupt_or_future_file_backed_up_as_empty() {
        let tmp = TempDir::new("kv-bad");
        let kv = JsonKvStore::new(tmp.path().to_path_buf());
        let f = kv.file(&iid(1));
        fs::create_dir_all(f.parent().unwrap()).unwrap();
        fs::write(&f, "{ hỏng").unwrap();
        assert!(kv.load(&iid(1)).unwrap().is_empty());
        fs::write(&f, r#"{"schema_version":99,"data":{}}"#).unwrap();
        assert!(kv.load(&iid(1)).unwrap().is_empty());
        let dir = f.parent().unwrap();
        assert_eq!(tree(dir), vec!["kv.json.bak", "kv.json.bak.1"]);
        assert_eq!(
            fs::read_to_string(dir.join("kv.json.bak")).unwrap(),
            "{ hỏng"
        );
    }

    #[test]
    fn kv_save_leaves_no_tmp_file() {
        let tmp = TempDir::new("kv-tmp");
        let kv = JsonKvStore::new(tmp.path().to_path_buf());
        kv.save(&iid(1), &map(json!({ "a": 1 }))).unwrap();
        kv.save(&iid(1), &map(json!({ "a": 2 }))).unwrap();
        assert_eq!(tree(kv.file(&iid(1)).parent().unwrap()), vec!["kv.json"]);
    }

    #[test]
    fn kv_removed_with_instance_dir() {
        let tmp = TempDir::new("kv-rm");
        let kv = JsonKvStore::new(tmp.path().to_path_buf());
        let assets = FsAssetStore::new(tmp.path().to_path_buf());
        kv.save(&iid(1), &map(json!({ "a": 1 }))).unwrap();
        assets.remove_instance(&iid(1));
        assert!(tree(tmp.path()).is_empty());
    }
}
