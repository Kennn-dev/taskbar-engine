//! Plugin trên ổ đĩa.
//!
//! ```text
//! <root>/installed/<id>/...        bản đã cài từ zip
//! <root>/installed/.<id>.old       bản cũ trong lúc cài đè (chỉ tồn tại giây lát)
//! <root>/installed/.trash-*        thư mục chờ xóa (xóa ngoài khóa, qua `purge_trash`)
//! <root>/dev-folders.json          { "schema_version": 1, "folders": { "<id>": "<thư mục>" } }
//! ```
//! Ngoài `<root>` còn thư mục plugin có sẵn của app (`with_builtin`): chỉ đọc, mỗi thư mục
//! con một plugin, kèm `builtin.json` `{ "firstRun": ["<id>"] }`.
//!
//! Dưới khóa của service chỉ **đổi tên** thư mục (nhanh). Xóa đệ quy làm sau, trong
//! `purge_trash`, khi service đã nhả khóa.
//!
//! Cài đè: `<id>` → `.<id>.old`, staging → `<id>`, `.<id>.old` → `.trash-…`.
//! App tắt giữa chừng: lần chạy sau thấy `.<id>.old` mà không có `<id>` thì đổi tên
//! về `<id>` (khôi phục bản cũ); có `<id>` rồi thì `.<id>.old` là rác.

use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Mutex, PoisonError};

use serde::{Deserialize, Serialize};

use crate::application::ports::{
    PackageError, PluginRepository, StagedPackage, StorageError, StoredPackage,
};
use crate::domain::catalog::manifest::RawManifest;
use crate::domain::catalog::plugin::PluginSource;
use crate::domain::shared::ids::{AssetPath, PluginId};
use crate::infrastructure::zip_package_reader::{walk_files, MAX_PACKAGE_FILES};

const DEV_FOLDERS: &str = "dev-folders.json";
const BUILTIN_INDEX: &str = "builtin.json";
const DEV_SCHEMA_VERSION: u32 = 1;
const TRASH_PREFIX: &str = ".trash-";

#[derive(Debug, Default, Serialize, Deserialize)]
struct DevFolders {
    schema_version: u32,
    folders: BTreeMap<String, PathBuf>,
}

/// `builtin.json`: plugin nào được thêm vào cảnh ở lần mở đầu.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct BuiltinIndex {
    first_run: Vec<String>,
}

pub struct FsPluginRepository {
    installed: PathBuf,
    builtin: Option<PathBuf>,
    dev_file: PathBuf,
    /// Chỉ để tuần tự hóa việc ghi `dev-folders.json`.
    dev_lock: Mutex<()>,
}

impl FsPluginRepository {
    /// `root` phải cùng ổ đĩa với thư mục staging của `ZipPackageReader` (cài bằng
    /// `rename`). `lib.rs` đặt cả hai dưới `app_data_dir()/plugins`.
    pub fn new(root: PathBuf) -> io::Result<Self> {
        let installed = root.join("installed");
        fs::create_dir_all(&installed)?;
        recover_interrupted_installs(&installed);
        let repo = Self {
            installed,
            builtin: None,
            dev_file: root.join(DEV_FOLDERS),
            dev_lock: Mutex::new(()),
        };
        repo.purge_trash();
        Ok(repo)
    }

    /// Thư mục plugin đi kèm app. Không có hay đọc không được thì app chạy như không có
    /// plugin nào có sẵn.
    pub fn with_builtin(mut self, dir: PathBuf) -> Self {
        self.builtin = Some(dir);
        self
    }

    /// Plugin có sẵn cần có mặt trên cảnh ở lần mở đầu, theo thứ tự trong `builtin.json`.
    pub fn first_run_plugins(&self) -> Vec<PluginId> {
        let Some(path) = self.builtin.as_ref().map(|d| d.join(BUILTIN_INDEX)) else {
            return Vec::new();
        };
        let index = fs::read(&path)
            .map_err(|e| e.to_string())
            .and_then(|b| serde_json::from_slice(&b).map_err(|e| e.to_string()))
            .unwrap_or_else(|e| {
                tracing::warn!(file = %path.display(), error = %e, "không đọc được danh sách plugin có sẵn");
                BuiltinIndex::default()
            });
        index
            .first_run
            .iter()
            .filter_map(|s| PluginId::parse(s).ok())
            .collect()
    }

