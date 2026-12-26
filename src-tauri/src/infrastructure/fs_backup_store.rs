//! Sao lưu toàn bộ dữ liệu của app ra một file zip, và đọc lại file đó.
//!
//! ```text
//! backup.json                               { schema_version, kind, created_ms, app_version }
//! app-data.json                             mọi cảnh và cài đặt chung
//! plugins/installed/<id>/...                plugin tự cài (không gồm plugin có sẵn, thư mục dev)
//! instances/<id>/files/<tên>                ảnh người dùng chọn
//! instances/<id>/storage/kv.json            storage riêng của instance
//! plugin-data/p_<id>.json                   storage dùng chung của plugin
//! ```
//! File có thể do người khác gửi: giải nén qua `ZipPackageReader` (đường dẫn, dung lượng),
//! và chỉ nhận đúng những đường dẫn trên.

use std::collections::{BTreeSet, HashSet};
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::application::ports::{
    BackupError, BackupStore, ExtraContent, PackageError, StagedBackup,
};
use crate::domain::scene::scene_book::{SceneBook, SCHEMA_VERSION};
use crate::domain::shared::ids::{AssetPath, InstanceId, PluginId};
use crate::infrastructure::fs_asset_store::plain_name;
use crate::infrastructure::json_scene_repository::{JsonSceneRepository, FILE_NAME};
use crate::infrastructure::migrations;
use crate::infrastructure::restore_swap::SwapDirs;
use crate::infrastructure::zip_package_reader::{walk_files, ZipPackageReader, ZipPackageWriter};

pub const MAX_BACKUP_BYTES: u64 = 1024 * 1024 * 1024;
pub const MAX_BACKUP_FILES: usize = 100_000;

/// Trần của từng file JSON, kiểm trước khi đọc: JSON nén nhỏ có thể nở ra cả GB trong RAM.
const MAX_INFO_BYTES: u64 = 64 * 1024;
const MAX_BOOK_BYTES: u64 = 8 * 1024 * 1024;
/// Plugin lưu tối đa 1 MB (`STORAGE_QUOTA_BYTES`), cộng phần bọc ngoài.
const MAX_KV_BYTES: u64 = 2 * 1024 * 1024;

const INFO: &str = "backup.json";
const KIND: &str = "taskbar-engine-backup";
const BACKUP_SCHEMA_VERSION: u64 = 1;
/// Nhớ lần sao lưu gần nhất. Không nằm trong file sao lưu.
const LAST_BACKUP: &str = "last-backup.json";

#[derive(Debug, Serialize, Deserialize)]
struct Info {
    schema_version: u64,
    kind: String,
    created_ms: u64,
    app_version: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct LastBackup {
    created_ms: u64,
}

pub struct FsBackupStore {
    data: PathBuf,
    swap: SwapDirs,
    reader: ZipPackageReader,
    writer: ZipPackageWriter,
}

impl FsBackupStore {
    pub fn new(data: &Path) -> Self {
        Self::with_limits(data, MAX_BACKUP_BYTES, MAX_BACKUP_FILES)
    }

    pub fn with_limits(data: &Path, max_bytes: u64, max_files: usize) -> Self {
        let swap = SwapDirs::new(data);
        Self {
            data: data.to_path_buf(),
            reader: ZipPackageReader::new(swap.staging(), max_bytes, max_files),
            writer: ZipPackageWriter::new(max_bytes, max_files),
            swap,
        }
    }

