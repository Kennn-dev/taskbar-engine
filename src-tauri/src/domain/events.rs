//! Domain event: "đã xảy ra". Service publish qua port `EventPublisher` sau khi nhả khóa.

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DomainEvent {
    /// Danh sách plugin đã đổi (cài, cập nhật, gỡ, thêm thư mục dev).
    CatalogChanged,
}
