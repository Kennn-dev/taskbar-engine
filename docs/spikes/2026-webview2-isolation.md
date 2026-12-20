# Spike: cách ly iframe trong WebView2 (Task 0, review #1)

**Trạng thái:** ✅ có kết luận (2026-12-19); câu (e) đo xong 2026-12-20. **Quyết định:** [ADR 0007](../decisions/0007-moi-plugin-mot-origin-giet-renderer.md)
**Code:** `spikes/webview2-isolation/` (code bỏ đi). **Số liệu chi tiết:** `docs/qa/M0-webview2-isolation.md`
**Máy:** Windows 11, WebView2 stable 159.0.4402.55, 16 luồng CPU.

## Thiết lập
- Tauri 2. Trang host lấy từ `dist/` và có đồng hồ chạy bằng `requestAnimationFrame`.
- Ba iframe `sandbox="allow-scripts"` lấy từ custom protocol:
  - A: canvas animation, báo số khung rAF bằng `setInterval`;
  - B: chạy bình thường 3 s rồi `while(true){}`;
  - C: cứ 10 ms ném một lỗi không bắt.
- Chọn chế độ bằng biến môi trường (xem đầu `src-tauri/src/main.rs`):
  - `SPIKE_FRAMES=same`: cả 3 iframe từ `http://spike.localhost`, giống thiết kế cũ (một protocol `tdplugin` cho mọi plugin);
  - `SPIKE_FRAMES=perhost`: mỗi iframe một scheme riêng, `http://pa.localhost`, `pb`, `pc`;
  - `SPIKE_ARGS`: cờ trình duyệt thêm;
  - `SPIKE_RELOAD=1|skip|kill`: các kiểu watchdog;
  - `SPIKE_AUTO=removeadd|hidea`: tự bấm nút.
- Trang in trạng thái mỗi giây ra stdout. AI đếm renderer và đo CPU bằng `Get-CimInstance Win32_Process`.

## Kết quả
| Câu | Kết quả |
|---|---|
| (a) Host và A còn chạy khi B treo? | **Host: có.** Đồng hồ chạy suốt ~9 phút, khung rAF trễ nhất 14–27 ms, không có `host heartbeat trễ`. **A và C: không**, nếu chung origin với B: cả hai đứng hẳn cùng lúc với B. |
| (b) Số tiến trình WebView2 | 7 khi chung origin: browser, crashpad, gpu, 2 utility, **2 renderer** (host + một renderer chung cho mọi iframe, ăn ~105% một nhân). Mỗi plugin một origin thì **renderer = 1 + số origin plugin**. |
| (c) Gỡ B khỏi DOM có giải phóng không? | **Không.** Renderer đang chạy `while(true)` vẫn ~100% một nhân mãi, và B thêm lại rơi vào đúng renderer đó nên không bao giờ nạp. Chỉ **giết tiến trình renderer** mới giải phóng. |
| (d) `display:none` có dừng rAF không? | **Có.** A (origin riêng) từ ~75 fps về 0 khi ẩn; `setInterval` vẫn chạy (tin nhắn vẫn đến, cách ~320 ms). Hiện lại thì rAF chạy lại ngay. |
| (e) Đổi ignore_cursor mỗi 16 ms: nhấp nháy hay trễ? | Không thấy nhấp nháy, độ trễ xử lý không đổi (0.5–0.6 ms), nhưng **mất click**: chỉ 8/20 click được nhận (đối chứng khi tắt: 10/10). Toggle đạt 61.1 lần/s. → Task 14 chỉ đổi `ignore_cursor` khi con trỏ vào hoặc ra vùng nhận click, không bật/tắt theo nhịp. |
| Watchdog navigate có cứu được host không? | Không cần: host không treo. Thử thêm: navigate lại cả webview khi iframe im lặng **không** cứu được plugin, vì renderer treo không bị giết và iframe cùng site nạp lại vào đúng renderer đó. |

### Thử thêm các hướng cách ly
| Hướng | Kết quả |
|---|---|
| Cờ `--site-per-process`, `--isolate-origins=…`, `--enable-features=IsolateSandboxedIframes` (vẫn chung origin) | ❌ Vẫn 2 renderer, A và C vẫn đứng. Cờ không thay được việc tách origin. |
| **Mỗi plugin một host** `*.localhost` (mỗi cái một scheme Tauri) | ✅ Mỗi iframe một renderer. B treo thì A, C chạy tiếp (~75 fps). Nhưng renderer của B ăn 100% mãi, gỡ hay tải lại đều không giải phóng. |
| Navigate lại cả webview khi một iframe im lặng > 5 s | ❌ Chung origin thì iframe mới vào lại renderer treo, và không biết plugin nào treo (đã đổ nhầm cho C). Origin riêng thì nhận đúng, nhưng renderer treo vẫn sống. |
| **Origin riêng + giết đúng renderer từ trong app** (`GetProcessExtendedInfos` → `AssociatedFrameInfos` → PID) | ✅ Ánh xạ frame → PID đúng cả 3 lần thử. Giết xong ~200 ms sau khi phát hiện. Plugin nạp lại vào renderer **mới** sau ~335 ms. A, C, host không ảnh hưởng. Sau khi bỏ hẳn B: không còn tiến trình nào ăn 100%. |
| Giết renderer khi chung origin | ❌ Không làm được an toàn: WebView2 báo A, B, C chung một renderer, giết là mất cả ba. |

Lưu ý quan trọng: Chromium gom iframe theo **site**. Với host `*.localhost`, site là nhãn ngay trước `.localhost`. Vì vậy `pa.localhost` và `pb.localhost` khác site, nhưng các subdomain kiểu `a.tdplugin.localhost` và `b.tdplugin.localhost` **có lẽ** cùng site `tdplugin.localhost`. Spike chưa thử dạng subdomain; ADR 0007 chọn dạng đã kiểm chứng.

## Kết luận
Không rơi đúng vào ba hướng plan đã nêu. Hướng mới nằm giữa "Giữ nguyên" và "Watchdog cấp host":

- **Giữ** mô hình iframe trong một webview overlay (trên WebView2 159, host không treo vì plugin; Task 11 kiểm lại trên máy ít RAM).
- **Đổi** cách phục vụ plugin: mỗi plugin một origin `http://<scheme riêng>.localhost` thay cho một `tdplugin.localhost` chung (Task 4).
- **Đổi** watchdog: treo là sự kiện **cấp plugin**. Khi instance đầu tiên của một plugin không pong, Rust giết đúng renderer của plugin đó qua API WebView2, rồi đánh dấu **mọi** instance của plugin đó `failed` (Task 11). Không cần watchdog cấp host.
- Thêm crate `webview2-com` và `windows-core` vào app chính (Nhat đã duyệt 2026-12-19).

Chi tiết và phương án bị loại: [ADR 0007](../decisions/0007-moi-plugin-mot-origin-giet-renderer.md).
