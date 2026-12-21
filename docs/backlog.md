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
| 2026-12-21 | review Task 4 | `<img>` từ domain khai báo trong `permissions.network` | `img-src` hiện chỉ có origin của plugin. Chưa quyết (phần `fetch()` file trong gói đã làm qua `/spec-change` 2026-12-20) |
| 2026-12-21 | review Task 4 | Bỏ `'unsafe-eval'` khỏi `script-src` nếu không plugin nào cần | Bớt quyền; đổi spec mục 7 |
| 2026-12-21 | review Task 4 | Hỗ trợ HTTP Range cho video/âm thanh người dùng chọn | Hiện đọc cả file mỗi request (`no-store`), trần 64 MB. Đo ở Task 20 |
| 2026-12-21 | review Task 4 | Mã lỗi riêng khi AssetRef trỏ sai (hiện báo `Io`) | Làm khi UI cần hiện lỗi này |
| 2026-12-21 | review Task 4 | Iframe plugin A tự điều hướng sang `tdpB.localhost` sẽ nhận init/settings của A | Task 7 đã xử lý phần sau lần `load` đầu (`load` lần hai → `fail("navigated")`). Còn điều hướng trước lần `load` đầu: Task 12, token trong `entryUrl` hoặc kiểm handshake `init` theo origin |
| 2026-12-21 | review Task 4 | `Origin::parse`: IPv6 `[::1]` và port rỗng `h:` | Chưa ảnh hưởng (chỉ so `tdpN`) |
| 2026-12-21 | review Task 7 | Kiểm 0 px hở giữa instance ratio 1 và taskbar trên màn DPR lẻ (1,25) | Kiểm khi QA M1 |
| 2026-12-21 | review Task 6 | Taskbar ở cạnh trên/trái/phải: overlay hiện chỉ trùng taskbar, không tràn (có test). Bố trí và hướng tràn theo `uEdge` | Ngoài plan; cân nhắc sau M3 |
| 2026-12-21 | review Task 6 | Reviewer đề xuất `SetLayeredWindowAttributes(255, LWA_ALPHA)` cho cửa sổ layered. Không làm: overlay đã hiện đúng trên máy thật, đặt alpha có thể làm mất trong suốt từng điểm ảnh của WebView2 | Xem lại nếu QA trên máy khác thấy overlay không hiện |
