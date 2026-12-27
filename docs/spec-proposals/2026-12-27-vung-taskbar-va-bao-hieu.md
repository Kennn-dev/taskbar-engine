# Ý tưởng khả năng chung: vùng taskbar và báo hiệu

- **Ngày:** 2026-12-27 · **Trạng thái:** bản nháp để bàn, **chưa có code**. Tách riêng khỏi đề xuất `2026-12-27-hanh-dong-va-tin-hieu-moi.md`.
- **Loại:** *thêm*, vẫn `apiVersion` 1.

## 1. Tín hiệu `taskbar.areas`: chỗ nào có icon, chỗ nào trống

**Vì sao:** plugin rộng cả thanh (bể cá, golf, tuyết) không biết icon và khay nằm đâu, phải đoán chỗ không nên vẽ hay nhận click. Hầu hết plugin dùng được, nên làm trước.

| Tên | Payload | Khi nào gửi |
|---|---|---|
| `taskbar.areas` | `{ supported, areas: [{ kind, x, y, width, height }] }` | Khi bắt đầu và khi bố cục đổi, tối đa 2 lần/giây |

- `kind`: `"apps"` (nút Start, tìm kiếm và icon app, gộp một vùng) hoặc `"tray"` (khay và đồng hồ). Danh sách này còn thêm; gặp loại lạ thì coi là chỗ đang có đồ.
- Tọa độ là px CSS trong khung của plugin, như vùng click ở mục 7a. Phần nằm ngoài khung bị cắt.
- Không cho biết app nào đang mở, tên hay số icon: đó là thông tin riêng tư. Độ rộng vùng `apps` vẫn lộ ra khoảng bao nhiêu app đang mở, nên tín hiệu này vẫn là một quyền.
- `supported: false` khi Windows không cho đọc. Plugin quay về cách đoán hiện nay.

**Chưa chắc, phải đo trên máy thật trước khi viết code:**
- Khay lấy được bằng cửa sổ `TrayNotifyWnd`. Icon trên Windows 11 không còn là cửa sổ riêng, nhiều khả năng phải đọc bằng UI Automation.
- Đo: đọc mất bao lâu, có làm taskbar khựng không, có đúng khi icon canh giữa, khi nhiều app tràn dòng, và ở các mức phóng to màn hình không.
- UI Automation gọi sang Explorer có thể treo, nên cần thread riêng và hạn chờ.

Đề xuất: đo nửa buổi trên máy Nhat, rồi mới chốt lời văn.

## 2. Hành động `attention.request`: báo khi có việc xong

**Vì sao:** nến hẹn giờ hết giờ lúc đang có app toàn màn hình thì plugin đang `pause`, không nói được gì. Nến cũng không kêu được khi không ai đụng tới nó.

Vướng mắc: plugin đang `pause` không chạy, nên không thể tự gọi đúng lúc. Vì vậy phải **hẹn trước**, và host giữ hẹn:

| Hành động | `args` | Kết quả |
|---|---|---|
| `attention.schedule` | `{ at, text }`: `at` là mili giây Unix, tối đa 24 giờ tới; `text` tối đa 80 ký tự | `ok`. Mỗi instance giữ một hẹn, hẹn mới thay hẹn cũ |
| `attention.cancel` | `{}` | `ok`, kể cả khi không có hẹn |

- Hẹn chỉ đặt được khi có tương tác gần đây, như mọi hành động khác. Bấm thắp nến là lúc đặt hẹn.
- Tới giờ: host làm sáng viền plugin và kêu một tiếng ngắn của **host**. Tắt được bằng công tắc tiếng. Đang toàn màn hình thì đợi thoát ra rồi báo.
- Gỡ, tắt instance hoặc đổi cảnh thì hẹn bị hủy.
- Quyền riêng: "Nhắc bạn khi tới giờ". Mặc định bật cho plugin có xin.

**Không đề xuất dùng thông báo của Windows:** thông báo dễ bị lạm dụng để quảng cáo, lưu lại trong trung tâm thông báo, và các ghi chép thiết kế trước đã không chọn. Nhat muốn nhắc cả khi đang toàn màn hình thì mới cần tới nó.

## Cần Nhat chọn khi nào rảnh

1. Có cho đo `taskbar.areas` trên máy không.
2. Nhắc bằng viền sáng và tiếng ngắn khi thoát toàn màn hình là đủ, hay phải nhắc ngay lúc đó.
