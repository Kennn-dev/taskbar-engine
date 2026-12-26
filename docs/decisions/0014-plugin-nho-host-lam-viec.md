# 0014 — Plugin nhờ host làm việc qua một khuôn chung; tiếng do host phát
- **Ngày:** 2026-12-27 · **Trạng thái:** Đề xuất, chờ Nhat duyệt cùng PR (lời văn spec: `docs/spec-proposals/2026-12-27-hanh-dong-va-tin-hieu-moi.md`)
- **Bối cảnh:** plugin cộng đồng cần điều khiển nhạc và phát tiếng. Trước đó plugin nhận click đã **tự** phát tiếng được bằng `AudioContext`: không xin quyền, người dùng không tắt được.
- **Quyết định:**
  1. Một khuôn `request` → `result` có `id` và mã lỗi cho mọi hành động (ADR 0011). Manifest khai báo `capabilities` / `optionalCapabilities`; `init.capabilities` nói việc nào dùng được lúc này.
  2. Hành động chỉ chạy khi người dùng đang, hoặc vừa (5 giây), để chuột trong vùng click của plugin. Nới sau được, siết sau thì vỡ plugin.
  3. Tiếng do host phát: plugin gửi mẫu âm thanh, trang overlay phát bằng một `AudioContext` chung. Nhờ vậy tắt được cho cả app và từng plugin, dừng ngay khi `pause`, và giới hạn được độ dài, số tiếng.
  4. WebView2 của overlay bị tắt tiếng (`ICoreWebView2_8.SetIsMuted`), chỉ mở trong lúc host có tiếng để phát và 3 giây sau đó.
- **Đã cân nhắc:**
  - Cho plugin tự phát, host chỉ tắt cả WebView: không tắt riêng từng plugin được, mọi iframe chung một tiến trình âm thanh.
  - Host phát bằng Rust (`cpal`) và tắt WebView hẳn: kín nhất, nhưng phải tự viết bộ trộn và chuyển đổi tần số, gửi mẫu qua IPC. Để dành nếu mục "Hệ quả" gây phiền thật.
  - `Permissions-Policy: autoplay`: không chặn được, vì click trong iframe đã đủ quyền phát.
- **Hệ quả:**
  - Còn một khe: plugin tự phát bằng `AudioContext` sẽ nghe thấy được trong lúc có tiếng hợp lệ, của plugin khác hoặc của chính nó (kể cả khi nó cố ý gửi mẫu im lặng để giữ đường mở). Muốn vậy nó vẫn phải xin quyền `audio.play` và có người đụng tới; tắt tiếng cả app hay tắt hết plugin đang phát thì đường đóng ngay.
  - Tiếng đầu sau lúc im phải chờ mở đường tiếng (một lượt tới main thread). Độ trễ thật chưa đo trên Windows.
  - Bài đang phát là thông tin riêng tư; plugin có thêm quyền mạng gửi nó ra ngoài được. Màn cài plugin tô nổi quyền này.
