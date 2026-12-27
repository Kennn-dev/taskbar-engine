//! Trạng thái app mà command dùng (`tauri::State<AppState>`). Composition root dựng.

use std::sync::Arc;

use crate::application::backup_service::BackupService;
use crate::application::catalog_service::CatalogService;
use crate::application::dev_reload::DevReloader;
use crate::application::global_control::GlobalControl;
use crate::application::instance_storage::InstanceStorage;
use crate::application::interaction_tracker::HitRegionQueue;
use crate::application::overlay_coordinator::{OverlayCoordinator, RefreshQueue};
use crate::application::overlay_state::OverlayState;
use crate::application::plugin_transfer::PluginTransfer;
use crate::application::ports::{
    FontCatalog, HighlightPublisher, LogFiles, MediaController, OverlayAudio,
};
use crate::application::scene_resolver::ResolvedScene;
use crate::application::scene_service::SceneService;
use crate::application::signal_registry::{SignalRegistry, SubscriptionQueue};
use crate::domain::signal::subscription::SubscriptionSet;
use crate::infrastructure::plugin_protocol::PluginProtocol;

pub struct AppState {
    pub catalog: Arc<CatalogService>,
    pub scenes: Arc<SceneService>,
    /// Import có kèm cấu hình, chia sẻ instance.
    pub transfer: PluginTransfer,
    /// Thư mục plugin đang viết: nạp, tự tải lại.
    pub dev: Arc<DevReloader>,
    /// File log của app (tab Dev).
    pub logs: Arc<dyn LogFiles>,
    /// Sao lưu, khôi phục.
    pub backup: BackupService,
    /// Lần này là lần đầu mở app trên máy.
    pub first_run: bool,
    /// Đổi cài đặt chung.
    pub global: GlobalControl,
    /// Viền quanh instance đang được sửa.
    pub highlight: Arc<dyn HighlightPublisher>,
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
    /// App nhạc đang phát (`media.control`).
    pub media: Arc<dyn MediaController>,
    /// Đường tiếng của trang overlay (`audio.play`).
    pub overlay_audio: Arc<dyn OverlayAudio>,
    /// Danh sách tín hiệu app biết. Bật/tắt luôn qua `subscriptions`.
    pub signals: Arc<SignalRegistry>,
    /// Tập tín hiệu overlay đang cần (`report_subscriptions`), cho thread `signal-registry`.
    pub subscriptions: SubscriptionQueue,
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

    /// Cửa sổ cài đặt tự mở lúc khởi động: lần đầu dùng app, hoặc app vừa khởi động lại để
    /// khôi phục dữ liệu. Các lần khác app chạy ẩn, mở cài đặt từ khay.
    pub fn opens_settings_at_start(&self) -> bool {
        self.first_run || self.backup.restarted()
    }

    /// Trang overlay bắt đầu nạp (lại): bỏ mọi thứ trang cũ đã báo lên. Trang mới tự báo
    /// lại; nếu nó hỏng thì click vẫn xuống taskbar và không provider nào chạy thừa.
    pub fn overlay_page_started(&self) {
        self.hit_regions.replace(Vec::new());
        self.subscriptions.replace(SubscriptionSet::default());
        self.overlay_audio.mute_soon();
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
