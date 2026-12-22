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
}

pub struct PluginTransfer {
    catalog: Arc<CatalogService>,
    scenes: Arc<SceneService>,
}

impl PluginTransfer {
    pub fn new(catalog: Arc<CatalogService>, scenes: Arc<SceneService>) -> Self {
        Self { catalog, scenes }
    }

    /// Cài gói đã xem trước. Lỗi ở bước tạo instance thì plugin vẫn được cài, và lỗi
    /// được trả về để UI báo.
    pub fn confirm_import(&self, preview_id: &str) -> Result<ImportDone, AppError> {
        let done = self.catalog.confirm_import(preview_id)?;
        let instance_id = match &done.preset {
            None => None,
            Some(preset) => {
                let id = PluginId::parse(&done.plugin.id)?;
                let added = self
                    .scenes
                    .add_instance_from_preset(&id, preset, &done.dir)?;
                Some(added)
            }
        };
        Ok(ImportDone {
            plugin_id: done.plugin.id,
            instance_id,
        })
    }

    /// Đóng gói plugin của instance cùng cấu hình và ảnh của nó.
    pub fn export_instance(&self, id: &InstanceId, dest: &Path) -> Result<(), AppError> {
        let e = self.scenes.export_instance(id)?;
        self.catalog.export(&e.plugin_id, &e.files, dest)
    }
}
