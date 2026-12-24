//! Command cho tab Dev, và `decor.log` của plugin.

use std::path::Path;

use tauri::{AppHandle, Manager, State};

use crate::application::dev_log::{self, LogLine};
use crate::application::errors::{AppError, AppErrorCode};
use crate::domain::shared::ids::InstanceId;
use crate::presentation::app_state::AppState;

/// Nạp thư mục plugin đang viết: chạy thẳng từ đó, tự tải lại khi file đổi. Trả id plugin.
#[tauri::command(async)]
pub fn load_dev_plugin(state: State<'_, AppState>, path: String) -> Result<String, AppError> {
    Ok(state.dev.load(Path::new(&path))?.id)
}

#[tauri::command(async)]
pub fn open_overlay_devtools(app: AppHandle) -> Result<(), AppError> {
    let w = app
        .get_webview_window("overlay")
        .ok_or_else(|| AppError::with(AppErrorCode::Io, "không có cửa sổ overlay"))?;
    w.open_devtools();
    Ok(())
}

#[tauri::command(async)]
pub fn open_log_folder(state: State<'_, AppState>) -> Result<(), AppError> {
    state.logs.open_folder()
}

/// Các dòng log mới nhất (cũ trước). Có `instance_id` thì chỉ lấy dòng của instance đó và
/// của plugin nó dùng (vd. lỗi tải lại).
#[tauri::command(async)]
pub fn read_recent_logs(
    state: State<'_, AppState>,
    instance_id: Option<String>,
) -> Result<Vec<LogLine>, AppError> {
    let about = match instance_id {
        Some(id) => {
            let id = InstanceId::parse(&id)?;
            Some(dev_log::About {
                plugin: state.scenes.instance_owner(&id).map(|p| p.to_string()),
                instance: id.to_string(),
            })
        }
        None => None,
    };
    Ok(dev_log::recent(&state.logs.tail(), about.as_ref()))
}

/// `decor.log` và lỗi JS của plugin. Overlay đã giới hạn nhịp (`LogLimiter`). Đồng bộ để
/// giữ thứ tự dòng; chỉ gửi vào hàng đợi của log nên không chặn main thread.
#[tauri::command]
pub fn plugin_log(instance_id: String, error: bool, text: String) -> Result<(), AppError> {
    let id = InstanceId::parse(&instance_id)?;
    let text = dev_log::clean_text(&text);
    if error {
        tracing::error!(target: "plugin", instance = %id, "{text}");
    } else {
        tracing::info!(target: "plugin", instance = %id, "{text}");
    }
    Ok(())
}
