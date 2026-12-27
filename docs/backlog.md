# Backlog — ý tưởng và góp ý chưa nằm trong plan

AI chỉ ghi vào đây, **không tự làm**. Nhat chọn mục nào để đưa vào plan (kèm ADR nếu cần).

| Ngày | Nguồn | Mục | Ghi chú |
|---|---|---|---|
| 2026-12-18 | thiết kế | Nơi chia sẻ plugin online | Ngoài phạm vi; hiện chia sẻ bằng file zip |
| 2026-12-18 | thiết kế | Thêm tín hiệu: bài nhạc đang phát, CPU/RAM, cửa sổ focus, thông báo | Làm theo skill `signal-provider` khi được chọn. Bài nhạc và CPU/RAM: làm 2026-12-27, chờ Nhat duyệt spec (ADR 0014) |
| 2026-12-18 | thiết kế | Nhiều màn hình; taskbar ở cạnh trái, phải hoặc trên | |
| 2026-12-18 | thiết kế | Tự động cập nhật app | |
| 2026-12-19 | spike Task 0 | Tự nạp lại plugin treo (tối đa 3 lần) thay vì gỡ ngay | Spike cho thấy nạp lại vào renderer mới mất ~0.3 s. Spec hiện tại nói gỡ và đánh dấu lỗi, nên cần `/spec-change`. Xem ADR 0007 |
| 2026-12-19 | spike Task 0 | Mỗi instance một origin (thay vì mỗi plugin) | Cách ly kỹ hơn, tốn thêm renderer. Xem ADR 0007 |
| 2026-12-21 | review Task 4 | `<img>` từ domain khai báo trong `permissions.network` | `img-src` hiện chỉ có origin của plugin. Chưa quyết (phần `fetch()` file trong gói đã làm qua `/spec-change` 2026-12-20) |
| 2026-12-21 | review Task 4 | Bỏ `'unsafe-eval'` khỏi `script-src` nếu không plugin nào cần | Bớt quyền; đổi spec mục 7 |
| 2026-12-21 | review Task 4 | Hỗ trợ HTTP Range cho video/âm thanh người dùng chọn | Hiện đọc cả file mỗi request (`no-store`), trần 64 MB. Đo 2026-12-24 (Task 20): file 60 MB đọc trọn mất 0,4–0,5 giây mỗi request, kể cả khi trình duyệt chỉ xin 64 KB. Chấp nhận được với ảnh, tua video lớn sẽ chậm. Làm khi có plugin cần |
| 2026-12-21 | review Task 4 | Mã lỗi riêng khi AssetRef trỏ sai (hiện báo `Io`) | Làm khi UI cần hiện lỗi này |
| 2026-12-21 | review Task 4 | Iframe plugin A tự điều hướng sang `tdpB.localhost` sẽ nhận init/settings của A | Task 7 đã xử lý phần sau lần `load` đầu (`load` lần hai → `fail("navigated")`). Còn điều hướng trước lần `load` đầu: Task 12, token trong `entryUrl` hoặc kiểm handshake `init` theo origin |
| 2026-12-21 | review Task 4 | `Origin::parse`: IPv6 `[::1]` và port rỗng `h:` | Chưa ảnh hưởng (chỉ so `tdpN`) |
| 2026-12-21 | review Task 7 | Kiểm 0 px hở giữa instance ratio 1 và taskbar trên màn DPR lẻ (1,25) | Kiểm khi QA M1 |
| 2026-12-21 | review Task 6 | Taskbar ở cạnh trên/trái/phải: overlay hiện chỉ trùng taskbar, không tràn (có test). Bố trí và hướng tràn theo `uEdge` | Ngoài plan; cân nhắc sau M3 |
| 2026-12-21 | review Task 6 | Reviewer đề xuất `SetLayeredWindowAttributes(255, LWA_ALPHA)` cho cửa sổ layered. Không làm: overlay đã hiện đúng trên máy thật, đặt alpha có thể làm mất trong suốt từng điểm ảnh của WebView2 | Xem lại nếu QA trên máy khác thấy overlay không hiện |
| 2026-12-21 | /milestone M1 | Dependency có bản mới (không tự nâng): react/react-dom 19.3, @types/react(-dom) 19, vite 8.4.5, tokio 1.55, plist 1.11 | Nâng sau M1; React 19 cần kiểm lại testing-library |
| 2026-12-21 | review M1 | App manifest (`tauri_build` `AppManifest::commands`) để lệnh settings chỉ cấp cho cửa sổ settings, lệnh overlay chỉ cho overlay (phòng khi main frame overlay dính XSS) | ✅ Xong ở Task 20 (2026-12-24): `src-tauri/permissions/`, test `command_permissions` |
| 2026-12-21 | review M1 | Khai báo event bằng `tauri_specta::Event` để tên và payload `scene-changed`/`catalog-changed`/`overlay-state` có trong `bindings.ts` | Khi làm Task 10 (thêm event overlay) |
| 2026-12-21 | review M1 | `SceneService::resolved()` gọi `mark_failed` (ghi file, publish) bên trong hàm đọc; `status` là `#[serde(skip)]` nên không cần lưu. Tách bước sửa trong bộ nhớ, gom event publish một lần | Task 11 (theo dõi plugin treo) |
| 2026-12-21 | review M1 | Câu lỗi viết hai nơi (`AppErrorCode::message` và `i18n.ts`): test so khớp, hoặc sinh từ Rust | M2 |
| 2026-12-21 | review M1 | Debounce việc lưu khi gõ chữ trong form (hiện mỗi phím một lần ghi `app-data.json`, đã chạy trên thread pool) | M2, khi đo hiệu năng |
| 2026-12-21 | review M1 vòng 2 | `FsAssetStore::import` kiểm kích thước bằng `metadata` rồi mới copy (khe TOCTOU). Chặt hơn: copy qua `take(max + 1)` và báo lỗi khi vượt | Rủi ro thấp: file do người dùng chọn |
- (2026-12-22, Task 13) Spec mục 5 chưa nói định dạng `time.weekday` và `time.timezone`. Host đang gửi `weekday` 0 = Chủ nhật (như JS `getDay()`) và `timezone` dạng `+07:00`. Cần `/spec-change` (loại làm rõ) để ghi vào spec và báo session plugin/host giả.
- (2026-12-22, Task 13) `system` đọc lại mỗi 2 s; có thể đổi sang `WM_SETTINGCHANGE` + `WM_POWERBROADCAST` từ thread `win32-events` nếu muốn phản hồi tức thì.
- (2026-12-22, Task 13) Gọi `SignalRegistry::stop_all` khi app thoát (`RunEvent::Exit`) cho gọn.
- (2026-12-22, Task 11) Overlay đôi khi gọi `get_resolved_scene` trước khi `setup` kịp `manage` state ("state not managed", thấy khi `tauri dev` tự build lại). Overlay vẫn nhận cảnh qua event `scene-changed` nếu đã nghe kịp, nhưng nên thử lại lệnh vài lần khi lỗi. Làm khi gặp overlay trống lúc khởi động
- (2026-12-22, Task 11) Trạng thái `failed` không lưu (`#[serde(skip)]`): khởi động lại thì plugin treo chạy lại. Có nên nhớ qua lần chạy, kèm nút "Thử lại"?. Hỏi Nhat khi làm UI trạng thái (Task 16)
- (2026-12-22, Task 11, review) Instance kẹt ở `loading` (lặp vô hạn trước khi gửi `ready`) không bị watchdog bắt, vì plan chỉ ping `ready`. Spec mục 7 nói "không phản hồi trong 5 giây": có nên thêm hạn nạp (vd. 10 s chưa `ready` = treo)? Cần sửa plan/ADR trước.
- (2026-12-22, Task 11, review) Phòng thủ thêm khi giết renderer: kiểm tên image `msedgewebview2.exe` (`QueryFullProcessImageNameW`) trước `TerminateProcess`, hoặc mở handle ngay lúc đọc PID trong callback; và không giết renderer nếu có frame không có cha mà không phải origin `tdpN`.
- (2026-12-22, Task 11, review) `plugin_hung` chờ WebView2 tới 3 s trên một worker async; nếu nhiều plugin treo cùng lúc có thể chiếm worker. Bọc bằng `spawn_blocking`. Khi main thread bận quá 3 s thì instance vẫn `failed` nhưng renderer không bị giết (mới chỉ ghi log).
- (2026-12-22, Task 14) Chuột phải vào decor có thể hiện menu mặc định của WebView2 (Reload, Back…) nếu plugin không `preventDefault`. Cân nhắc tắt bằng `AreDefaultContextMenusEnabled = false` cho cửa sổ overlay (plugin vẫn nhận `contextmenu`). Xem QA 14.6.
- (2026-12-22, Task 14, review) Renderer của trang overlay chết thì không ai báo vùng nhận click nữa (và overlay trắng). Đăng ký tín hiệu cũng còn nguyên, nên provider `audio`, `cursor` chạy tiếp. Bắt `ProcessFailed` của WebView2: gọi `overlay_page_started()`, nạp lại trang.
- (2026-12-22, review M2) `brightness`: kết nối WMI hỏng giữa chừng (dịch vụ WMI khởi động lại) thì không nối lại, giá trị đứng yên tới khi đăng ký lại tín hiệu.
- (2026-12-22, review M2) Storage: JSON lồng khoảng 126 tầng ghi được nhưng đọc lại thì `serde_json` từ chối (giới hạn đệ quy 128), file bị coi là hỏng và chuyển thành `.bak`. Nên chặn độ sâu lúc `set`. Khóa `$serde_json::private::RawValue` nhiều khả năng cũng gây lỗi này (chưa thử). Cách chắc nhất: đọc lại trước khi thay file, như `JsonSceneRepository::save` (Task 17).
- (2026-12-22, review M2) Ghi file nguyên tử chưa `sync_all` trước khi đổi tên: mất điện đúng lúc đó có thể để lại file rỗng.
- (2026-12-22, review M2 vòng 2) Provider dừng bằng `join` không hạn chờ trên một thread chung `signal-registry`: WMI hoặc lời gọi mở thiết bị âm thanh treo thì các tín hiệu khác không bật/tắt được nữa (UI vẫn chạy). Cân nhắc hạn chờ, hoặc mỗi provider một hàng đợi.
- (2026-12-22, review M2 vòng 2) `audio` mở lại stream trên cùng thiết bị chỉ dựa vào việc cpal báo lỗi. Nếu QA 15.6 trượt: thêm tiêu chí không phụ thuộc callback (vd. Windows đang có âm lượng mà không nhận mẫu).
- (2026-12-22, Task 17) Mở gói chia sẻ khi máy đã có đúng version plugin đó thì bị chặn (`VersionNotHigher`), nên không lấy được cấu hình của người gửi. Nên cho "chỉ thêm cấu hình vào cảnh" khi gói có `instance.json` và version bằng nhau.
- (2026-12-22, Task 17) Bản cập nhật xin thêm quyền: hộp thoại liệt kê đủ quyền nhưng chưa đánh dấu quyền nào là mới so với bản đang cài. → **Đã làm** 2026-12-26 (giao diện mới, ADR 0013).
| 2026-12-23 | Nhat | Phát triển theo hướng có thể thành dự án open source | Chưa công khai repo, chưa chọn giấy phép. **Định hướng ngay từ giờ:** chọn kiến trúc và công nghệ sao cho mở mã được: crate/npm mới phải có giấy phép mở tương thích (MIT/Apache-2.0/BSD/Zlib…, tránh GPL nếu chưa chốt giấy phép); không phụ thuộc dịch vụ đóng hay khóa API; không để bí mật, đường dẫn hay dữ liệu cá nhân trong repo; docs đủ để người ngoài build được |
- (2026-12-23, ADR 0010) WebView2 cũ hơn 152 chưa hiểu `Connection-Allowlist`, plugin vẫn lọt WebRTC, DNS, preconnect và sang trang plugin khác; app mới chỉ ghi log. Cân nhắc không chạy plugin ngoài khi WebView2 quá cũ, hoặc bộ cài đòi version tối thiểu (Task 20). **Đã chọn (Nhat, 2026-12-23): bộ cài đòi từ 152**, xong ở Task 20. Máy đã cài mà WebView2 bị giữ ở bản cũ thì app vẫn chỉ ghi log.
- (2026-12-23, ADR 0008) Máy kiểm giấy phép thư viện (vd. `cargo-deny` và một script cho npm) để quy tắc open source không phụ thuộc vào trí nhớ. Là công cụ mới nên cần Nhat đồng ý.
- (2026-12-23, Task 22) Gỡ bản zip đang che một plugin có sẵn: hộp thoại vẫn nói các chỗ đang dùng "sẽ ngừng hiện", trong khi thật ra chúng quay về bản có sẵn. Nên đổi nút thành "Quay về bản có sẵn". → **Đã làm** 2026-12-26 (giao diện mới, ADR 0013).
- (2026-12-23, review Task 22) Bản release còn một chuỗi đường dẫn tuyệt đối tới `src-tauri` của máy build (chưa rõ nguồn, có thể do macro của Tauri). Kiểm trên bản Windows ở Task 20; cần sạch trước khi công khai (ADR 0008). **Xong ở Task 20 (2026-12-24):** bản Windows không còn đường dẫn tới repo; 76 đường dẫn thư mục cargo được rút gọn bằng `--remap-path-prefix` trong workflow phát hành. Build tay không đặt `RUSTFLAGS` thì vẫn còn.
- (2026-12-23, review Task 18) Overlay tự nạp lại đúng lúc đang sửa một plugin thì mất viền nét đứt tới khi đóng/mở lại form (Rust không nhớ instance đang được viền). Thấp.
- (2026-12-23, thấy khi làm Task 19) Lỗi JS chưa bắt trong file `.js` riêng của plugin chỉ ghi được `Script error.`, không có nội dung hay số dòng, vì iframe không có origin. Người viết plugin phải tự `try/catch`. Cân nhắc: máy chủ file plugin trả `Access-Control-Allow-Origin` và hướng dẫn dùng `<script crossorigin>`. Cần xem lại với ADR 0010.
- (2026-12-23, Task 19) Bản phát hành mở lần đầu: taskbar trống và không có cửa sổ nào, người dùng chỉ thấy icon ở khay. Cân nhắc tự mở cài đặt ở lần chạy đầu. → **Đã làm** 2026-12-26 (giao diện mới, ADR 0013).
- (2026-12-23, Task 19) Mở app hai lần thì có hai app và hai icon khay cùng ghi một file dữ liệu. Cân nhắc chỉ cho chạy một bản (`tauri-plugin-single-instance`, cần Nhat đồng ý vì là thư viện mới). → **Đã làm** 2026-12-24 (Nhat đồng ý).
- (2026-12-24, review Task 19) Lưu file đúng lúc app đang giết renderer của plugin treo (tối đa 3 giây): bản mới có thể bị giết theo và bị đánh dấu lỗi. Lưu lại lần nữa, hoặc bấm "Chạy lại", là được. Thấp.
- (2026-12-23, Nhat) Về sau engine chạy được nhiều loại plugin, kể cả dạng game (ví dụ nuôi trứng gà). **Nhat chọn: chưa làm, chỉ ghi lại.** Bản tổng hợp 9 loại plugin và API cần thêm: https://claude.ai/artifact/VdjNcFs7wwcPEoT6Mhv3aC. Thứ tự đề xuất khi làm: trứng gà bản nhỏ, đĩa than theo bài đang phát, nến hẹn giờ. Đổi spec thì qua `/spec-change`.
- (2026-12-23, bàn về API) Game cần lưu bền: hiện gỡ instance là xóa luôn storage, hai cảnh có hai bản lưu. Đề xuất `storage.plugin` dùng chung giữa các instance, hỏi giữ dữ liệu khi gỡ, xuất/nhập bản lưu. → **Đã làm phần lưu chung** 2026-12-25 (Nhat đồng ý, `scope: "plugin"`); phần còn lại xem mục thú nuôi ảo bên dưới.
- (2026-12-23, bàn về API) **Cân nhắc trước khi phát hành cho người khác**, vì app đã phát hành không học lại được: (1) manifest có `capabilities`/`optionalCapabilities`, thiếu khả năng bắt buộc thì chặn cài và báo cần cập nhật app; (2) `MessageRouter` trả lỗi `unsupported` cho yêu cầu lạ có `id` (nay bỏ qua im lặng); (3) spec ghi rõ khi nào dữ liệu bị xóa, và lưu trong handler `destroy` không kịp vì kênh bị cắt ngay; (4) kiểu `layout` lạ thì báo cần cập nhật app thay vì báo gói hỏng.
- (2026-12-24, Task 20) Bộ cài mới có tiếng Anh (Tauri không kèm sẵn bản dịch tiếng Việt); riêng thông báo WebView2 quá cũ có cả hai thứ tiếng. Muốn tiếng Việt thì thêm file dịch của Tauri.
- (2026-12-24, Task 20) Bộ cài chưa ký số nên Windows SmartScreen cảnh báo khi tải từ mạng. Chứng chỉ ký tốn tiền; quyết định trước khi phát hành rộng.
- (2026-12-24, Task 20) Trang nào cũng xin `favicon.ico` nên mỗi lần mở có một dòng `ERROR asset not found: favicon.ico` trong log. Vô hại, nên thêm `<link rel="icon" href="data:,">`. → **Đã làm** 2026-12-26 (giao diện mới, ADR 0013).

