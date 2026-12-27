# QA plugin tàu đêm

**Chuẩn bị:** cài `tau-dem-1.0.0.zip` ở Thư viện, hoặc nạp thư mục `plugins/external/night-train` ở tab Dev. Thêm "Tàu đêm" vào cảnh. Muốn xem nhanh thì đặt "Bao lâu có một chuyến" là 2 phút.

| # | Bước | Kỳ vọng | Kết quả (✅ / ❌ + ghi chú) |
|---|---|---|---|
| T.1 | So đồng hồ trên tháp và bảng giờ với đồng hồ Windows | Khớp giờ; bảng luân phiên tên chuyến và số phút còn lại | ___ |
| T.2 | Chờ một chuyến có dừng (tàu chợ, tàu đêm, tàu hơi nước) | Khoảng một phút trước, khách ra sân ga và thanh chắn hạ. Tàu vào ga trước giờ chạy 30 giây, mở cửa, khách lên xuống; trưởng ga giơ hiệu xanh, tàu lăn bánh đúng giờ | ___ |
| T.3 | Chờ tàu nhanh hoặc tàu hàng | Chạy thẳng qua ga, trưởng ga giữ mũ | ___ |
| T.4 | Xem vào sáng, trưa, chiều tối, khuya | Màu trời, mặt trời hoặc mặt trăng, đèn ga và đèn nhà đổi theo giờ | ___ |
| T.5 | Đổi tên ga (có dấu), tần suất, ánh sáng; tắt bảng giờ, tắt viền | Đổi ngay, không khởi động lại | ___ |
| T.6 | Cho máy ngủ vài phút rồi mở lại | Đồng hồ và tàu đúng giờ mới | ___ |
| T.7 | Kéo vị trí thật hẹp, thật rộng, rồi phủ cả taskbar | Hẹp thì bớt bảng giờ, cầu, thanh chắn; rộng thì phong cảnh dài thêm. Phủ cả taskbar thì che icon app; vẫn bấm được icon | ___ |
| T.8 | Đọc chữ trên bảng giờ và tên ga ở taskbar 32 px, 100% | Đọc được | ___ |
| T.9 | Task Manager lúc ga vắng và lúc có tàu | CPU tăng ít; ghi lại số đo | ___ |

## Góp ý thêm (sẽ chuyển vào backlog)
-
