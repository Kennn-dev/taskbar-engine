# QA plugin không mất khi mở Start (ADR 0012)

**Chuẩn bị:** chạy bản có sửa, có ít nhất một plugin đang hiện trên taskbar.

| # | Bước | Kỳ vọng | Kết quả (✅ / ❌ + ghi chú) |
|---|---|---|---|
| 25.1 | Bấm phím Windows, đợi 2 giây, đóng lại. Làm 3 lần | Plugin hiện suốt lúc Start mở và sau khi đóng | ___ |
| 25.2 | Bấm Win+S, rồi Esc | Như 25.1 | ___ |
| 25.3 | Khi Start đang mở, bấm icon app và khay hệ thống | Bấm được như thường | ___ |
| 25.4 | Bấm và kéo plugin nhận chuột (bật "cho phép click"), cả trước và sau khi mở Start | Plugin nhận chuột như trước | ___ |
| 25.5 | Mở video hoặc game toàn màn hình, rồi thoát. Thử cả F11 trong trình duyệt, không đổi cửa sổ | Plugin ẩn khi toàn màn hình, hiện lại khi thoát | ___ |
| 25.6 | Task Manager → Windows Explorer → Restart, mở Start ngay khi taskbar vừa hiện lại | Taskbar và plugin hiện lại; mở Start plugin vẫn còn | ___ |
| 25.7 | Bật tự ẩn taskbar, đưa chuột xuống đáy, mở Start | Plugin hiện và ẩn cùng taskbar | ___ |
| 25.8 | Mở cài đặt từ khay, bấm icon taskbar liên tục trong lúc nó đang mở | Taskbar không khựng | ___ |
| 25.9 | Mở app khi menu Start đang mở, rồi mở Start thêm lần nữa | Plugin vẫn hiện | ___ |
