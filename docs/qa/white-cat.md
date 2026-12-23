# QA plugin mèo trắng và tín hiệu `mic`

**Bản build:** nhánh `claude/project-thread-w24q2s` · **Chuẩn bị:** `npm run tauri dev`, mèo là plugin có sẵn: máy chưa có dữ liệu thì mèo có ngay, máy đang dùng thì thêm "Mèo trắng" ở tab Cảnh.

| # | Bước | Kỳ vọng | Kết quả (✅ / ❌ + ghi chú) |
|---|---|---|---|
| 21.1 | "Xuất zip…" mèo, tăng `version` trong gói rồi cài lại, xem hộp thoại quyền | Có dòng "Biết khi micro đang được dùng và độ to (không nghe được nội dung)" và "Nhận click và kéo chuột" | ___ |
| 21.2 | Nhìn taskbar vài phút | Mèo đứng sát đáy taskbar, pixel nét; lúc ngồi, lúc đi, lúc chơi len, đôi khi xoay vòng | Chạy thật 2026-12-23: đứng sát đáy, hình nét; đã thấy ngồi, đi, meo; chưa thấy xoay vòng và ngủ. (Nhat): ___ |
| 21.3 | Đưa chuột lại gần mèo, qua trái rồi qua phải | Mèo ngồi lại, mắt nhìn theo | ___ |
| 21.4 | Bấm vào mèo; bấm vào cuộn len | Mèo nhảy, hiện tên. Cuộn len lăn, mèo chạy theo khều | ___ |
| 21.5 | **Mở Ghi âm (Sound Recorder) của Windows, bấm ghi rồi nói từng câu** | Mèo há miệng "meo!" theo câu, im khoảng nửa giây thì khép. Dòng `mic` của plugin debug có `level` nhảy theo giọng | Chạy thật 2026-12-23: Discord đang thu, `level` đổi 0,12–0,56 trong 30 giây, có lúc mèo há miệng. Đồng hồ mức có số khi chỉ app khác thu. Chưa xác nhận meo đúng theo câu. (Nhat): ___ |
| 21.6 | Đang ghi nhưng không nói gì | Mèo không meo (`active: true`, `level` thấp) | ___ |
| 21.7 | Dừng ghi | `active: false`, `level: 0` trong chưa tới nửa giây | ___ |
| 21.8 | Lặp lại 21.5 trong một cuộc gọi (Discord, Zoom, Meet) | Như 21.5 | ___ |
| 21.9 | Không app nào ghi âm: xem biểu tượng micro ở khay hệ thống và Settings → Privacy → Microphone | Không hiện là Taskbar Decor đang dùng micro | ___ |
| 21.10 | Đang ghi thì rút rồi cắm lại tai nghe có micro | `mic` đổi theo trong khoảng 2 giây, app không lỗi | ___ |
| 21.11 | Task Manager lúc mèo đi lại và lúc ngủ | CPU của app và WebView2 thấp; ghi lại số đo | Đo 25 giây, bản dev có plugin debug: khoảng 55% một nhân khi có mèo, 46% khi tắt mèo. (Nhat): ___ |
| 21.12 | Đặt giờ ngủ trùng giờ hiện tại; để yên, rồi đưa chuột lại gần hoặc nói vào mic (đang ghi âm) | Mèo cuộn tròn "z z"; thức dậy, khoảng 20 giây sau ngủ lại | ___ |
| 21.13 | Đổi tên, màu len, độ hiếu động lúc mèo đang chạy | Đổi ngay, mèo không khởi động lại | ___ |
| 21.14 | Phóng to rồi thu nhỏ một cửa sổ (phần tràn bị cắt rồi hiện lại) | Mèo không nháy hay biến mất | ___ |
| 21.15 | Đang ghi âm và nói: mở video toàn màn hình rồi thoát, làm 3 lần | Mèo chạy lại, vẫn meo theo câu; không meo khi đã im | ___ |
| 21.16 | Tùy chỉnh "Chỗ ở của mèo": lần lượt Trái, Giữa, Phải, Cả thanh | Mèo chuyển sang chỗ mới ngay và chỉ đi trong đoạn đó; bên phải không đè lên đồng hồ | Chạy thật 2026-12-23 (0.2.0, 1920 px): đủ 4 chỗ; bên phải len chạm nút "^" vài pixel, đã lùi mép ở 0.4.1. (Nhat): ___ |
| 21.17 | Cầm cuộn len kéo qua lại, nhấc lên cao, kéo ra ngoài đoạn mèo ở, rồi thả hoặc ném | Len theo tay nhưng dừng ở mép đoạn và không bị cắt phía trên; mèo chạy theo, với hoặc nhảy bắt. Thả ra thì len rơi, nảy, lăn và mèo đuổi theo | Giả lập trong app thật (0.4.0): đạt. Chuột thật (Nhat): ___ |
| 21.18 | Rê chuột qua lại trên mèo vài lượt (không bấm), rồi dừng; sau đó chỉ lướt chuột ngang qua một lần | Vuốt thì mèo lim dim, hiện trái tim, ngừng khoảng 1,5 giây thì thôi. Lướt qua một lần thì chỉ nhìn theo | Giả lập trong app thật (0.4.0): đạt. Chuột thật (Nhat): ___ |
| 22.1 | Mở app với thư mục dữ liệu trống (giả lập người dùng mới) | Taskbar trống, tab Cảnh ghi "Cảnh chưa có plugin nào". Tab Plugin có mèo trắng "(có sẵn)", không có nút "Gỡ"; thêm vào cảnh thì mèo hiện với tên mặc định Bông | ___ (trước 2026-12-23 mèo bật sẵn, đã đạt) |
| 22.2 | Bỏ mèo khỏi cảnh, mở lại app | Mèo không tự quay lại; vẫn thêm lại được từ danh sách plugin | Đạt (như trên) |
| 22.3 | Sửa một file trong `plugins/builtin/white-cat/`, mở lại app dev | Thấy thay đổi, không phải sửa code engine (`tauri dev` có thể tự biên dịch lại vài giây) | Đạt (như trên) |
| 22.4 | Cài zip mèo có version cao hơn, rồi bấm "Gỡ" | Chạy bản zip; gỡ xong thì quay về bản có sẵn, mèo vẫn trên taskbar | Đạt (như trên, cài và gỡ bằng lệnh của app) |
| 22.5 | Mở và tắt app 10 lần | Lần nào mèo cũng hiện; log không có `state not managed` | Đạt 10/10 (bản 644624c; trước khi sửa lỗi 6/10) |

## Góp ý thêm (sẽ chuyển vào backlog)
-
