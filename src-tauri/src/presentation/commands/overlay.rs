//! Command cho cửa sổ overlay. Overlay gọi lúc khởi động, sau đó nghe event.

use tauri::State;

use crate::application::overlay_state::OverlayState;
use crate::application::scene_resolver::ResolvedScene;
use crate::presentation::app_state::AppState;

#[tauri::command]
pub fn get_resolved_scene(state: State<'_, AppState>) -> ResolvedScene {
    state.resolved_scene()
}

#[tauri::command]
pub fn get_overlay_state(state: State<'_, AppState>) -> OverlayState {
    state.overlay_state()
}
