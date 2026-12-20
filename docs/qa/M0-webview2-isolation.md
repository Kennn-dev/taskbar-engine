# QA M0 — Spike cách ly iframe trong WebView2 (Task 0)

**Bản build:** nhánh `m0-spike` · **Máy:** Windows 11, WebView2 stable (máy dev đang có 159.0.4402.55)
**Chuẩn bị:** cài Rust stable (`rustup`) và Visual Studio Build Tools (C++) theo `docs/SETUP-AI.md`, rồi:
```
cd spikes/webview2-isolation/src-tauri
cargo run
```
Để ý cửa sổ console: dòng nào bắt đầu bằng `[spike]` là log của Rust (heartbeat của host, watchdog, cursor toggle).

| # | Bước | Kỳ vọng / cần ghi | Kết quả (✅ / ❌ + ghi chú) |
|---|---|---|---|
| 1 | Mở app, chờ 2 s | Thấy đồng hồ ms chạy, 3 ô A/B/C. A có chấm xanh chạy qua lại, B đếm ngược, C đếm lỗi | ✅ (ảnh của Nhat, 2026-12-19) |
| 2 | **(a)** Chờ B treo (sau 3 s). Quan sát ~15 s | Đồng hồ host còn chạy không? A còn chạy không (rAF/s)? Dòng "khung rAF trễ nhất" là bao nhiêu? Console có in `host heartbeat trễ…` không? | ✅ Host **không treo**: đồng hồ chạy suốt ~9 phút, khung rAF trễ nhất 14–27 ms. ❌ A và C **đứng hẳn** cùng lúc với B (rAF/s = 0, "im lặng", tin cuối cách ~15 s rồi ~8 phút). Console không in `host heartbeat trễ…` |
| 3 | **(b)** Mở Task Manager → Details, lọc `msedgewebview2.exe` (hoặc nhóm app trong tab Processes) | Có bao nhiêu tiến trình? Tiến trình nào ăn ~100% một nhân (một nhân = 100/số nhân %)? Chụp màn hình nếu được | 7 tiến trình của spike: 1 browser, 1 crashpad, 1 gpu, 2 utility, **2 renderer**. Renderer `--renderer-client-id=5` = host (CPU ~11% một nhân). Renderer `--renderer-client-id=6` chứa **cả A, B, C**, ăn ~105% một nhân (máy 16 luồng → ~6% tổng). Không có cờ `--site-per-process`/`--isolate-origins`. (AI đo bằng `Get-CimInstance`) |
| 4 | **(c)** Bấm "Gỡ iframe B khỏi DOM", chờ 5 s | CPU của tiến trình đang treo có về ~0 không? Tiến trình đó có biến mất không? | ❌ CPU renderer iframe vẫn ~105% một nhân sau 5–10 s; tiến trình **không** biến mất. A, C vẫn đứng. Gỡ khỏi DOM không cứu được vì luồng chính của renderer đó đang kẹt trong `while(true)` |
| 5 | Bấm "Thêm lại B", chờ B treo lại | Lặp lại bước 4 một lần để chắc | ❌ B mới hiện ô trắng, "im lặng", không bao giờ tải: nó rơi vào **cùng renderer đang kẹt** (không có renderer mới nào được tạo) |
| 6 | **(d)** Bấm "A: display:none ↔ hiện", chờ 3 s, xem `rAF/s` của A | Khi ẩn: rAF/s về 0 hay vẫn ~60? Tin nhắn của A còn đến không (dòng "tin cuối cách … ms")? Bấm lần nữa để hiện lại | ⚠️ Lần này không kết luận được vì A đã đứng sẵn (chung renderer với B). ✅ AI đo lại với `SPIKE_FRAMES=perhost SPIKE_AUTO=hidea` (A có renderer riêng): khi ẩn, rAF/s của A từ ~75 về **0**, nhưng tin nhắn (`setInterval`) vẫn đến, cách ~320 ms. Hiện lại thì rAF chạy lại ngay |
| 7 | Nếu ở bước 2 host **bị treo**: tắt app, chạy lại, bấm "Watchdog Rust: BẬT" **trước** khi B treo | Console có in `watchdog: … navigate lại` không? Trang có tải lại và chạy tiếp không (sau đó B lại treo, watchdog tải lại lần nữa…) | Bỏ qua: host không treo ở bước 2, nên watchdog cấp host (dựa trên heartbeat của host) không bao giờ kích hoạt |
| 8 | **(e)** Bấm "Đổi ignore_cursor mỗi 16 ms: BẬT". Rê chuột qua cửa sổ, bấm nút "Bấm vào đây" 20 lần | Cửa sổ có nhấp nháy, con trỏ có đổi hình liên tục không? Bao nhiêu trên 20 click được nhận (≈ một nửa là bình thường vì cửa sổ cứ 16 ms lại xuyên click một lần)? Độ trễ hiển thị là bao nhiêu? | ✅ (2026-12-20, AI bấm thật bằng chuột) Toggle tắt: 10/10 click, trễ 0.5 ms. Toggle bật: **8/20** click được nhận, trễ 0.6 ms, phần còn lại xuyên xuống cửa sổ sau. Ảnh chụp không thấy nhấp nháy; hình con trỏ AI không đánh giá được |
| 9 | Tắt toggle (có thể phải bấm vài lần vì nửa số click bị xuyên qua). Xem console | Dòng `cursor_toggle stopped: … lần đổi/s` báo khoảng 60/s chưa | ✅ `cursor_toggle stopped: 2505 lần đổi trong 41.0 s (61.1/s)` |