    fn sources(
        &self,
        book: &SceneBook,
        info: &Info,
    ) -> Result<Vec<(String, ExtraContent)>, BackupError> {
        // Lấy từ bộ nhớ: có thể chưa có file nào trên ổ đĩa.
        let book_json = json_bytes(book)?;
        // Đừng viết ra file mà sau này chính app từ chối đọc.
        if matches!(&book_json, ExtraContent::Bytes(b) if b.len() as u64 > MAX_BOOK_BYTES) {
            return Err(BackupError::TooLarge);
        }
        let mut out = vec![
            (INFO.to_owned(), json_bytes(info)?),
            (FILE_NAME.to_owned(), book_json),
        ];
        // Chỉ instance còn trong cảnh: bỏ qua thư mục sót lại của instance đã gỡ.
        let mut dirs: Vec<String> = book
            .scenes()
            .iter()
            .flat_map(|s| s.instances())
            .map(|i| format!("instances/{}", i.id()))
            .collect();
        dirs.push("plugin-data".to_owned());
        dirs.push("plugins/installed".to_owned());
        for dir in dirs {
            let root = self.data.join(&dir);
            if !root.is_dir() {
                continue;
            }
            for rel in walk_files(&root).map_err(io_err)? {
                let name = format!("{dir}/{rel}");
                // Cũng bỏ `.tmp`, `.bak`, và thư mục đang chờ xóa.
                if is_backup_path(&name) {
                    let path = self.data.join(&name);
                    out.push((name, ExtraContent::File(path)));
                }
            }
        }
        Ok(out)
    }
}

impl BackupStore for FsBackupStore {
    fn write(&self, book: &SceneBook, dest: &Path) -> Result<(), BackupError> {
        let created_ms = now_ms();
        let info = Info {
            schema_version: BACKUP_SCHEMA_VERSION,
            kind: KIND.to_owned(),
            created_ms,
            app_version: env!("CARGO_PKG_VERSION").to_owned(),
        };
        let sources = self.sources(book, &info)?;
        self.writer.write_files(&sources, dest).map_err(pkg_err)?;
        let last = serde_json::to_vec(&LastBackup { created_ms });
        let saved = last
            .map_err(|e| e.to_string())
            .and_then(|b| fs::write(self.data.join(LAST_BACKUP), b).map_err(|e| e.to_string()));
        if let Err(e) = saved {
            tracing::warn!(error = %e, "không ghi nhớ được lần sao lưu gần nhất");
        }
        Ok(())
    }

    fn stage(&self, zip: &Path) -> Result<StagedBackup, BackupError> {
        // `unpack` chỉ biết lỗi của gói; lỗi riêng của file sao lưu đi ra qua `Ok(Err)`.
        let checked = self
            .reader
            .unpack(zip, INFO, |dir, files| match check(dir, &files) {
                Ok(staged) => Ok(Ok(staged)),
                Err(e) => {
                    let _ = fs::remove_dir_all(dir);
                    Ok(Err(e))
                }
            });
        checked.map_err(pkg_err)?
    }

    fn discard(&self, staged: &StagedBackup) {
        if staged.dir.starts_with(self.swap.staging()) {
            let _ = fs::remove_dir_all(&staged.dir);
        }
    }

    fn schedule_restore(&self, staged: &StagedBackup) -> Result<(), BackupError> {
        sync_json(&staged.dir).map_err(io_err)?;
        self.swap.schedule(&staged.dir).map_err(io_err)
    }

    fn schedule_previous(&self) -> Result<(), BackupError> {
        if !self.swap.has_previous() {
            return Err(BackupError::NoPrevious);
        }
        self.swap.schedule_previous().map_err(io_err)
    }

    fn has_previous(&self) -> bool {
        self.swap.has_previous()
    }

