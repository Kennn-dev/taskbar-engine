//! Phần dựng của composition root: adapter → service → `AppState`. Tách khỏi `lib.rs`
//! để test được mà không cần Tauri (sink, đồng hồ, probe giả).

use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Weak};

use crate::application::backup_service::BackupService;
use crate::application::catalog_service::{CatalogDeps, CatalogService};
use crate::application::dev_reload::DevReloader;
use crate::application::errors::AppError;
use crate::application::global_control::GlobalControl;
use crate::application::instance_storage::InstanceStorage;
use crate::application::interaction_tracker::InteractionTracker;
use crate::application::overlay_coordinator::{OverlayCoordinator, RefreshQueue};
use crate::application::plugin_transfer::PluginTransfer;
use crate::application::ports::{
    AutostartControl, Clock, DevFolderWatch, EventPublisher, FontCatalog, LogFiles,
    MediaController, OverlayAudio, OverlaySurface, PluginProcessControl, PointerProbe,
    RestoreOutcome, SystemProbe,
};
use crate::application::scene_resolver::ResolvedScene;
use crate::application::scene_service::{SceneDeps, SceneService};
use crate::application::signal_registry::SignalRegistry;
use crate::domain::catalog::manifest::Manifest;
use crate::domain::shared::ids::{InstanceId, PluginId};
use crate::infrastructure::fs_asset_store::FsAssetStore;
use crate::infrastructure::fs_backup_store::FsBackupStore;
use crate::infrastructure::fs_plugin_repository::FsPluginRepository;
use crate::infrastructure::json_kv_store::JsonKvStore;
use crate::infrastructure::json_scene_repository::JsonSceneRepository;
use crate::infrastructure::plugin_protocol::{PluginProtocol, ProtocolLookup};
use crate::infrastructure::restore_swap::SwapDirs;
use crate::infrastructure::signals::{builtin_known, register_builtin, BuiltinDeps};
use crate::infrastructure::tauri_event_publisher::{EventSink, SceneFeed, TauriEventPublisher};
use crate::infrastructure::zip_package_reader::{
    ZipPackageReader, ZipPackageWriter, MAX_PACKAGE_BYTES, MAX_PACKAGE_FILES,
};
use crate::presentation::app_state::{resolve_scene, AppState};

/// Adapter chạm hệ điều hành (Win32, WebView2). Test và Linux dùng bản giả.
pub struct Platform {
    pub probe: Arc<dyn SystemProbe>,
    pub surface: Arc<dyn OverlaySurface>,
    pub pointer: Arc<dyn PointerProbe>,
    pub fonts: Arc<dyn FontCatalog>,
    pub processes: Arc<dyn PluginProcessControl>,
    pub autostart: Arc<dyn AutostartControl>,
    pub dev_folders: Arc<dyn DevFolderWatch>,
    pub logs: Arc<dyn LogFiles>,
    pub media: Arc<dyn MediaController>,
    pub overlay_audio: Arc<dyn OverlayAudio>,
}

/// Mọi adapter app cần. Bản thật: `on_disk` + `TauriSink` + đồng hồ/`Platform` thật.
pub struct Adapters {
    pub plugins: Arc<FsPluginRepository>,
    pub reader: Arc<ZipPackageReader>,
    pub scenes: Arc<JsonSceneRepository>,
    pub assets: Arc<FsAssetStore>,
    pub kv: Arc<JsonKvStore>,
    pub backup: Arc<FsBackupStore>,
    /// Dữ liệu vừa được thay lúc mở app (khôi phục từ file sao lưu).
    pub restored: Option<RestoreOutcome>,
    pub sink: Arc<dyn EventSink>,
    pub clock: Arc<dyn Clock>,
    pub platform: Platform,
}

impl Adapters {
    /// Adapter file trong thư mục dữ liệu của app:
    /// `plugins/`, `staging/`, `instances/<id>/{files,storage}`, `plugin-data/`,
    /// `app-data.json`, `restore/` ở gốc. Đang chờ khôi phục thì dữ liệu được thay ở đây.
    /// `builtin`: thư mục plugin đi kèm app (ngoài thư mục dữ liệu, chỉ đọc).
    pub fn on_disk(
        data: &Path,
        builtin: Option<PathBuf>,
        sink: Arc<dyn EventSink>,
        clock: Arc<dyn Clock>,
        platform: Platform,
    ) -> io::Result<Self> {
        std::fs::create_dir_all(data)?;
        // Phải trước mọi adapter khác: chúng đọc dữ liệu ngay khi dựng.
        let restored = SwapDirs::new(data).apply_pending();
        let reader =
            ZipPackageReader::new(data.join("staging"), MAX_PACKAGE_BYTES, MAX_PACKAGE_FILES);
        // Gói tạm của lần chạy trước (app tắt giữa lúc xem trước) không còn ai dùng.
        reader.clean_staging();
        let mut plugins = FsPluginRepository::new(data.join("plugins"))?;
        match builtin {
            Some(dir) => plugins = plugins.with_builtin(dir),
            None => tracing::warn!("không tìm thấy thư mục plugin có sẵn"),
        }
        Ok(Self {
            plugins: Arc::new(plugins),
            reader: Arc::new(reader),
            scenes: Arc::new(JsonSceneRepository::new(data)),
            assets: Arc::new(FsAssetStore::new(data.join("instances"))),
            kv: Arc::new(JsonKvStore::new(
                data.join("instances"),
                data.join("plugin-data"),
            )),
            backup: Arc::new(FsBackupStore::new(data)),
            restored,
            sink,
            clock,
            platform,
        })
    }
}

/// Dựng service theo thứ tự: publisher (chưa nối) → catalog → scenes → protocol →
/// nối publisher. Publisher và lookup giữ `Weak` tới service để không tạo vòng `Arc`.
pub fn build(a: Adapters) -> AppState {
    let os = a.platform;
    let first_run = a.plugins.first_run_plugins();
    let publisher = Arc::new(TauriEventPublisher::new(a.sink));
    let events: Arc<dyn EventPublisher> = publisher.clone();
    let catalog = Arc::new(CatalogService::new(
        builtin_known(),
        CatalogDeps {
            repo: a.plugins,
            reader: a.reader,
            writer: Arc::new(ZipPackageWriter::new(MAX_PACKAGE_BYTES, MAX_PACKAGE_FILES)),
            events: events.clone(),
            clock: a.clock.clone(),
        },
    ));
    let scenes = Arc::new(SceneService::new(SceneDeps {
        repo: a.scenes,
        assets: a.assets.clone(),
        plugins: catalog.clone(),
        events: events.clone(),
        processes: os.processes,
    }));
    let storage = Arc::new(InstanceStorage::new(a.kv, scenes.clone()));
    let dev = Arc::new(DevReloader::new(
        catalog.clone(),
        scenes.clone(),
        storage.clone(),
        os.dev_folders.clone(),
        events,
    ));
    let first_run = scenes.seed_first_run(&first_run);
    let protocol = Arc::new(PluginProtocol::new(Arc::new(Lookup {
        catalog: Arc::downgrade(&catalog),
        scenes: Arc::downgrade(&scenes),
        assets: a.assets,
    })));
    let overlay = Arc::new(OverlayCoordinator::new(
        os.probe,
        os.surface.clone(),
        publisher.clone(),
        scenes.clone(),
    ));
    let overlay_queue = overlay.clone().spawn();
    let hit_regions =
        InteractionTracker::new(os.pointer, overlay.clone(), os.surface, publisher.clone()).spawn();
    let mut signals = SignalRegistry::new(a.clock.clone(), publisher.clone());
    register_builtin(
        &mut signals,
        &BuiltinDeps {
            overlay: overlay.clone(),
            clock: a.clock,
        },
    );
    let signals = Arc::new(signals);
    let subscriptions = signals.clone().spawn();
    publisher.connect(Arc::new(Feed {
        catalog: Arc::downgrade(&catalog),
        scenes: Arc::downgrade(&scenes),
        protocol: Arc::downgrade(&protocol),
        overlay: overlay_queue.clone(),
        dev: Arc::downgrade(&dev),
    }));
    let weak = Arc::downgrade(&dev);
    os.dev_folders.connect(Box::new(move |dir| {
        if let Some(dev) = weak.upgrade() {
            dev.changed(dir);
        }
    }));
    dev.sync_watches();
    AppState {
        dev,
        logs: os.logs,
        media: os.media,
        overlay_audio: os.overlay_audio,
        transfer: PluginTransfer::new(catalog.clone(), scenes.clone(), storage.clone()),
        global: GlobalControl::new(scenes.clone(), os.autostart),
        highlight: publisher,
        backup: BackupService::new(a.backup, scenes.clone(), a.restored),
        first_run,
        catalog,
        scenes,
        storage,
        protocol,
        overlay,
        overlay_queue,
        fonts: os.fonts,
        signals,
        subscriptions,
        hit_regions,
    }
}

