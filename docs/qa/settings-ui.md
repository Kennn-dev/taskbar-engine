# QA giao diện mới, sao lưu và bộ cài tên mới (ADR 0013)

**Chuẩn bị:** máy đang cài bản "Taskbar Decor" cũ, có vài plugin trong cảnh. Chép thư mục dữ liệu `%APPDATA%\app.decorhost.desktop` và `%LOCALAPPDATA%\app.decorhost.desktop` ra chỗ khác trước khi thử.

| # | Bước | Kỳ vọng | Kết quả (✅ / ❌ + ghi chú) |
|---|---|---|---|
| 26.1 | Bật "Khởi động cùng Windows" ở bản cũ, để app đang chạy, rồi chạy bộ cài mới | Cài xong chỉ còn "Bình Dân Engine Taskbar" trong danh sách app của Windows; Start và Desktop không còn lối tắt cũ | ___ |
| 26.2 | Mở app mới | Cảnh, tùy chỉnh và dữ liệu plugin còn nguyên | ___ |
| 26.3 | Mở Task Manager → Startup, rồi khởi động lại máy | Có đúng một mục, tên mới; app tự chạy | ___ |
| 26.4 | Tắt app, đổi tên tạm hai thư mục dữ liệu, mở app | Cửa sổ tự mở với lời chào và plugin gợi ý. Thoát rồi mở lại thì cửa sổ không tự mở nữa | ___ |
| 26.5 | Mở cài đặt từ khay | Cửa sổ rộng 1200, chữ Việt đúng dấu, thanh tiêu đề cùng màu app (không phải thanh trắng hay xám của Windows). Thu nhỏ hết cỡ vẫn dùng được | ___ |
| 26.6 | Bấm qua lại giữa các cảnh | Taskbar đổi theo ngay; bấm "Về …" thì quay lại | ___ |
| 26.7 | Kéo khung trong hình vị trí, kéo hai mép; bấm mũi tên và Shift + mũi tên | Plugin trên taskbar đi theo, không giật lùi | ___ |
| 26.8 | Bấm chọn một plugin trong danh sách, rồi bấm sang cửa sổ khác | Taskbar có viền quanh plugin khi đang ở cửa sổ cài đặt, mất khi rời đi | ___ |
| 26.9 | Kéo thứ tự lớp bằng chuột | Lớp trên taskbar đổi theo | ___ |
| 26.10 | Gõ tên có dấu bằng Unikey hoặc Telex vào ô chữ và ô tên cảnh | Không mất chữ | ___ |
| 26.11 | Đổi vài tùy chỉnh, bấm "Đặt lại mặc định", rồi "Hoàn tác" | Về mặc định, rồi về lại đúng giá trị cũ | ___ |
| 26.12 | Gỡ một plugin có tiến trình khỏi cảnh, bấm "Hoàn tác" | Plugin hiện lại đúng chỗ, đúng lớp, còn tiến trình | ___ |
| 26.13 | Thả một file zip plugin vào cửa sổ, chọn "Chỉ cài"; làm lại với plugin khác và chọn "Cài và thêm vào …" | Lần đầu cảnh không đổi, lần sau plugin hiện trên taskbar | ___ |
| 26.14 | Thả một file zip không phải plugin | Hộp thoại nói vì sao và cho chọn file khác | ___ |
| 26.15 | Gỡ một plugin khỏi máy, không chọn xóa dữ liệu; cài lại | Hiện lại như cũ, còn tiến trình | ___ |
| 26.16 | Gỡ khỏi máy, có chọn xóa dữ liệu; cài lại | Hiện lại nhưng bắt đầu từ đầu | ___ |
| 26.17 | Cài đặt → Sao lưu → "Sao lưu…" | Có file zip ở chỗ đã chọn; dòng "Lần gần nhất" đổi | ___ |
| 26.18 | Xóa một cảnh, đổi vài thứ, rồi "Khôi phục từ file" | Hộp thoại nói đúng số cảnh và plugin; app tự khởi động lại, mở cửa sổ và báo đã khôi phục; mọi thứ như lúc sao lưu | ___ |
| 26.19 | Bấm "Quay về bản trước" trong thông báo; làm lại từ mục Sao lưu | Về đúng lúc trước khi khôi phục, và đổi lại được | ___ |
| 26.20 | Chọn một file zip bất kỳ để khôi phục | Báo không phải bản sao lưu, dữ liệu không đổi | ___ |
| 26.21 | Gỡ một plugin có tiến trình khỏi cảnh, thoát app từ khay | Thư mục của nó trong `%APPDATA%\app.decorhost.desktop\instances` đã mất | ___ |
| 26.22 | Ở bản cũ bật khởi động cùng Windows rồi tắt mục đó trong Task Manager, cài bản mới | App mới không tự chạy khi mở máy | ___ |
| 26.23 | Menu của cảnh → "Đổi ảnh đại diện…", chọn một ảnh chụp lớn; thoát và mở lại app; rồi "Bỏ ảnh đại diện" | Ảnh cắt vuông hiện ở cột trái, còn sau khi mở lại; bỏ thì về chữ cái | ___ |
| 26.24 | Kéo thanh tiêu đề; bấm đúp vào nó; kéo lên mép trên và mép bên màn hình; Win + mũi tên; kéo bốn cạnh và góc; ba nút ở góc phải | Cửa sổ dời, phóng to, thu lại, co giãn như cửa sổ thường; nút giữa đổi hình khi đang phóng to; phóng to không che mất taskbar | ___ |
| 26.25 | Mở một hộp thoại (ví dụ Thông tin plugin) rồi thu nhỏ, mở lại, kéo cửa sổ | Thanh tiêu đề vẫn dùng được, hộp thoại còn nguyên | ___ |
| 26.26 | Đổi sang English | Mọi chữ đổi ngay, không còn chữ Việt sót (trừ nội dung plugin) | ___ |