Từ plugin thú nuôi ảo (2026-12-25, chưa làm):
- Dữ liệu chung của plugin không bao giờ tự xóa, kể cả khi gỡ hẳn plugin. Cần nút "Xóa dữ liệu của plugin" ở tab Plugin, và xuất/nhập bản lưu. → **Đã làm** 2026-12-26 (giao diện mới, ADR 0013).
- Hai chỗ đặt cùng một plugin không được báo khi chỗ kia vừa ghi dữ liệu chung; thú đọc lại mỗi 30 giây. Cân nhắc một tin nhắn báo "dữ liệu chung đã đổi".
- Đoạn code lặp giữa `virtual-pet` và `white-cat`, nên vào thư viện (ADR 0011): đổi hình học sang pixel vuông nét, báo vùng nhận click, nhận ra cú vuốt bằng chuột, chữ có viền, vòng đời `pause`/`resume`.
- Đọc rồi ghi `storage.plugin` không phải một bước liền: hai instance làm cùng lúc có thể mất một lần ghi. Cân nhắc "ghi nếu chưa ai đổi" (kèm số phiên bản).
- Giờ ngủ là tùy chỉnh của từng chỗ đặt trong khi thú dùng chung: hai cảnh đặt giờ khác nhau thì lấy giờ của cảnh đang chạy.
- Thêm hình cho các loài: chỉ thêm ảnh và sửa cách chọn `form` trong `life.js`.
- Hỏi Nhat công cụ đã tạo bảng mẫu hình thú, ghi vào `plugins/art/virtual-pet/README.md` trước khi mở mã nguồn (ADR 0008).

