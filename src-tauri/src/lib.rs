//! Composition root: dựng adapter → service, đăng ký command, mở cửa sổ.
//! Các lớp: domain (thuần) ← application (use case, port) ← infrastructure (adapter)
//! ← presentation (command). Xem docs/architecture.md.

pub mod application;
pub mod domain;
pub mod infrastructure;
pub mod presentation;

use tauri::Manager;

use crate::infrastructure::log_sink;
use crate::presentation::commands;

pub fn run() {
    let builder = commands::specta_builder();

    #[cfg(debug_assertions)]
    builder
        .export(commands::typescript(), commands::BINDINGS_PATH)
        .expect("export src/shared/bindings.ts");

    tauri::Builder::default()
        .invoke_handler(builder.invoke_handler())
        .setup(move |app| {
            builder.mount_events(app)?;
            let log_dir = app.path().app_log_dir()?;
            let guard = log_sink::init(&log_dir)?;
            // Giữ guard sống tới khi app thoát, để log trong hàng đợi được ghi nốt.
            app.manage(guard);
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
