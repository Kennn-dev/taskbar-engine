---
description: Gọi reviewer độc lập cho task vừa làm (bắt buộc với task rủi ro cao)
---
Gọi subagent `reviewer`, kèm:
- số task vừa làm (lấy từ progress hoặc từ $ARGUMENTS);
- khoảng commit: commit đầu tiên của task này đến `HEAD`, hoặc thay đổi chưa commit nếu task chưa commit.

Khi nhận kết quả:
- **FAIL**: sửa từng phát hiện mức cao rồi chạy lại `/review`. Tối đa 2 vòng; sau đó ghi ⛔ vào progress và dừng.
- **PASS_WITH_NOTES**: sửa phát hiện trung bình nếu sửa được dưới khoảng 15 phút; còn lại ghi vào progress.
- Mục **LẶP LẠI** có nội dung: thêm một dòng vào bảng "Lỗi thường gặp" của skill được đề xuất.

Ghi tóm tắt verdict vào mục nhật ký của task trong progress.
