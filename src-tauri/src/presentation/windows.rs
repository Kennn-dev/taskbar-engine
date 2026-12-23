//! Tạo và mở cửa sổ. Cửa sổ khai báo trong `tauri.conf.json` với `create: false`.

use tauri::{AppHandle, Manager, WebviewWindow, WebviewWindowBuilder};

/// Tạo cửa sổ `label` theo cấu hình. Chỉ gọi sau khi mọi state đã `manage`: trang web gọi
/// lệnh ngay khi nạp.
pub fn create(app: &AppHandle, label: &str) -> tauri::Result<WebviewWindow> {
    let config = app
        .config()
        .app
        .windows
        .iter()
        .find(|w| w.label == label)
        .ok_or(tauri::Error::WindowNotFound)?;
    WebviewWindowBuilder::from_config(app, config)?.build()
}

/// Mở cửa sổ cài đặt, hoặc đưa nó lên trước nếu đang mở. Đóng là hủy hẳn để trả RAM.
/// Trên Windows đừng gọi thẳng từ handler sự kiện: tạo WebView2 ở đó bị treo.
pub fn open_settings(app: &AppHandle) {
    let opened = match app.get_webview_window("settings") {
        Some(w) => Ok(w),
        None => create(app, "settings"),
    }
    .and_then(|w| {
        w.show()?;
        w.unminimize()?;
        w.set_focus()
    });
    if let Err(e) = opened {
        tracing::warn!(error = %e, "không mở được cửa sổ cài đặt");
    }
}