    fn scan_builtin(&self) -> Vec<StoredPackage> {
        let Some(rd) = self.builtin.as_ref().and_then(|d| fs::read_dir(d).ok()) else {
            return Vec::new();
        };
        let mut dirs: Vec<PathBuf> = rd
            .flatten()
            .map(|e| e.path())
            .filter(|p| p.is_dir())
            .collect();
        dirs.sort();
        dirs.iter()
            .filter_map(|dir| {
                read_package(dir, PluginSource::Builtin)
                    .map_err(|e| tracing::warn!(dir = %dir.display(), error = %e, "bỏ qua plugin có sẵn bị hỏng"))
                    .ok()
            })
            .collect()
    }

    /// Đọc `dev-folders.json`. File hỏng hoặc thuộc schema lạ thì đổi thành `.bak`,
    /// ghi cảnh báo, và dùng danh sách rỗng.
    fn dev_folders(&self) -> BTreeMap<String, PathBuf> {
        let Ok(bytes) = fs::read(&self.dev_file) else {
            return BTreeMap::new();
        };
        match serde_json::from_slice::<DevFolders>(&bytes) {
            Ok(d) if d.schema_version == DEV_SCHEMA_VERSION => d.folders,
            other => {
                let bak = self.dev_file.with_extension("json.bak");
                tracing::warn!(
                    file = %self.dev_file.display(),
                    parsed = other.is_ok(),
                    "dev-folders.json hỏng hoặc khác schema, lưu thành .bak"
                );
                let _ = fs::rename(&self.dev_file, bak);
                BTreeMap::new()
            }
        }
    }

    fn save_dev_folders(&self, folders: BTreeMap<String, PathBuf>) -> Result<(), StorageError> {
        let data = DevFolders {
            schema_version: DEV_SCHEMA_VERSION,
            folders,
        };
        let bytes = serde_json::to_vec_pretty(&data).map_err(|e| StorageError(e.to_string()))?;
        write_atomic(&self.dev_file, &bytes).map_err(storage)
    }

    fn trash_path(&self, id: &PluginId) -> PathBuf {
        static N: AtomicU32 = AtomicU32::new(0);
        self.installed.join(format!(
            "{TRASH_PREFIX}{}-{}-{}",
            id.as_str(),
            std::process::id(),
            N.fetch_add(1, Ordering::SeqCst)
        ))
    }
}

/// Sau khi app tắt giữa lúc cài: khôi phục `.<id>.old` nếu `<id>` không còn,
/// ngược lại đánh dấu `.<id>.old` là rác.
fn recover_interrupted_installs(installed: &Path) {
    let Ok(rd) = fs::read_dir(installed) else {
        return;
    };
    for e in rd.flatten() {
        let name = e.file_name().to_string_lossy().into_owned();
        let Some(id) = name.strip_prefix('.').and_then(|n| n.strip_suffix(".old")) else {
            continue;
        };
        let target = installed.join(id);
        if target.exists() {
            let _ = fs::rename(e.path(), installed.join(format!("{TRASH_PREFIX}{id}-old")));
        } else if fs::rename(e.path(), &target).is_ok() {
            tracing::warn!(%id, "khôi phục bản cũ sau lần cài bị ngắt");
        }
    }
}

impl PluginRepository for FsPluginRepository {
    fn scan(&self) -> Vec<StoredPackage> {
        let mut out = Vec::new();
        if let Ok(rd) = fs::read_dir(&self.installed) {
            for e in rd.flatten() {
                let name = e.file_name().to_string_lossy().into_owned();
                if name.starts_with('.') || !e.path().is_dir() {
                    continue;
                }
                match read_package(&e.path(), PluginSource::Installed) {
                    Ok(p) if p.raw_manifest.id_str() == Some(name.as_str()) => out.push(p),
                    Ok(_) => tracing::warn!(
                        dir = %e.path().display(),
                        "id trong manifest khác tên thư mục, bỏ qua"
                    ),
                    Err(err) => tracing::warn!(
                        dir = %e.path().display(),
                        error = %err,
                        "bỏ qua plugin đã cài"
                    ),
                }
            }
        }
        for (id, dir) in self.dev_folders() {
            match read_package(&dir, PluginSource::DevFolder) {
                Ok(p) if p.raw_manifest.id_str() == Some(id.as_str()) => out.push(p),
                Ok(_) => tracing::warn!(
                    %id,
                    dir = %dir.display(),
                    "id trong manifest của thư mục dev đã đổi, bỏ qua"
                ),
                Err(err) => tracing::warn!(
                    %id,
                    dir = %dir.display(),
                    error = %err,
                    "bỏ qua thư mục dev"
                ),
            }
        }
        out.extend(self.scan_builtin());
        out
    }

