//! Vị trí con trỏ chuột (pixel vật lý; app là per-monitor DPI aware).

use windows::Win32::Foundation::POINT;
use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;

pub fn position() -> Option<(i32, i32)> {
    let mut pt = POINT::default();
    // SAFETY: `pt` là struct trên stack, GetCursorPos chỉ ghi vào đó.
    match unsafe { GetCursorPos(&mut pt) } {
        Ok(()) => Some((pt.x, pt.y)),
        Err(e) => {
            // Ví dụ màn hình khóa / desktop bảo mật: bỏ qua lần đọc này.
            tracing::trace!(error = %e, "GetCursorPos lỗi");
            None
        }
    }
}
