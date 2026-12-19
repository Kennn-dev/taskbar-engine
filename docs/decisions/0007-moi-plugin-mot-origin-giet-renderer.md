# 0007 — Mỗi plugin một origin; watchdog giết đúng renderer của plugin treo
- **Ngày:** 2026-12-19 · **Trạng thái:** Chấp nhận (Nhat duyệt 2026-12-19, kèm hai crate ở mục 5)
- **Bổ sung cho:** [0002](0002-plugin-iframe-sandbox.md) (mô hình iframe giữ nguyên)
- **Bằng chứng:** [spike Task 0](../spikes/2026-webview2-isolation.md), số liệu ở `docs/qa/M0-webview2-isolation.md`

## Bối cảnh
Spike Task 0 trên WebView2 159 cho thấy:
- Trên WebView2 159 (Windows 11, 16 luồng), iframe plugin luôn ở tiến trình riêng với trang overlay, nên **overlay không treo** khi plugin treo. Cần kiểm lại trên máy ít RAM (Task 11).
- Chromium gom iframe theo **site**. Plan cũ phục vụ mọi plugin từ `http://tdplugin.localhost/p/<id>/…`, tức là mọi plugin chung một site, nên chung một renderer. Khi đó một plugin chạy `while(true)` làm **đứng mọi plugin khác**. Watchdog cũ cũng không biết plugin nào gây ra, vì tất cả im lặng cùng lúc.
- Gỡ iframe hay navigate lại cả webview đều **không** giải phóng renderer đang kẹt. Renderer đó ăn ~100% một nhân mãi, và iframe cùng site nạp lại vào đúng renderer đó.
- Mỗi plugin một host `*.localhost` → mỗi plugin một renderer. Giết renderer đó (tìm PID bằng `ICoreWebView2Environment13::GetProcessExtendedInfos`) giải phóng CPU ngay, plugin khác và overlay không bị ảnh hưởng, nạp lại thì vào renderer mới.

