//! Tham chiếu tới một file mà plugin dùng, không biết URL (review #6).
//! Chỉ `infrastructure/plugin_protocol.rs` đổi nó thành URL.

use serde::{Deserialize, Serialize};

/// Đuôi file (chữ thường) dùng được cho tùy chỉnh `image`. Không có `svg`: SVG chứa
/// được script. UI lấy danh sách này qua lệnh `image_extensions`.
pub const IMAGE_EXTENSIONS: [&str; 7] = ["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp"];

/// Ảnh người dùng chọn lớn nhất (byte).
pub const MAX_USER_IMAGE_BYTES: u64 = 20 * 1024 * 1024;

/// `true` nếu tên file có đuôi ảnh hợp lệ (không phân biệt hoa thường).
pub fn is_image_file_name(name: &str) -> bool {
    name.rsplit_once('.')
        .map(|(_, e)| IMAGE_EXTENSIONS.contains(&e.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(tag = "kind", content = "path", rename_all = "camelCase")]
pub enum AssetRef {
    /// Đường dẫn trong gói plugin (ví dụ `default` của tùy chỉnh `image`).
    Bundled(String),
    /// Tên file trong thư mục dữ liệu của instance (ảnh người dùng chọn).
    UserFile(String),
}
