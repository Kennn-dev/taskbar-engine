---
name: signal-provider
description: Use when adding or changing a plugin signal (cursor, time, audio, brightness, system, or a new one like media.nowPlaying / sys.cpu), touching SignalRegistry, SignalProvider, SignalEmitter, signal payload fields, or signal permission labels.
---

# Thêm hoặc sửa một tín hiệu

Tín hiệu được quản lý bằng **registry**. Thêm tín hiệu mới = viết **một** provider rồi đăng ký nó. Nếu bạn thấy mình phải sửa overlay, validator, form cài đặt hay một danh sách hardcode nào đó, nghĩa là bạn đang làm sai.

## Các bước

1. **Tên** đúng regex `^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)*$`. Nhóm tín hiệu thì dùng namespace (`media.nowPlaying`).
2. **Payload**: struct có `#[derive(Serialize, Type)]` và `#[serde(rename_all = "camelCase")]`. Nếu tín hiệu có thể không được hỗ trợ trên một số máy thì có trường `supported: bool`.
3. **Provider** đặt ở `src-tauri/src/infrastructure/signals/<tên>.rs`:
   ```rust
   pub struct CpuProvider { stop: Option<StopHandle> }
   impl SignalProvider for CpuProvider {
       fn descriptor(&self) -> SignalDescriptor {
           SignalDescriptor { name: SignalName::parse("sys.cpu").unwrap(),
               permission_label: LocalizedText::map("Đọc mức dùng CPU", "Read CPU usage"), max_rate_hz: 2 }
       }
       fn start(&mut self, emit: SignalEmitter) { /* thread hoặc timer; gọi emit.send(payload) */ }
       fn stop(&mut self) { /* dừng hẳn, không để thread mồ côi */ }
   }
   ```
   - Tách phần tính toán thuần thành hàm riêng để test (ví dụ `audio::compute_frame`).
   - Không tự throttle: `SignalEmitter` đã throttle theo `max_rate_hz`.
   - Chỉ gửi khi giá trị đổi, nếu tín hiệu có bản chất như vậy.
4. **Đăng ký** một dòng trong `infrastructure/signals/mod.rs::register_builtin`.
5. **Test**:
   - hàm thuần;
   - `new_provider_needs_no_other_changes` vẫn xanh;
   - `start` → `stop` → `start` không rò thread.
6. **Spec**: thêm một dòng vào bảng tín hiệu của plugin-api-spec, **qua `/spec-change`**.
7. Plugin debug tự hiện tín hiệu mới (nó in mọi tín hiệu nhận được), nên không phải sửa.

## Tương thích (spec mục 5.1)

- Trong `apiVersion` 1: **được thêm** tín hiệu mới, **được thêm** trường mới vào payload.
- **Không đổi tên, không xóa, không đổi ý nghĩa** một trường đã có. Muốn thay đổi kiểu đó thì tạo trường mới hoặc tín hiệu mới, rồi viết ADR.

## Lỗi thường gặp

| Sai | Đúng |
|---|---|
| Thêm `"sys.cpu"` vào một mảng hằng ở TS hoặc ở validator | Chỉ đăng ký provider; các nơi khác tự đọc từ registry |
| Provider chạy luôn từ lúc mở app | Registry chỉ `start` khi có instance nghe |
| Gửi 1000 lần/giây | Đặt `max_rate_hz`; chỉ gửi khi giá trị đổi |
| Đổi `level` thành `volume` cho "đẹp" | Giữ `level`; nếu thật sự cần thì thêm trường mới |
| Vòng lặp của provider dính liền với nguồn thật (cpal, WMI, Win32) nên không test được (review M2) | Tách phần quyết định ra kiểu thuần nhận `now` và giá trị giả (`OnChange`, `ReopenPolicy`, `cursor::Motion`), test ở đó |
| Nguồn kiểu đẩy (callback) ngừng gọi thì giá trị cuối kẹt mãi (review M2: `audio`) | Đặt hạn cho dữ liệu cũ (`STALE_AFTER`), quá hạn thì về giá trị nghỉ |
| Gọi `stop()` (chờ thread kết thúc) từ main thread, hoặc đo khoảng thời gian bằng giờ hệ thống (review M2) | Đổi đăng ký qua `SubscriptionQueue`; đo bằng `Instant` hoặc `SystemClock` đơn điệu |
| Phân loại lỗi của nguồn (cpal, WMI) viết thẳng trong callback, không test (review M2 vòng 1 và 2) | Phân loại lỗi cũng là quyết định: tách hàm thuần (`kills_stream`) và test. Phần nối còn lại phải có mục QA |
| Giá trị nhớ đệm sống lâu hơn nguồn của nó (review M2 vòng 1 và 2) | Tín hiệu không còn đăng ký thì xóa khỏi `RuntimeManager.latest`; provider start lại phải gửi giá trị đầu |