Từ review cả mốc M3 và Task 20 (2026-12-24, chưa làm):
- **Đã làm 2026-12-24 (Nhat đồng ý):** mở app lần hai (bấm shortcut khi app đã chạy ở khay) thì hai bản cùng ghi một file, thay đổi của bản này đè bản kia, và có hai overlay chồng nhau. Đề xuất thêm `tauri-plugin-single-instance` (MIT/Apache-2.0): lần mở thứ hai chỉ mở cửa sổ cài đặt.
- Thư mục dev có manifest hỏng hoặc nằm trên ổ chưa cắm lúc mở app thì biến mất khỏi tab Dev tới lần mở sau. Nếu nó đang che plugin có sẵn thì app dùng bản có sẵn, và giá trị của các tùy chỉnh chỉ bản dev có sẽ mất. Nên giữ nó ở trạng thái lỗi, kèm nút gỡ.
- Lưu manifest dev tạm thiếu một tùy chỉnh (đổi tên `key` rồi hoàn tác) thì giá trị đã lưu của tùy chỉnh đó mất ở mọi cảnh.
- Hai luồng cùng đổi cảnh (khay và tải lại dev) có thể gửi cảnh cũ tới overlay sau cảnh mới. Khe rất hẹp; sửa bằng số thứ tự.
- Đóng cửa sổ cài đặt khi đang xem trước gói thì bản giải nén nằm lại `staging/` tới lần mở app sau.
- Nạp thư mục dev hay xuất gói lớn giữ hàng đợi ghi; đóng cửa sổ ngay lúc đó thì tùy chỉnh vừa sửa có thể mất.
- `GlobalControl` giữ khóa `turn` khi ghi file và publish, khác quy tắc 5 của CLAUDE.md. Không thấy đường khóa chết; ghi ngoại lệ vào ADR hoặc sửa.
- Trước khi nâng mức WebView2 của bộ cài: thêm bước kiểm sớm. Hiện bộ cài gỡ bản cũ trước rồi mới kiểm, nên máy WebView2 cũ sẽ mất app cũ mà không cài được bản mới.
- Quyền `core:default` của cửa sổ cài đặt rộng hơn mức cần; thu lại thì phải thử kéo thả và hộp thoại trên bản phát hành.
- Workflow phát hành: tách job build (chỉ đọc) khỏi job tạo Release, ghim action theo SHA.
- README mới có tiêu đề; cần hướng dẫn build trước khi mở mã nguồn.
- Chỉ test dùng: `SceneService::update_global`, `CatalogService::{list, pending_previews}`.
- Thư viện có bản mới, chưa nâng: React 18 → 19 (kèm `@types`), `windows` 0.62 → 0.101; bản vá nhỏ: vite 8.4.5, tokio 1.55, thiserror 2.0.24, uuid 1.30, zip 9.10.1, plist 1.11.

