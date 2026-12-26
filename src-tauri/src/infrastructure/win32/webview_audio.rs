//! Tắt và mở tiếng của trang overlay (gồm mọi iframe plugin) bằng `ICoreWebView2_8`.

use std::sync::mpsc;
use std::time::Duration;

use tauri::Manager;
use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_8;
use windows_core::Interface;

use crate::application::errors::{AppError, AppErrorCode};
use crate::application::ports::OverlayAudio;

const OVERLAY_LABEL: &str = "overlay";
const TIMEOUT: Duration = Duration::from_secs(1);

pub struct WebviewAudio(tauri::AppHandle);

impl WebviewAudio {
    pub fn new(app: tauri::AppHandle) -> Self {
        Self(app)
    }

    /// Gửi lệnh tới main thread. `rx` nhận kết quả khi lệnh chạy xong.
    fn send(&self, muted: bool) -> Result<mpsc::Receiver<Result<(), String>>, AppError> {
        let win = self
            .0
            .get_webview_window(OVERLAY_LABEL)
            .ok_or_else(|| AppError::with(AppErrorCode::Io, "không có cửa sổ overlay"))?;
        let (tx, rx) = mpsc::channel();
        win.with_webview(move |wv| {
            // SAFETY: đang ở main thread, nơi tạo WebView2; đối tượng COM do `wv` và biến
            // cục bộ giữ suốt lời gọi.
            let done = unsafe {
                wv.controller()
                    .CoreWebView2()
                    .and_then(|core| core.cast::<ICoreWebView2_8>())
                    .and_then(|core| core.SetIsMuted(muted))
            };
            let _ = tx.send(done.map_err(|e| e.to_string()));
        })
        .map_err(|e| AppError::with(AppErrorCode::Io, e.to_string()))?;
        Ok(rx)
    }

    /// Tắt tiếng lúc mở app. Gọi được từ main thread vì không chờ.
    pub fn mute_at_start(&self) {
        if let Err(e) = self.send(true) {
            tracing::error!(error = ?e, "không tắt được tiếng của overlay lúc mở app");
        }
    }
}

impl OverlayAudio for WebviewAudio {
    fn set_muted(&self, muted: bool) -> Result<(), AppError> {
        match self.send(muted)?.recv_timeout(TIMEOUT) {
            Ok(Ok(())) => Ok(()),
            Ok(Err(e)) => Err(AppError::with(AppErrorCode::Io, e)),
            Err(_) => Err(AppError::with(
                AppErrorCode::Io,
                "WebView2 không trả lời khi đổi tiếng",
            )),
        }
    }
}
