# Thêm một tín hiệu mới

Thêm tín hiệu = viết **một** provider rồi đăng ký nó. Validator, `SceneResolver`, form cài đặt và overlay đọc từ danh sách trong `signals/mod.rs`, nên không phải sửa chỗ nào khác. Chi tiết và lỗi thường gặp: skill `signal-provider`.

1. **Tên** đúng regex `^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)*$`. Nhóm thì dùng namespace (`media.nowPlaying`).
2. **File** `src-tauri/src/infrastructure/signals/<tên>.rs`:
   - struct payload `#[derive(Serialize, specta::Type)]`, `#[serde(rename_all = "camelCase")]`; có `supported: bool` nếu máy có thể không hỗ trợ;
   - hàm thuần tính payload (để test), tách khỏi phần đọc Win32 (phần `unsafe` nằm trong `infrastructure/win32/`);
   - `impl SignalProvider`: `descriptor()` (tên, nhãn quyền vi/en, `max_rate_hz`), `start(emit)` chạy `Ticker` hoặc thread riêng và gọi `emit.send(&payload)`, `stop()` dừng hẳn.
3. **Đăng ký** một dòng trong `signals/mod.rs::register_builtin` (bọc `#[cfg(windows)]` nếu chỉ chạy trên Windows), **và** thêm `descriptor()` của nó vào `builtin_descriptors()` cùng file (catalog đọc danh sách này để kiểm manifest). Quên một trong hai thì test `builtin_known_matches_registry` đỏ.
4. **Test**: hàm thuần; `start → stop → start` không rò thread; `signal_new_provider_needs_no_other_changes` vẫn xanh.
5. **Spec**: thêm một dòng vào bảng mục 5 của plugin-api-spec, **qua `/spec-change`**.

Không cần làm:
- tự throttle: `SignalEmitter` bỏ các lần gửi sớm hơn `1000 / max_rate_hz` ms;
- tự bật lúc mở app: registry chỉ `start` khi overlay báo có instance nghe (`report_subscriptions`) và `stop` khi instance cuối cùng thôi nghe;
- sửa overlay: overlay chuyển event `signal` tới đúng instance đã khai báo tín hiệu đó (`cursor` được dịch về toạ độ instance).

Quy tắc tương thích (spec mục 5.1): trong `apiVersion` 1 được thêm tín hiệu và thêm trường. Không đổi tên, không xóa, không đổi ý nghĩa trường đã có.
