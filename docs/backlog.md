# Backlog — ý tưởng và góp ý chưa nằm trong plan

AI chỉ ghi vào đây, **không tự làm**. Nhat chọn mục nào để đưa vào plan (kèm ADR nếu cần).

| Ngày | Nguồn | Mục | Ghi chú |
|---|---|---|---|
| 2026-12-18 | thiết kế | Nơi chia sẻ plugin online | Ngoài phạm vi; hiện chia sẻ bằng file zip |
| 2026-12-18 | thiết kế | Thêm tín hiệu: bài nhạc đang phát, CPU/RAM, cửa sổ focus, thông báo | Làm theo skill `signal-provider` khi được chọn |
| 2026-12-18 | thiết kế | Nhiều màn hình; taskbar ở cạnh trái, phải hoặc trên | |
| 2026-12-18 | thiết kế | Tự động cập nhật app | |
| 2026-12-19 | spike Task 0 | Tự nạp lại plugin treo (tối đa 3 lần) thay vì gỡ ngay | Spike cho thấy nạp lại vào renderer mới mất ~0.3 s. Spec hiện tại nói gỡ và đánh dấu lỗi, nên cần `/spec-change`. Xem ADR 0007 |
| 2026-12-19 | spike Task 0 | Mỗi instance một origin (thay vì mỗi plugin) | Cách ly kỹ hơn, tốn thêm renderer. Xem ADR 0007 |
| 2026-12-20 | review Task 3 | Mã lỗi riêng cho zip hỏng hoặc không phải zip (hiện báo `Io`) | Làm khi dựng UI import (Task 17); thêm `AppErrorCode` mới và bản dịch |
