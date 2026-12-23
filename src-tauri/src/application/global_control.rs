//! Use case đổi cài đặt chung: phần lưu trong `SceneBook`, và phần phải báo cho hệ điều
//! hành (khởi động cùng Windows).

use std::sync::Arc;

use super::errors::AppError;
use super::ports::AutostartControl;
use super::scene_service::SceneService;
use crate::domain::scene::global_settings::GlobalPatch;

pub struct GlobalControl {
    scenes: Arc<SceneService>,
    autostart: Arc<dyn AutostartControl>,
}

impl GlobalControl {
    pub fn new(scenes: Arc<SceneService>, autostart: Arc<dyn AutostartControl>) -> Self {
        Self { scenes, autostart }
    }

    /// Báo hệ điều hành trước rồi mới lưu, để công tắc trên UI không nói sai. Lưu lỗi thì
    /// trả hệ điều hành về như cũ.
    pub fn update(&self, p: &GlobalPatch) -> Result<(), AppError> {
        let before = self.scenes.global().autostart;
        let wanted = p.autostart.filter(|v| *v != before);
        if let Some(on) = wanted {
            self.autostart.set(on)?;
        }
        let saved = self.scenes.patch_global(p);
        if saved.is_err() && wanted.is_some() {
            if let Err(e) = self.autostart.set(before) {
                tracing::warn!(error = ?e, "không trả lại được việc khởi động cùng Windows");
            }
        }
        saved
    }
}
