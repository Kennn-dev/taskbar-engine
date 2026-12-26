//! `SceneBook` trong `app-data.json`.
//!
//! - Ghi nguyên tử: `app-data.json.tmp` rồi đổi tên. Trước đó tự đọc lại: dữ liệu không
//!   đọc lại được thì báo lỗi và giữ file cũ, thay vì mất mọi cảnh ở lần mở sau.
//! - File hỏng, không đọc được, hay của bản app mới hơn: đổi thành `.bak` (không ghi
//!   đè bản cũ hơn đã có), ghi cảnh báo, dùng bản mặc định.
//! - File bản cũ: nâng qua `migrations`, lưu lại ngay (bản gốc giữ ở `.v<N>.bak`).

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use crate::application::ports::{SceneRepository, StorageError};
use crate::domain::scene::scene::SceneName;
use crate::domain::scene::scene_book::{SceneBook, SCHEMA_VERSION};
use crate::domain::shared::ids::SceneId;
use crate::infrastructure::migrations;

pub const FILE_NAME: &str = "app-data.json";
pub const DEFAULT_SCENE_NAME: &str = "Mặc định";

pub struct JsonSceneRepository {
    path: PathBuf,
}

impl JsonSceneRepository {
    pub fn new(dir: &Path) -> Self {
        Self {
            path: dir.join(FILE_NAME),
        }
    }

    fn default_book() -> SceneBook {
        let name = SceneName::parse(DEFAULT_SCENE_NAME).expect("tên mặc định hợp lệ");
        SceneBook::new(SceneId::from_uuid(uuid::Uuid::new_v4()), name)
    }

    /// Đổi file hiện tại sang tên dự phòng chưa có (`.bak`, `.bak.1`, …).
    fn back_up(&self, suffix: &str, why: &str) {
        let base = self.path.with_extension(format!("json.{suffix}"));
        let mut target = base.clone();
        let mut n = 1;
        while target.exists() {
            target = PathBuf::from(format!("{}.{n}", base.display()));
            n += 1;
        }
        match fs::rename(&self.path, &target) {
            Ok(()) => tracing::warn!(file = %target.display(), %why, "app-data.json được giữ lại"),
            Err(e) => tracing::error!(error = %e, %why, "không giữ lại được app-data.json"),
        }
    }

    /// Đọc và nâng cấp; trả kèm phiên bản gốc của dữ liệu.
    pub(crate) fn parse(bytes: &[u8]) -> Result<(u64, SceneBook), String> {
        let raw: serde_json::Value = serde_json::from_slice(bytes).map_err(|e| e.to_string())?;
        let from = migrations::version_of(&raw).map_err(|e| e.to_string())?;
        let migrated = migrations::migrate(raw).map_err(|e| e.to_string())?;
        let book = serde_json::from_value(migrated).map_err(|e| e.to_string())?;
        Ok((from, book))
    }

    fn try_load(&self, bytes: &[u8]) -> Result<SceneBook, String> {
        let (from, book) = Self::parse(bytes)?;
        if from < u64::from(SCHEMA_VERSION) {
            if let Err(e) = fs::copy(
                &self.path,
                self.path.with_extension(format!("json.v{from}.bak")),
            ) {
                tracing::warn!(error = %e, "không sao lưu được bản cũ trước khi nâng");
            }
            if let Err(e) = self.save(&book) {
                tracing::warn!(error = %e.0, "không lưu được bản đã nâng");
            }
            tracing::info!(from, to = SCHEMA_VERSION, "đã nâng app-data.json");
        }
        Ok(book)
    }
}

impl SceneRepository for JsonSceneRepository {
    fn load(&self) -> SceneBook {
        let bytes = match fs::read(&self.path) {
            Ok(b) => b,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Self::default_book(),
            Err(e) => {
                self.back_up("bak", &e.to_string());
                return Self::default_book();
            }
        };
        match self.try_load(&bytes) {
            Ok(book) => book,
            Err(why) => {
                self.back_up("bak", &why);
                Self::default_book()
            }
        }
    }

    /// File hỏng vừa được đổi thành `.bak` cũng tính là đã từng có dữ liệu.
    fn exists(&self) -> bool {
        self.path.exists() || self.path.with_extension("json.bak").exists()
    }