Từ giao diện mới (2026-12-26, chưa làm):

- Hoàn tác "Gỡ khỏi cảnh" và "Đặt lại mặc định" chỉ nhớ việc gần nhất và mất khi thoát app. Xóa cảnh thì không hoàn tác được (có hỏi trước).
- Sao lưu không gồm plugin nạp từ thư mục; khôi phục xong thì chúng hiện "Chưa cài" tới khi nạp lại thư mục.
- (review) Mỗi lần kéo hay gõ, cửa sổ cài đặt đọc lại biểu tượng của mọi plugin từ ổ đĩa. Chưa đo; nếu thấy giật khi có nhiều plugin biểu tượng lớn thì nhớ biểu tượng theo id và version.
- (review) `PluginId` và `AssetPath` nhận tên Windows không giữ được (`con`, `nul.png`, dấu chấm ở cuối). File sao lưu đã chặn; lúc cài gói thì chưa.
- Đổi thứ tự lớp bằng phím mũi tên thì hàng nhảy ngay tới chỗ mới, chưa trượt như khi kéo.
- Chưa hiện CPU và RAM của từng plugin (Nhat không chọn ở đợt này).
- Cùng một plugin dùng nhiều lần thì đánh số theo thứ tự lớp, nên đổi thứ tự hai bản giống nhau thì số cũng đổi. Muốn số cố định thì phải lưu thêm tên cho từng bản.
- Logo (`src/settings/logo.png`, hình cái ví pixel) do một người bạn của Nhat vẽ (Nhat cho biết 2026-12-26). Trước khi công khai repo cần người vẽ đồng ý cho phát hành theo giấy phép của dự án, và hỏi họ muốn ghi tên thế nào (ADR 0008).
- **Ứng viên cho thư viện plugin (từ Đàn gảy, Đảo thời tiết, 2026-12-27):** đoạn đặt cỡ canvas theo `geometry` và `dpr`, vòng lặp vẽ dừng khi `pause` hay khi không có gì động, hỏi `storage` có hạn chờ, và gọi mạng có lưu lại, thử lại thưa dần. Hai plugin này viết lại gần như y các plugin trước.
- (2026-12-27, đĩa than và đàn kiến) Ứng viên cho thư viện plugin, vì viết lại giống nhau ở nhiều plugin: nhận và lọc tin nhắn, vòng vẽ biết ngủ khi không có gì chuyển động, canvas khớp `dpr` chỉ gán khi đổi cỡ, gửi vùng click khi khác lần trước, gửi `request` có `id`.
- (2026-12-27, bưu điện ống hơi) Lại viết lần nữa, nên vào thư viện (ADR 0011): hàng đợi hỏi đáp lưu trữ có `id`, đọc lại rồi cộng thêm vào sổ chung của plugin, đổi hình học sang canvas theo `dpr`, tay chân hai khúc có khớp.
- (2026-12-27, ADR 0014) Plugin đang phát tiếng hợp lệ thì tiếng tự phát của mọi plugin (`AudioContext`) cũng lọt ra. Kín hẳn thì phải phát bằng Rust và tắt WebView2 luôn. Làm nếu thấy phiền thật.
- (2026-12-27, review engine) Hai mẫu lỗi đáng thêm vào skill: lệnh có hạn chờ mà bên kia vẫn chạy sau khi hết hạn thì phải có bước hoàn tác; trạng thái host do overlay điều khiển thì đặt lại khi trang overlay nạp lại.
- (2026-12-27, mini golf) Đoạn viết lại lần nữa so với thú nuôi ảo, nên vào thư viện (ADR 0011): hàng đợi hỏi đáp `storageGet`/`storageSet` có `id`, vòng lặp có nhịp nhanh/chậm và dừng khi `pause`, báo `hitRegions` khi đổi, kéo thả ra ngoài iframe. Tạm biết: hai chỗ đặt cùng lập kỷ lục trong vài mili giây thì có thể mất một lần (đọc rồi ghi không liền một bước).
- (2026-12-27, rối nước) Ứng viên cho thư viện (ADR 0011): lịch diễn theo giờ (bỏ suất đã trễ, không diễn bù sau khi máy ngủ), tờ canvas nhiều lớp vẽ sẵn, vẽ khúc có khớp. Mini golf và rối nước cùng viết lại phần đổi hình học sang canvas nét theo `dpr`.
- (2026-12-27, ADR 0014) Plugin đang phát tiếng hợp lệ thì tiếng tự phát của mọi plugin (`AudioContext`) cũng lọt ra. Kín hẳn thì phải phát bằng Rust và tắt WebView2 luôn. Làm nếu thấy phiền thật.
- (2026-12-27, review engine) Hai mẫu lỗi đáng thêm vào skill: lệnh có hạn chờ mà bên kia vẫn chạy sau khi hết hạn thì phải có bước hoàn tác; trạng thái host do overlay điều khiển thì đặt lại khi trang overlay nạp lại.

