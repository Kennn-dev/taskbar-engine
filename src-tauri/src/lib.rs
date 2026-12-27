//! Composition root: dựng adapter → service, đăng ký command, mở cửa sổ.
//! Các lớp: domain (thuần) ← application (use case, port) ← infrastructure (adapter)
//! ← presentation (command). Xem docs/architecture.md.

pub mod application;
pub mod composition;
pub mod domain;
pub mod infrastructure;
pub mod presentation;

use std::sync::Arc;

use tauri::Manager;

use crate::infrastructure::log_sink;
use crate::infrastructure::plugin_protocol::{scheme_names, PluginProtocol, ProtocolResponse};
use crate::infrastructure::system_clock::SystemClock;
use crate::infrastructure::tauri_event_publisher::{EventSink, TauriSink};
use crate::presentation::commands;

pub fn run() {
    let builder = commands::specta_builder();

    #[cfg(debug_assertions)]
    builder
        .export(commands::typescript(), commands::BINDINGS_PATH)
        .expect("export src/shared/bindings.ts");

    let mut app = tauri::Builder::default();
    // Bể scheme `tdp0` … `tdp31` (ADR 0007): đăng ký lúc dựng app, cùng một handler.
    for (slot, scheme) in scheme_names().into_iter().enumerate() {
        let slot = slot as u8;
        app = app.register_asynchronous_uri_scheme_protocol(scheme, move |ctx, req, responder| {
            let protocol = ctx
                .app_handle()
                .try_state::<Arc<PluginProtocol>>()
                .map(|s| s.inner().clone());
            let path = req.uri().path().to_owned();
            // Đọc file ngoài luồng của webview.
            tauri::async_runtime::spawn_blocking(move || {
                let res = match protocol {
                    // Luôn trả lời, kể cả khi handler panic, để iframe không treo.
                    Some(p) => std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                        p.handle(slot, &path)
                    }))
                    .unwrap_or_else(|_| ProtocolResponse {
                        status: 500,
                        headers: vec![("Cache-Control".into(), "no-store".into())],
                        body: Vec::new(),
                    }),
                    // `PluginProtocol` được `manage` trong setup; trước đó trả 503.
                    None => ProtocolResponse {
                        status: 503,
                        headers: vec![("Cache-Control".into(), "no-store".into())],
                        body: Vec::new(),
                    },
                };
                responder.respond(to_http(res));
            });
        });
    }

    // Phải đăng ký đầu tiên. Mở app lần hai khi đã có bản chạy (thường ẩn ở khay): bản mới
    // thoát ngay, bản đang chạy mở cửa sổ cài đặt. Hai bản cùng chạy sẽ ghi đè dữ liệu của nhau.
    app.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
        tracing::info!("có lần mở app thứ hai, mở cài đặt của bản đang chạy");
        // Không tạo WebView2 trong handler của main thread (xem `open_settings`).
        let app = app.clone();
        std::thread::spawn(move || presentation::windows::open_settings(&app));
    }))
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_autostart::Builder::new().build())
    .on_window_event(|window, event| {
        use tauri::WindowEvent::{CloseRequested, Destroyed};
        // Đóng cửa sổ cài đặt giữa lúc sửa: trang không kịp tự bỏ viền.
        if window.label() == "settings" && matches!(event, CloseRequested { .. } | Destroyed) {
            if let Some(s) = window.try_state::<presentation::app_state::AppState>() {
                s.highlight.highlight(None);
            }
        }
    })
    .on_page_load(|webview, payload| {
        if webview.label() == "overlay" && payload.event() == tauri::webview::PageLoadEvent::Started
        {
            if let Some(s) = webview.try_state::<presentation::app_state::AppState>() {
                s.overlay_page_started();
            }
        }
    })
    .invoke_handler(builder.invoke_handler())
    .setup(move |app| {
        builder.mount_events(app)?;
        let log_dir = app.path().app_log_dir()?;
        let guard = log_sink::init(&log_dir)?;
        // Giữ guard sống tới khi app thoát, để log trong hàng đợi được ghi nốt.
        app.manage(guard);

        let data_dir = app.path().app_data_dir()?;
        let sink: Arc<dyn EventSink> = Arc::new(TauriSink(app.handle().clone()));
        #[cfg(windows)]
        let processes = Arc::new(
            crate::infrastructure::win32::webview_processes::WebviewProcesses::new(
                app.handle().clone(),
            ),
        );
        #[cfg(windows)]
        let process_port: Arc<dyn crate::application::ports::PluginProcessControl> =
            processes.clone();
        #[cfg(not(windows))]
        let process_port: Arc<dyn crate::application::ports::PluginProcessControl> =
            Arc::new(NoProcesses);
        // Cửa sổ overlay được tạo sau `manage`, rồi mới gắn vào đây.
        #[cfg(windows)]
        let overlay = Arc::new(
            crate::infrastructure::win32::overlay_surface::Win32OverlaySurface::detached(),
        );
        #[cfg(windows)]
        let surface: Arc<dyn crate::application::ports::OverlaySurface> = overlay.clone();
        #[cfg(not(windows))]
        let surface: Arc<dyn crate::application::ports::OverlaySurface> = Arc::new(NoSurface);
        #[cfg(windows)]
        let webview_audio = Arc::new(
            crate::infrastructure::win32::webview_audio::WebviewAudio::new(app.handle().clone()),
        );
        #[cfg(windows)]
        let overlay_audio: Arc<dyn crate::application::ports::OverlayAudio> = webview_audio.clone();
        #[cfg(windows)]
        let media: Arc<dyn crate::application::ports::MediaController> =
            Arc::new(crate::infrastructure::win32::media::SystemMediaController);
        #[cfg(not(windows))]
        let overlay_audio: Arc<dyn crate::application::ports::OverlayAudio> = Arc::new(NoAudio);
        #[cfg(not(windows))]
        let media: Arc<dyn crate::application::ports::MediaController> = Arc::new(NoAudio);
        let adapters = composition::Adapters::on_disk(
            &data_dir,
            composition::builtin_plugins_dir(app.path().resource_dir().ok()),
            sink.clone(),
            Arc::new(SystemClock),
            composition::Platform {
                probe: probe(),
                surface,
                pointer: pointer(),
                fonts: fonts(),
                processes: process_port,
                autostart: Arc::new(crate::infrastructure::autostart::TauriAutostart(
                    app.handle().clone(),
                )),
                dev_folders: Arc::new(
                    crate::infrastructure::dev_folder_watcher::DevFolderWatcher::new(),
                ),
                logs: Arc::new(crate::infrastructure::log_files::FsLogFiles::new(
                    log_dir.clone(),
                )),
                media,
                overlay_audio,
            },
        )?;
        app.manage(composition::build(adapters));
        let state = app.state::<presentation::app_state::AppState>();
        // Watchdog giết renderer theo origin của plugin: adapter cần bể origin dùng chung.
        #[cfg(windows)]
        processes.connect(state.protocol.pool().clone());
        // Handler `tdpN` tra đúng kiểu `Arc<PluginProtocol>`; sai kiểu thì trả 503 mãi.
        app.manage(state.protocol.clone());
        #[cfg(debug_assertions)]
        if let Err(e) = composition::dev_bootstrap(&state, &composition::debug_plugin_dir()) {
            tracing::warn!(error = ?e, "không nạp được plugin gỡ lỗi");
        }
        // QA Task 11: `TASKBAR_DEV_PLUGINS=bad-loop,bad-errors` nạp thêm plugin hỏng
        // có chủ ý từ `plugins-dev/` (chỉ bản debug).
        #[cfg(debug_assertions)]
        for name in std::env::var("TASKBAR_DEV_PLUGINS")
            .unwrap_or_default()
            .split(',')
            .map(str::trim)
            .filter(|n| !n.is_empty() && n.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-'))
        {
            let dir = composition::debug_plugin_dir().join("..").join(name);
            if let Err(e) = composition::dev_bootstrap(&state, &dir) {
                tracing::warn!(plugin = name, error = ?e, "không nạp được plugin dev");
            }
        }
        // Bản debug không giành khóa `Run` của bản cài.
        state.global.sync_autostart(!cfg!(debug_assertions));
        #[cfg(windows)]
        {
            let version = tauri::webview_version().unwrap_or_default();
            if !crate::infrastructure::plugin_protocol::webview_enforces_allowlist(&version) {
                tracing::warn!(
                    version,
                    "WebView2 quá cũ: plugin vẫn gửi được dữ liệu ra ngoài qua WebRTC và DNS"
                );
            }
        }
        // Cửa sổ cài đặt chỉ được tạo khi người dùng mở (từ khay).
        presentation::windows::create(app.handle(), "overlay")?;
        #[cfg(windows)]
        match app.get_webview_window("overlay").map(|w| w.hwnd()) {
            Some(Ok(h)) => overlay.attach(h.0 as isize),
            Some(Err(e)) => tracing::warn!(error = %e, "không lấy được HWND overlay"),
            None => tracing::warn!("không có cửa sổ overlay"),
        }
        // Plugin không tự phát tiếng được: chỉ mở trong lúc host phát giúp (`audio.play`).
        #[cfg(windows)]
        crate::application::ports::OverlayAudio::mute_soon(&*webview_audio);
        presentation::tray::build(app.handle())?;
        // Bản debug mở sẵn cho tiện.
        if cfg!(debug_assertions) || state.opens_settings_at_start() {
            presentation::windows::open_settings(app.handle());
        }
        // Thread `win32-events` gửi tín hiệu (foreground, taskbar tạo lại, DPI, pin…);
        // thread `overlay-coordinator` đặt và hiện overlay. Lần đầu làm mới ngay.
        #[cfg(windows)]
        crate::infrastructure::win32::win_events::spawn(state.overlay_queue.clone());
        state.overlay_queue.refresh();
        // Overlay cũng tự gọi `get_resolved_scene` lúc khởi động, phòng khi chưa kịp nghe.
        match serde_json::to_value(state.resolved_scene()) {
            Ok(v) => sink.emit("scene-changed", v),
            Err(e) => tracing::error!(error = %e, "không serialize được cảnh"),
        }
        tracing::info!(
            version = env!("CARGO_PKG_VERSION"),
            log_dir = %log_dir.display(),
            "Bình Dân Engine Taskbar khởi động"
        );
        Ok(())
    })
    .build(tauri::generate_context!())
    .expect("lỗi khi chạy Bình Dân Engine Taskbar")
    .run(|app, event| {
        if let tauri::RunEvent::Exit = event {
            if let Some(s) = app.try_state::<presentation::app_state::AppState>() {
                s.scenes.forget_undo();
            }
        }
    });
}

