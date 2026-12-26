# QA plugin thú nuôi ảo

**Bản build:** `main` từ PR 13 trở đi · **Chuẩn bị:** cài `thu-nuoi-ao-1.1.1.zip` ở tab Plugin (hoặc nạp thư mục `plugins/external/virtual-pet` ở tab Dev), thêm "Thú nuôi ảo" ở tab Cảnh, bật "cho phép click" cho plugin và bật click chung.

Bảng này không nói thú sẽ lớn lên thành gì.

| # | Bước | Kỳ vọng | Kết quả (✅ / ❌ + ghi chú) |
|---|---|---|---|
| 24.1 | Thêm plugin, nhìn taskbar | Có một quả trứng và dòng "Chạm vào trứng"; hình rõ nét, đứng sát đáy taskbar | ___ |
| 24.2 | Chọn loài và đặt tên ở phần tùy chỉnh, rồi bấm vào trứng | Trứng lắc và hiện "Đang ấp…"; bấm lại lúc nào cũng vậy; khoảng một giờ sau thì nở | ___ |
| 24.3 | Bấm icon app, Start, khay hệ thống ở quanh thú | Bấm được như thường; chỉ thân thú, bãi phân và bảng nút là chặn click | ___ |
| 24.4 | Bấm vào thú | Bảng hiện cạnh thú, nằm gọn trong taskbar: tên, tim no (cam), tim vui (vàng), nút cho ăn và vuốt ve cao gần bằng taskbar; khoảng 5 giây sau tự đóng | ___ |
| 24.5 | Bấm cho ăn tới khi đầy | Thú ăn, tăng một tim mỗi lần; đầy thì báo "No rồi!" | ___ |
| 24.6 | Rê chuột qua lại trên thú, không bấm | Thú thích thú, tăng tim vui | ___ |
| 24.7 | Để vài giờ | Có bãi phân; bấm vào thì sạch. Để tới 4 bãi thì thú ốm, bảng có thêm nút thuốc | ___ |
| 24.8 | Tắt app 1–2 giờ rồi mở lại | Tim giảm theo đúng thời gian đã trôi qua, thú vẫn là con cũ | ___ |
| 24.9 | Gỡ thú khỏi cảnh rồi thêm lại; thử cả ở một cảnh khác | Vẫn là con đang nuôi, còn tên cũ (sau khi đã chăm ít nhất một lần) | ___ |
| 24.10 | Đổi loài khi đang nuôi | Con hiện tại giữ nguyên | ___ |
| 24.11 | Nhìn trong giờ ngủ (hoặc đổi giờ ngủ thành giờ hiện tại) | Thú ngủ; đổi lại thì dậy | ___ |
| 24.12 | Đổi chỗ ở trái / giữa / phải; tên dài 20 chữ | Đổi ngay; bảng không tràn ra ngoài | ___ |
| 24.13 | Tắt "cho phép click" khi chưa chạm trứng | Có dòng "Bật cho phép click" | ___ |
| 24.14 | Mở video toàn màn hình rồi thoát; cho máy ngủ rồi mở | Thú chạy tiếp, không giật, không mất | ___ |
| 24.15 | Task Manager khi bật và tắt plugin | Ghi lại CPU và RAM | ___ |
| 24.16 | Bấm từng nút trong bảng ở tốc độ bình thường | Trúng ngay lần đầu; đọc được tên và đếm được tim khi ngồi xa như thường | ___ |
| 24.17 | Phóng to một cửa sổ rồi mở bảng | Bảng hiện đủ, không bị cắt mép nào | ___ |
| 24.18 | Đặt thú ở trái, giữa, phải rồi mở bảng; đóng bảng, bấm icon vừa bị che | Bảng ở cạnh thú, không đè khay hệ thống; đóng rồi thì icon bấm được | ___ |
| 24.19 | Đang nuôi bằng bản 1.0.0 thì cài đè 1.1.1 | Vẫn là con cũ, chỉ số không mất | ___ |

## Góp ý thêm (sẽ chuyển vào backlog)
-
