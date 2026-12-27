//! Command cho cửa sổ overlay: trạng thái ban đầu (gọi lúc khởi động, sau đó nghe
//! event) và `decor.storage` của plugin.

use serde_json::Value;
use tauri::State;

use crate::application::errors::AppError;
use crate::application::instance_storage::{JsonValue, StorageGetResult, StorageScope};
use crate::application::interaction_tracker::InstanceRegionsDto;
use crate::application::overlay_state::OverlayState;
use crate::application::ports::MediaAction;
use crate::application::scene_resolver::ResolvedScene;
use crate::domain::shared::ids::{InstanceId, PluginId};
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
    scope: StorageScope,
    instance_id: String,
    key: String,
) -> Result<StorageGetResult, AppError> {
    let value = state
        .storage
        .get(scope, &InstanceId::parse(&instance_id)?, &key)?;
    Ok(StorageGetResult {
        found: value.is_some(),
        value: value.unwrap_or(Value::Null),
    })
}

/// `decor.storage.set`. Vượt 1 MB thì trả `StorageQuotaExceeded`, dữ liệu cũ giữ nguyên.
#[tauri::command(async)]
pub fn storage_set(
    state: State<'_, AppState>,
    scope: StorageScope,
    instance_id: String,
    key: String,
    value: JsonValue,
) -> Result<(), AppError> {
    state
        .storage
        .set(scope, &InstanceId::parse(&instance_id)?, &key, value.0)
}

#[tauri::command(async)]
pub fn storage_remove(
    state: State<'_, AppState>,
    scope: StorageScope,
    instance_id: String,
    key: String,
) -> Result<(), AppError> {
    state
        .storage
        .remove(scope, &InstanceId::parse(&instance_id)?, &key)
}

/// Overlay báo tập tín hiệu mà các instance đang chạy cần. Registry chỉ chạy provider
/// có người nghe. Lệnh đồng bộ (không `async`) để hai lần báo liên tiếp giữ đúng thứ tự.
#[tauri::command]
pub fn report_subscriptions(state: State<'_, AppState>, names: Vec<String>) {
    state
        .subscriptions
        .replace(SubscriptionSet::from_names(names));
}

/// Toàn bộ vùng nhận click hiện có (thứ tự lớp, cuối là trên cùng). Đồng bộ để giữ thứ
/// tự; chỉ gửi vào hàng đợi nên không chặn main thread.
#[tauri::command]
pub fn report_hit_regions(
    state: State<'_, AppState>,
    regions: Vec<InstanceRegionsDto>,
) -> Result<(), AppError> {
    let regions = regions
        .into_iter()
        .map(InstanceRegionsDto::into_domain)
        .collect::<Result<Vec<_>, _>>()?;
    state.hit_regions.replace(regions);
    Ok(())
}

/// `media.control` của plugin. Overlay đã kiểm quyền và tương tác gần đây. `false`: không có
/// app nhạc nào nhận lệnh. Async: chờ app nhạc trả lời.
#[tauri::command(async)]
pub fn media_control(state: State<'_, AppState>, action: MediaAction) -> Result<bool, AppError> {
    state.media.control(action)
}

/// Overlay sắp phát tiếng giúp plugin (`true`) hoặc đã phát xong (`false`). Trả về khi đường
/// tiếng đã đổi xong. Overlay chờ lệnh trước xong mới gửi lệnh sau.
#[tauri::command(async)]
pub fn set_overlay_audible(state: State<'_, AppState>, audible: bool) -> Result<(), AppError> {
    state.overlay_audio.set_muted(!audible)
}

/// Watchdog của overlay gỡ một instance (lỗi quá nhiều, tự điều hướng…). Async: có
/// ghi file cảnh, không chạy trên main thread; thứ tự không quan trọng.
#[tauri::command(async)]
pub fn instance_failed(
    state: State<'_, AppState>,
    instance_id: String,
    reason: String,
) -> Result<(), AppError> {
    let id = InstanceId::parse(&instance_id)?;
    let reason: String = reason.chars().take(64).collect();
    tracing::warn!(instance = %id, %reason, "overlay báo instance lỗi");
    state.scenes.mark_failed(&id)
}

/// Plugin treo (ADR 0007). Async: use case chờ WebView2 tới 3 s, không chạy trên main
/// thread.
#[tauri::command(async)]
pub fn plugin_hung(state: State<'_, AppState>, plugin_id: String) -> Result<(), AppError> {
    let id = PluginId::parse(&plugin_id)?;
    state.scenes.plugin_hung(&id)
}