## Quyết định
1. **Mỗi plugin một origin.** Plugin được phục vụ từ `http://<scheme>.localhost/…`, trong đó `<scheme>` là của riêng plugin đó trong phiên chạy.
   - Tauri chỉ đăng ký protocol lúc dựng app, còn plugin thì cài lúc đang chạy. Vì vậy app đăng ký sẵn một **bể scheme cố định** `tdp0` … `tdp31` (cùng một handler), và một bộ cấp phát gán mỗi plugin đang dùng một slot.
   - Mọi instance của cùng một plugin dùng chung slot, nên chung renderer.
   - File người dùng của instance cũng phục vụ từ origin của plugin: `http://tdpN.localhost/u/<instanceId>/<file>`. Handler từ chối nếu instance không thuộc plugin đang giữ slot N.
   - Slot không nhả trong phiên chạy, để một origin không bao giờ phục vụ hai plugin (kể cả qua cache hay renderer cũ). Response có `Cache-Control: no-store`.
   - Hết slot (hơn 32 plugin khác nhau trong một phiên) thì từ chối mount với `AppErrorCode::OriginPoolExhausted`.
   - File người dùng (`/u/`) chỉ trả content-type ảnh, font, media, kèm `nosniff`.
   - Vẫn chỉ `plugin_protocol.rs` biết dạng URL (review #6).
   - Dạng subdomain (`<id>.tdplugin.localhost`) **bị loại**: rất có thể cùng site `tdplugin.localhost`, và spike chưa kiểm chứng.
2. **Watchdog vẫn theo spec.** Ping mỗi 1 s; không pong sau 5 s, hoặc hơn 20 lỗi mỗi phút → instance `failed`. Hành vi plugin nhìn thấy không đổi, nên **không cần `/spec-change`**.
3. **Treo là sự kiện cấp plugin.** Mọi instance của một plugin chung renderer, nên khi một instance treo thì cả nhóm cùng ngừng pong, và không biết instance nào là thủ phạm (spike đã đổ nhầm cho C khi chung renderer). Vì vậy:
   - instance đầu tiên timeout thì overlay báo Rust **một lần** cho cả plugin; các báo khác của cùng plugin bị bỏ qua;
   - Rust giết renderer của plugin, rồi **mọi** instance của plugin đó chuyển `failed`. Như vậy vẫn đúng spec mục 7 (không phản hồi → gỡ và đánh dấu lỗi), vì các instance kia cũng không phản hồi. Không tự mount lại;
   - luật an toàn nằm trong một hàm thuần có test: chỉ giết renderer có danh sách frame khác rỗng và **mọi** frame thuộc **đúng** origin của plugin (so scheme + host + port, không so chuỗi con). Frame con `about:`/`data:`/`blob:`/`srcdoc` tính theo frame cha. Renderer còn frame khác (overlay, plugin khác) thì không giết và ghi log cảnh báo;
   - port nhận `PluginId`, không nhận origin, để application không biết dạng URL. Adapter tự hỏi `OriginPool`. Gọi WebView2 không chờ trên main thread, có timeout; giết bằng handle (`OpenProcess` + `TerminateProcess`), không theo PID trần.
   - Lỗi quá nhiều (hơn 20 lỗi mỗi phút) vẫn là cấp instance, không giết renderer.
4. **Không có watchdog cấp host** (ping overlay rồi reload webview): overlay không treo vì plugin, và reload không cứu được gì.
5. **Crate mới cho app chính:** `webview2-com` (0.39, cùng bản wry dùng) và `windows-core` (0.62, cần cho `Interface::cast`, `BOOL`, `PWSTR`). Cả hai đã có trong cây phụ thuộc qua tauri. Nhat đã đồng ý thêm trực tiếp (2026-12-19), dùng từ Task 11. Code gọi chúng chỉ nằm ở `infrastructure/win32/`.

## Phương án đã cân nhắc
| Phương án | Vì sao không chọn |
|---|---|
| Giữ một origin `tdplugin` chung | Một plugin treo làm đứng mọi plugin (đã đo). |
| Cờ trình duyệt (`--isolate-origins`, `IsolateSandboxedIframes`) | Đã đo: không tách được khi chung origin. |
| Watchdog cấp host: navigate lại cả webview | Đã đo: renderer treo vẫn sống, plugin nạp lại vào đó và không chạy. |
| Mỗi plugin một webview riêng | Tốn RAM và phức tạp hơn nhiều (nhiều cửa sổ hoặc webview con, z-order, click). Không cần, vì origin riêng đã cho tiến trình riêng. |
| Mỗi **instance** một origin | Cách ly kỹ hơn nhưng tốn renderer theo số instance. Treo thường do code plugin, nên các instance cùng plugin chết theo là chấp nhận được. Có thể xem lại sau. |
| Tự nạp lại plugin treo tối đa 3 lần (đã thử trong spike) | Spec hiện tại nói gỡ instance và đánh dấu lỗi. Muốn tự thử lại thì phải qua `/spec-change`. Ghi vào backlog. |
| Giết renderer theo CPU hay `--renderer-client-id` | Không cần: `GetProcessExtendedInfos` ánh xạ đúng frame → PID. Đoán theo CPU dễ giết nhầm. |

## Hệ quả
- **Task 4:** URL đổi sang bể `tdpN.localhost`, thêm bộ cấp phát slot và kiểm instance thuộc plugin khi phục vụ `/u/`. CSP theo từng plugin vẫn giữ. `'self'` giờ trỏ tới origin riêng của plugin, nên plugin không tải được file của plugin khác. Cần test lại điều này ở Task 4.
- **Task 7:** không đổi interface. `MessageRouter` vẫn xác thực theo `contentWindow`: iframe sandbox không có `allow-same-origin` có origin mờ, nên `event.origin` luôn là `"null"` và không dùng để phân biệt được. Thêm một test: hai instance của hai plugin có `entryUrl` khác origin.
- **Task 3:** thêm mã `OriginPoolExhausted`, `RendererKillFailed`.
- **Task 8:** `AppState` giữ `OriginPool` dùng chung.
- **Task 11:** port `PluginProcessControl`, adapter `infrastructure/win32/webview_processes.rs` (hàm thuần `renderers_to_kill`), use case `SceneService::plugin_hung`, lệnh async `plugin_hung`, `HostBridge.pluginHung`.
- Mỗi plugin đang chạy tốn thêm một renderer. Spike **chưa đo RAM**; ước lượng vài chục MB mỗi renderer. Task 20 đo với 3 plugin.
- Câu (e) của spike (đổi `ignore_cursor` mỗi 16 ms) chưa đo, không ảnh hưởng quyết định này. Task 14 sẽ dùng số liệu đó khi có.
