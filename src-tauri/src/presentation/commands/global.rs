//! Command cho tab Cài đặt chung. Giá trị hiện tại nằm trong `get_scene_book`.

use tauri::State;

use crate::application::errors::AppError;
use crate::application::settings_dto::GlobalPatchDto;
use crate::presentation::app_state::AppState;

#[tauri::command(async)]
pub fn update_global(state: State<'_, AppState>, patch: GlobalPatchDto) -> Result<(), AppError> {
    state.global.update(&(&patch).into())
}
