//! Composition root: dựng adapter → service, đăng ký command, mở cửa sổ.
//! Các lớp: domain (thuần) ← application (use case, port) ← infrastructure (adapter)
//! ← presentation (command). Xem docs/architecture.md.

pub mod application;
pub mod domain;
pub mod infrastructure;
pub mod presentation;

use std::sync::Arc;

use tauri::Manager;

use crate::infrastructure::log_sink;
use crate::infrastructure::plugin_protocol::{scheme_names, PluginProtocol, ProtocolResponse};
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
                    // Task 8 mới dựng `PluginProtocol`; trước đó trả 503.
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

    app.invoke_handler(builder.invoke_handler())
        .setup(move |app| {
            builder.mount_events(app)?;
            let log_dir = app.path().app_log_dir()?;
            let guard = log_sink::init(&log_dir)?;
            // Giữ guard sống tới khi app thoát, để log trong hàng đợi được ghi nốt.
            app.manage(guard);
            #[cfg(windows)]
            place_overlay(app);
            tracing::info!(
                version = env!("CARGO_PKG_VERSION"),
                log_dir = %log_dir.display(),
                "Taskbar Decor khởi động"
            );
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("lỗi khi chạy Taskbar Decor");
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

/// Đặt overlay phủ taskbar lúc khởi động (Task 6). Task 8/10 chuyển việc này cho
/// coordinator (đặt lại khi taskbar, DPI hay cài đặt đổi).
#[cfg(windows)]
fn place_overlay(app: &tauri::App) {
    use crate::application::ports::{OverlaySurface, SystemProbe};
    use crate::domain::display::geometry::OverlayLayout;
    use crate::domain::scene::global_settings::GlobalSettings;
    use crate::infrastructure::win32::overlay_surface::Win32OverlaySurface;
    use crate::infrastructure::win32::system_probe::Win32SystemProbe;

    let Some(window) = app.get_webview_window("overlay") else {
        tracing::warn!("không có cửa sổ overlay");
        return;
    };
    let hwnd = match window.hwnd() {
        Ok(h) => h.0 as isize,
        Err(e) => {
            tracing::warn!(error = %e, "không lấy được HWND overlay");
            return;
        }
    };
    let Some(taskbar) = Win32SystemProbe.taskbar() else {
        return;
    };
    let geometry = OverlayLayout::compute(&taskbar, &GlobalSettings::default());
    let surface = Win32OverlaySurface::new(hwnd);
    surface.set_click_through(true);
    surface.place(&geometry);
    surface.show(true);
    tracing::info!(?taskbar, ?geometry, "đã đặt overlay");
}