    fn last_backup_ms(&self) -> Option<u64> {
        let bytes = fs::read(self.data.join(LAST_BACKUP)).ok()?;
        serde_json::from_slice::<LastBackup>(&bytes)
            .ok()
            .map(|l| l.created_ms)
    }
}

fn check(dir: &Path, files: &HashSet<AssetPath>) -> Result<StagedBackup, BackupError> {
    let not = |why: String| BackupError::NotABackup(why);
    for f in files {
        let len = fs::metadata(dir.join(f.as_str())).map_err(io_err)?.len();
        if max_len(f.as_str()).is_some_and(|max| len > max) {
            return Err(BackupError::TooLarge);
        }
    }
    let info = fs::read(dir.join(INFO)).map_err(io_err)?;
    let info: Info = serde_json::from_slice(&info).map_err(|e| not(e.to_string()))?;
    if info.kind != KIND {
        return Err(not(format!("kind {}", info.kind)));
    }
    if info.schema_version > BACKUP_SCHEMA_VERSION {
        return Err(BackupError::NewerFormat);
    }
    for f in files {
        let known = [INFO, FILE_NAME].contains(&f.as_str()) || is_backup_path(f.as_str());
        if !known {
            return Err(not(format!("file lạ: {f}")));
        }
    }
    let raw = fs::read(dir.join(FILE_NAME)).map_err(|_| not(format!("thiếu {FILE_NAME}")))?;
    let newer = serde_json::from_slice(&raw)
        .ok()
        .and_then(|v| migrations::version_of(&v).ok())
        .is_some_and(|v| v > u64::from(SCHEMA_VERSION));
    if newer {
        return Err(BackupError::NewerFormat);
    }
    let (_, book) = JsonSceneRepository::parse(&raw).map_err(not)?;
    let plugins: BTreeSet<&str> = files
        .iter()
        .filter_map(|f| f.as_str().strip_prefix("plugins/installed/"))
        .filter_map(|f| f.split('/').next())
        .collect();
    Ok(StagedBackup {
        dir: dir.to_path_buf(),
        created_ms: info.created_ms,
        plugins: plugins.len(),
        book,
    })
}

/// Trần riêng của file `rel`, nếu app sẽ đọc cả file vào RAM.
fn max_len(rel: &str) -> Option<u64> {
    match rel {
        INFO => Some(MAX_INFO_BYTES),
        FILE_NAME => Some(MAX_BOOK_BYTES),
        _ if is_kv(rel) => Some(MAX_KV_BYTES),
        _ => None,
    }
}

fn is_kv(rel: &str) -> bool {
    rel.starts_with("plugin-data/") || rel.ends_with("/storage/kv.json")
}

/// Đẩy các file chỉ có một bản (cảnh, tiến trình) xuống ổ đĩa trước khi dữ liệu cũ bị cất đi.
fn sync_json(dir: &Path) -> io::Result<()> {
    for rel in walk_files(dir)? {
        if rel == FILE_NAME || is_kv(&rel) {
            // Windows đòi quyền ghi mới cho `sync_all`.
            let file = fs::OpenOptions::new().write(true).open(dir.join(&rel))?;
            file.sync_all()?;
        }
    }
    Ok(())
}

/// Windows bỏ dấu chấm và dấu cách ở cuối tên, và hiểu `con`, `nul.png`… là thiết bị: hai mục
/// có thể đè nhau, hoặc file biến mất.
fn is_windows_name(part: &str) -> bool {
    let stem = part.split('.').next().unwrap_or("").trim_end();
    let stem = stem.to_ascii_lowercase();
    let device = match stem.as_str() {
        "con" | "prn" | "aux" | "nul" => true,
        s => ["com", "lpt"].iter().any(|p| {
            s.strip_prefix(p)
                .is_some_and(|n| n.chars().count() == 1 && n != "0")
        }),
    };
    !device && !part.ends_with(['.', ' '])
}

/// Đường dẫn dữ liệu được phép có trong file sao lưu.
fn is_backup_path(rel: &str) -> bool {
    let parts: Vec<&str> = rel.split('/').collect();
    if !parts.iter().all(|p| is_windows_name(p)) {
        return false;
    }
    match parts.as_slice() {
        ["instances", id, "files", file] => InstanceId::parse(id).is_ok() && plain_name(file),
        ["instances", id, "storage", "kv.json"] => InstanceId::parse(id).is_ok(),
        ["plugin-data", file] => file
            .strip_prefix("p_")
            .and_then(|f| f.strip_suffix(".json"))
            .is_some_and(|id| PluginId::parse(id).is_ok()),
        ["plugins", "installed", id, _, ..] => PluginId::parse(id).is_ok(),
        _ => false,
    }
}

fn json_bytes(v: &impl Serialize) -> Result<ExtraContent, BackupError> {
    serde_json::to_vec(v)
        .map(ExtraContent::Bytes)
        .map_err(|e| BackupError::Io(e.to_string()))
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX))
}

fn io_err(e: io::Error) -> BackupError {
    BackupError::Io(e.to_string())
}