Có thêm câu hỏi nào khác thì ghi bên dưới. AI sẽ dùng các kết quả này để viết kết luận trong `docs/spikes/2026-webview2-isolation.md`.

## Thử thêm (2026-12-19, AI tự chạy): cách ly theo origin và tải lại khi im lặng

Spike có thêm biến môi trường (xem đầu `spikes/webview2-isolation/src-tauri/src/main.rs`): `SPIKE_FRAMES=same|perhost`, `SPIKE_ARGS`, `SPIKE_AUTO=removeadd`, `SPIKE_RELOAD=0|1|skip`. Trang in trạng thái mỗi giây ra stdout, AI đếm renderer bằng `Get-CimInstance` (CPU đo trong 2 s, đơn vị % một nhân). B treo ở giây thứ ~3.

| Biến thể | Renderer | A, C khi B treo | Gỡ B (8 s) rồi thêm lại (14 s) |
|---|---|---|---|
| `same` (như bản đầu, cả 3 từ `spike.localhost`) | 2: host + 1 renderer chung cho A, B, C (~105%) | ❌ đứng hẳn (fps 0, C ngừng ném lỗi) | ❌ renderer vẫn ~110%; B mới không bao giờ nạp |
| `same` + `--enable-features=IsolateSandboxedIframes` | 2 | ❌ đứng | — |
| `same` + `--isolate-origins=http://spike.localhost --site-per-process` | 2 | ❌ đứng | — |
| **`perhost`** (A từ `pa.localhost`, B `pb`, C `pc`; mỗi cái một scheme Tauri) | **4: host + mỗi iframe một renderer**; chỉ renderer của B ~105% | ✅ chạy tiếp, A ~75 fps, C vẫn ném lỗi đều | ❌ renderer của B vẫn ~105% sau khi gỡ; B mới vào lại đúng renderer đó, không nạp |
| `perhost` + **kill renderer nóng nhất lúc 10 s** (`Stop-Process` từ ngoài) | 3 sau khi kill, rồi 4 khi thêm lại B (renderer mới) | ✅ chạy tiếp, host không ảnh hưởng | ✅ B mới nạp trong renderer **mới**, chạy 3 s rồi treo lại |
| `same` + `SPIKE_RELOAD=1` (im lặng > 5 s → Rust `navigate` lại cả webview) | 2, renderer treo **vẫn sống** sau khi tải lại | ❌ tải lại lúc 8.6 s, nhưng A, B, C mới không bao giờ nạp (vào lại renderer treo). Sau đó không còn ai "từng nói" nên không tải lại nữa | — |
| `same` + `SPIKE_RELOAD=skip` | 2, renderer treo vẫn sống | ❌ host **đổ lỗi nhầm cho C** (cả 3 im lặng cùng lúc, không biết ai treo), bỏ C, A và B vẫn không nạp | — |
| `perhost` + `SPIKE_RELOAD=skip` | 4, renderer của B vẫn ~108% mãi sau khi đã bỏ B | ✅ nhận đúng B, tải lại lúc 9.5 s; A và C có tin đầu tiên sau **~320 ms**. (Nhưng với `perhost` thì A, C vốn không đứng, tải lại là thừa) | — |

