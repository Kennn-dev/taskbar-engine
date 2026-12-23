//! Command về plugin (import, gỡ, export) và font. Lệnh chạm ổ đĩa chạy trên thread pool.

use std::path::Path;

use tauri::State;

use crate::application::errors::AppError;
use crate::application::ports::PluginLookup;
use crate::application::settings_dto::{
    ImportDoneDto, ImportPreviewDto, PluginDto, SignalDescriptorDto,
};
use crate::domain::scene::asset_ref::IMAGE_EXTENSIONS;
use crate::domain::shared::ids::{InstanceId, PluginId};
use crate::presentation::app_state::AppState;

#[tauri::command]
pub fn list_plugins(state: State<'_, AppState>) -> Vec<PluginDto> {
    state
        .catalog
        .plugins()
        .iter()
        .map(PluginDto::from)
        .collect()
}

#[tauri::command(async)]
pub fn list_system_fonts(state: State<'_, AppState>) -> Vec<String> {
    state.fonts.families()
}

/// Đuôi file dùng được cho tùy chỉnh `image` (bộ lọc của hộp thoại chọn ảnh).
#[tauri::command]
pub fn image_extensions() -> Vec<String> {
    IMAGE_EXTENSIONS.iter().map(|e| (*e).to_owned()).collect()
}

/// Tín hiệu app hỗ trợ, nhãn quyền và tần suất, lấy từ registry (không hardcode ở UI).
#[tauri::command]
pub fn list_signal_descriptors(state: State<'_, AppState>) -> Vec<SignalDescriptorDto> {
    state
        .signals
        .descriptors()
        .iter()
        .map(SignalDescriptorDto::from)
        .collect()
}

/// Giải nén và kiểm gói zip, chưa cài gì.
#[tauri::command(async)]
pub fn preview_import(
    state: State<'_, AppState>,
    path: String,
) -> Result<ImportPreviewDto, AppError> {
    let p = state.catalog.preview_import(Path::new(&path))?;
    Ok(ImportPreviewDto::from(&p))
}

/// Cài gói đã xem trước; gói có kèm cấu hình thì thêm luôn instance vào cảnh đang chạy.
#[tauri::command(async)]
pub fn confirm_import(
    state: State<'_, AppState>,
    preview_id: String,
) -> Result<ImportDoneDto, AppError> {
    Ok(state.transfer.confirm_import(&preview_id)?.into())
}

/// Bỏ gói đang xem trước, dọn file tạm.
#[tauri::command(async)]
pub fn cancel_import(state: State<'_, AppState>, preview_id: String) {
    state.catalog.cancel_import(&preview_id);
}

#[tauri::command(async)]
pub fn remove_plugin(state: State<'_, AppState>, id: String) -> Result<(), AppError> {
    state.catalog.remove(&PluginId::parse(&id)?)
}

/// Số instance (mọi cảnh) đang dùng plugin, để báo trước khi gỡ.
#[tauri::command]
pub fn count_plugin_instances(state: State<'_, AppState>, id: String) -> Result<u32, AppError> {
    let n = state.scenes.count_instances_of(&PluginId::parse(&id)?);
    Ok(u32::try_from(n).unwrap_or(u32::MAX))
}

#[tauri::command(async)]
pub fn export_plugin(state: State<'_, AppState>, id: String, dest: String) -> Result<(), AppError> {
    state
        .catalog
        .export(&PluginId::parse(&id)?, &[], Path::new(&dest))
}

/// Đóng gói plugin kèm cấu hình và ảnh của một instance.
#[tauri::command(async)]
pub fn export_instance(
    state: State<'_, AppState>,
    id: String,
    dest: String,
) -> Result<(), AppError> {
    state
        .transfer
        .export_instance(&InstanceId::parse(&id)?, Path::new(&dest))
}
