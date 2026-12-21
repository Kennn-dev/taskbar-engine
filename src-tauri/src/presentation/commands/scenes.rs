//! Command cho tab Cảnh (Task 9, bước đầu). Chỉ đổi DTO ↔ lời gọi use case.

use std::path::PathBuf;

use tauri::State;

use crate::application::errors::AppError;
use crate::application::settings_dto::{SceneBookDto, ValuesPatch};
use crate::domain::shared::ids::{InstanceId, PluginId};
use crate::presentation::app_state::AppState;

#[tauri::command]
pub fn get_scene_book(state: State<'_, AppState>) -> SceneBookDto {
    SceneBookDto::from(&state.scenes.snapshot())
}

/// Thêm plugin lên trên cùng cảnh đang chạy. Trả id instance mới.
#[tauri::command]
pub fn add_instance(state: State<'_, AppState>, plugin_id: String) -> Result<String, AppError> {
    let id = state.scenes.add_instance(&PluginId::parse(&plugin_id)?)?;
    Ok(id.to_string())
}

#[tauri::command]
pub fn remove_instance(state: State<'_, AppState>, id: String) -> Result<(), AppError> {
    state.scenes.remove_instance(&InstanceId::parse(&id)?)
}

#[tauri::command]
pub fn set_instance_enabled(
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
) -> Result<(), AppError> {
    state.scenes.set_enabled(&InstanceId::parse(&id)?, enabled)
}

/// Đổi một vài giá trị; giá trị được kẹp theo schema của plugin.
#[tauri::command]
pub fn update_instance_values(
    state: State<'_, AppState>,
    id: String,
    patch: ValuesPatch,
) -> Result<(), AppError> {
    state
        .scenes
        .update_values(&InstanceId::parse(&id)?, &patch.0)
}

/// Copy ảnh người dùng chọn (đường dẫn từ hộp thoại mở file) vào dữ liệu instance.
#[tauri::command]
pub fn set_instance_image(
    state: State<'_, AppState>,
    id: String,
    key: String,
    path: String,
) -> Result<(), AppError> {
    state
        .scenes
        .set_instance_image(&InstanceId::parse(&id)?, &key, &PathBuf::from(path))
        .map(|_| ())
}