**Kết luận:**
1. Phương án 1 (mỗi plugin một origin) **có tác dụng**: mỗi host `*.localhost` riêng → renderer riêng, plugin treo không kéo plugin khác. Cờ trình duyệt không thay được việc tách origin.
2. Phương án 2 (tải lại cả webview khi im lặng) **không có tác dụng** nếu chỉ navigate: renderer treo không bị giết, iframe cùng site nạp lại vào đúng renderer đó. Với cùng origin còn không biết plugin nào treo.
3. Gỡ iframe khỏi DOM không bao giờ giải phóng renderer đang chạy `while(true)`: nó ăn ~100% một nhân mãi. Chỉ **giết tiến trình renderer** mới giải phóng được, và sau đó plugin nạp lại được vào renderer mới.
4. Hướng khả thi: mỗi plugin một origin + watchdog theo tin nhắn từng plugin + host giết đúng renderer của plugin treo (WebView2 có `GetProcessExtendedInfos` cho biết frame nào ở tiến trình nào) + đánh dấu plugin hỏng sau N lần. Phần giết renderer cần gọi thẳng API WebView2 (crate `webview2-com`), chưa thử trong spike.

## Thử thêm (2026-12-19, AI tự chạy): giết renderer của plugin treo từ trong app

Nhat đồng ý thêm `webview2-com` 0.39 vào spike (cùng bản wry dùng). Kèm theo `windows-core` 0.62, vì cần trait `Interface::cast` và kiểu `BOOL`/`PWSTR`. Cả hai đã có sẵn trong Cargo.lock qua tauri, nên không tải gói mới. Chế độ `SPIKE_RELOAD=kill`:
1. Trang thấy iframe im lặng > 5 s thì gọi lệnh Rust `kill_plugin_renderer(plugin)`.
2. Rust gọi `ICoreWebView2Environment13::GetProcessExtendedInfos`, đọc `AssociatedFrameInfos` (URL từng frame) của mỗi renderer. Rust chỉ giết renderer mà **mọi** frame đều thuộc host của plugin đó, và giết bằng `taskkill /F /PID`.
3. Trang gỡ iframe, chờ 500 ms rồi nạp lại. Treo lần thứ 3 thì đánh dấu hỏng, không nạp lại nữa.

Chạy `perhost` 40 s:

| Lần treo | Phát hiện (im lặng) | Hỏi WebView2 | Từ lúc xin giết đến lúc giết xong | B nạp lại | Tin đầu tiên của B mới |
|---|---|---|---|---|---|
| 1 | 5.9 s | 20 ms | 221 ms | ✅ renderer **mới** (pid khác) | 334 ms |
| 2 | 5.2 s | 0 ms | 196 ms | ✅ renderer mới | 337 ms |
| 3 | 5.2 s | 0 ms | 219 ms | — đánh dấu hỏng, không nạp lại | — |

- **Ánh xạ frame → tiến trình chính xác**: mỗi lần đều thấy đúng 4 renderer, `tauri.localhost` (host) và `pa`/`pb`/`pc.localhost`, và chỉ giết renderer của `pb`.
- **A, C, host không bị ảnh hưởng** trong suốt 40 s: A ~75 fps, C ném lỗi đều, tin cuối luôn < 200 ms.
- **CPU sau khi bỏ B**: còn 3 renderer, 11% / 8% / 3% một nhân. Không còn tiến trình nào ăn 100%.
- Không cần phương án dự phòng (khớp theo `--renderer-client-id` hay theo CPU): `GetProcessExtendedInfos` đủ dùng.
- **Cùng origin** (`same` + `kill`): WebView2 báo cả 3 frame A, B, C nằm chung một renderer, nên luật an toàn **không giết** (giết là mất luôn A và C). Watchdog còn đổ nhầm cho C. Tức là giết renderer **chỉ dùng được khi mỗi plugin một origin**.

**Kết luận:** mỗi plugin một origin + watchdog theo tin nhắn từng plugin (5 s) + giết đúng renderer qua `GetProcessExtendedInfos` + đánh dấu hỏng sau 3 lần là **khả thi**. Từ lúc phát hiện treo đến lúc plugin chạy lại mất ~1 s (giết ~0.2 s, chờ 0.5 s, nạp ~0.3 s). Thời gian chính là ngưỡng im lặng 5 s.

## Góp ý thêm (sẽ chuyển vào backlog)
-