    fn install(&self, staged: &StagedPackage, id: &PluginId) -> Result<PathBuf, StorageError> {
        let target = self.installed.join(id.as_str());
        let old = self.installed.join(format!(".{}.old", id.as_str()));
        if !staged.staging_dir.is_dir() {
            return Err(StorageError(format!(
                "không thấy staging {}",
                staged.staging_dir.display()
            )));
        }
        if old.exists() {
            fs::rename(&old, self.trash_path(id)).map_err(storage)?;
        }
        let had_old = target.exists();
        if had_old {
            fs::rename(&target, &old).map_err(storage)?;
        }
        if let Err(e) = fs::rename(&staged.staging_dir, &target) {
            if had_old {
                let _ = fs::rename(&old, &target);
            }
            return Err(storage(e));
        }
        if had_old {
            // Chỉ đổi tên; xóa thật trong `purge_trash`, ngoài khóa.
            let _ = fs::rename(&old, self.trash_path(id));
        }
        Ok(target)
    }

    fn read_dev_folder(&self, dir: &Path) -> Result<StoredPackage, PackageError> {
        read_package(dir, PluginSource::DevFolder)
    }

    fn register_dev_folder(&self, id: &PluginId, dir: &Path) -> Result<(), StorageError> {
        let _g = self.dev_lock.lock().unwrap_or_else(PoisonError::into_inner);
        let mut map = self.dev_folders();
        map.insert(id.as_str().to_owned(), dir.to_path_buf());
        self.save_dev_folders(map)
    }

    fn remove(&self, id: &PluginId, source: PluginSource) -> Result<(), StorageError> {
        match source {
            PluginSource::Builtin => Err(StorageError("plugin có sẵn chỉ đọc".into())),
            PluginSource::Installed => {
                let target = self.installed.join(id.as_str());
                match fs::rename(&target, self.trash_path(id)) {
                    Ok(()) => Ok(()),
                    Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
                    Err(e) => Err(storage(e)),
                }
            }
            PluginSource::DevFolder => {
                let _g = self.dev_lock.lock().unwrap_or_else(PoisonError::into_inner);
                let mut map = self.dev_folders();
                map.remove(id.as_str());
                self.save_dev_folders(map)
            }
        }
    }

    fn read_small_file(&self, dir: &Path, file: &AssetPath, max_bytes: u64) -> Option<Vec<u8>> {
        let path = dir.join(file.as_str());
        let len = fs::metadata(&path).ok().filter(|m| m.is_file())?.len();
        (len <= max_bytes).then(|| fs::read(&path).ok())?
    }

    fn purge_trash(&self) {
        let Ok(rd) = fs::read_dir(&self.installed) else {
            return;
        };
        for e in rd.flatten() {
            if e.file_name().to_string_lossy().starts_with(TRASH_PREFIX) {
                let _ = fs::remove_dir_all(e.path());
            }
        }
    }
}

fn read_package(dir: &Path, source: PluginSource) -> Result<StoredPackage, PackageError> {
    let manifest_path = dir.join("manifest.json");
    let raw = fs::read(&manifest_path).map_err(|_| PackageError::ManifestNotAtRoot)?;
    let raw_manifest = RawManifest::from_json(&raw)?;
    let names = walk_files(dir).map_err(|e| PackageError::Io(e.to_string()))?;
    if names.len() > MAX_PACKAGE_FILES {
        return Err(PackageError::TooManyFiles {
            limit_files: MAX_PACKAGE_FILES,
        });
    }
    let files: HashSet<AssetPath> = names
        .iter()
        .filter_map(|n| AssetPath::parse(n).ok())
        .collect();
    Ok(StoredPackage {
        dir: dir.to_path_buf(),
        raw_manifest,
        files,
        source,
    })
}

fn write_atomic(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, bytes)?;
    fs::rename(&tmp, path)
}

