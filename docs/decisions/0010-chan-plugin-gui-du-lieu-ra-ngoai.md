# 0010 — Chặn plugin gửi dữ liệu ra ngoài bằng hai lớp
- **Ngày:** 2026-12-23 · **Trạng thái:** Chấp nhận (Nhat yêu cầu kiểm và sửa)
- **Bối cảnh:** spec mục 7 hứa mạng bị chặn, trừ domain khai báo. CSP của plugin chỉ quản tài nguyên trang tải về. Đo trong Chromium 159 với đúng CSP và sandbox của app, plugin không khai báo mạng vẫn gửi được dữ liệu bằng: tự chuyển trang (`location`, `<meta refresh>`, bấm link, `blob:`), WebRTC (UDP và TCP, kể cả từ iframe con), và chuyển sang trang của plugin khác. Trên WebView2 159 (Windows) còn lọt cả DNS prefetch và preconnect.
- **Quyết định:**
  1. Trang overlay có CSP `frame-src` liệt kê đúng 32 origin của bể plugin. Trình duyệt kiểm **trước khi gửi**, kể cả khi iframe tự chuyển trang. Không dùng ký tự đại diện, vì `*.localhost` gồm cả trang của app.
  2. Mọi file trong gói trả về kèm `Connection-Allowlist: (response-origin <domain khai báo>); redirects=allow`. Header này chặn WebRTC, DNS prefetch, preconnect và chặn chuyển sang plugin khác.
  3. App ghi cảnh báo vào log khi WebView2 cũ hơn 152 (chưa hiểu header ở mục 2).
- **Đã cân nhắc:** hủy điều hướng ở `FrameNavigationStarting` (thêm code Win32, không chặn được WebRTC); xóa `RTCPeerConnection` bằng script chèn vào trang (plugin có thể lấy lại từ iframe con); tắt WebRTC bằng tham số trình duyệt (không chặn được TCP).
- **Hệ quả:**
  - WebView2 cũ hơn 152 vẫn hở WebRTC, DNS, preconnect và đường sang plugin khác. WebView2 tự cập nhật nên hiếm gặp; có chặn hẳn hay không thì Nhat quyết (backlog).
  - Plugin tự chuyển trang thì bị gỡ với lỗi `navigated`, như trước.
  - Domain đã khai báo thì plugin gửi được dữ liệu tới đó. Người dùng thấy danh sách này lúc cài.
- **Bổ sung 2026-12-24 (Nhat đồng ý 2026-12-23, làm ở Task 20):** bộ cài đòi WebView2 từ 152. `minimumWebview2Version` của Tauri chỉ cố cập nhật rồi vẫn cài tiếp khi không được, nên `src-tauri/installer/hooks.nsh` kiểm lại và dừng hẳn. Test `bundle_config` giữ số này khớp với `ALLOWLIST_MIN_MAJOR`. App đã cài thì vẫn chỉ ghi cảnh báo khi WebView2 cũ.
- **Bổ sung 2026-12-24:** iframe plugin trên Windows **có** `__TAURI_INTERNALS__`, nhưng đo trên WebView2 159 (`plugins-dev/bad-ipc`) thì không lần thử nào gọi được lệnh của app (`invoke` thật của Tauri, `fetch` tới `ipc.localhost`, `chrome.webview.postMessage`; lần cuối không có khóa gọi nên chỉ là bằng chứng phụ). Thêm một lớp: mỗi cửa sổ chỉ gọi được lệnh của nó (`src-tauri/permissions/`), nên trang overlay cũng không cài được plugin hay đọc log.
- **Kiểm lại:** `plugins-dev/bad-exfil` cùng `collector.mjs` (cách chạy ở docs/qa/M3.md, mục 23).
