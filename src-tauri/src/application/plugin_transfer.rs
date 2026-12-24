//! Use case nối catalog với cảnh: import gói có kèm cấu hình, và chia sẻ một instance.
//! Gọi lần lượt từng service, không bao giờ giữ khóa của service này khi gọi service kia.

use std::path::Path;
use std::sync::Arc;

use super::catalog_service::CatalogService;
use super::errors::AppError;
use super::scene_service::SceneService;
use crate::domain::shared::ids::{InstanceId, PluginId};

#[derive(Debug, Clone, PartialEq)]
pub struct ImportDone {
    pub plugin_id: String,
    /// Instance vừa tạo từ cấu hình kèm trong gói.
    pub instance_id: Option<InstanceId>,
    /// Gói có cấu hình nhưng không thêm được vào cảnh; plugin vẫn đã cài.
    pub preset_failed: bool,
}

pub struct PluginTransfer {
    catalog: Arc<CatalogService>,
    scenes: Arc<SceneService>,
}

impl PluginTransfer {
    pub fn new(catalog: Arc<CatalogService>, scenes: Arc<SceneService>) -> Self {
        Self { catalog, scenes }
    }

    /// Cài gói đã xem trước. Lỗi ở bước tạo instance thì plugin vẫn được cài, nên
    /// không trả lỗi mà báo qua `preset_failed`.
    pub fn confirm_import(&self, preview_id: &str) -> Result<ImportDone, AppError> {
        let done = self.catalog.confirm_import(preview_id)?;
        // Bản mới có thể đã sửa đúng lỗi làm instance bị dừng, nên cho chạy lại.
        let retried = PluginId::parse(&done.plugin.id)
            .map_err(AppError::from)
            .and_then(|id| self.scenes.retry_plugin(&id));
        if let Err(e) = retried {
            tracing::warn!(id = %done.plugin.id, error = ?e, "không chạy lại được instance lỗi");
        }
        let added = done.preset.as_ref().map(|preset| {
            let id = PluginId::parse(&done.plugin.id)?;
            self.scenes.add_instance_from_preset(&id, preset, &done.dir)
        });
        let (instance_id, preset_failed) = match added {
            None => (None, false),
            Some(Ok(id)) => (Some(id), false),
            Some(Err(e)) => {
                tracing::warn!(id = %done.plugin.id, error = ?e, "đã cài nhưng không thêm được cấu hình kèm gói");
                (None, true)
            }
        };
        Ok(ImportDone {
            plugin_id: done.plugin.id,
            instance_id,
            preset_failed,
        })
    }

    /// Đóng gói plugin của instance cùng cấu hình và ảnh của nó.
    pub fn export_instance(&self, id: &InstanceId, dest: &Path) -> Result<(), AppError> {
        let e = self.scenes.export_instance(id)?;
        self.catalog.export(&e.plugin_id, &e.files, dest)
    }
}
