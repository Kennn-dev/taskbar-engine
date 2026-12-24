# Đo hiệu năng

## 2026-12-24 · bản phát hành 0.1.0 (Task 20)

Máy: Windows 11, 16 luồng CPU, WebView2 159, màn hình 1920×1080, scale 100%. App cài từ bộ cài NSIS, dữ liệu trống, cửa sổ cài đặt đã đóng. Số liệu gồm app và mọi tiến trình WebView2 con. "% một nhân": 100% là dùng hết một luồng CPU; Task Manager chia tiếp cho số luồng nên hiện số nhỏ hơn. RAM là bộ nhớ riêng.

| Tình huống | Thời gian đo | CPU (% một nhân) | CPU (% toàn máy) | RAM | Mục tiêu |
|---|---|---|---|---|---|
| Một plugin debug chỉ nghe `time` | 5 phút | 1,89% | 0,12% | 104,9 MB | CPU dưới 2%, RAM dưới 120 MB: **đạt** |
| Ba plugin: debug, Mèo trắng, Tuyết rơi | 1 phút | 15,15% | 0,95% | 140,9 MB | chỉ ghi lại |
| Ba plugin, tắt trang trí (pause) | 1 phút | 0,34% | 0,02% | 89,8 MB | CPU gần 0: **đạt** |

RAM mỗi renderer khi chạy ba plugin: 13,6 đến 17,1 MB (bốn renderer: overlay và ba plugin). Mỗi plugin thêm khoảng 14 MB cộng phần tăng ở tiến trình GPU.

Khi chạy ba plugin, tiến trình GPU tốn 7% một nhân và một renderer plugin tốn 3,4%. Nhiều khả năng đây là phần vẽ tuyết; chưa đo riêng từng plugin.

**Giới hạn:** đo một lần, trên một máy, chuột và âm thanh không điều khiển. RAM lúc pause thấp hơn vì Windows thu bớt bộ nhớ của tiến trình nhàn rỗi.

## Cách đo lại

Lấy `TotalProcessorTime` của app và mọi tiến trình `msedgewebview2` con ở đầu và cuối khoảng đo, chia cho thời gian; RAM là `PrivateWorkingSet` cuối khoảng đo. Plugin chỉ nghe `time`: chép `plugins-dev/debug`, đổi `id`, để `signals` là `["time"]`, bỏ `optionalSignals`, rồi nạp ở tab Dev.
