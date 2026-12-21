//! Command về plugin và font (Task 9, bước đầu).

use tauri::State;

use crate::application::ports::PluginLookup;
use crate::application::settings_dto::PluginDto;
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

#[tauri::command]
pub fn list_system_fonts(state: State<'_, AppState>) -> Vec<String> {
    state.fonts.families()
}