fn pkg_err(e: PackageError) -> BackupError {
    match e {
        PackageError::TooLarge { .. } | PackageError::TooManyFiles { .. } => BackupError::TooLarge,
        PackageError::Io(e) => BackupError::Io(e),
        // Đang đọc file sao lưu thì "manifest" là `backup.json`.
        PackageError::ManifestNotAtRoot => BackupError::NotABackup(format!("thiếu {INFO}")),
        e => BackupError::NotABackup(e.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::scene::scene::SceneName;
    use crate::domain::shared::ids::SceneId;
    use crate::infrastructure::test_support::{tree, TempDir};
    use serde_json::json;

    fn book() -> SceneBook {
        let id = SceneId::from_uuid(uuid::Uuid::from_bytes([1; 16]));
        SceneBook::new(id, SceneName::parse("Tối").unwrap())
    }

    fn put(dir: &Path, rel: &str) {
        let p = dir.join(rel);
        fs::create_dir_all(p.parent().unwrap()).unwrap();
        fs::write(p, rel).unwrap();
    }

    fn zip(tmp: &TempDir, files: &[(&str, String)]) -> PathBuf {
        let dest = tmp.path().join("in.zip");
        let files: Vec<_> = files
            .iter()
            .map(|(n, c)| {
                let bytes = c.clone().into_bytes();
                ((*n).to_owned(), ExtraContent::Bytes(bytes))
            })
            .collect();
        ZipPackageWriter::new(MAX_BACKUP_BYTES, 1000)
            .write_files(&files, &dest)
            .unwrap();
        dest
    }

    fn info(schema: u64, kind: &str) -> String {
        json!({ "schema_version": schema, "kind": kind, "created_ms": 5, "app_version": "9" })
            .to_string()
    }

    fn good_book() -> String {
        serde_json::to_string(&book()).unwrap()
    }

    #[test]
    fn write_then_stage_keeps_only_user_data() {
        let tmp = TempDir::new("backup");
        let data = tmp.path().join("data");
        for f in [
            "plugin-data/p_nhat.pet.json",
            "plugin-data/p_nhat.pet.json.bak",
            "plugins/installed/nhat.pet/manifest.json",
            "plugins/installed/nhat.pet/art/a.png",
            "plugins/installed/.trash-nhat.old-1-1/manifest.json",
            "plugins/dev-folders.json",
            "instances/00000000-0000-4000-8000-000000000001/files/mo-coi.png",
            "staging/x/manifest.json",
            "restore/previous/app-data.json",
        ] {
            put(&data, f);
        }
        let store = FsBackupStore::new(&data);
        assert_eq!(store.last_backup_ms(), None);
        let dest = tmp.path().join("b.zip");
        store.write(&book(), &dest).unwrap();
        assert!(store.last_backup_ms().is_some());

        let staged = store.stage(&dest).unwrap();
        assert_eq!(staged.book, book());
        assert_eq!(staged.plugins, 1);
        assert_eq!(Some(staged.created_ms), store.last_backup_ms());
        let files: Vec<String> = tree(&staged.dir)
            .into_iter()
            .filter(|f| staged.dir.join(f).is_file())
            .collect();
        assert_eq!(
            files,
            [
                "app-data.json",
                "backup.json",
                "plugin-data/p_nhat.pet.json",
                "plugins/installed/nhat.pet/art/a.png",
                "plugins/installed/nhat.pet/manifest.json",
            ]
        );
        store.discard(&staged);
        assert!(!staged.dir.exists());
    }

    #[test]
    fn refuses_what_is_not_a_backup_and_leaves_nothing() {
        let tmp = TempDir::new("backup-bad");
        let data = tmp.path().join("data");
        let store = FsBackupStore::new(&data);
        let ok = info(1, KIND);
        let cases: Vec<(&str, Vec<(&str, String)>)> = vec![
            ("gói plugin", vec![("manifest.json", "{}".into())]),
            (
                "sai kind",
                vec![(INFO, info(1, "x")), (FILE_NAME, good_book())],
            ),
            ("thiếu cảnh", vec![(INFO, ok.clone())]),
            (
                "cảnh hỏng",
                vec![(INFO, ok.clone()), (FILE_NAME, "{}".into())],
            ),
            (
                "file lạ",
                vec![
                    (INFO, ok.clone()),
                    (FILE_NAME, good_book()),
                    ("plugins/dev-folders.json", "{}".into()),
                ],
            ),
            (
                "file ẩn trong thư mục cài",
                vec![
                    (INFO, ok.clone()),
                    (FILE_NAME, good_book()),
                    ("plugins/installed/.x.old/manifest.json", "{}".into()),
                ],
            ),
        ];
        for (name, files) in cases {
            let got = store.stage(&zip(&tmp, &files));
            assert!(
                matches!(got, Err(BackupError::NotABackup(_))),
                "{name}: {got:?}"
            );
        }
        fs::write(tmp.path().join("x.zip"), "không phải zip").unwrap();
        assert!(matches!(
            store.stage(&tmp.path().join("x.zip")),
            Err(BackupError::NotABackup(_))
        ));
        let left = tree(&data).into_iter().filter(|f| data.join(f).is_file());
        assert_eq!(left.count(), 0);
    }

    #[test]
    fn newer_formats_ask_for_a_newer_app() {
        let tmp = TempDir::new("backup-new");
        let store = FsBackupStore::new(&tmp.path().join("data"));
        let newer_info = zip(&tmp, &[(INFO, info(2, KIND)), (FILE_NAME, good_book())]);
        assert_eq!(store.stage(&newer_info), Err(BackupError::NewerFormat));
        let newer_book = json!({ "schemaVersion": 99 }).to_string();
        let newer_book = zip(&tmp, &[(INFO, info(1, KIND)), (FILE_NAME, newer_book)]);
        assert_eq!(store.stage(&newer_book), Err(BackupError::NewerFormat));
    }

    #[test]
    fn too_large_is_reported_both_ways() {
        let tmp = TempDir::new("backup-big");
        let data = tmp.path().join("data");
        let small = FsBackupStore::with_limits(&data, 50, 10);
        let dest = tmp.path().join("b.zip");
        assert_eq!(small.write(&book(), &dest), Err(BackupError::TooLarge));
        assert!(!dest.exists());
        FsBackupStore::new(&data).write(&book(), &dest).unwrap();
        assert_eq!(small.stage(&dest), Err(BackupError::TooLarge));
    }

    /// Nén nhỏ nhưng nở to: từ chối theo kích thước, không đọc vào RAM.
    #[test]
    fn oversized_json_is_refused_before_reading() {
        let tmp = TempDir::new("backup-bomb");
        let store = FsBackupStore::new(&tmp.path().join("data"));
        let spaces = |n: u64| " ".repeat(usize::try_from(n).unwrap() + 1);
        let id = "00000000-0000-4000-8000-000000000001";
        let kv = format!("instances/{id}/storage/kv.json");
        for (name, max) in [
            (FILE_NAME, MAX_BOOK_BYTES),
            ("plugin-data/p_nhat.pet.json", MAX_KV_BYTES),
            (kv.as_str(), MAX_KV_BYTES),
        ] {
            let mut files = vec![(INFO, info(1, KIND)), (name, spaces(max))];
            if name != FILE_NAME {
                files.push((FILE_NAME, good_book()));
            }
            let got = store.stage(&zip(&tmp, &files));
            assert_eq!(got, Err(BackupError::TooLarge), "{name}");
        }
        let got = store.stage(&zip(&tmp, &[(INFO, spaces(MAX_INFO_BYTES))]));
        assert_eq!(got, Err(BackupError::TooLarge));
    }

    #[test]
    fn names_windows_cannot_keep_are_refused() {
        for bad in [
            "plugins/installed/nhat.pet./manifest.json",
            "plugins/installed/con/manifest.json",
            "plugins/installed/nhat.pet/art/nul.png",
            "plugins/installed/nhat.pet/COM1",
        ] {
            assert!(!is_backup_path(bad), "{bad}");
        }
        for ok in [
            "plugins/installed/nhat.pet/console.js",
            "plugins/installed/nhat.pet/com10.js",
            "plugin-data/p_con.json",
        ] {
            assert!(is_backup_path(ok), "{ok}");
        }
    }

    #[test]
    fn go_back_needs_a_previous_version() {
        let tmp = TempDir::new("backup-prev");
        let store = FsBackupStore::new(tmp.path());
        assert!(!store.has_previous());
        assert_eq!(store.schedule_previous(), Err(BackupError::NoPrevious));
    }
}
