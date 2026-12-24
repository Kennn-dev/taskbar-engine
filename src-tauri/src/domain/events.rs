//! Domain event: "đã xảy ra". Service publish qua port `EventPublisher` sau khi nhả khóa.

use super::shared::ids::{InstanceId, PluginId};

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DomainEvent {
    /// Danh sách plugin đã đổi (cài, cập nhật, gỡ, thêm thư mục dev).
    CatalogChanged,
    /// Cảnh đang chạy (hoặc danh sách cảnh) đã đổi: overlay cần dựng lại.
    SceneChanged,
    /// Cài đặt chung đã đổi.
    GlobalChanged,
    /// Một instance vừa bị đánh dấu lỗi.
    InstanceFailed(InstanceId),
    /// File của plugin dev vừa đổi: overlay phải dựng lại iframe dù version như cũ.
    PluginReloaded(PluginId),
}
