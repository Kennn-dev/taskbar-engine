//! Use case nối catalog với cảnh: import gói có kèm cấu hình, và chia sẻ một instance.
//! Gọi lần lượt từng service, không bao giờ giữ khóa của service này khi gọi service kia.

use std::path::Path;
use std::sync::Arc;

use super::catalog_service::CatalogService;
use super::errors::AppError;
use super::instance_storage::InstanceStorage;
use super::scene_service::SceneService;
use crate::domain::shared::ids::{InstanceId, PluginId};

#[derive(Debug, Clone, PartialEq)]
pub struct ImportDone {
    pub plugin_id: String,
    /// Instance vừa thêm vào cảnh.
    pub instance_id: Option<InstanceId>,
    /// Không thêm được vào cảnh; plugin vẫn đã cài.
    pub add_failed: bool,
}

pub struct PluginTransfer {
    catalog: Arc<CatalogService>,
    scenes: Arc<SceneService>,
    storage: Arc<InstanceStorage>,
}

impl PluginTransfer {
    pub fn new(
        catalog: Arc<CatalogService>,
        scenes: Arc<SceneService>,
        storage: Arc<InstanceStorage>,
    ) -> Self {
        Self {
            catalog,
            scenes,
            storage,
        }
    }

    /// Cài gói đã xem trước. `add_to_scene`: cài xong thì thêm nó vào cảnh đang chạy, theo
    /// cấu hình kèm trong gói nếu có, không thì theo mặc định. Lỗi ở bước tạo instance thì plugin vẫn được cài, nên
    /// không trả lỗi mà báo qua `add_failed`.
    pub fn confirm_import(
        &self,
        preview_id: &str,
        add_to_scene: bool,
    ) -> Result<ImportDone, AppError> {
        let done = self.catalog.confirm_import(preview_id)?;
        let id = PluginId::parse(&done.plugin.id)?;
        if done.leftover.is_none() {
            // Lần gỡ trước có thể đã xóa dữ liệu và chặn ghi.
            self.storage.allow(&id);
            // Bản mới có thể đã sửa đúng lỗi làm instance bị dừng, nên cho chạy lại.
            if let Err(e) = self.scenes.retry_plugin(&id) {
                tracing::warn!(id = %done.plugin.id, error = ?e, "không chạy lại được instance lỗi");
            }
        }
        let added = add_to_scene.then(|| match &done.preset {
            Some(preset) => self.scenes.add_instance_from_preset(&id, preset, &done.dir),
            None => self.scenes.add_instance(&id),
        });
        self.catalog.discard_leftover(&done);
        let (instance_id, add_failed) = match added {
            None => (None, false),
            Some(Ok(id)) => (Some(id), false),
            Some(Err(e)) => {
                tracing::warn!(id = %done.plugin.id, error = ?e, "đã cài nhưng không thêm được vào cảnh");
                (None, true)
            }
        };
        Ok(ImportDone {
            plugin_id: done.plugin.id,
            instance_id,
            add_failed,
        })
    }

    /// Đóng gói plugin của instance cùng cấu hình và ảnh của nó.
    pub fn export_instance(&self, id: &InstanceId, dest: &Path) -> Result<(), AppError> {
        let e = self.scenes.export_instance(id)?;
        self.catalog.export(&e.plugin_id, &e.files, dest)
    }
}
