//! Use case sao lưu ra một file và khôi phục từ file đó.
//!
//! Khôi phục chỉ **xếp lịch**: dữ liệu được thay ở lần mở app kế tiếp (xem `BackupStore`).
//! Người gọi phải khởi động lại app sau `restore` và `go_back`.

use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use super::errors::{AppError, AppErrorCode};
use super::ports::{BackupStore, RestoreOutcome, StagedBackup};
use super::scene_service::SceneService;

/// Những gì hiện cho người dùng trước khi thay dữ liệu.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BackupPreview {
    pub preview_id: String,
    pub created_ms: u64,
    pub scenes: usize,
    pub plugins: usize,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct BackupStatus {
    pub last_backup_ms: Option<u64>,
    /// Còn dữ liệu trước lần khôi phục gần nhất.
    pub can_go_back: bool,
}

#[derive(Default)]
struct State {
    /// Chỉ một file được xem trước mỗi lúc.
    pending: Option<(String, StagedBackup)>,
    next: u64,
    outcome: Option<RestoreOutcome>,
}

pub struct BackupService {
    store: Arc<dyn BackupStore>,
    scenes: Arc<SceneService>,
    state: Mutex<State>,
    /// App vừa thay dữ liệu lúc mở (hoặc thử mà không được).
    restarted: bool,
}

impl BackupService {
    /// `outcome`: kết quả thay dữ liệu lúc mở app, nếu có.
    pub fn new(
        store: Arc<dyn BackupStore>,
        scenes: Arc<SceneService>,
        outcome: Option<RestoreOutcome>,
    ) -> Self {
        Self {
            store,
            scenes,
            restarted: outcome.is_some(),
            state: Mutex::new(State {
                outcome,
                ..State::default()
            }),
        }
    }

    fn lock(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Chỉ ghi file `.zip`: đường dẫn tới từ UI, không để nó đè lên loại file khác.
    pub fn create(&self, dest: &Path) -> Result<(), AppError> {
        let is_zip = dest
            .extension()
            .is_some_and(|e| e.eq_ignore_ascii_case("zip"));
        if !is_zip {
            return Err(AppError::with(
                AppErrorCode::InvalidValue,
                format!("không phải file .zip: {}", dest.display()),
            ));
        }
        Ok(self.store.write(&self.scenes.snapshot(), dest)?)
    }

    pub fn preview(&self, zip: &Path) -> Result<BackupPreview, AppError> {
        let staged = self.store.stage(zip)?;
        let (preview, old) = {
            let mut s = self.lock();
            s.next += 1;
            let preview = BackupPreview {
                preview_id: format!("backup-{}", s.next),
                created_ms: staged.created_ms,
                scenes: staged.book.scenes().len(),
                plugins: staged.plugins,
            };
            let old = s.pending.replace((preview.preview_id.clone(), staged));
            (preview, old)
        };
        if let Some((_, old)) = old {
            self.store.discard(&old);
        }
        Ok(preview)
    }

    /// Người dùng bấm Hủy.
    pub fn cancel(&self, preview_id: &str) {
        if let Some(staged) = self.take(preview_id) {
            self.store.discard(&staged);
        }
    }

    fn take(&self, preview_id: &str) -> Option<StagedBackup> {
        self.lock()
            .pending
            .take_if(|(id, _)| id == preview_id)
            .map(|(_, s)| s)
    }

    /// Xếp lịch thay mọi dữ liệu bằng bản đã xem trước. Dữ liệu hiện tại được giữ lại cho
    /// `go_back`.
    pub fn restore(&self, preview_id: &str) -> Result<(), AppError> {
        let staged = self
            .take(preview_id)
            .ok_or_else(|| AppError::new(AppErrorCode::PreviewNotFound))?;
        let done = self.store.schedule_restore(&staged);
        if done.is_err() {
            self.store.discard(&staged);
        }
        Ok(done?)
    }

    /// Xếp lịch quay về dữ liệu trước lần khôi phục gần nhất. Bản đang dùng lại thành
    /// "bản trước", nên bấm nhầm vẫn quay lại được.
    pub fn go_back(&self) -> Result<(), AppError> {
        Ok(self.store.schedule_previous()?)
    }

    pub fn status(&self) -> BackupStatus {
        BackupStatus {
            last_backup_ms: self.store.last_backup_ms(),
            can_go_back: self.store.has_previous(),
        }
    }

    /// Lần mở app này là để thay dữ liệu: phải mở lại cửa sổ cài đặt cho người dùng.
    pub fn restarted(&self) -> bool {
        self.restarted
    }

    /// Kết quả thay dữ liệu, chỉ trả một lần để UI không báo lặp lại.
    pub fn take_outcome(&self) -> Option<RestoreOutcome> {
        self.lock().outcome.take()
    }
}
