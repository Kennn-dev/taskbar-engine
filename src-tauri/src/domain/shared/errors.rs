use thiserror::Error;

/// Giá trị không tạo được thành value object (id, đường dẫn, tên tín hiệu…).
/// Context gọi tới tự đổi lỗi này thành lỗi của nó (ví dụ `ManifestError::InvalidField`).
#[derive(Debug, Clone, PartialEq, Eq, Error)]
#[error("{kind} không hợp lệ: {value:?}")]
pub struct ParseError {
    pub kind: &'static str,
    pub value: String,
}

impl ParseError {
    pub fn new(kind: &'static str, value: impl Into<String>) -> Self {
        Self {
            kind,
            value: value.into(),
        }
    }
}
