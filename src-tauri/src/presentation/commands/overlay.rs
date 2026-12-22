//! Command cho cửa sổ overlay: trạng thái ban đầu (gọi lúc khởi động, sau đó nghe
//! event) và `decor.storage` của plugin.

use serde_json::Value;
use tauri::State;

use crate::application::errors::AppError;
use crate::application::instance_storage::{JsonValue, StorageGetResult};

use crate::application::overlay_state::OverlayState;
use crate::application::scene_resolver::ResolvedScene;
use crate::domain::shared::ids::InstanceId;
use crate::domain::signal::subscription::SubscriptionSet;
use crate::presentation::app_state::AppState;

#[tauri::command]
pub fn get_resolved_scene(state: State<'_, AppState>) -> ResolvedScene {
    state.resolved_scene()
}

#[tauri::command]
pub fn get_overlay_state(state: State<'_, AppState>) -> OverlayState {
    state.overlay_state()
}

/// `decor.storage.get`. Chạy trên thread pool; overlay gửi lệnh storage nối tiếp
/// theo từng instance nên thứ tự get/set của plugin được giữ.
#[tauri::command(async)]
pub fn storage_get(
    state: State<'_, AppState>,
    instance_id: String,
    key: String,
) -> Result<StorageGetResult, AppError> {
    let value = state.storage.get(&InstanceId::parse(&instance_id)?, &key)?;
    Ok(StorageGetResult {
        found: value.is_some(),
        value: value.unwrap_or(Value::Null),
    })
}

/// `decor.storage.set`. Vượt 1 MB thì trả `StorageQuotaExceeded`, dữ liệu cũ giữ nguyên.
#[tauri::command(async)]
pub fn storage_set(
    state: State<'_, AppState>,
    instance_id: String,
    key: String,
    value: JsonValue,
) -> Result<(), AppError> {
    state
        .storage
        .set(&InstanceId::parse(&instance_id)?, &key, value.0)
}

#[tauri::command(async)]
pub fn storage_remove(
    state: State<'_, AppState>,
    instance_id: String,
    key: String,
) -> Result<(), AppError> {
    state
        .storage
        .remove(&InstanceId::parse(&instance_id)?, &key)
}

/// Overlay báo tập tín hiệu mà các instance đang chạy cần. Registry chỉ chạy provider
/// có người nghe. Lệnh đồng bộ (không `async`) để hai lần báo liên tiếp giữ đúng thứ tự.
#[tauri::command]
pub fn report_subscriptions(state: State<'_, AppState>, names: Vec<String>) {
    state.signals.apply(&SubscriptionSet::from_names(names));
}
