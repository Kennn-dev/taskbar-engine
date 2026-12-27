# Host giả

Chạy plugin trong trình duyệt, không cần Windows. Phần lõi (vòng đời, tin nhắn, vùng click, `request`, phát tiếng) là **code thật** của app trong `src/overlay/`; chỉ tín hiệu và phần nói chuyện với Windows là giả. Mỗi plugin có origin riêng, cùng sandbox và CSP như app.

```
npm run mock -- plugins/external/<tên> [thêm thư mục plugin] [--port 1430]
```

Mở `http://localhost:1430/`. Tham số URL: `height` (chiều cao taskbar, mặc định 48), `layout=full|region`, `overflow=0`, `lang=en`.

Script và Playwright điều khiển qua `window.mock`:

| | |
|---|---|
| `mock.set({ paused, clicks, sound, height, overflow, layout })` | Đổi trạng thái host |
| `mock.settings(0, { key: value })` | Đổi tùy chỉnh của plugin thứ 0 |
| `mock.signal(name, payload)` | Gửi một tín hiệu bất kỳ |
| `mock.knobs.cpu = 0.9` | Đổi núm giả lập (`hourShift`, `music`, `cpu`, `memory`, `brightness`, `theme`, `mic`) |
| `mock.sim.media("next")`, `mock.sim.setPlayer(false)` | App nhạc giả |
| `mock.requests`, `mock.log`, `mock.state` | Plugin đã nhờ gì, log, trạng thái từng instance |
| `mock.clearStorage()` | Xóa dữ liệu đã lưu rồi tải lại |

Chuột thật của trang (kể cả `page.mouse` của Playwright) là chuột của plugin. Không giả được: vị trí thật của taskbar, độ trễ và tiếng trên WebView2, việc bị tắt tiếng khi plugin tự phát bằng `AudioContext`, và phần kiểm manifest đầy đủ (app thật kiểm kỹ hơn).
