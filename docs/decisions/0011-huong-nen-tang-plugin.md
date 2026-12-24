# 0011 — Hướng đi: engine cho nhiều loại plugin, có thư viện và tài liệu
- **Ngày:** 2026-12-24 · **Trạng thái:** Chấp nhận làm **hướng đi** (Nhat). Chưa làm phần nào; mỗi phần chỉ làm khi Nhat bảo.
- **Bối cảnh:** Nhat muốn về sau engine chạy được nhiều loại plugin, kể cả game (ví dụ nuôi trứng gà), và người ngoài viết plugin dễ như dùng discord.js: có thư viện và tài liệu đầy đủ. Bản bàn chi tiết: https://claude.ai/artifact/VdjNcFs7wwcPEoT6Mhv3aC.
- **Quyết định:** giữ các hướng dưới đây. Việc làm hôm nay không cần xây trước, nhưng **không được chặn đường** chúng.

## Khi sửa engine
1. **Khả năng chung, không theo loại plugin.** Có "lưu theo plugin", không có "API trứng gà" (quy tắc 8, ADR 0009).
2. **Chỉ thêm, không đổi nghĩa.** Áp dụng cho tin nhắn, tín hiệu, bố cục, quyền và mã lỗi. Thư viện được đóng gói trong từng plugin, nên bản cũ còn chạy rất lâu và engine phải luôn hiểu.
3. **Hỏi khả năng, không hỏi version app.** Hướng dự kiến: manifest có `capabilities` / `optionalCapabilities`, `init.capabilities` lúc chạy. Hành động plugin → host mới đi theo một khuôn chung có `id`, quyền và mã lỗi, không mỗi cái một kiểu.
4. **Có plugin thật cần rồi mới thêm.** Tín hiệu chỉ đọc: một plugin cần là đủ. Hành động, giao diện, kênh chung: hai plugin, hoặc một bản thử đã chứng minh.
5. **Không mở:** phím gõ, clipboard, nội dung thông báo, tiêu đề cửa sổ, chạy lệnh tùy ý, chạy nền khi đã `pause`, plugin nói chuyện trực tiếp với nhau.

## Khi viết plugin
1. Tách phần nói chuyện với host (tin nhắn, `pause`, `resize`, vùng click) khỏi phần logic và hình, như `white-cat` (`main.js` / `brain.js` / `sprites.js`). Phần thứ nhất sau này được thay bằng thư viện.
2. Chỉ dùng thứ có trong spec. Thấy thiếu thì ghi vào `docs/backlog.md`: đó là đầu vào để thiết kế API và thư viện.
3. Đoạn nào viết lại lần thứ hai ở plugin khác (vòng lặp vẽ, vẽ pixel, kéo thả…) thì ghi vào backlog là ứng viên cho thư viện. Chưa tự tách thành thư viện chung.
4. Plugin có tiến trình: lưu ngay sau mỗi thay đổi, kèm `schemaVersion`, tính bù theo giờ thật. Lưu trong handler `destroy` không kịp; gỡ instance là mất dữ liệu.

## Thư viện và tài liệu (chưa làm)
- Thư viện theo sự kiện, kiểu discord.js: lõi giao thức trước, rồi vài đồ nghề lấy từ plugin thật; khung theo loại plugin chỉ làm khi đã có 2–3 plugin cùng loại. Phép thử: viết lại mèo trắng bằng thư viện thì code phải ngắn hơn.
- Tài liệu: bắt đầu nhanh, hướng dẫn theo việc, tra cứu sinh từ code, ví dụ chạy được.
- **Giấy phép plugin (đề xuất, Nhat chưa chốt):** plugin chỉ dùng API công khai thì tác giả tự chọn giấy phép. SDK và plugin mẫu dự kiến MIT (ADR 0008).

## Trước khi phát hành app cho người khác
Hỏi Nhat về bốn điểm API ghi ngày 2026-12-23 trong `docs/backlog.md`: bản app đã phát hành không học lại được.

- **Đã cân nhắc:** xây thư viện và tài liệu đầy đủ ngay (để sau: API còn sắp đổi, sẽ phải viết lại); chỉ ghi vào backlog (bỏ: AI không đọc backlog khi viết code).
- **Hệ quả:** AI đụng tới plugin hay API plugin phải đọc file này. Bước nào đổi hợp đồng vẫn qua `/spec-change`.
