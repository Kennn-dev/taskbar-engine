//! Command về plugin (import, gỡ, export) và font. Lệnh chạm ổ đĩa chạy trên thread pool.

use std::path::Path;

use tauri::State;

use crate::application::errors::AppError;
use crate::application::settings_dto::{
    ImportDoneDto, ImportPreviewDto, InnerPackageDto, PluginDto, SignalDescriptorDto,
};
use crate::domain::scene::asset_ref::IMAGE_EXTENSIONS;
use crate::domain::shared::ids::{InstanceId, PluginId};
use crate::presentation::app_state::AppState;

/// Mọi plugin, kèm biểu tượng đọc từ ổ đĩa.
#[tauri::command(async)]
pub fn list_plugins(state: State<'_, AppState>) -> Vec<PluginDto> {
    state.catalog.cards().iter().map(PluginDto::from).collect()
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

/// Các gói plugin nằm trong một file zip; rỗng khi file đó chính là một gói plugin.
#[tauri::command(async)]
pub fn list_inner_packages(
    state: State<'_, AppState>,
    path: String,
) -> Result<Vec<InnerPackageDto>, AppError> {
    let found = state.catalog.inner_packages(Path::new(&path))?;
    Ok(found.into_iter().map(InnerPackageDto::from).collect())
}

/// Giải nén và kiểm gói zip, chưa cài gì. `inner`: gói nằm trong `path`, theo
/// `list_inner_packages`.
#[tauri::command(async)]
pub fn preview_import(
    state: State<'_, AppState>,
    path: String,
    inner: Option<u32>,
) -> Result<ImportPreviewDto, AppError> {
    let path = Path::new(&path);
    let p = match inner {
        Some(index) => state.catalog.preview_inner(path, index)?,
        None => state.catalog.preview_import(path)?,
    };
    Ok(ImportPreviewDto::from(&p))
}

/// Cài gói đã xem trước. `add_to_scene`: thêm luôn vào cảnh đang chạy.
#[tauri::command(async)]
pub fn confirm_import(
    state: State<'_, AppState>,
    preview_id: String,
    add_to_scene: bool,
) -> Result<ImportDoneDto, AppError> {
    Ok(state
        .transfer
        .confirm_import(&preview_id, add_to_scene)?
        .into())
}

/// Bỏ gói đang xem trước, dọn file tạm.
#[tauri::command(async)]
pub fn cancel_import(state: State<'_, AppState>, preview_id: String) {
    state.catalog.cancel_import(&preview_id);
}

/// Gỡ plugin khỏi máy. `erase_data`: xóa luôn những gì plugin đã lưu.
#[tauri::command(async)]
pub fn remove_plugin(
    state: State<'_, AppState>,
    id: String,
    erase_data: bool,
) -> Result<(), AppError> {
    state.dev.remove(&PluginId::parse(&id)?, erase_data)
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