Từ plugin nến tập trung và gà đẻ trứng (2026-12-27, chưa làm):

- API thiếu: plugin hẹn giờ không báo được cho người dùng khi hết giờ nếu taskbar đang bị che (toàn màn hình), vì plugin bị `pause`. Cân nhắc hành động chung "xin chú ý" (thông báo Windows, có quyền riêng).
- Ứng viên cho thư viện (viết lại lần thứ hai, thứ ba): hàng đợi đọc → tính → ghi trên `storage.plugin` (`save.js` của thú nuôi, nến, gà); đặt canvas theo `left`/`center`/`right`; gửi vùng bấm có giới hạn nhịp; host giả bằng jsdom trong test.
- (2026-12-27, ADR 0014) Plugin đang phát tiếng hợp lệ thì tiếng tự phát của mọi plugin (`AudioContext`) cũng lọt ra. Kín hẳn thì phải phát bằng Rust và tắt WebView2 luôn. Làm nếu thấy phiền thật.
- (2026-12-27, review engine) Hai mẫu lỗi đáng thêm vào skill: lệnh có hạn chờ mà bên kia vẫn chạy sau khi hết hạn thì phải có bước hoàn tác; trạng thái host do overlay điều khiển thì đặt lại khi trang overlay nạp lại.

Từ plugin phố neon và tàu đêm (2026-12-27, chưa làm):
- Đoạn code lặp giữa `neon-street`, `night-train`, `weather-fall`, nên vào thư viện (ADR 0011): khung nhận tin từ host, canvas phủ đúng taskbar theo `dpr`, vòng lặp vẽ có hai tốc độ, dãy số ngẫu nhiên cố định theo hạt giống.
- Dò nhịp trống từ `audio.bands` (`neon-street/pulse.js`) và đồng hồ chạy mượt từ tín hiệu `time` (`night-train/main.js`) là thứ plugin khác cũng cần.
- Phố neon: nhạc có bass dày thì đôi khi nhịp bắt sớm khoảng 0,1 giây.
- (2026-12-27, ADR 0014) Plugin đang phát tiếng hợp lệ thì tiếng tự phát của mọi plugin (`AudioContext`) cũng lọt ra. Kín hẳn thì phải phát bằng Rust và tắt WebView2 luôn. Làm nếu thấy phiền thật.
- (2026-12-27, review engine) Hai mẫu lỗi đáng thêm vào skill: lệnh có hạn chờ mà bên kia vẫn chạy sau khi hết hạn thì phải có bước hoàn tác; trạng thái host do overlay điều khiển thì đặt lại khi trang overlay nạp lại.