    fn save(&self, book: &SceneBook) -> Result<(), StorageError> {
        let bytes = serde_json::to_vec_pretty(book).map_err(|e| StorageError(e.to_string()))?;
        Self::parse(&bytes)
            .map_err(|e| StorageError(format!("dữ liệu ghi ra không đọc lại được: {e}")))?;
        if let Some(dir) = self.path.parent() {
            fs::create_dir_all(dir).map_err(|e| StorageError(e.to_string()))?;
        }
        let tmp = self.path.with_extension("json.tmp");
        fs::write(&tmp, bytes).map_err(|e| StorageError(e.to_string()))?;
        fs::rename(&tmp, &self.path).map_err(|e| StorageError(e.to_string()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infrastructure::test_support::{tree, TempDir};

    const V0: &str = include_str!("../../tests/fixtures/app-data/v0.json");

    #[test]
    fn missing_file_gives_default_without_writing() {
        let tmp = TempDir::new("scene-missing");
        let book = JsonSceneRepository::new(tmp.path()).load();
        assert_eq!(book.scenes().len(), 1);
        assert_eq!(book.active_scene().name().as_str(), "Mặc định");
        assert!(tree(tmp.path()).is_empty());
        assert!(!JsonSceneRepository::new(tmp.path()).exists());
        JsonSceneRepository::new(tmp.path()).save(&book).unwrap();
        assert!(JsonSceneRepository::new(tmp.path()).exists());
        fs::write(tmp.path().join("app-data.json"), "{ hỏng").unwrap();
        let repo = JsonSceneRepository::new(tmp.path());
        repo.load();
        assert!(repo.exists(), "dữ liệu hỏng không phải lần mở đầu");
    }

    #[test]
    fn corrupt_file_backs_up_and_defaults() {
        let tmp = TempDir::new("scene-corrupt");
        fs::write(tmp.path().join(FILE_NAME), "{ hỏng").unwrap();
        let repo = JsonSceneRepository::new(tmp.path());
        let book = repo.load();
        assert_eq!(book.scenes().len(), 1);
        assert_eq!(tree(tmp.path()), vec!["app-data.json.bak"]);
        // Hỏng lần nữa: không ghi đè `.bak` cũ.
        fs::write(tmp.path().join(FILE_NAME), "[]").unwrap();
        repo.load();
        assert_eq!(
            tree(tmp.path()),
            vec!["app-data.json.bak", "app-data.json.bak.1"]
        );
        assert_eq!(
            fs::read_to_string(tmp.path().join("app-data.json.bak")).unwrap(),
            "{ hỏng"
        );
    }

    #[test]
    fn atomic_save_leaves_no_tmp() {
        let tmp = TempDir::new("scene-save");
        let repo = JsonSceneRepository::new(tmp.path());
        let book = repo.load();
        repo.save(&book).unwrap();
        repo.save(&book).unwrap();
        assert_eq!(tree(tmp.path()), vec!["app-data.json"]);
        assert_eq!(repo.load(), book);
        let v: serde_json::Value =
            serde_json::from_slice(&fs::read(tmp.path().join(FILE_NAME)).unwrap()).unwrap();
        assert_eq!(v["schemaVersion"], 1);
    }

    #[test]
    fn migrates_v0_fixture_to_v1() {
        let tmp = TempDir::new("scene-v0");
        fs::write(tmp.path().join(FILE_NAME), V0).unwrap();
        let repo = JsonSceneRepository::new(tmp.path());
        let book = repo.load();
        assert_eq!(book.scenes().len(), 2);
        assert_eq!(book.active_scene().name().as_str(), "Đêm");
        assert!(!book.global().allow_clicks);
        assert_eq!(book.active_scene().instances().len(), 1);
        // Đã lưu lại ở v1, bản gốc giữ ở `.v0.bak`.
        assert_eq!(
            tree(tmp.path()),
            vec!["app-data.json", "app-data.json.v0.bak"]
        );
        assert_eq!(repo.load(), book);
    }

    #[test]
    fn future_schema_version_is_backed_up_not_overwritten() {
        let tmp = TempDir::new("scene-future");
        let future = r#"{ "schemaVersion": 2, "scenes": [] }"#;
        fs::write(tmp.path().join(FILE_NAME), future).unwrap();
        let repo = JsonSceneRepository::new(tmp.path());
        let book = repo.load();
        repo.save(&book).unwrap();
        assert_eq!(
            fs::read_to_string(tmp.path().join("app-data.json.bak")).unwrap(),
            future
        );
        assert_eq!(tree(tmp.path()), vec!["app-data.json", "app-data.json.bak"]);
    }

    #[test]
    fn save_refuses_what_it_cannot_read_back() {
        let tmp = TempDir::new("scene-unreadable");
        fs::write(tmp.path().join(FILE_NAME), V0).unwrap();
        let repo = JsonSceneRepository::new(tmp.path());
        let good = repo.load();
        let text = fs::read_to_string(tmp.path().join(FILE_NAME)).unwrap();
        // Lúc này khóa đặc biệt không đứng đầu nên đọc được; ghi ra thì nó lên đầu.
        let bad = text.replacen(
            "\"values\": {",
            r#""values": { "zz": { "a": 1, "$serde_json::private::RawValue": "xin chao" },"#,
            1,
        );
        assert_ne!(bad, text);
        let bad: SceneBook = serde_json::from_str(&bad).unwrap();
        assert!(repo.save(&bad).is_err());
        assert_eq!(repo.load(), good);
        assert_eq!(
            tree(tmp.path()),
            vec!["app-data.json", "app-data.json.v0.bak"]
        );
    }
}
