//! Command sao lưu và khôi phục dữ liệu. Khôi phục xong thì app khởi động lại.

use std::path::Path;

use tauri::{AppHandle, State};

use crate::application::errors::AppError;
use crate::application::settings_dto::{BackupPreviewDto, BackupStatusDto, RestoreOutcomeDto};
use crate::presentation::app_state::AppState;

#[tauri::command(async)]
pub fn get_backup_status(state: State<'_, AppState>) -> BackupStatusDto {
    state.backup.status().into()
}

/// Kết quả khôi phục nếu app vừa khởi động lại vì nó. Chỉ trả một lần.
#[tauri::command]
pub fn take_restore_outcome(state: State<'_, AppState>) -> Option<RestoreOutcomeDto> {
    state.backup.take_outcome().map(Into::into)
}

/// Lưu mọi cảnh, plugin tự cài và dữ liệu của chúng ra file zip `dest`.
#[tauri::command(async)]
pub fn create_backup(state: State<'_, AppState>, dest: String) -> Result<(), AppError> {
    state.backup.create(Path::new(&dest))
}

/// Đọc và kiểm file sao lưu, chưa thay gì.
#[tauri::command(async)]
pub fn preview_backup(
    state: State<'_, AppState>,
    path: String,
) -> Result<BackupPreviewDto, AppError> {
    let p = state.backup.preview(Path::new(&path))?;
    Ok(BackupPreviewDto::from(&p))
}

#[tauri::command(async)]
pub fn cancel_backup_preview(state: State<'_, AppState>, preview_id: String) {
    state.backup.cancel(&preview_id);
}

/// Thay mọi dữ liệu bằng bản đã xem trước: app khởi động lại ngay sau lệnh này.
#[tauri::command(async)]
pub fn restore_backup(
    app: AppHandle,
    state: State<'_, AppState>,
    preview_id: String,
) -> Result<(), AppError> {
    state.backup.restore(&preview_id)?;
    app.request_restart();
    Ok(())
}

/// Quay về dữ liệu trước lần khôi phục gần nhất: app khởi động lại ngay sau lệnh này.
#[tauri::command(async)]
pub fn undo_restore(app: AppHandle, state: State<'_, AppState>) -> Result<(), AppError> {
    state.backup.go_back()?;
    app.request_restart();
    Ok(())
}