Từ plugin bể cá giấy và bonsai (2026-12-27, chưa làm):

- Đoạn code lặp thêm lần nữa, nên vào thư viện (ADR 0011): vòng nhịp có `pause`/`resume`, canvas theo `taskbarHeight` × `dpr`, báo vùng nhận click, bản lưu `đọc → tính bù → sửa → ghi` (bonsai và thú nuôi gần như giống hệt).
- Plugin không biết chỗ nào trên taskbar đang có icon, nên bể cá rộng phải tự hạn chế vùng bấm theo bề rộng màn hình. Cân nhắc cho plugin biết khoảng trống của taskbar.

Từ plugin khảo cổ (2026-12-27, chưa làm):

- Đoạn code lặp thêm lần nữa, nên vào thư viện (ADR 0011): kéo thả mảnh ghép có hít vào chỗ, bản lưu đọc lại và gộp trước khi ghi, bảng chữ nhỏ đứng cạnh vật đang trỏ.

Từ plugin cỗ máy dây chuyền (2026-12-27, chưa làm):
- Ứng viên cho thư viện: chỉ vẽ lại đoạn taskbar có gì đổi (`chain-machine/main.js`), hợp với plugin phủ cả chiều ngang mà mỗi lúc chỉ một chỗ động; cơ học bi và ray (`physics.js`).
- (2026-12-27, phóng tên lửa) Ứng viên cho thư viện (ADR 0011): sổ chung đọc lại rồi gộp, giữ phần chưa ghi được (giống bưu điện); "không ai đụng tới thì tự diễn"; chữ và nét có quầng sáng không cần `shadowBlur`.
- (2026-12-27, ADR 0014) Plugin đang phát tiếng hợp lệ thì tiếng tự phát của mọi plugin (`AudioContext`) cũng lọt ra. Kín hẳn thì phải phát bằng Rust và tắt WebView2 luôn. Làm nếu thấy phiền thật.
- (2026-12-27, review engine) Hai mẫu lỗi đáng thêm vào skill: lệnh có hạn chờ mà bên kia vẫn chạy sau khi hết hạn thì phải có bước hoàn tác; trạng thái host do overlay điều khiển thì đặt lại khi trang overlay nạp lại.
