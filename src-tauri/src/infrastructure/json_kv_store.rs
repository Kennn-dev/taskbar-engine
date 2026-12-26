//! Storage của plugin trên ổ đĩa:
//! - của instance: `<instances>/<instanceId>/storage/kv.json`, nằm trong thư mục của
//!   instance nên `AssetStore::remove_instance` xóa luôn;
//! - của plugin: `<plugin-data>/p_<pluginId>.json`, app không tự xóa.
//!
//! File có dạng `{ "schema_version": 1, "data": { key: value } }`. File hỏng hoặc của
//! bản app mới hơn được đổi thành `.bak` (không ghi đè `.bak` cũ) và coi như rỗng.

use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};

use serde_json::{json, Map, Value};

use crate::application::ports::{KvOwner, KvStore, StorageError};
use crate::domain::shared::ids::InstanceId;

pub const KV_SCHEMA_VERSION: u64 = 1;

pub struct JsonKvStore {
    instances: PathBuf,
    plugin_data: PathBuf,
}

impl JsonKvStore {
    /// `instances` cùng gốc với `FsAssetStore`; `plugin_data` chứa bộ dùng chung của plugin.
    pub fn new(instances: PathBuf, plugin_data: PathBuf) -> Self {
        Self {
            instances,
            plugin_data,
        }
    }

