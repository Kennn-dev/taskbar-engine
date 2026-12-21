//! Trạng thái app mà command dùng (`tauri::State<AppState>`). Composition root dựng.

use std::sync::Arc;

use crate::application::catalog_service::CatalogService;
use crate::application::overlay_state::{self, OverlayState};
use crate::application::ports::{FontCatalog, SystemProbe};
use crate::application::scene_resolver::ResolvedScene;
use crate::application::scene_service::SceneService;
use crate::infrastructure::plugin_protocol::PluginProtocol;

pub struct AppState {
    pub catalog: Arc<CatalogService>,
    pub scenes: Arc<SceneService>,
    /// Cũng được `manage` riêng (`Arc<PluginProtocol>`) cho handler `tdpN`.
    /// Pool origin dùng chung lấy qua `protocol.pool()`.
    pub protocol: Arc<PluginProtocol>,
    pub probe: Arc<dyn SystemProbe>,
    pub fonts: Arc<dyn FontCatalog>,
}

impl AppState {
    pub fn resolved_scene(&self) -> ResolvedScene {
        resolve_scene(&self.scenes, &self.catalog, &self.protocol)
    }

    pub fn overlay_state(&self) -> OverlayState {
        overlay_state::current(self.probe.as_ref(), &self.scenes.global())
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
