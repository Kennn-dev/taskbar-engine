# QA bài đang phát, mức bận của máy, tiếng của plugin (ADR 0014)

Chưa mục nào chạy trên Windows thật.

**Chuẩn bị:** chạy `npm run tauri dev`. Plugin debug có sẵn trong bản dev và thử được cả bốn: bật **Cho phép click**, bấm chuột trái là kêu "ding", bấm chuột phải là dừng hoặc chạy tiếp nhạc, và nó in ra các tín hiệu.

| # | Bước | Kỳ vọng | Kết quả (✅ / ❌ + ghi chú) |
|---|---|---|---|
| 27.1 | Phát nhạc ở Spotify, rồi ở YouTube trong trình duyệt | Tên bài hiện trong một giây; ảnh bìa hiện sau đó ít giây và đúng bài | ___ |
| 27.2 | Chuyển bài nhanh 5 lần | Tên và ảnh cuối cùng khớp nhau | ___ |
| 27.3 | Dừng, chạy tiếp, tua | Trạng thái và vị trí đổi theo trong một giây | ___ |
| 27.4 | Tắt hẳn app nhạc | Báo không có nhạc, không kẹt bài cũ | ___ |
| 27.5 | Bấm chuột phải vào plugin debug lúc đang có nhạc, rồi lúc không có app nhạc nào | Nhạc dừng hay chạy tiếp; không có app nhạc thì báo `unavailable` | ___ |
| 27.6 | Mở Task Manager, so CPU và bộ nhớ khi máy rảnh và khi máy bận | Lệch không quá khoảng 10 điểm phần trăm, trễ 1–2 giây | ___ |
| 27.7 | Mở app xong, bấm vào plugin debug ngay | Có tiếng ở **cú bấm đầu tiên** | ___ |
| 27.8 | Đợi 10 giây rồi bấm; sau đó bấm liên tiếp | Tiếng đầu sau lúc im trễ không đáng kể, không mất phần đầu; các tiếng sau tức thì | ___ |
| 27.9 | Tắt tiếng ở khay ("Cho phép tiếng"), rồi ở Cài đặt, rồi riêng plugin | Mỗi cách đều im ngay; bật lại thì kêu lại; ba chỗ hiện đúng trạng thái | ___ |
| 27.10 | Bấm cho kêu rồi mở video toàn màn hình ngay | Tiếng dừng cùng lúc plugin ẩn | ___ |
| 27.11 | Bấm cho kêu, bấm chuột phải ra menu của WebView2 và chọn Tải lại (nếu có) | Plugin về bình thường, bấm lại vẫn kêu | ___ |
| 27.12 | Đang nghe nhạc thì bấm cho plugin kêu | Nhạc không bị nhỏ đi hay ngắt | ___ |
| 27.13 | Mở Trộn âm lượng (Volume Mixer) của Windows lúc plugin kêu và sau đó | Không để lại nhiều dòng thừa | ___ |
| 27.14 | Để plugin nghe nhạc chạy 10 phút | CPU của app không tăng rõ so với trước | ___ |
| 27.15 | Mở cảnh lưu từ bản app cũ | Cảnh còn nguyên, tiếng mặc định bật | ___ |