    pub fn file(&self, owner: &KvOwner) -> PathBuf {
        match owner {
            KvOwner::Instance(id) => self
                .instances
                .join(id.to_string())
                .join("storage")
                .join("kv.json"),
            // Tiền tố và đuôi giữ cho id như `con` hay `ab.` vẫn là tên file riêng, hợp lệ
            // trên Windows.
            KvOwner::Plugin(id) => self.plugin_data.join(format!("p_{id}.json")),
        }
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
fn back_up(path: &Path, why: &str) -> io::Result<()> {
    let base = path.with_extension("json.bak");
    let mut target = base.clone();
    let mut n = 1;
    while target.exists() {
        target = PathBuf::from(format!("{}.{n}", base.display()));
        n += 1;
    }
    fs::rename(path, &target).inspect_err(
        |e| tracing::error!(error = %e, %why, "không giữ lại được storage plugin hỏng"),
    )?;
    tracing::warn!(file = %target.display(), %why, "storage plugin hỏng, đã giữ lại");
    Ok(())
}

fn storage(e: io::Error) -> StorageError {
    StorageError(e.to_string())
}

impl KvStore for JsonKvStore {
    fn load(&self, owner: &KvOwner) -> Result<Map<String, Value>, StorageError> {
        let path = self.file(owner);
        let bytes = match fs::read(&path) {
            Ok(b) => b,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Map::new()),
            // Không đọc được (bị khóa, thiếu quyền): báo lỗi, không xóa dữ liệu của plugin.
            Err(e) => return Err(storage(e)),
        };
        match parse(&bytes) {
            Ok(m) => Ok(m),
            Err(why) => {
                // Chưa cất được (Windows đang khóa file) mà coi là rỗng thì lần ghi sau đè mất.
                back_up(&path, &why).map_err(storage)?;
                Ok(Map::new())
            }
        }
    }

    fn save(&self, owner: &KvOwner, data: &Map<String, Value>) -> Result<(), StorageError> {
        let path = self.file(owner);
        let doc = json!({ "schema_version": KV_SCHEMA_VERSION, "data": data });
        let bytes = serde_json::to_vec(&doc).map_err(|e| StorageError(e.to_string()))?;
        // JSON lồng quá sâu ghi được nhưng không đọc lại được: từ chối, giữ file cũ.
        parse(&bytes).map_err(|e| StorageError(format!("giá trị không đọc lại được: {e}")))?;
        if let Some(dir) = path.parent() {
            fs::create_dir_all(dir).map_err(storage)?;
        }
        let tmp = path.with_extension("json.tmp");
        // Xuống đĩa hẳn rồi mới đổi tên: mất điện đúng lúc này không để lại file rỗng.
        let mut file = fs::File::create(&tmp).map_err(storage)?;
        file.write_all(&bytes).map_err(storage)?;
        file.sync_all().map_err(storage)?;
        drop(file);
        fs::rename(&tmp, &path).map_err(storage)
    }

    fn discard(&self, instance: &InstanceId) {
        let dir = self.instances.join(instance.to_string());
        if let Err(e) = fs::remove_dir_all(dir.join("storage")) {
            if e.kind() != io::ErrorKind::NotFound {
                tracing::warn!(%instance, error = %e, "không xóa được storage của instance đã gỡ");
            }
        }
        // Chỉ xóa được khi rỗng: không đụng file khác của instance.
        let _ = fs::remove_dir(dir);
    }

    fn erase(&self, owner: &KvOwner) -> Result<(), StorageError> {
        let path = self.file(owner);
        let (Some(dir), Some(name)) = (path.parent(), path.file_name()) else {
            return Ok(());
        };
        let name = name.to_string_lossy().into_owned();
        let entries = match fs::read_dir(dir) {
            Ok(rd) => rd,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(()),
            Err(e) => return Err(storage(e)),
        };
        for e in entries {
            let e = e.map_err(storage)?;
            let f = e.file_name().to_string_lossy().into_owned();
            // `kv.json`, `kv.json.tmp`, `kv.json.bak`, `kv.json.bak.1`…
            if f == name || f.strip_prefix(&name).is_some_and(|r| r.starts_with('.')) {
                fs::remove_file(e.path()).map_err(storage)?;
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::application::ports::AssetStore;
    use crate::domain::shared::ids::PluginId;
    use crate::infrastructure::fs_asset_store::FsAssetStore;
    use crate::infrastructure::test_support::{tree, TempDir};

    fn iid(n: u8) -> InstanceId {
        InstanceId::parse(&format!("00000000-0000-4000-8000-0000000000{n:02}")).unwrap()
    }

    fn own(n: u8) -> KvOwner {
        KvOwner::Instance(iid(n))
    }

    fn plugin(s: &str) -> KvOwner {
        KvOwner::Plugin(PluginId::parse(s).unwrap())
    }

    fn store(tmp: &TempDir) -> JsonKvStore {
        JsonKvStore::new(tmp.path().to_path_buf(), tmp.path().join("plugin-data"))
    }

    #[test]
    fn kv_discard_removes_storage_but_not_other_files() {
        let tmp = TempDir::new("kv-discard");
        let kv = store(&tmp);
        kv.discard(&iid(1)); // chưa có gì: bỏ qua
        kv.save(&own(1), &Map::new()).unwrap();
        kv.discard(&iid(1));
        assert!(!tmp.path().join(iid(1).to_string()).exists());
        kv.save(&own(2), &Map::new()).unwrap();
        let other = tmp.path().join(iid(2).to_string()).join("x.png");
        fs::write(&other, b"x").unwrap();
        kv.discard(&iid(2));
        assert!(other.exists() && !kv.file(&own(2)).exists());
    }

    fn map(v: Value) -> Map<String, Value> {
        v.as_object().unwrap().clone()
    }

    #[test]
    fn kv_missing_file_is_empty() {
        let tmp = TempDir::new("kv-empty");
        let kv = store(&tmp);
        assert!(kv.load(&own(1)).unwrap().is_empty());
        assert!(tree(tmp.path()).is_empty());
    }

    #[test]
    fn kv_roundtrip_on_disk_with_schema_version() {
        let tmp = TempDir::new("kv-rt");
        let kv = store(&tmp);
        let data = map(json!({ "n": 1, "s": "tiếng Việt", "o": { "a": [true, null] } }));
        kv.save(&own(1), &data).unwrap();
        assert_eq!(kv.load(&own(1)).unwrap(), data);
        let id = iid(1).to_string();
        assert_eq!(
            tree(tmp.path()),
            vec![
                id.clone(),
                format!("{id}/storage"),
                format!("{id}/storage/kv.json")
            ]
        );
        let raw: Value = serde_json::from_slice(&fs::read(kv.file(&own(1))).unwrap()).unwrap();
        assert_eq!(raw["schema_version"], json!(1));
    }

    #[test]
    fn kv_instances_use_separate_files() {
        let tmp = TempDir::new("kv-iso");
        let kv = store(&tmp);
        kv.save(&own(1), &map(json!({ "k": 1 }))).unwrap();
        kv.save(&own(2), &map(json!({ "k": 2 }))).unwrap();
        assert_eq!(kv.load(&own(1)).unwrap()["k"], json!(1));
        assert_eq!(kv.load(&own(2)).unwrap()["k"], json!(2));
    }

    #[test]
    fn kv_corrupt_or_future_file_backed_up_as_empty() {
        let tmp = TempDir::new("kv-bad");
        let kv = store(&tmp);
        let f = kv.file(&own(1));
        fs::create_dir_all(f.parent().unwrap()).unwrap();
        fs::write(&f, "{ hỏng").unwrap();
        assert!(kv.load(&own(1)).unwrap().is_empty());
        fs::write(&f, r#"{"schema_version":99,"data":{}}"#).unwrap();
        assert!(kv.load(&own(1)).unwrap().is_empty());
        let dir = f.parent().unwrap();
        assert_eq!(tree(dir), vec!["kv.json.bak", "kv.json.bak.1"]);
        assert_eq!(
            fs::read_to_string(dir.join("kv.json.bak")).unwrap(),
            "{ hỏng"
        );
    }

    /// File đang bị khóa: đọc được nhưng không đổi tên được.
    #[cfg(windows)]
    #[test]
    fn kv_corrupt_file_that_cannot_be_moved_is_an_error() {
        use std::os::windows::fs::OpenOptionsExt;
        let tmp = TempDir::new("kv-locked");
        let kv = store(&tmp);
        let f = kv.file(&own(1));
        fs::create_dir_all(f.parent().unwrap()).unwrap();
        fs::write(&f, "{ hỏng").unwrap();
        // Chỉ cho người khác đọc (FILE_SHARE_READ): đổi tên bị từ chối.
        let _held = fs::OpenOptions::new()
            .read(true)
            .share_mode(1)
            .open(&f)
            .unwrap();
        assert!(kv.load(&own(1)).is_err());
        assert_eq!(fs::read_to_string(&f).unwrap(), "{ hỏng");
    }

    #[test]
    fn kv_save_leaves_no_tmp_file() {
        let tmp = TempDir::new("kv-tmp");
        let kv = store(&tmp);
        kv.save(&own(1), &map(json!({ "a": 1 }))).unwrap();
        kv.save(&own(1), &map(json!({ "a": 2 }))).unwrap();
        assert_eq!(tree(kv.file(&own(1)).parent().unwrap()), vec!["kv.json"]);
    }

    #[test]
    fn kv_removed_with_instance_dir() {
        let tmp = TempDir::new("kv-rm");
        let kv = store(&tmp);
        let assets = FsAssetStore::new(tmp.path().to_path_buf());
        kv.save(&own(1), &map(json!({ "a": 1 }))).unwrap();
        assets.remove_instance(&iid(1));
        assert!(tree(tmp.path()).is_empty());
    }

    #[test]
    fn kv_plugin_data_lives_outside_instances_and_survives_them() {
        let tmp = TempDir::new("kv-plugin");
        let kv = store(&tmp);
        kv.save(&plugin("nhat.pet"), &map(json!({ "a": 1 })))
            .unwrap();
        kv.save(&own(1), &map(json!({ "a": 2 }))).unwrap();
        FsAssetStore::new(tmp.path().to_path_buf()).remove_instance(&iid(1));
        kv.discard(&iid(1));
        assert_eq!(kv.load(&plugin("nhat.pet")).unwrap()["a"], json!(1));
        assert_eq!(
            tree(tmp.path()),
            vec!["plugin-data", "plugin-data/p_nhat.pet.json"]
        );
    }

    /// Windows bỏ dấu chấm cuối tên và giữ riêng `con`, `nul`…: tên file phải tránh cả hai.
    #[test]
    fn kv_plugin_file_names_are_distinct_and_safe_on_windows() {
        let tmp = TempDir::new("kv-names");
        let kv = store(&tmp);
        let name = |id: &str| {
            let f = kv.file(&plugin(id));
            f.file_name().unwrap().to_str().unwrap().to_owned()
        };
        assert_eq!(name("con"), "p_con.json");
        assert_eq!(name("ab."), "p_ab..json");
        assert_ne!(name("ab"), name("ab."));
        // File dự phòng của plugin này không trùng file thật của plugin khác.
        assert_ne!(name("ab.json.bak"), "p_ab.json.bak");
    }

    #[test]
    fn kv_unreadable_value_rejected_and_old_file_kept() {
        let tmp = TempDir::new("kv-deep");
        let kv = store(&tmp);
        kv.save(&plugin("nhat.pet"), &map(json!({ "a": 1 })))
            .unwrap();
        let deep = (0..200).fold(json!(0), |v, _| json!([v]));
        assert!(kv
            .save(&plugin("nhat.pet"), &map(json!({ "a": deep })))
            .is_err());
        assert_eq!(kv.load(&plugin("nhat.pet")).unwrap()["a"], json!(1));
    }

    #[test]
    fn erase_removes_backups_too_and_nothing_else() {
        let tmp = TempDir::new("kv-erase");
        let (inst, plugins) = (tmp.path().join("instances"), tmp.path().join("plugin-data"));
        let kv = JsonKvStore::new(inst, plugins.clone());
        let owner = |s: &str| KvOwner::Plugin(PluginId::parse(s).unwrap());
        let data: Map<String, Value> = [("a".to_owned(), json!(1))].into_iter().collect();
        for id in ["nhat.pet", "nhat.pet2"] {
            kv.save(&owner(id), &data).unwrap();
        }
        fs::write(plugins.join("p_nhat.pet.json.bak.1"), "x").unwrap();
        kv.erase(&owner("nhat.pet")).unwrap();
        kv.erase(&owner("nhat.none")).unwrap();
        assert_eq!(
            crate::infrastructure::test_support::tree(&plugins),
            ["p_nhat.pet2.json"]
        );
    }
}
