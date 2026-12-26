//! Use case của thư mục dev: nạp, theo dõi, tải lại khi file đổi, gỡ.

use std::path::Path;
use std::sync::{Arc, Mutex, PoisonError};

use super::catalog_service::{CatalogService, PluginSummary};
use super::errors::AppError;
use super::instance_storage::InstanceStorage;
use super::ports::{DevFolderWatch, EventPublisher};
use super::scene_service::SceneService;
use crate::domain::events::DomainEvent;
use crate::domain::shared::ids::PluginId;

pub struct DevReloader {
    catalog: Arc<CatalogService>,
    scenes: Arc<SceneService>,
    storage: Arc<InstanceStorage>,
    watcher: Arc<dyn DevFolderWatch>,
    events: Arc<dyn EventPublisher>,
    sync: Mutex<()>,
}

impl DevReloader {
    pub fn new(
        catalog: Arc<CatalogService>,
        scenes: Arc<SceneService>,
        storage: Arc<InstanceStorage>,
        watcher: Arc<dyn DevFolderWatch>,
        events: Arc<dyn EventPublisher>,
    ) -> Self {
        Self {
            catalog,
            scenes,
            storage,
            watcher,
            events,
            sync: Mutex::new(()),
        }
    }

    /// Thêm thư mục dev. Việc theo dõi bắt đầu qua `sync_watches` khi catalog báo đổi.
    pub fn load(&self, dir: &Path) -> Result<PluginSummary, AppError> {
        let plugin = self.catalog.register_dev_folder(dir)?;
        // Có thể thay một thư mục khác cùng id, cùng version (URL không đổi).
        if let Ok(id) = PluginId::parse(&plugin.id) {
            self.storage.allow(&id);
            self.restart(&id);
        }
        Ok(plugin)
    }

    /// Gỡ bản đã cài hoặc thư mục dev. Nếu bản có sẵn hiện ra thay thì chạy lại từ đầu:
    /// nó có thể cùng version, tức cùng URL, và overlay sẽ giữ code cũ.
    ///
    /// `erase_data`: xóa luôn những gì plugin đã lưu (tiến trình). Cảnh và tùy chỉnh vẫn còn.
    /// Xóa **sau khi** gỡ được, để gỡ lỗi thì không mất gì.
    pub fn remove(&self, id: &PluginId, erase_data: bool) -> Result<(), AppError> {
        self.catalog.remove(id)?;
        let erased = if erase_data {
            // Instance vừa gỡ khỏi cảnh cũng có tiến trình riêng.
            self.scenes.forget_undo();
            self.storage.erase_plugin(id)
        } else {
            Ok(())
        };
        if self.catalog.get(id).is_some() {
            self.restart(id);
            self.storage.allow(id);
        }
        erased
    }

    /// Theo dõi đúng các thư mục dev đang có trong catalog.
    pub fn sync_watches(&self) {
        // Đọc và gửi phải liền nhau, để danh sách cũ không đè danh sách mới. `watch_only`
        // chỉ xếp hàng nên giữ khóa ở đây không chờ hệ điều hành.
        let _turn = self.sync.lock().unwrap_or_else(PoisonError::into_inner);
        let dirs: Vec<_> = self
            .catalog
            .dev_folders()
            .into_iter()
            .map(|(_, d)| d)
            .collect();
        self.watcher.watch_only(&dirs);
    }

    /// File trong `dir` vừa đổi. Manifest lỗi thì ghi log, bản cũ vẫn chạy.
    pub fn changed(&self, dir: &Path) {
        for (id, d) in self.catalog.dev_folders() {
            if d != dir {
                continue;
            }
            if let Err(e) = self.catalog.reload_dev_folder(&id) {
                tracing::warn!(plugin = %id, error = ?e, "không tải lại được, giữ bản cũ");
                continue;
            }
            tracing::info!(plugin = %id, "đã tải lại plugin từ thư mục dev");
            self.restart(&id);
        }
    }

    /// Chạy lại plugin từ đầu. Có thể chờ vài giây; không gọi trên main thread.
    fn restart(&self, id: &PluginId) {
        // Bản cũ có thể đang kẹt trong vòng lặp: iframe mới cùng origin sẽ vào lại đúng
        // renderer đó và không chạy được (ADR 0007). Giết khi frame cũ còn để tìm ra nó.
        self.scenes.stop_renderer(id);
        self.events.publish(DomainEvent::PluginReloaded(id.clone()));
        // Bản trước có thể đã bị gỡ vì lỗi: người viết plugin vừa sửa nên cho chạy lại.
        if let Err(e) = self.scenes.retry_plugin(id) {
            tracing::warn!(plugin = %id, error = ?e, "không chạy lại được instance lỗi");
        }
    }
}