/// Thư mục plugin đi kèm app: bản debug đọc thẳng `plugins/builtin` trong repo (sửa file,
/// mở lại app là thấy), bản phát hành đọc bản chép trong thư mục tài nguyên. `None` khi
/// không biết thư mục tài nguyên ở đâu: app chạy như không có plugin có sẵn.
pub fn builtin_plugins_dir(resources: Option<PathBuf>) -> Option<PathBuf> {
    #[cfg(debug_assertions)]
    {
        let _ = resources;
        Some(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../plugins/builtin"))
    }
    #[cfg(not(debug_assertions))]
    {
        resources.map(|r| r.join("plugins"))
    }
}

/// Bản debug: nạp plugin gỡ lỗi từ thư mục dev và bảo đảm cảnh đang chạy có nó.
pub fn dev_bootstrap(state: &AppState, dir: &Path) -> Result<(), AppError> {
    let summary = state.catalog.register_dev_folder(dir)?;
    let id = PluginId::parse(&summary.id)?;
    let has = state
        .scenes
        .snapshot()
        .active_scene()
        .instances()
        .iter()
        .any(|i| i.plugin_id() == &id);
    if !has {
        state.scenes.add_instance(&id)?;
    }
    Ok(())
}

/// Thư mục plugin gỡ lỗi trong repo (chỉ dùng ở debug build).
#[cfg(debug_assertions)]
pub fn debug_plugin_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../plugins-dev/debug")
}

struct Lookup {
    catalog: Weak<CatalogService>,
    scenes: Weak<SceneService>,
    assets: Arc<FsAssetStore>,
}

impl ProtocolLookup for Lookup {
    fn plugin(&self, id: &PluginId) -> Option<(PathBuf, Manifest)> {
        let catalog = self.catalog.upgrade()?;
        let dir = catalog.dir_of(id)?;
        let manifest = catalog.get(id)?.manifest().clone();
        Some((dir, manifest))
    }
    fn instance_owner(&self, id: &InstanceId) -> Option<PluginId> {
        self.scenes.upgrade()?.instance_owner(id)
    }
    fn user_files_dir(&self, id: &InstanceId) -> Option<PathBuf> {
        Some(self.assets.files_dir(id))
    }
}

struct Feed {
    catalog: Weak<CatalogService>,
    scenes: Weak<SceneService>,
    protocol: Weak<PluginProtocol>,
    overlay: RefreshQueue,
    dev: Weak<DevReloader>,
}

impl SceneFeed for Feed {
    fn resolved_scene(&self) -> Option<ResolvedScene> {
        // Lúc đang dựng (chưa có protocol) thì chưa có gì để gửi.
        let (scenes, catalog, protocol) = (
            self.scenes.upgrade()?,
            self.catalog.upgrade()?,
            self.protocol.upgrade()?,
        );
        Some(resolve_scene(&scenes, &catalog, &protocol))
    }
    fn catalog_changed(&self) {
        if let Some(dev) = self.dev.upgrade() {
            dev.sync_watches();
        }
        if let Some(scenes) = self.scenes.upgrade() {
            if let Err(e) = scenes.on_catalog_changed() {
                tracing::warn!(error = ?e, "không đối chiếu được cảnh sau khi catalog đổi");
            }
        }
    }
    fn global_changed(&self) {
        // Chỉ gửi tín hiệu: thread coordinator gọi Win32, người gọi không bị chặn.
        self.overlay.refresh();
    }
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;
    use std::sync::{Arc, Mutex};

    use serde_json::Value;

    use super::*;
    use crate::application::instance_storage::StorageScope;
    use crate::application::ports::{Clock, SystemProbe};
    use crate::domain::display::geometry::{Dpi, ScreenRect, TaskbarGeometry};
    use crate::infrastructure::tauri_event_publisher::EventSink;
    use crate::infrastructure::test_support::TempDir;

    #[derive(Default)]
    struct Sink(Mutex<Vec<(String, Value)>>);
    impl EventSink for Sink {
        fn emit(&self, name: &str, payload: Value) {
            self.0.lock().unwrap().push((name.to_owned(), payload));
        }
    }

    struct Clock0;
    impl Clock for Clock0 {
        fn now_ms(&self) -> u64 {
            0
        }
    }

    struct Probe;
    impl SystemProbe for Probe {
        fn taskbar(&self) -> Option<TaskbarGeometry> {
            Some(TaskbarGeometry {
                rect: ScreenRect::new(0, 1032, 1920, 48),
                monitor: ScreenRect::new(0, 0, 1920, 1080),
                dpi: Dpi::new(96),
                autohide: false,
            })
        }
    }

    #[derive(Default)]
    struct Surface(Mutex<Vec<String>>);
    impl crate::application::ports::OverlaySurface for Surface {
        fn place(&self, _g: &crate::domain::display::geometry::OverlayGeometry) -> bool {
            self.0.lock().unwrap().push("place".into());
            true
        }
        fn set_click_through(&self, on: bool) {
            self.0.lock().unwrap().push(format!("through {on}"));
        }
        fn reassert_topmost(&self) {}
        fn show(&self, v: bool) {
            self.0.lock().unwrap().push(format!("show {v}"));
        }
    }

    /// Chuột đứng yên giữa taskbar (960, 1050).
    struct Pointer;
    impl PointerProbe for Pointer {
        fn pointer(&self) -> Option<crate::application::ports::PointerState> {
            Some(crate::application::ports::PointerState {
                x: 960,
                y: 1050,
                button_down: false,
            })
        }
    }

    /// Ghi lệnh giết vào cùng nhật ký với event, để test thấy thứ tự.
    struct NoProcs(Arc<Sink>);
    impl PluginProcessControl for NoProcs {
        fn kill_renderer_of(
            &self,
            p: &PluginId,
        ) -> Result<crate::application::ports::KillOutcome, AppError> {
            let mut log = self.0 .0.lock().unwrap();
            log.push(("kill".into(), p.as_str().into()));
            Err(AppError::new(
                crate::application::errors::AppErrorCode::RendererKillFailed,
            ))
        }
    }

