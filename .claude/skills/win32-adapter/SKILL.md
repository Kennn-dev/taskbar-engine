---
name: win32-adapter
description: Use when writing or debugging code in src-tauri/src/infrastructure/win32/ or anything calling the windows crate — taskbar position (SHAppBarMessage), window styles, SetWindowPos/topmost, SetWinEventHook, TaskbarCreated, DPI, cursor polling, GetAsyncKeyState, fullscreen detection — or when an overlay/taskbar behavior only reproduces on a real Windows machine.
---

# Win32 adapter

Code Win32 **khó test và dễ vỡ**, nên giữ nó **mỏng**: đọc dữ liệu từ Windows rồi trả về kiểu domain (`TaskbarGeometry`, `SystemSnapshot`), hoặc nhận lệnh từ port (`OverlaySurface`) rồi gọi API. **Mọi quyết định đều nằm ở domain** (`OverlayLayout`, `VisibilityPolicy`, `InteractionPolicy`), nơi test được trên Linux.

## Quy tắc

1. **`unsafe` chỉ nằm trong adapter.** Mỗi khối `unsafe` có comment `// SAFETY:` giải thích vì sao an toàn. Bọc handle bằng struct có `Drop` (ví dụ `HookGuard` gọi `UnhookWinEvent`).
2. **Thread**:
   - `SetWinEventHook` và hidden window cần **message loop** trên chính thread đã tạo chúng. Dùng một thread riêng (`win32-events`) chạy `GetMessageW`.
   - Callback **không xử lý nặng**: chỉ gửi tín hiệu qua channel, sau đó `OverlayCoordinator` mới gọi `refresh()`.
3. **Throttle**: `EVENT_OBJECT_LOCATIONCHANGE` bắn liên tục, nên lọc chỉ cửa sổ top-level và gom lại 100 ms. Poll con trỏ mỗi 16 ms, chỉ chạy khi có người nghe.
4. **DPI**: tọa độ từ Win32 là pixel vật lý. Đổi sang CSS px chỉ ở `OverlayLayout` (domain), không đổi rải rác.
5. **Explorer khởi động lại**: đăng ký `RegisterWindowMessageW("TaskbarCreated")`. Khi nhận được thì query lại taskbar, đặt lại vị trí và `reassert_topmost`.
6. **Không giành focus**: overlay luôn có `WS_EX_NOACTIVATE`, và `SetWindowPos` luôn có `SWP_NOACTIVATE`.
7. Lỗi Win32 (handle null, API trả `FALSE`) → ghi `tracing::warn!` rồi trả `None`/`Err`. **Không `unwrap()`.**

## Test và kiểm chứng

- Tách phần thuần ra để test: tính toán rect, lọc cửa sổ (`fn is_touching(win: WinInfo, taskbar: ScreenRect) -> bool` nhận struct thuần).
- Phần không test tự động được thì **ghi checklist thủ công** vào `docs/qa/<mốc>.md`, theo dạng:
  ```
  - [ ] Phóng to VS Code → phần tràn của decor bị cắt trong 200 ms. Kết quả: ___
  ```
  Ghi thêm vào mục "Cần Nhat" trong `progress.md`. **Không đánh dấu task xong** khi checklist chưa được Nhat chạy (hoặc chính bạn chạy, nếu bạn đang ở trên Windows và quan sát được).
- Đang chạy trên Windows thì chạy `npm run tauri dev` và tự quan sát trước khi nhờ Nhat.

## Lỗi thường gặp

| Sai | Đúng |
|---|---|
| Quyết định `visible` ngay trong callback hook | Callback → channel → `OverlayCoordinator::refresh()` → `VisibilityPolicy` |
| Gọi `SetWindowPos` liên tục mỗi frame | Chỉ gọi khi geometry đổi; `reassert_topmost` khi foreground đổi |
| Hook tạo trên thread Tauri async | Thread riêng có message loop |
| Bỏ qua `DWMWA_CLOAKED` | Cửa sổ bị cloak (UWP bị ẩn) không tính là chạm taskbar |
| Đổi `GWL_EXSTYLE` mà không báo hệ thống (review Task 6) | Sau mỗi lần style thật sự đổi, gọi `SetWindowPos` với `SWP_FRAMECHANGED|NOMOVE|NOSIZE|NOZORDER|NOACTIVATE`; `SetLastError(0)` trước `Get/SetWindowLongPtrW` để phân biệt lỗi với giá trị 0 |
| Gọi `SetWindowPos`/`ShowWindow` khi đang giữ khóa (review Task 6) | Gọi chéo thread gửi message đồng bộ sang thread UI: nhả khóa trước, hoặc `SWP_ASYNCWINDOWPOS` |
| Logic quyết định nằm trong adapter nên không test được (review Task 6: `place_overlay`; review Task 10: điều kiện fullscreen, lọc QUNS) | Adapter chỉ đọc dữ liệu thô (`ForegroundInfo`, `NotificationState`); điều kiện là hàm thuần trong `domain/display/visibility_policy.rs`, có test |
| "Fullscreen = phủ kín màn hình" (review Task 10) | Taskbar tự ẩn thì cửa sổ phóng to cũng phủ kín: loại `IsZoomed && WS_CAPTION` (không dựa một cờ: popup không viền phóng to vẫn là game borderless). QA luôn có game borderless và F11 trình duyệt không Chromium. QUNS busy/D3D áp cho mọi màn: chỉ tính khi foreground ở màn có taskbar. Bỏ qua shell (Alt-Tab `XamlExplorerHostIslandWindow`) và cửa sổ cloak |
| Tín hiệu một lần (TaskbarCreated, đổi DPI) bị bỏ khi probe trả `None` (review Task 10) | Coordinator giữ cờ `pending` tới lần làm mới thành công; đổi DPI thì `force_place` sau khi Tauri tự đặt cỡ |
| `while GetMessageW(..).as_bool()` (review Task 10) | `GetMessageW` trả -1 khi lỗi, `as_bool()` coi là true và quay vòng 100% CPU: so `0`/`-1` rồi thoát |
| Bỏ `WS_EX_TRANSPARENT` mà giữ `WS_EX_LAYERED` để bắt chuột (Task 14) | Click vẫn đi xuyên. Bật/tắt cả hai cờ cùng lúc trong `set_click_through` |
| Thời gian ân hạn đếm theo số vòng lặp, trong khi vòng lặp còn bị tin nhắn đánh thức (review Task 14) | Tính theo thời gian (`Instant`), có test đánh thức sớm |
| Giữ overlay trên taskbar chỉ bằng `HWND_TOPMOST` | Mở Start/Search thì taskbar lên band cao hơn: taskbar phải là owner của overlay, gắn lại sau khi Explorer khởi động lại (ADR 0012) |