fn storage(e: io::Error) -> StorageError {
    StorageError(e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infrastructure::test_support::{tree, TempDir};

    const MANIFEST: &str = r#"{ "id": "nhat.snow", "name": "Tuyết", "version": "1.0.0",
        "apiVersion": 1, "entry": "index.html", "layout": { "default": "full" } }"#;

    fn id() -> PluginId {
        PluginId::parse("nhat.snow").unwrap()
    }

    /// Dựng một thư mục staging giống như `ZipPackageReader` để lại.
    fn staged(root: &Path, name: &str, files: &[(&str, &str)]) -> StagedPackage {
        let dir = root.join("staging").join(name);
        for (f, body) in files {
            let p = dir.join(f);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, body).unwrap();
        }
        StagedPackage {
            staging_dir: dir,
            raw_manifest: RawManifest::from_json(MANIFEST.as_bytes()).unwrap(),
            files: HashSet::new(),
            instance_preset: None,
        }
    }

    #[test]
    fn install_replaces_atomically() {
        let tmp = TempDir::new("repo");
        let repo = FsPluginRepository::new(tmp.path().join("plugins")).unwrap();

        let v1 = staged(
            tmp.path(),
            "a",
            &[("manifest.json", MANIFEST), ("old.txt", "1")],
        );
        let dir = repo.install(&v1, &id()).unwrap();
        assert_eq!(dir, tmp.path().join("plugins/installed/nhat.snow"));
        assert!(dir.join("old.txt").exists());
        assert!(!v1.staging_dir.exists());

        let v2 = staged(
            tmp.path(),
            "b",
            &[("manifest.json", MANIFEST), ("new.txt", "2")],
        );
        let dir2 = repo.install(&v2, &id()).unwrap();
        assert_eq!(dir, dir2);
        repo.purge_trash();
        // Chỉ còn bản mới, không còn thư mục tạm nào.
        assert_eq!(
            tree(&tmp.path().join("plugins/installed")),
            vec!["nhat.snow", "nhat.snow/manifest.json", "nhat.snow/new.txt"]
        );

        let scanned = repo.scan();
        assert_eq!(scanned.len(), 1);
        assert_eq!(scanned[0].source, PluginSource::Installed);
        let mut files: Vec<&str> = scanned[0].files.iter().map(|p| p.as_str()).collect();
        files.sort();
        assert_eq!(files, vec!["manifest.json", "new.txt"]);
    }

    #[test]
    fn install_keeps_old_version_when_staging_missing() {
        let tmp = TempDir::new("repo-fail");
        let repo = FsPluginRepository::new(tmp.path().join("plugins")).unwrap();
        let v1 = staged(
            tmp.path(),
            "a",
            &[("manifest.json", MANIFEST), ("old.txt", "1")],
        );
        repo.install(&v1, &id()).unwrap();

        let mut gone = staged(tmp.path(), "b", &[("manifest.json", MANIFEST)]);
        std::fs::remove_dir_all(&gone.staging_dir).unwrap();
        gone.staging_dir = tmp.path().join("staging/missing");
        assert!(repo.install(&gone, &id()).is_err());
        assert!(tmp
            .path()
            .join("plugins/installed/nhat.snow/old.txt")
            .exists());
        assert_eq!(
            tree(&tmp.path().join("plugins/installed")),
            vec!["nhat.snow", "nhat.snow/manifest.json", "nhat.snow/old.txt"]
        );
    }

    #[test]
    fn dev_folder_not_copied() {
        let tmp = TempDir::new("repo-dev");
        let dev = tmp.path().join("my-plugin");
        std::fs::create_dir_all(&dev).unwrap();
        std::fs::write(dev.join("manifest.json"), MANIFEST).unwrap();
        std::fs::write(dev.join("index.html"), "x").unwrap();

        let repo = FsPluginRepository::new(tmp.path().join("plugins")).unwrap();
        let stored = repo.read_dev_folder(&dev).unwrap();
        assert_eq!(stored.dir, dev);
        assert_eq!(stored.source, PluginSource::DevFolder);
        assert_eq!(stored.files.len(), 2);
        repo.register_dev_folder(&id(), &dev).unwrap();
        assert!(tree(&tmp.path().join("plugins/installed")).is_empty());

        // Lần chạy sau vẫn thấy thư mục dev.
        let repo = FsPluginRepository::new(tmp.path().join("plugins")).unwrap();
        let scanned = repo.scan();
        assert_eq!(scanned.len(), 1);
        assert_eq!(scanned[0].dir, dev);
        assert_eq!(scanned[0].source, PluginSource::DevFolder);

        // Gỡ chỉ bỏ đăng ký, không xóa file của người viết plugin.
        repo.remove(&id(), PluginSource::DevFolder).unwrap();
        assert!(repo.scan().is_empty());
        assert!(dev.join("manifest.json").exists());
    }

    #[test]
    fn dev_folder_without_manifest_is_rejected() {
        let tmp = TempDir::new("repo-dev-empty");
        let repo = FsPluginRepository::new(tmp.path().join("plugins")).unwrap();
        assert_eq!(
            repo.read_dev_folder(tmp.path()).unwrap_err(),
            PackageError::ManifestNotAtRoot
        );
    }

    #[test]
    fn remove_installed_deletes_folder() {
        let tmp = TempDir::new("repo-rm");
        let repo = FsPluginRepository::new(tmp.path().join("plugins")).unwrap();
        let v1 = staged(tmp.path(), "a", &[("manifest.json", MANIFEST)]);
        repo.install(&v1, &id()).unwrap();
        repo.remove(&id(), PluginSource::Installed).unwrap();
        repo.purge_trash();
        assert!(repo.scan().is_empty());
        assert!(tree(&tmp.path().join("plugins/installed")).is_empty());
    }

    #[test]
    fn startup_cleans_leftovers() {
        let tmp = TempDir::new("repo-clean");
        let installed = tmp.path().join("plugins/installed");
        std::fs::create_dir_all(installed.join("nhat.snow")).unwrap();
        std::fs::create_dir_all(installed.join(".nhat.snow.old")).unwrap();
        std::fs::create_dir_all(installed.join(".trash-x-1-2/a")).unwrap();
        FsPluginRepository::new(tmp.path().join("plugins")).unwrap();
        assert_eq!(tree(&installed), vec!["nhat.snow"]);
    }

    #[test]
    fn startup_restores_old_when_target_missing() {
        let tmp = TempDir::new("repo-restore");
        let installed = tmp.path().join("plugins/installed");
        std::fs::create_dir_all(installed.join(".nhat.snow.old")).unwrap();
        std::fs::write(installed.join(".nhat.snow.old/manifest.json"), MANIFEST).unwrap();
        let repo = FsPluginRepository::new(tmp.path().join("plugins")).unwrap();
        assert_eq!(
            tree(&installed),
            vec!["nhat.snow", "nhat.snow/manifest.json"]
        );
        assert_eq!(repo.scan().len(), 1);
    }

    #[test]
    fn remove_only_renames_until_purge() {
        let tmp = TempDir::new("repo-trash");
        let repo = FsPluginRepository::new(tmp.path().join("plugins")).unwrap();
        let v1 = staged(tmp.path(), "a", &[("manifest.json", MANIFEST)]);
        repo.install(&v1, &id()).unwrap();
        repo.remove(&id(), PluginSource::Installed).unwrap();
        let left = tree(&tmp.path().join("plugins/installed"));
        assert!(left.iter().any(|n| n.starts_with(".trash-")), "{left:?}");
        assert!(repo.scan().is_empty());
        repo.purge_trash();
        assert!(tree(&tmp.path().join("plugins/installed")).is_empty());
    }

    #[test]
    fn scan_skips_id_mismatch() {
        let tmp = TempDir::new("repo-mismatch");
        let dir = tmp.path().join("plugins/installed/nhat.other");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("manifest.json"), MANIFEST).unwrap();
        let repo = FsPluginRepository::new(tmp.path().join("plugins")).unwrap();
        assert!(repo.scan().is_empty());
    }

    #[test]
    fn corrupt_dev_folders_backed_up() {
        let tmp = TempDir::new("repo-devbad");
        std::fs::create_dir_all(tmp.path().join("plugins")).unwrap();
        std::fs::write(tmp.path().join("plugins/dev-folders.json"), "{ nope").unwrap();
        let repo = FsPluginRepository::new(tmp.path().join("plugins")).unwrap();
        assert!(repo.scan().is_empty());
        assert!(tmp.path().join("plugins/dev-folders.json.bak").exists());
        repo.register_dev_folder(&id(), tmp.path()).unwrap();
        let bytes = std::fs::read(tmp.path().join("plugins/dev-folders.json")).unwrap();
        let v: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(v["schema_version"], 1);
    }
}
