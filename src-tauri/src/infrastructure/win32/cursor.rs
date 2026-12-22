//! Vị trí con trỏ chuột (pixel vật lý; app là per-monitor DPI aware) và nút đang giữ.

use windows::Win32::Foundation::POINT;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, VK_LBUTTON, VK_MBUTTON, VK_RBUTTON, VK_XBUTTON1, VK_XBUTTON2,
};
use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;

use crate::application::ports::{PointerProbe, PointerState};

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

/// Có nút chuột nào đang được giữ không. Hỏi mọi nút nên không cần biết người dùng có
/// đổi nút trái/phải hay không (API trả theo nút vật lý).
fn any_button_down() -> bool {
    [VK_LBUTTON, VK_RBUTTON, VK_MBUTTON, VK_XBUTTON1, VK_XBUTTON2]
        .iter()
        // SAFETY: chỉ đọc trạng thái phím, không nhận con trỏ. Bit cao (số âm) = đang giữ.
        .any(|vk| unsafe { GetAsyncKeyState(i32::from(vk.0)) } < 0)
}

pub struct Win32Pointer;

impl PointerProbe for Win32Pointer {
    fn pointer(&self) -> Option<PointerState> {
        let (x, y) = position()?;
        Some(PointerState {
            x,
            y,
            button_down: any_button_down(),
        })
    }
}
