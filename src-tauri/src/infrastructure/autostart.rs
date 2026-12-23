//! `AutostartControl` thật, qua `tauri-plugin-autostart` (khóa `Run` của người dùng).

use tauri_plugin_autostart::ManagerExt;

use crate::application::errors::{AppError, AppErrorCode};
use crate::application::ports::AutostartControl;

pub struct TauriAutostart(pub tauri::AppHandle);

impl AutostartControl for TauriAutostart {
    fn set(&self, on: bool) -> Result<(), AppError> {
        let m = self.0.autolaunch();
        let r = if on { m.enable() } else { m.disable() };
        r.map_err(|e| AppError::with(AppErrorCode::AutostartFailed, e.to_string()))
    }
}