    struct NoAudio;
    impl crate::application::ports::MediaController for NoAudio {
        fn control(&self, _a: crate::application::ports::MediaAction) -> Result<bool, AppError> {
            Ok(false)
        }
    }
    impl crate::application::ports::OverlayAudio for NoAudio {
        fn mute_soon(&self) {}
        fn set_muted(&self, _muted: bool) -> Result<(), AppError> {
            Ok(())
        }
    }

    struct NoFonts;
    impl crate::application::ports::FontCatalog for NoFonts {
        fn families(&self) -> Vec<String> {
            Vec::new()
        }
    }

    fn debug_dir() -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../plugins-dev/debug")
    }

    fn build_in(tmp: &TempDir, sink: Arc<Sink>) -> AppState {
        build_with(tmp, sink, Arc::new(Surface::default()))
    }

    fn build_with(tmp: &TempDir, sink: Arc<Sink>, surface: Arc<Surface>) -> AppState {
        build_at(tmp.path(), sink, surface)
    }

    /// Hầu hết test không cần plugin có sẵn: trỏ vào thư mục không tồn tại.
    fn build_at(data: &Path, sink: Arc<Sink>, surface: Arc<Surface>) -> AppState {
        build_full(data, None, sink, surface)
    }

    fn build_full(
        data: &Path,
        builtin: Option<PathBuf>,
        sink: Arc<Sink>,
        surface: Arc<Surface>,
    ) -> AppState {
        build_watched(data, builtin, sink, surface, Arc::new(Watch::default()))
    }

    /// Watcher giả: nhớ thư mục đang theo dõi, test tự bấm "file vừa đổi".
    #[derive(Default)]
    struct Watch {
        dirs: Mutex<Vec<PathBuf>>,
        cb: std::sync::OnceLock<crate::application::ports::FolderChanged>,
    }
    impl DevFolderWatch for Watch {
        fn connect(&self, f: crate::application::ports::FolderChanged) {
            assert!(self.cb.set(f).is_ok());
        }
        fn watch_only(&self, dirs: &[PathBuf]) {
            *self.dirs.lock().unwrap() = dirs.to_vec();
        }
    }

    struct NoLogs;
    impl LogFiles for NoLogs {
        fn tail(&self) -> String {
            String::new()
        }
        fn open_folder(&self) -> Result<(), AppError> {
            Ok(())
        }
    }

    fn build_watched(
        data: &Path,
        builtin: Option<PathBuf>,
        sink: Arc<Sink>,
        surface: Arc<Surface>,
        watch: Arc<Watch>,
    ) -> AppState {
        let processes = Arc::new(NoProcs(sink.clone()));
        build(
            Adapters::on_disk(
                data,
                builtin,
                sink,
                Arc::new(Clock0),
                Platform {
                    probe: Arc::new(Probe),
                    surface,
                    pointer: Arc::new(Pointer),
                    fonts: Arc::new(NoFonts),
                    processes,
                    autostart: Arc::new(NoAutostart),
                    dev_folders: watch,
                    logs: Arc::new(NoLogs),
                    media: Arc::new(NoAudio),
                    overlay_audio: Arc::new(NoAudio),
                },
            )
            .unwrap(),
        )
    }

    /// Chờ tới khi sink có đủ `n` event `overlay-state` (thread coordinator chạy riêng).
    fn wait_overlay_states(sink: &Sink, n: usize) -> Vec<Value> {
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
        loop {
            let got: Vec<Value> = sink
                .0
                .lock()
                .unwrap()
                .iter()
                .filter(|(k, _)| k == "overlay-state")
                .map(|(_, v)| v.clone())
                .collect();
            if got.len() >= n || std::time::Instant::now() > deadline {
                return got;
            }
            std::thread::sleep(std::time::Duration::from_millis(5));
        }
    }

    #[test]
    fn global_change_refreshes_overlay_through_queue() {
        let tmp = TempDir::new("composition-overlay");
        let sink = Arc::new(Sink::default());
        let state = build_in(&tmp, sink.clone());
        state.overlay_queue.refresh();
        let first = wait_overlay_states(&sink, 1);
        assert_eq!(first.len(), 1);
        assert_eq!(first[0]["visible"], true);

        let g = crate::domain::scene::global_settings::GlobalSettings {
            enabled: false,
            ..state.scenes.global()
        };
        state.scenes.update_global(g).unwrap();
        let all = wait_overlay_states(&sink, 2);
        assert_eq!(all.len(), 2, "đổi cài đặt chung phải làm mới overlay");
        assert_eq!(all[1]["visible"], false);
        assert!(!state.overlay_state().visible);
    }

    struct NoAutostart;
    impl AutostartControl for NoAutostart {
        fn is_enabled(&self) -> Result<bool, AppError> {
            Ok(false)
        }
        fn set(&self, _on: bool) -> Result<(), AppError> {
            Ok(())
        }
    }

    #[test]
    fn plugin_switched_off_stays_off_after_restart() {
        let tmp = TempDir::new("composition-start");
        let id = {
            let state = build_in(&tmp, Arc::new(Sink::default()));
            dev_bootstrap(&state, &debug_dir()).unwrap();
            let id = *state.scenes.snapshot().active_scene().instances()[0].id();
            assert_eq!(state.resolved_scene().instances.len(), 1);
            state.scenes.set_enabled(&id, false).unwrap();
            id
        };
        let state = build_in(&tmp, Arc::new(Sink::default()));
        dev_bootstrap(&state, &debug_dir()).unwrap();
        assert!(state.resolved_scene().instances.is_empty());
        state.scenes.set_enabled(&id, true).unwrap();
        drop(state);
        let state = build_in(&tmp, Arc::new(Sink::default()));
        dev_bootstrap(&state, &debug_dir()).unwrap();
        assert_eq!(state.resolved_scene().instances.len(), 1);
    }

    #[test]
    fn highlight_reaches_overlay() {
        let tmp = TempDir::new("composition-highlight");
        let sink = Arc::new(Sink::default());
        let state = build_in(&tmp, sink.clone());
        let id = InstanceId::from_uuid(uuid::Uuid::from_bytes([7; 16]));
        state.highlight.highlight(Some(&id));
        state.highlight.highlight(None);
        let got: Vec<Value> = sink
            .0
            .lock()
            .unwrap()
            .iter()
            .filter(|(n, _)| n == "highlight-instance")
            .map(|(_, v)| v["instanceId"].clone())
            .collect();
        assert_eq!(got, vec![Value::from(id.to_string()), Value::Null]);
    }

    #[test]
    fn reload_keeps_old_on_invalid_manifest() {
        let tmp = TempDir::new("composition-dev");
        let sink = Arc::new(Sink::default());
        let watch = Arc::new(Watch::default());
        let state = build_watched(
            &tmp.path().join("data"),
            None,
            sink.clone(),
            Arc::new(Surface::default()),
            watch.clone(),
        );
        let dir = tmp.path().join("plugin");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("index.html"), "x").unwrap();
        let manifest = |id: &str, name: &str| {
            let m = serde_json::json!({
                "id": id, "name": name, "version": "1.0.0", "apiVersion": 1,
                "entry": "index.html", "layout": { "default": "full" }
            });
            std::fs::write(dir.join("manifest.json"), m.to_string()).unwrap();
        };
        manifest("dev.a", "Một");
        state.dev.load(&dir).unwrap();
        assert_eq!(watch.dirs.lock().unwrap().len(), 1, "nạp xong là theo dõi");
        let watched = watch.dirs.lock().unwrap()[0].clone();
        let id = PluginId::parse("dev.a").unwrap();
        let inst = state.scenes.add_instance(&id).unwrap();
        state.scenes.mark_failed(&inst).unwrap();
        assert!(state.resolved_scene().instances.is_empty());

        sink.0.lock().unwrap().clear();
        let reloads = || {
            let e = sink.0.lock().unwrap();
            e.iter().filter(|(n, _)| n == "plugin-reloaded").count()
        };
        let name = || {
            let p = state.catalog.get(&id).unwrap();
            p.manifest()
                .name()
                .get(crate::domain::shared::localized::Lang::Vi)
        };
        let change = || watch.cb.get().unwrap()(&watched);

        // Đang gõ dở manifest, hoặc đổi id: bản cũ còn nguyên, overlay không bị dựng lại.
        std::fs::write(dir.join("manifest.json"), "{").unwrap();
        change();
        manifest("dev.b", "Khác");
        change();
        assert_eq!((reloads(), name().as_str()), (0, "Một"));

        // Nạp thư mục khác cùng id, cùng version: overlay phải dựng lại dù URL như cũ.
        manifest("dev.a", "Một");
        let other = tmp.path().join("plugin2");
        std::fs::create_dir_all(&other).unwrap();
        for f in ["index.html", "manifest.json"] {
            std::fs::copy(dir.join(f), other.join(f)).unwrap();
        }
        sink.0.lock().unwrap().clear();
        state.dev.load(&other).unwrap();
        assert_eq!(reloads(), 1);
        assert_eq!(
            state.resolved_scene().instances.len(),
            1,
            "instance lỗi chạy lại"
        );
        // Renderer có thể đang treo: phải giết trước khi overlay dựng iframe mới.
        let order: Vec<String> = {
            let e = sink.0.lock().unwrap();
            e.iter().map(|(n, _)| n.to_string()).collect()
        };
        let at = |n: &str| order.iter().position(|x| x == n).unwrap();
        assert!(at("kill") < at("plugin-reloaded"));
        state.dev.load(&dir).unwrap();
        state.scenes.mark_failed(&inst).unwrap();
        sink.0.lock().unwrap().clear();

        // Hợp lệ: nhận bản mới, báo overlay, và instance từng lỗi chạy lại.
        manifest("dev.a", "Hai");
        change();
        assert_eq!((reloads(), name().as_str()), (1, "Hai"));
        assert_eq!(state.resolved_scene().instances.len(), 1);

        state.catalog.remove(&id).unwrap();
        assert!(
            watch.dirs.lock().unwrap().is_empty(),
            "gỡ thì thôi theo dõi"
        );
    }

    #[test]
    fn composition_builds_with_fakes() {
        let tmp = TempDir::new("composition");
        let sink = Arc::new(Sink::default());
        let state = build_in(&tmp, sink.clone());
        assert!(state.resolved_scene().instances.is_empty());

        dev_bootstrap(&state, &debug_dir()).unwrap();
        let scene = state.resolved_scene();
        assert_eq!(scene.instances.len(), 1);
        let inst = &scene.instances[0];
        assert_eq!(inst.plugin_id, "dev.debug");
        assert_eq!(inst.entry_url, "http://tdp0.localhost/p/index.html?v=0.1.0");
        assert_eq!(inst.signals.len(), 8);
        // Ảnh mặc định trong gói thành URL cùng origin.
        assert_eq!(
            inst.settings["picture"],
            Value::String("http://tdp0.localhost/p/dot.png".into())
        );

        // Publisher đã nối: thêm instance → overlay nhận `scene-changed` có instance đó.
        let events = sink.0.lock().unwrap();
        let (_, last) = events
            .iter()
            .rev()
            .find(|(n, _)| n == "scene-changed")
            .expect("có scene-changed");
        assert_eq!(last["instances"][0]["pluginId"], "dev.debug");
        assert!(events.iter().any(|(n, _)| n == "catalog-changed"));
    }

    /// Gói lạ có `settings` tùy ý và kèm cấu hình, nên cài xong là có instance.
    fn hostile_zip(tmp: &TempDir, settings: Value, preset: &str) -> PathBuf {
        use crate::application::ports::{ExtraContent, ExtraFile, PackageWriter};
        let src = tmp.path().join("la");
        std::fs::create_dir_all(&src).unwrap();
        let manifest = serde_json::json!({
            "id": "la.la", "name": "Lạ", "version": "1.0.0", "apiVersion": 1,
            "entry": "index.html", "layout": { "default": "full" }, "settings": settings
        });
        std::fs::write(src.join("manifest.json"), manifest.to_string()).unwrap();
        std::fs::write(src.join("index.html"), "x").unwrap();
        let zip = tmp.path().join("la.zip");
        let preset = ExtraFile {
            name: "instance.json".into(),
            content: ExtraContent::Bytes(preset.as_bytes().to_vec()),
        };
        ZipPackageWriter::new(MAX_PACKAGE_BYTES, MAX_PACKAGE_FILES)
            .write(&src, &[preset], &zip)
            .unwrap();
        zip
    }

    #[test]
    fn hostile_package_never_makes_app_data_unreadable() {
        // Khóa mà `serde_json` hiểu là JSON thô khi đọc lại (feature `raw_value`).
        const RAW: &str = "$serde_json::private::RawValue";
        let map = |default: Value| serde_json::json!([{ "key": "m", "type": "map", "label": "M", "default": default }]);
        let mut cases = vec![
            (
                "khóa RawValue".to_owned(),
                false,
                serde_json::json!([{ "key": RAW, "type": "text", "label": "R", "default": "xin chao" }]),
            ),
            (
                "RawValue trong default".to_owned(),
                false,
                map(serde_json::json!({ "a": 1, RAW: "xin chao" })),
            ),
        ];
        for depth in [10usize, 32, 33, 40, 118, 121, 122] {
            let mut v = serde_json::json!(1);
            for _ in 0..depth {
                v = Value::Array(vec![v]);
            }
            cases.push((format!("độ sâu {depth}"), depth <= 32, map(v)));
        }
        for (case, accepted, settings) in cases {
            let tmp = TempDir::new("composition-deep");
            let zip = hostile_zip(&tmp, settings, "{}");
            let data = tmp.path().join("data");
            let open = || {
                let sink = Arc::new(Sink::default());
                build_at(&data, sink, Arc::new(Surface::default()))
            };
            let before = {
                let state = open();
                dev_bootstrap(&state, &debug_dir()).unwrap();
                if let Ok(p) = state.catalog.preview_import(&zip) {
                    state.transfer.confirm_import(&p.preview_id, true).unwrap();
                }
                state.scenes.snapshot().active_scene().instances().len()
            };
            assert_eq!(before, if accepted { 2 } else { 1 }, "{case}");
            let after = open().scenes.snapshot().active_scene().instances().len();
            assert_eq!(after, before, "{case}: mất dữ liệu cảnh");
        }
    }

    #[test]
    fn hostile_preset_cannot_bloat_app_data() {
        let tmp = TempDir::new("composition-big");
        let settings = serde_json::json!([
            { "key": "t", "type": "text", "label": "T", "default": "a" },
            { "key": "f", "type": "font", "label": "F", "default": "Arial" }
        ]);
        let big = "x".repeat(400_000);
        let preset = serde_json::json!({ "values": { "t": big, "f": big } });
        let zip = hostile_zip(&tmp, settings.clone(), &preset.to_string());
        let data = tmp.path().join("data");
        let state = build_at(
            &data,
            Arc::new(Sink::default()),
            Arc::new(Surface::default()),
        );
        import(&state, &zip);
        let len = std::fs::metadata(data.join("app-data.json")).unwrap().len();
        assert!(len < 100_000, "app-data.json: {len} byte");

        // Cấu hình lớn quá trần thì bỏ qua cả file, plugin vẫn cài được.
        let huge = serde_json::json!({ "values": { "t": "x".repeat(2_000_000) } });
        let zip = hostile_zip(&tmp, settings, &huge.to_string());
        let other = build_in(&TempDir::new("composition-big2"), Arc::new(Sink::default()));
        assert!(!other.catalog.preview_import(&zip).unwrap().has_preset);
    }

    #[test]
    fn plugin_stays_installed_when_preset_cannot_be_saved() {
        let tmp = TempDir::new("composition-preset-fail");
        let zip = hostile_zip(&tmp, serde_json::json!([]), "{}");
        let data = tmp.path().join("data");
        let state = build_at(
            &data,
            Arc::new(Sink::default()),
            Arc::new(Surface::default()),
        );
        // Chặn việc lưu cảnh sau khi đã cài: `app-data.json` thành thư mục.
        let p = state.catalog.preview_import(&zip).unwrap();
        let _ = std::fs::remove_file(data.join("app-data.json"));
        std::fs::create_dir_all(data.join("app-data.json/x")).unwrap();
        let done = state.transfer.confirm_import(&p.preview_id, true).unwrap();
        assert_eq!(done.instance_id, None);
        assert!(done.add_failed);
        assert_eq!(state.catalog.list().len(), 1);
    }

    fn write_plugin(dir: &Path, version: &str) {
        std::fs::create_dir_all(dir).unwrap();
        std::fs::write(
            dir.join("manifest.json"),
            serde_json::json!({
                "id": "nhat.snow", "name": "Tuyết", "version": version, "apiVersion": 1,
                "entry": "index.html",
                "layout": { "default": "full", "allowed": ["full", "region"],
                    "defaultRegion": { "from": 0.0, "to": 0.5 } },
                "settings": [
                    { "key": "n", "type": "number", "label": "N", "default": 1 },
                    { "key": "pic", "type": "image", "label": "P" }
                ]
            })
            .to_string(),
        )
        .unwrap();
        std::fs::write(dir.join("index.html"), "x").unwrap();
    }

    fn zip_of(dir: &Path, out: &Path) {
        use crate::application::ports::PackageWriter;
        ZipPackageWriter::new(MAX_PACKAGE_BYTES, MAX_PACKAGE_FILES)
            .write(dir, &[], out)
            .unwrap();
    }

    fn import(state: &AppState, zip: &Path) -> crate::application::plugin_transfer::ImportDone {
        let p = state.catalog.preview_import(zip).unwrap();
        state
            .transfer
            .confirm_import(&p.preview_id, p.has_preset)
            .unwrap()
    }

    #[test]
    fn export_instance_roundtrip_recreates_instance_with_values() {
        use crate::domain::scene::layout::Layout;
        let tmp = TempDir::new("composition-transfer");
        let (src, plain) = (tmp.path().join("src"), tmp.path().join("plain.zip"));
        write_plugin(&src, "1.0.0");
        zip_of(&src, &plain);
        let photo = tmp.path().join("photo.png");
        std::fs::write(&photo, "ảnh của tôi").unwrap();
        let shared = tmp.path().join("shared.zip");

        // Máy người gửi.
        let a_dir = TempDir::new("composition-transfer-a");
        let a = build_in(&a_dir, Arc::new(Sink::default()));
        let done = import(&a, &plain);
        assert_eq!(done.plugin_id, "nhat.snow");
        assert_eq!(done.instance_id, None, "gói thường không tự thêm instance");
        let id = a
            .scenes
            .add_instance(&PluginId::parse("nhat.snow").unwrap())
            .unwrap();
        let patch = serde_json::json!({ "n": 42 });
        a.scenes
            .update_values(&id, patch.as_object().unwrap())
            .unwrap();
        a.scenes.set_instance_image(&id, "pic", &photo).unwrap();
        let layout = Layout::region(0.25, 0.75, 2.0).unwrap();
        a.scenes.set_layout(&id, layout).unwrap();
        a.transfer.export_instance(&id, &shared).unwrap();

        // Máy người nhận.
        let b_dir = TempDir::new("composition-transfer-b");
        let b = build_in(&b_dir, Arc::new(Sink::default()));
        let got = import(&b, &shared).instance_id.expect("có instance mới");
        let book = b.scenes.snapshot();
        let i = book.active_scene().instance(&got).unwrap();
        assert_eq!(i.values().get("n").and_then(Value::as_f64), Some(42.0));
        assert_eq!(*i.layout(), layout);
        let file = i.values().user_files().pop().expect("có ảnh riêng");
        let copied = b_dir
            .path()
            .join("instances")
            .join(got.to_string())
            .join("files")
            .join(file);
        assert_eq!(std::fs::read_to_string(copied).unwrap(), "ảnh của tôi");

        // Người nhận xuất riêng plugin: không kèm cấu hình và ảnh của người gửi.
        let again = tmp.path().join("again.zip");
        let pid = PluginId::parse("nhat.snow").unwrap();
        b.catalog.export(&pid, &[], &again).unwrap();
        let c_dir = TempDir::new("composition-transfer-c");
        let c = build_in(&c_dir, Arc::new(Sink::default()));
        assert_eq!(import(&c, &again).instance_id, None);
        assert!(!c_dir
            .path()
            .join("plugins/nhat.snow/instance-files")
            .exists());
    }

    /// Hai tác phẩm làm bằng cùng một plugin: người nhận đã có plugin vẫn nhận được cái thứ hai.
    #[test]
    fn shared_setups_of_an_installed_plugin_are_added_without_reinstalling() {
        let tmp = TempDir::new("composition-setups");
        let (src, plain) = (tmp.path().join("src"), tmp.path().join("plain.zip"));
        write_plugin(&src, "1.0.0");
        zip_of(&src, &plain);
        let pid = PluginId::parse("nhat.snow").unwrap();
        let a_dir = TempDir::new("composition-setups-a");
        let a = build_in(&a_dir, Arc::new(Sink::default()));
        import(&a, &plain);
        let share = |n: i64| {
            let photo = tmp.path().join(format!("{n}.gif"));
            std::fs::write(&photo, format!("tranh {n}")).unwrap();
            let id = a.scenes.add_instance(&pid).unwrap();
            let patch = serde_json::json!({ "n": n });
            a.scenes
                .update_values(&id, patch.as_object().unwrap())
                .unwrap();
            a.scenes.add_images(&id, &[photo]).unwrap();
            let zip = tmp.path().join(format!("shared-{n}.zip"));
            a.transfer.export_instance(&id, &zip).unwrap();
            zip
        };
        let (one, two, three) = (share(1), share(2), share(3));

        let b_dir = TempDir::new("composition-setups-b");
        let b = build_in(&b_dir, Arc::new(Sink::default()));
        // Xem trước hai gói cùng lúc, khi máy chưa có plugin.
        let p1 = b.catalog.preview_import(&one).unwrap();
        let p2 = b.catalog.preview_import(&two).unwrap();
        assert!(!p1.setup_only && !p2.setup_only);
        b.transfer.confirm_import(&p1.preview_id, true).unwrap();
        b.transfer.confirm_import(&p2.preview_id, true).unwrap();
        // Rồi một gói nữa, khi đã có plugin.
        let p3 = b.catalog.preview_import(&three).unwrap();
        assert!(p3.setup_only);
        assert_eq!(p3.current_version.as_deref(), Some("1.0.0"));
        assert_eq!(p3.new_capabilities, vec![]);
        let got = b.transfer.confirm_import(&p3.preview_id, true).unwrap();
        assert!(got.instance_id.is_some() && !got.add_failed);

        let book = b.scenes.snapshot();
        let arts: Vec<String> = book
            .active_scene()
            .instances()
            .iter()
            .map(|i| {
                let file = i.values().user_files().pop().expect("có ảnh riêng");
                let dir = b_dir.path().join("instances").join(i.id().to_string());
                std::fs::read_to_string(dir.join("files").join(file)).unwrap()
            })
            .collect();
        assert_eq!(arts, ["tranh 1", "tranh 2", "tranh 3"]);
        // Tên của từng bản đi theo gói.
        let names: Vec<&str> = book
            .active_scene()
            .instances()
            .iter()
            .map(|i| i.label().unwrap().as_str())
            .collect();
        assert_eq!(names, ["1", "2", "3"]);
        // Gói thường cùng version vẫn bị từ chối.
        assert_eq!(
            b.catalog.preview_import(&plain).unwrap_err().code,
            crate::application::errors::AppErrorCode::VersionNotHigher
        );
    }

    #[test]
    fn plugin_update_changes_entry_url_so_overlay_reloads() {
        let tmp = TempDir::new("composition-update");
        let state = build_in(&tmp, Arc::new(Sink::default()));
        let src = tmp.path().join("src");
        let zip = tmp.path().join("p.zip");
        write_plugin(&src, "1.0.0");
        zip_of(&src, &zip);
        import(&state, &zip);
        state
            .scenes
            .add_instance(&PluginId::parse("nhat.snow").unwrap())
            .unwrap();
        let before = state.resolved_scene().instances[0].entry_url.clone();
        write_plugin(&src, "1.1.0");
        zip_of(&src, &zip);
        import(&state, &zip);
        let after = state.resolved_scene().instances[0].entry_url.clone();
        assert_ne!(before, after);
        let path = after.strip_prefix("http://tdp0.localhost").unwrap();
        assert_eq!(state.protocol.handle(0, path).status, 200);
    }

    #[test]
    fn plugin_update_runs_failed_instances_again() {
        let tmp = TempDir::new("composition-update-retry");
        let state = build_in(&tmp, Arc::new(Sink::default()));
        let src = tmp.path().join("src");
        let zip = tmp.path().join("p.zip");
        write_plugin(&src, "1.0.0");
        zip_of(&src, &zip);
        import(&state, &zip);
        let id = PluginId::parse("nhat.snow").unwrap();
        let inst = state.scenes.add_instance(&id).unwrap();
        state.scenes.mark_failed(&inst).unwrap();
        write_plugin(&src, "1.1.0");
        zip_of(&src, &zip);
        import(&state, &zip);
        assert_eq!(shown(&state), ["nhat.snow"]);
    }

    #[test]
    fn protocol_serves_debug_plugin_after_build() {
        let tmp = TempDir::new("composition-protocol");
        let state = build_in(&tmp, Arc::new(Sink::default()));
        dev_bootstrap(&state, &debug_dir()).unwrap();
        state.resolved_scene();
        let res = state.protocol.handle(0, "/p/data.json");
        assert_eq!(res.status, 200);
        let csp = res
            .headers
            .iter()
            .find(|(k, _)| k == "Content-Security-Policy")
            .map(|(_, v)| v.clone())
            .unwrap();
        assert!(csp.contains("connect-src 'self' http://tdp0.localhost"));
    }

    #[test]
    fn storage_persists_across_restarts_and_goes_with_instance() {
        let tmp = TempDir::new("composition-storage");
        let id = {
            let state = build_in(&tmp, Arc::new(Sink::default()));
            dev_bootstrap(&state, &debug_dir()).unwrap();
            let id = InstanceId::parse(&state.resolved_scene().instances[0].id).unwrap();
            state
                .storage
                .set(StorageScope::Instance, &id, "n", serde_json::json!(7))
                .unwrap();
            state
                .storage
                .set(StorageScope::Plugin, &id, "pet", serde_json::json!(8))
                .unwrap();
            id
        };
        let state = build_in(&tmp, Arc::new(Sink::default()));
        assert_eq!(
            state.storage.get(StorageScope::Instance, &id, "n").unwrap(),
            Some(serde_json::json!(7))
        );
        state.scenes.remove_instance(&id).unwrap();
        state.scenes.forget_undo();
        assert!(!tmp.path().join("instances").join(id.to_string()).exists());
        assert_eq!(
            state
                .storage
                .get(StorageScope::Instance, &id, "n")
                .unwrap_err()
                .code,
            crate::application::errors::AppErrorCode::InstanceNotFound
        );
        assert!(!tmp.path().join("instances").join(id.to_string()).exists());
        // Thêm lại plugin vào cảnh: chỗ lưu theo plugin còn nguyên, chỗ lưu của instance thì mới.
        let plugin = PluginId::parse("dev.debug").unwrap();
        let again = state.scenes.add_instance(&plugin).unwrap();
        assert_eq!(
            state
                .storage
                .get(StorageScope::Plugin, &again, "pet")
                .unwrap(),
            Some(serde_json::json!(8))
        );
        assert_eq!(
            state
                .storage
                .get(StorageScope::Instance, &again, "n")
                .unwrap(),
            None
        );
    }

    fn shipped_dir() -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../plugins/builtin")
    }

    fn build_with_builtin(data: &Path, builtin: PathBuf) -> AppState {
        build_full(
            data,
            Some(builtin),
            Arc::new(Sink::default()),
            Arc::new(Surface::default()),
        )
    }

    /// Chạy trên chính `plugins/builtin` của repo. Chỉ kiểm tính hợp lệ, không phụ thuộc
    /// nội dung: sửa plugin thì không phải sửa test này.
    #[test]
    fn every_shipped_plugin_is_valid() {
        let tmp = TempDir::new("composition-builtin");
        let state = build_with_builtin(tmp.path(), shipped_dir());
        let folders = std::fs::read_dir(shipped_dir())
            .unwrap()
            .flatten()
            .filter(|e| e.path().is_dir())
            .count();
        let list = state.catalog.list();
        assert_eq!(list.len(), folders, "có plugin có sẵn không hợp lệ");
        assert!(list.iter().all(|p| p.id.starts_with("builtin.")));

        let index: Value =
            serde_json::from_slice(&std::fs::read(shipped_dir().join("builtin.json")).unwrap())
                .unwrap();
        for id in index["firstRun"].as_array().unwrap() {
            assert!(list.iter().any(|p| id == p.id.as_str()), "{id} không có");
        }
    }

    /// Hai plugin giả, chỉ `builtin.a` có tên trong `firstRun`.
    fn fake_builtin(tmp: &TempDir) -> PathBuf {
        let dir = tmp.path().join("builtin");
        for id in ["builtin.a", "builtin.b"] {
            let p = dir.join(id);
            std::fs::create_dir_all(&p).unwrap();
            std::fs::write(p.join("index.html"), "<p>").unwrap();
            let m = serde_json::json!({
                "id": id, "name": id, "version": "1.0.0", "apiVersion": 1,
                "entry": "index.html", "layout": { "default": "full" }
            });
            std::fs::write(p.join("manifest.json"), m.to_string()).unwrap();
        }
        std::fs::write(dir.join("builtin.json"), r#"{ "firstRun": ["builtin.a"] }"#).unwrap();
        dir
    }

    fn shown(state: &AppState) -> Vec<String> {
        state
            .resolved_scene()
            .instances
            .into_iter()
            .map(|i| i.plugin_id)
            .collect()
    }

    #[test]
    fn first_run_shows_listed_builtin_and_removal_survives_restart_and_corruption() {
        let tmp = TempDir::new("composition-first-run");
        let dir = fake_builtin(&tmp);
        let data = tmp.path().join("data");
        {
            let state = build_with_builtin(&data, dir.clone());
            assert_eq!(state.catalog.list().len(), 2);
            assert_eq!(shown(&state), ["builtin.a"]);
        }
        {
            let state = build_with_builtin(&data, dir.clone());
            assert_eq!(shown(&state), ["builtin.a"], "mở lại không thêm lần nữa");
            let id = InstanceId::parse(&state.resolved_scene().instances[0].id).unwrap();
            state.scenes.remove_instance(&id).unwrap();
        }
        assert!(shown(&build_with_builtin(&data, dir.clone())).is_empty());
        std::fs::write(data.join("app-data.json"), "{ hỏng").unwrap();
        assert!(shown(&build_with_builtin(&data, dir)).is_empty());
    }

    /// Đăng ký thư mục dev khi máy có cả bản zip cũ và bản có sẵn mới, rồi mở lại app.
    #[test]
    fn dev_folder_over_builtin_survives_restart_with_old_zip_on_disk() {
        let tmp = TempDir::new("composition-three-sources");
        let dir = fake_builtin(&tmp);
        let data = tmp.path().join("data");
        let copy = |to: &Path, version: &str| {
            std::fs::create_dir_all(to).unwrap();
            std::fs::write(to.join("index.html"), "<p>").unwrap();
            let m = std::fs::read_to_string(dir.join("builtin.a/manifest.json")).unwrap();
            std::fs::write(to.join("manifest.json"), m.replace("1.0.0", version)).unwrap();
        };
        copy(&data.join("plugins/installed/builtin.a"), "0.5.0");
        let dev = tmp.path().join("dev");
        copy(&dev, "0.1.0");
        let id = PluginId::parse("builtin.a").unwrap();
        let version = |s: &AppState| s.catalog.get(&id).unwrap().manifest().version().to_string();

        let state = build_with_builtin(&data, dir.clone());
        assert_eq!(version(&state), "1.0.0");
        state.catalog.register_dev_folder(&dev).unwrap();
        assert_eq!(version(&state), "0.1.0");
        drop(state);
        assert_eq!(version(&build_with_builtin(&data, dir)), "0.1.0");
    }

    /// Gỡ bản đang che plugin có sẵn cùng version: URL không đổi, nên phải báo overlay
    /// dựng lại, và instance từng lỗi phải chạy lại với bản có sẵn.
    #[test]
    fn removing_override_restarts_builtin_of_same_version() {
        let tmp = TempDir::new("composition-uncover");
        let dir = fake_builtin(&tmp);
        let dev = tmp.path().join("dev");
        std::fs::create_dir_all(&dev).unwrap();
        for f in ["index.html", "manifest.json"] {
            std::fs::copy(dir.join("builtin.a").join(f), dev.join(f)).unwrap();
        }
        let sink = Arc::new(Sink::default());
        let state = build_full(
            &tmp.path().join("data"),
            Some(dir),
            sink.clone(),
            Arc::new(Surface::default()),
        );
        state.dev.load(&dev).unwrap();
        let inst = InstanceId::parse(&state.resolved_scene().instances[0].id).unwrap();
        state.scenes.mark_failed(&inst).unwrap();
        sink.0.lock().unwrap().clear();

        state
            .dev
            .remove(&PluginId::parse("builtin.a").unwrap(), false)
            .unwrap();
        let names: Vec<String> = {
            let e = sink.0.lock().unwrap();
            e.iter().map(|(n, _)| n.to_string()).collect()
        };
        let at = |n: &str| names.iter().position(|x| x == n);
        assert!(
            at("kill").is_some() && at("kill") < at("plugin-reloaded"),
            "{names:?}"
        );
        assert_eq!(shown(&state), ["builtin.a"], "instance lỗi chạy lại");
    }

    #[test]
    fn app_runs_with_missing_or_broken_builtin_plugins() {
        let tmp = TempDir::new("composition-builtin-broken");
        let dir = tmp.path().join("builtin");
        std::fs::create_dir_all(dir.join("bad")).unwrap();
        std::fs::create_dir_all(dir.join("empty")).unwrap();
        std::fs::write(dir.join("bad/manifest.json"), "{ hỏng").unwrap();
        std::fs::write(
            dir.join("builtin.json"),
            r#"{ "firstRun": ["builtin.not-there", "../x"] }"#,
        )
        .unwrap();
        let build = |data: &str| {
            build_full(
                &tmp.path().join(data),
                Some(dir.clone()),
                Arc::new(Sink::default()),
                Arc::new(Surface::default()),
            )
        };
        let state = build("a");
        assert!(state.catalog.list().is_empty());
        assert!(state.resolved_scene().instances.is_empty());
        std::fs::write(dir.join("builtin.json"), "[1,").unwrap();
        assert!(build("b").resolved_scene().instances.is_empty());
    }

    #[test]
    fn builtin_known_matches_registry() {
        let tmp = TempDir::new("composition-known");
        let state = build_in(&tmp, Arc::new(Sink::default()));
        let known = state.signals.known().signals;
        assert_eq!(known, builtin_known().signals);
        for n in [
            "cursor",
            "time",
            "audio",
            "brightness",
            "system",
            "mic",
            "media.nowPlaying",
            "sys.load",
        ] {
            assert!(known.iter().any(|s| s.to_string() == n), "{n}");
        }
        assert_eq!(state.catalog.known_capabilities().signals, known);
    }

    #[test]
    fn signal_time_reaches_sink_only_when_subscribed() {
        use crate::domain::signal::subscription::SubscriptionSet;
        let tmp = TempDir::new("composition-signal");
        let sink = Arc::new(Sink::default());
        let state = build_in(&tmp, sink.clone());
        let names: Vec<String> = state
            .signals
            .descriptors()
            .iter()
            .map(|d| d.name.to_string())
            .collect();
        assert!(names.contains(&"time".to_owned()), "{names:?}");
        let signals = |sink: &Sink| -> Vec<Value> {
            sink.0
                .lock()
                .unwrap()
                .iter()
                .filter(|(n, _)| n == "signal")
                .map(|(_, v)| v.clone())
                .collect()
        };
        std::thread::sleep(std::time::Duration::from_millis(150));
        assert!(signals(&sink).is_empty(), "chưa ai nghe thì không gửi");
        state
            .subscriptions
            .replace(SubscriptionSet::from_names(["time"]));
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(2);
        while signals(&sink).is_empty() && std::time::Instant::now() < deadline {
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
        let got = signals(&sink);
        assert_eq!(got[0]["name"], "time");
        assert!(got[0]["payload"]["iso"].is_string());
        // Trang overlay nạp lại: tín hiệu cũ dừng, không chạy mãi khi không ai nghe.
        state.overlay_page_started();
        std::thread::sleep(std::time::Duration::from_millis(200));
        let n = signals(&sink).len();
        std::thread::sleep(std::time::Duration::from_millis(1200));
        assert_eq!(signals(&sink).len(), n);
    }

    #[test]
    fn hit_regions_capture_pointer_and_tell_overlay() {
        use crate::application::interaction_tracker::{HitRectDto, InstanceRegionsDto};
        let tmp = TempDir::new("composition-hit");
        let sink = Arc::new(Sink::default());
        let surface = Arc::new(Surface::default());
        let state = build_with(&tmp, sink.clone(), surface.clone());
        // Tracker lấy vị trí overlay từ coordinator: phải làm mới một lần trước.
        state.overlay_queue.refresh();
        wait_overlay_states(&sink, 1);
        let id = "00000000-0000-4000-8000-000000000001";
        let top = state.overlay_state().taskbar_top;
        let dto = InstanceRegionsDto {
            instance_id: id.into(),
            rects: vec![HitRectDto {
                x: 950.0,
                y: top,
                w: 20.0,
                h: 48.0,
            }],
        };
        state.hit_regions.replace(vec![dto.into_domain().unwrap()]);
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
        let through = || {
            surface
                .0
                .lock()
                .unwrap()
                .contains(&"through false".to_owned())
        };
        while !through() && std::time::Instant::now() < deadline {
            std::thread::sleep(std::time::Duration::from_millis(5));
        }
        assert!(through());
        let events = sink.0.lock().unwrap();
        let (_, p) = events.iter().find(|(n, _)| n == "capture-target").unwrap();
        assert_eq!(*p, serde_json::json!({ "instanceId": id }));
        drop(events);
        // Trang overlay nạp lại: vùng của trang cũ không được chặn click nữa.
        state.overlay_page_started();
        let back = || surface.0.lock().unwrap().last() == Some(&"through true".to_owned());
        while !back() && std::time::Instant::now() < deadline {
            std::thread::sleep(std::time::Duration::from_millis(5));
        }
        assert!(back());
    }

    #[test]
    fn dev_bootstrap_is_idempotent_across_restarts() {
        let tmp = TempDir::new("composition-restart");
        {
            let state = build_in(&tmp, Arc::new(Sink::default()));
            dev_bootstrap(&state, &debug_dir()).unwrap();
        }
        let state = build_in(&tmp, Arc::new(Sink::default()));
        dev_bootstrap(&state, &debug_dir()).unwrap();
        assert_eq!(state.resolved_scene().instances.len(), 1);
    }

    #[test]
    fn overlay_state_from_probe_and_global() {
        let tmp = TempDir::new("composition-overlay");
        let state = build_in(&tmp, Arc::new(Sink::default()));
        let o = state.overlay_state();
        assert!(o.visible && !o.paused && o.overflow_allowed);
        assert_eq!(o.overlay.width, 1920.0);
        assert_eq!(o.taskbar_height, 48.0);
        assert_eq!(o.taskbar_top, o.overlay.height - 48.0);
        assert_eq!(o.dpr, 1.0);
    }

    #[test]
    fn install_can_skip_or_add_to_scene() {
        let tmp = TempDir::new("composition-add");
        let (src, zip) = (tmp.path().join("src"), tmp.path().join("a.zip"));
        write_plugin(&src, "1.0.0");
        zip_of(&src, &zip);
        let with_preset = hostile_zip(&tmp, serde_json::json!([]), "{}");
        for (zip, add) in [
            (&zip, true),
            (&zip, false),
            (&with_preset, true),
            (&with_preset, false),
        ] {
            let data = TempDir::new("composition-add-data");
            let state = build_in(&data, Arc::new(Sink::default()));
            let p = state.catalog.preview_import(zip).unwrap();
            let done = state.transfer.confirm_import(&p.preview_id, add).unwrap();
            assert!(!done.add_failed);
            assert_eq!(done.instance_id.is_some(), add);
            assert_eq!(shown(&state).len(), usize::from(add));
        }
    }

    /// Gỡ plugin: mặc định giữ dữ liệu, chọn xóa thì mất, và cài lại thì dùng được ngay.
    #[test]
    fn removing_a_plugin_erases_its_data_only_when_asked() {
        let tmp = TempDir::new("composition-erase");
        let (src, zip) = (tmp.path().join("src"), tmp.path().join("a.zip"));
        write_plugin(&src, "1.0.0");
        zip_of(&src, &zip);
        let state = build_at(
            &tmp.path().join("data"),
            Arc::new(Sink::default()),
            Arc::new(Surface::default()),
        );
        let plugin = PluginId::parse("nhat.snow").unwrap();
        let preview = state.catalog.preview_import(&zip).unwrap();
        let done = state.transfer.confirm_import(&preview.preview_id, true);
        let id = done.unwrap().instance_id.unwrap();
        let set = |v: u32| {
            let v = serde_json::json!(v);
            state.storage.set(StorageScope::Plugin, &id, "pet", v)
        };
        let get = || state.storage.get(StorageScope::Plugin, &id, "pet").unwrap();
        set(1).unwrap();
        state.dev.remove(&plugin, false).unwrap();
        import(&state, &zip);
        assert_eq!(get(), Some(serde_json::json!(1)));

        state.dev.remove(&plugin, true).unwrap();
        assert!(set(2).is_err(), "lần lưu cuối của bản cũ bị từ chối");
        assert_eq!(get(), None);
        import(&state, &zip);
        assert_eq!(shown(&state), ["nhat.snow"], "cảnh vẫn còn plugin");
        set(3).unwrap();
        assert_eq!(get(), Some(serde_json::json!(3)));
    }

    /// Sao lưu trên máy này, khôi phục trên máy khác, rồi quay về.
    #[test]
    fn backup_moves_everything_to_another_machine_and_back() {
        let tmp = TempDir::new("composition-backup");
        let (src, zip) = (tmp.path().join("src"), tmp.path().join("a.zip"));
        write_plugin(&src, "1.0.0");
        zip_of(&src, &zip);
        let photo = tmp.path().join("p.png");
        std::fs::write(&photo, "ảnh").unwrap();
        let file = tmp.path().join("sao-luu.zip");
        let open = |name: &str| {
            let data = tmp.path().join(name);
            build_at(
                &data,
                Arc::new(Sink::default()),
                Arc::new(Surface::default()),
            )
        };

        let a = open("a");
        assert!(a.opens_settings_at_start(), "lần đầu mở app");
        import(&a, &zip);
        let plugin = PluginId::parse("nhat.snow").unwrap();
        let id = a.scenes.add_instance(&plugin).unwrap();
        a.scenes.set_instance_image(&id, "pic", &photo).unwrap();
        let v = serde_json::json!("Bông");
        a.storage.set(StorageScope::Plugin, &id, "pet", v).unwrap();
        a.backup.create(&file).unwrap();
        assert!(a.backup.create(&tmp.path().join("x.txt")).is_err());

        let b = open("b");
        b.scenes.create_scene("Của máy B").unwrap();
        let before = b.scenes.snapshot();
        let p = b.backup.preview(&file).unwrap();
        assert_eq!((p.scenes, p.plugins), (1, 1));
        b.backup.cancel(&p.preview_id);
        assert!(b.backup.restore(&p.preview_id).is_err());
        let p = b.backup.preview(&file).unwrap();
        b.backup.restore(&p.preview_id).unwrap();
        // Chưa mở lại app thì chưa đổi gì, và lần lưu cuối vẫn thuộc về bản cũ.
        assert_eq!(b.scenes.snapshot(), before);
        drop(b);

        let b = open("b");
        assert!(b.opens_settings_at_start());
        assert_eq!(b.backup.take_outcome(), Some(RestoreOutcome::Restored));
        assert_eq!(b.backup.take_outcome(), None);
        assert_eq!(b.scenes.snapshot(), a.scenes.snapshot());
        assert_eq!(shown(&b), ["nhat.snow"]);
        assert_eq!(
            b.storage.get(StorageScope::Plugin, &id, "pet").unwrap(),
            Some(serde_json::json!("Bông"))
        );
        assert!(b.backup.status().can_go_back);
        b.backup.go_back().unwrap();
        drop(b);

        let b = open("b");
        assert_eq!(b.backup.take_outcome(), Some(RestoreOutcome::WentBack));
        assert_eq!(b.scenes.snapshot(), before);
        drop(b);
        assert!(!open("b").opens_settings_at_start());
    }
}
