//! Command cho tab Cảnh. Chỉ đổi DTO ↔ lời gọi use case.
//! Lệnh có ghi file chạy trên thread pool (`async`), không chặn main thread.

use std::path::PathBuf;

use tauri::State;

use crate::application::errors::AppError;
use crate::application::scene_resolver::LayoutDto;
use crate::application::settings_dto::{AddedImagesDto, SceneBookDto, ValuesPatch};
use crate::domain::scene::layout::Layout;
use crate::domain::shared::ids::{InstanceId, PluginId, SceneId};
use crate::presentation::app_state::AppState;

#[tauri::command]
pub fn get_scene_book(state: State<'_, AppState>) -> SceneBookDto {
    SceneBookDto::new(&state.scenes.snapshot(), state.first_run)
}

/// Thêm plugin lên trên cùng cảnh đang chạy. Trả id instance mới.
#[tauri::command(async)]
pub fn add_instance(state: State<'_, AppState>, plugin_id: String) -> Result<String, AppError> {
    let id = state.scenes.add_instance(&PluginId::parse(&plugin_id)?)?;
    Ok(id.to_string())
}

#[tauri::command(async)]
pub fn remove_instance(state: State<'_, AppState>, id: String) -> Result<(), AppError> {
    state.scenes.remove_instance(&InstanceId::parse(&id)?)
}

/// Đưa mọi tùy chỉnh của instance về mặc định.
#[tauri::command(async)]
pub fn reset_instance_values(state: State<'_, AppState>, id: String) -> Result<(), AppError> {
    state.scenes.reset_values(&InstanceId::parse(&id)?)
}

/// Hoàn tác `remove_instance` hoặc `reset_instance_values` vừa làm với instance này.
#[tauri::command(async)]
pub fn undo_instance_change(state: State<'_, AppState>, id: String) -> Result<(), AppError> {
    state.scenes.undo(&InstanceId::parse(&id)?)
}

#[tauri::command(async)]
pub fn set_instance_enabled(
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
) -> Result<(), AppError> {
    state.scenes.set_enabled(&InstanceId::parse(&id)?, enabled)
}

/// Đổi một vài giá trị; giá trị được kẹp theo schema của plugin.
#[tauri::command(async)]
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
#[tauri::command(async)]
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

/// Thêm nhiều ảnh một lần: mỗi ảnh là một bản riêng của plugin mà `id` đang dùng.
#[tauri::command(async)]
pub fn add_images(
    state: State<'_, AppState>,
    id: String,
    paths: Vec<String>,
) -> Result<AddedImagesDto, AppError> {
    let paths: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).collect();
    let added = state.scenes.add_images(&InstanceId::parse(&id)?, &paths)?;
    Ok(added.into())
}

/// Thứ tự lớp mới của cảnh đang chạy: đủ mọi instance, phần tử cuối nằm trên cùng.
#[tauri::command(async)]
pub fn reorder_instances(state: State<'_, AppState>, ids: Vec<String>) -> Result<(), AppError> {
    let ids = ids
        .iter()
        .map(|i| InstanceId::parse(i))
        .collect::<Result<Vec<_>, _>>()?;
    state.scenes.reorder(&ids)
}

#[tauri::command(async)]
pub fn set_instance_layout(
    state: State<'_, AppState>,
    id: String,
    layout: LayoutDto,
) -> Result<(), AppError> {
    state
        .scenes
        .set_layout(&InstanceId::parse(&id)?, Layout::try_from(&layout)?)
}

/// Độ mờ 0–1, ngoài khoảng thì kẹp.
#[tauri::command(async)]
pub fn set_instance_opacity(
    state: State<'_, AppState>,
    id: String,
    opacity: f32,
) -> Result<(), AppError> {
    state.scenes.set_opacity(&InstanceId::parse(&id)?, opacity)
}

#[tauri::command(async)]
pub fn set_instance_interactive(
    state: State<'_, AppState>,
    id: String,
    interactive: bool,
) -> Result<(), AppError> {
    state
        .scenes
        .set_interactive(&InstanceId::parse(&id)?, interactive)
}

#[tauri::command(async)]
pub fn set_instance_sound(
    state: State<'_, AppState>,
    id: String,
    sound: bool,
) -> Result<(), AppError> {
    state.scenes.set_sound(&InstanceId::parse(&id)?, sound)
}

/// Chạy lại instance đã bị đánh dấu lỗi.
#[tauri::command(async)]
pub fn retry_instance(state: State<'_, AppState>, id: String) -> Result<(), AppError> {
    state.scenes.retry(&InstanceId::parse(&id)?)
}

/// Overlay vẽ viền quanh instance này; `null` là bỏ viền.
#[tauri::command]
pub fn highlight_instance(state: State<'_, AppState>, id: Option<String>) -> Result<(), AppError> {
    let id = id.map(|i| InstanceId::parse(&i)).transpose()?;
    state.highlight.highlight(id.as_ref());
    Ok(())
}

/// Trả id cảnh mới. Cảnh đang chạy không đổi.
#[tauri::command(async)]
pub fn create_scene(state: State<'_, AppState>, name: String) -> Result<String, AppError> {
    Ok(state.scenes.create_scene(&name)?.to_string())
}

#[tauri::command(async)]
pub fn rename_scene(state: State<'_, AppState>, id: String, name: String) -> Result<(), AppError> {
    state.scenes.rename_scene(&SceneId::parse(&id)?, &name)
}

/// Ảnh đại diện của cảnh (`data:` URL nhỏ, webp hoặc png). `None`: bỏ ảnh.
#[tauri::command(async)]
pub fn set_scene_avatar(
    state: State<'_, AppState>,
    id: String,
    avatar: Option<String>,
) -> Result<(), AppError> {
    state
        .scenes
        .set_scene_avatar(&SceneId::parse(&id)?, avatar.as_deref())
}

/// Xóa cảnh cùng dữ liệu các instance trong đó. Không hoàn tác được.
#[tauri::command(async)]
pub fn delete_scene(state: State<'_, AppState>, id: String) -> Result<(), AppError> {
    state.scenes.delete_scene(&SceneId::parse(&id)?)
}

#[tauri::command(async)]
pub fn set_active_scene(state: State<'_, AppState>, id: String) -> Result<(), AppError> {
    state.scenes.set_active(&SceneId::parse(&id)?)
}
