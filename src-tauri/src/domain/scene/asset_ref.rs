//! Tham chiếu tới một file mà plugin dùng, không biết URL (review #6).
//! Chỉ `infrastructure/plugin_protocol.rs` đổi nó thành URL.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(tag = "kind", content = "path", rename_all = "camelCase")]
pub enum AssetRef {
    /// Đường dẫn trong gói plugin (ví dụ `default` của tùy chỉnh `image`).
    Bundled(String),
    /// Tên file trong thư mục dữ liệu của instance (ảnh người dùng chọn).
    UserFile(String),
}
