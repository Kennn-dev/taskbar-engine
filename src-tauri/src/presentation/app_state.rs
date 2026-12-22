//! Trạng thái app mà command dùng (`tauri::State<AppState>`). Composition root dựng.

use std::sync::Arc;

use crate::application::catalog_service::CatalogService;
use crate::application::instance_storage::InstanceStorage;
use crate::application::interaction_tracker::HitRegionQueue;
use crate::application::overlay_coordinator::{OverlayCoordinator, RefreshQueue};
use crate::application::overlay_state::OverlayState;
use crate::application::ports::FontCatalog;
use crate::application::scene_resolver::ResolvedScene;
use crate::application::scene_service::SceneService;
use crate::application::signal_registry::SignalRegistry;
use crate::infrastructure::plugin_protocol::PluginProtocol;

pub struct AppState {
    pub catalog: Arc<CatalogService>,
    pub scenes: Arc<SceneService>,
    /// `decor.storage` của plugin.
    pub storage: Arc<InstanceStorage>,
    /// Cũng được `manage` riêng (`Arc<PluginProtocol>`) cho handler `tdpN`.
    /// Pool origin dùng chung lấy qua `protocol.pool()`.
    pub protocol: Arc<PluginProtocol>,
    /// Chỉ đọc `state()`. Làm mới luôn qua `overlay_queue`, không gọi Win32 từ lệnh.
    pub overlay: Arc<OverlayCoordinator>,
    /// Gửi tín hiệu làm mới overlay (chạy trên thread `overlay-coordinator`).
    pub overlay_queue: RefreshQueue,
    pub fonts: Arc<dyn FontCatalog>,
    /// Tín hiệu cho plugin; overlay báo tập đang cần qua `report_subscriptions`.
    pub signals: Arc<SignalRegistry>,
    /// Vùng nhận click mới từ overlay, cho thread `interaction-tracker`.
    pub hit_regions: HitRegionQueue,
}

impl AppState {
    pub fn resolved_scene(&self) -> ResolvedScene {
        resolve_scene(&self.scenes, &self.catalog, &self.protocol)
    }

    pub fn overlay_state(&self) -> OverlayState {
        self.overlay.state()
    }
}

/// Cảnh đang chạy, đã đổi sang URL. Dùng chung cho command và publisher.
pub fn resolve_scene(
    scenes: &SceneService,
    catalog: &CatalogService,
    protocol: &PluginProtocol,
) -> ResolvedScene {
    scenes.resolved(&catalog.known_capabilities(), protocol)
}
