//! `AutostartControl` thật, qua `tauri-plugin-autostart`: khóa `Run` của Windows. App chạy
//! quyền admin thì thư viện ghi khóa chung của máy, nếu không thì khóa của người dùng.

use tauri_plugin_autostart::ManagerExt;

use crate::application::errors::{AppError, AppErrorCode};
use crate::application::ports::AutostartControl;

pub struct TauriAutostart(pub tauri::AppHandle);

fn failed(e: impl ToString) -> AppError {
    AppError::with(AppErrorCode::AutostartFailed, e.to_string())
}

impl AutostartControl for TauriAutostart {
    fn is_enabled(&self) -> Result<bool, AppError> {
        self.0.autolaunch().is_enabled().map_err(failed)
    }

    fn set(&self, on: bool) -> Result<(), AppError> {
        let m = self.0.autolaunch();
        if on { m.enable() } else { m.disable() }.map_err(failed)?;
        // Tắt bằng quyền thường khi khóa nằm ở phần chung của máy: thư viện báo xong dù
        // khóa vẫn còn.
        if self.is_enabled()? != on {
            return Err(failed("Windows không nhận thay đổi"));
        }
        Ok(())
    }
}
