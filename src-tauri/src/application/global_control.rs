//! Use case đổi cài đặt chung: phần lưu trong `SceneBook`, và phần phải báo cho hệ điều
//! hành (khởi động cùng Windows).

use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use super::errors::AppError;
use super::ports::AutostartControl;
use super::scene_service::SceneService;
use crate::domain::scene::global_settings::GlobalPatch;

pub struct GlobalControl {
    scenes: Arc<SceneService>,
    autostart: Arc<dyn AutostartControl>,
    /// Chỉ để xếp hàng các lần đổi khởi động cùng Windows (cửa sổ cài đặt và khay cùng
    /// gọi được). Không bảo vệ dữ liệu nào, và không phải khóa của `SceneService`.
    turn: Mutex<()>,
}

impl GlobalControl {
    pub fn new(scenes: Arc<SceneService>, autostart: Arc<dyn AutostartControl>) -> Self {
        Self {
            scenes,
            autostart,
            turn: Mutex::new(()),
        }
    }

    fn turn(&self) -> MutexGuard<'_, ()> {
        self.turn.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Báo hệ điều hành trước rồi mới lưu, để công tắc trên UI không nói sai. Lưu lỗi thì
    /// trả hệ điều hành về như cũ.
    pub fn update(&self, p: &GlobalPatch) -> Result<(), AppError> {
        let Some(on) = p.autostart else {
            return self.scenes.patch_global(p);
        };
        let _turn = self.turn();
        let before = self.autostart.is_enabled()?;
        // Đang bật mà bật lại vẫn gọi: khóa có thể trỏ tới bản app khác.
        self.autostart.set(on)?;
        let saved = self.scenes.patch_global(p);
        if saved.is_err() {
            if let Err(e) = self.autostart.set(before) {
                tracing::warn!(error = ?e, "không trả lại được việc khởi động cùng Windows");
            }
        }
        saved
    }

    /// Lúc mở app: lấy trạng thái thật của hệ điều hành. `claim`: nếu đang bật thì ghi lại
    /// để nó trỏ tới đúng bản app đang chạy.
    pub fn sync_autostart(&self, claim: bool) {
        let _turn = self.turn();
        let result = self.autostart.is_enabled().and_then(|on| {
            if on && claim {
                self.autostart.set(true)?;
            }
            if on == self.scenes.global().autostart {
                return Ok(());
            }
            self.scenes.patch_global(&GlobalPatch {
                autostart: Some(on),
                ..GlobalPatch::default()
            })
        });
        if let Err(e) = result {
            tracing::warn!(error = ?e, "không đối chiếu được việc khởi động cùng Windows");
        }
    }
}
