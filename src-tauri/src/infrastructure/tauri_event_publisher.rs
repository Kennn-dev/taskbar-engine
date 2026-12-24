//! `EventPublisher` thật: đổi domain event thành event Tauri gửi xuống frontend
//! (bảng "Các kênh Rust ↔ frontend" trong plan). Service gọi `publish` sau khi đã
//! nhả khóa, nên ở đây được phép đọc lại service để dựng payload.

use std::sync::{Arc, OnceLock};

use serde_json::Value;

use crate::application::overlay_state::OverlayState;
use crate::application::ports::{
    CaptureTargetPublisher, EventPublisher, HighlightPublisher, OverlayStatePublisher, SignalSink,
};
use crate::application::scene_resolver::ResolvedScene;
use crate::domain::events::DomainEvent;
use crate::domain::shared::ids::InstanceId;
use crate::domain::signal::name::SignalName;

/// Nơi phát event ra frontend. Bản thật bọc `AppHandle`; test dùng bản giả.
pub trait EventSink: Send + Sync {
    fn emit(&self, name: &str, payload: Value);
}

/// Những gì publisher cần đọc lại sau khi có event. Composition root cài đặt.
pub trait SceneFeed: Send + Sync {
    fn resolved_scene(&self) -> Option<ResolvedScene>;
    /// Danh sách plugin đổi: cảnh phải đối chiếu lại (thêm key mới, đánh dấu thiếu).
    fn catalog_changed(&self);
    /// Cài đặt chung đổi: overlay phải làm mới (ẩn/hiện, tràn, tỉ lệ).
    fn global_changed(&self);
}

pub struct TauriEventPublisher {
    sink: Arc<dyn EventSink>,
    feed: OnceLock<Arc<dyn SceneFeed>>,
}

impl TauriEventPublisher {
    pub fn new(sink: Arc<dyn EventSink>) -> Self {
        Self {
            sink,
            feed: OnceLock::new(),
        }
    }

    /// Gắn nguồn dữ liệu, một lần, sau khi đã dựng xong service.
    pub fn connect(&self, feed: Arc<dyn SceneFeed>) {
        if self.feed.set(feed).is_err() {
            tracing::warn!("publisher đã được nối, bỏ qua lần nối thứ hai");
        }
    }

    fn emit_scene(&self) {
        let Some(scene) = self.feed.get().and_then(|f| f.resolved_scene()) else {
            return;
        };
        match serde_json::to_value(&scene) {
            Ok(v) => self.sink.emit("scene-changed", v),
            Err(e) => tracing::error!(error = %e, "không serialize được ResolvedScene"),
        }
    }
}

impl EventPublisher for TauriEventPublisher {
    fn publish(&self, event: DomainEvent) {
        match event {
            DomainEvent::SceneChanged => self.emit_scene(),
            // Đổi ngôn ngữ cũng đổi `locale` của instance.
            DomainEvent::GlobalChanged => {
                self.emit_scene();
                if let Some(f) = self.feed.get() {
                    f.global_changed();
                }
            }
            DomainEvent::CatalogChanged => {
                self.sink.emit("catalog-changed", Value::Null);
                if let Some(f) = self.feed.get() {
                    f.catalog_changed();
                }
            }
            DomainEvent::PluginReloaded(id) => self.sink.emit(
                "plugin-reloaded",
                serde_json::json!({ "pluginId": id.as_str() }),
            ),
            // Overlay sẽ nhận `scene-changed` ngay sau đó (instance không còn trong cảnh).
            DomainEvent::InstanceFailed(id) => tracing::warn!(instance = %id, "instance lỗi"),
        }
    }
}

impl OverlayStatePublisher for TauriEventPublisher {
    fn overlay_state(&self, s: &OverlayState) {
        match serde_json::to_value(s) {
            Ok(v) => self.sink.emit("overlay-state", v),
            Err(e) => tracing::error!(error = %e, "không serialize được OverlayState"),
        }
    }
}

impl CaptureTargetPublisher for TauriEventPublisher {
    fn capture_target(&self, id: Option<&InstanceId>) {
        self.sink.emit(
            "capture-target",
            serde_json::json!({ "instanceId": id.map(ToString::to_string) }),
        );
    }
}

impl HighlightPublisher for TauriEventPublisher {
    fn highlight(&self, id: Option<&InstanceId>) {
        self.sink.emit(
            "highlight-instance",
            serde_json::json!({ "instanceId": id.map(ToString::to_string) }),
        );
    }
}

impl SignalSink for TauriEventPublisher {
    fn signal(&self, name: &SignalName, payload: Value) {
        self.sink.emit(
            "signal",
            serde_json::json!({ "name": name.as_str(), "payload": payload }),
        );
    }
}

/// Sink thật: phát event tới mọi cửa sổ.
pub struct TauriSink(pub tauri::AppHandle);

impl EventSink for TauriSink {
    fn emit(&self, name: &str, payload: Value) {
        use tauri::Emitter;
        if let Err(e) = self.0.emit(name, payload) {
            tracing::warn!(event = name, error = %e, "emit lỗi");
        }
    }
}
