//! Command về plugin và font (Task 9, bước đầu).

use tauri::State;

use crate::application::ports::PluginLookup;
use crate::application::settings_dto::{PluginDto, SignalDescriptorDto};
use crate::domain::scene::asset_ref::IMAGE_EXTENSIONS;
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