fn to_http(r: ProtocolResponse) -> tauri::http::Response<Vec<u8>> {
    let mut b = tauri::http::Response::builder().status(r.status);
    for (k, v) in &r.headers {
        b = b.header(k.as_str(), v.as_str());
    }
    b.body(r.body).unwrap_or_else(|_| {
        tauri::http::Response::builder()
            .status(500)
            .body(Vec::new())
            .expect("response 500")
    })
}

fn probe() -> Arc<dyn crate::application::ports::SystemProbe> {
    #[cfg(windows)]
    {
        Arc::new(crate::infrastructure::win32::system_probe::Win32SystemProbe)
    }
    #[cfg(not(windows))]
    {
        struct NoTaskbar;
        impl crate::application::ports::SystemProbe for NoTaskbar {
            fn taskbar(&self) -> Option<crate::domain::display::geometry::TaskbarGeometry> {
                None
            }
        }
        Arc::new(NoTaskbar)
    }
}

fn pointer() -> Arc<dyn crate::application::ports::PointerProbe> {
    #[cfg(windows)]
    {
        Arc::new(crate::infrastructure::win32::cursor::Win32Pointer)
    }
    #[cfg(not(windows))]
    {
        struct NoPointer;
        impl crate::application::ports::PointerProbe for NoPointer {
            fn pointer(&self) -> Option<crate::application::ports::PointerState> {
                None
            }
        }
        Arc::new(NoPointer)
    }
}

fn fonts() -> Arc<dyn crate::application::ports::FontCatalog> {
    #[cfg(windows)]
    {
        Arc::new(crate::infrastructure::win32::fonts::Win32Fonts)
    }
    #[cfg(not(windows))]
    {
        struct NoFonts;
        impl crate::application::ports::FontCatalog for NoFonts {
            fn families(&self) -> Vec<String> {
                Vec::new()
            }
        }
        Arc::new(NoFonts)
    }
}

#[cfg(not(windows))]
struct NoSurface;

#[cfg(not(windows))]
impl crate::application::ports::OverlaySurface for NoSurface {
    fn place(&self, _g: &crate::domain::display::geometry::OverlayGeometry) -> bool {
        true
    }
    fn set_click_through(&self, _on: bool) {}
    fn reassert_topmost(&self) {}
    fn show(&self, _visible: bool) {}
}

#[cfg(not(windows))]
struct NoProcesses;

#[cfg(not(windows))]
impl crate::application::ports::PluginProcessControl for NoProcesses {
    fn kill_renderer_of(
        &self,
        _plugin: &crate::domain::shared::ids::PluginId,
    ) -> Result<crate::application::ports::KillOutcome, crate::application::errors::AppError> {
        Ok(crate::application::ports::KillOutcome {
            killed: Vec::new(),
            skipped_shared: false,
        })
    }
}

#[cfg(not(windows))]
struct NoAudio;

#[cfg(not(windows))]
impl crate::application::ports::MediaController for NoAudio {
    fn control(
        &self,
        _action: crate::application::ports::MediaAction,
    ) -> Result<bool, crate::application::errors::AppError> {
        Ok(false)
    }
}

#[cfg(not(windows))]
impl crate::application::ports::OverlayAudio for NoAudio {
    fn mute_soon(&self) {}
    fn set_muted(&self, _muted: bool) -> Result<(), crate::application::errors::AppError> {
        Ok(())
    }
}
