# Senior review — spec + plan Taskbar Decor host

_Ngày: 2026-12-18 · Người review: Claude (vai senior developer) · Phạm vi: `specs/*`, `plans/2026-12-18-taskbar-decor-host.md`_

## Tóm tắt

Hướng sản phẩm và bộ khung plugin **tốt**: cách ly bằng iframe sandbox, CSP theo quyền, registry tín hiệu, watchdog, milestone QA rõ ràng. Phần còn yếu nằm ở **cấu trúc code**: plan xếp module phẳng theo kỹ thuật (`scenes.rs` vừa giữ quy tắc vừa đọc ghi file), không có ranh giới domain, nên càng về sau càng khó test và khó mở rộng. Ngoài ra có **một rủi ro kỹ thuật có thể làm đổi kiến trúc** nhưng đang bị đẩy tới tận Task 10.

**Kết luận: duyệt có điều kiện.** Áp dụng kiến trúc trong `docs/architecture.md` và sửa các mục **Cao** trước khi bắt đầu code.

## Phát hiện

| # | Mức | Vấn đề | Đề xuất |
|---|---|---|---|
| 1 | **Cao** | **Rủi ro WebView2 bị kiểm quá muộn.** Nếu các iframe chạy chung tiến trình renderer với overlay, một plugin bị treo sẽ treo cả overlay. Khi đó phải đổi sang kiến trúc "mỗi plugin một webview", tức là đổi cả overlay lẫn giao thức. Plan đang để chuyện này tới Task 10 mới phát hiện. | Thêm **Task 0 — spike** (làm thử, bỏ đi sau): một trang overlay với 2 iframe sandbox, trong đó một iframe chạy `while(true){}`. Đo xem iframe còn lại và trang host có còn chạy không. Kết quả quyết định giữ thiết kế hiện tại hay đổi trước khi viết code thật. |
| 2 | **Cao** | **Không có lớp domain.** Quy tắc nghiệp vụ (kẹp giá trị, không xóa cảnh cuối, chỉ cập nhật lên version cao hơn) trộn chung với đọc/ghi file và zip trong cùng một module. Test buộc phải dùng tempdir và chậm; thêm tính năng sau dễ vỡ. | Áp kiến trúc phân lớp domain / application / infrastructure / presentation, kèm test kiểm quy tắc phụ thuộc (`architecture_rules`). |
| 3 | **Cao** | **Kiểu Rust ↔ TS viết tay ở hai nơi** (`types.ts` và struct Rust). Lệch một tên trường là lỗi lúc chạy, compile không bắt được. | Dùng `tauri-specta` để sinh `bindings.ts` (kiểu dữ liệu + hàm gọi command có kiểu) từ Rust. |
| 4 | **Cao** | **Trạng thái dùng chung chưa có chiến lược đồng thời.** `SceneStore` bị sửa từ command (UI), từ watcher (`reconcile`), từ overlay (`instance_failed`) chạy trên nhiều thread. Plan không nói khóa ở đâu, dễ race hoặc deadlock. | Mỗi aggregate store nằm sau một `Mutex` trong service. Use case khóa → sửa → lưu → **nhả khóa rồi mới** publish event. Không bao giờ giữ khóa khi gọi Win32 hay emit event. |
| 5 | Trung bình | **`commands.rs` một file** sẽ thành "god file" với hơn 30 command. | Tách `presentation/commands/{catalog,scenes,global,overlay,dev}.rs`. Command chỉ gọi use case, không chứa logic. |
| 6 | Trung bình | **Domain biết URL**: `set_instance_image` lưu URL `tdplugin` thẳng vào settings. Sau này đổi scheme hay đổi thư mục sẽ phải migrate dữ liệu. | Domain lưu `AssetRef::UserFile(name)`. Adapter đổi `AssetRef` thành URL lúc dựng `ResolvedScene`. |
| 7 | Trung bình | **Lỗi gửi lên UI là chuỗi tự do**, không dịch được và UI không biết lỗi loại gì để xử lý. | `AppError { code, message }` có `code` ổn định (`PLUGIN_NEEDS_NEWER_APP`, `ZIP_UNSAFE_PATH`…). UI dịch theo `code`. |
| 8 | Trung bình | **`app-data.json` không có `schema_version`.** Lần đầu đổi cấu trúc dữ liệu là người dùng mất cảnh. | Thêm `schema_version` + `migrations.rs`, kèm test migrate từ v1. |
| 9 | Trung bình | **Không có log ra file.** Bạn bè dùng app báo lỗi qua chat (giống BDM), nhưng hiện chỉ có log trong RAM ở tab Dev. | Dùng `tracing` + ghi log file xoay vòng (giữ 3 file × 1 MB). Tab Dev có nút "Mở thư mục log" và "Copy log". |
| 10 | Trung bình | **Vòng đời instance trong overlay ngầm định**, rải bằng cờ boolean. Lỗi kiểu "ping instance đang pause" đã phải viết test riêng để vá. | Class `InstanceRuntime` với máy trạng thái rõ ràng `loading → ready ⇄ paused → failed/destroyed`. Chuyển trạng thái không hợp lệ thì ném lỗi trong test. |
| 11 | Trung bình | **Zip bomb.** Plan chỉ kiểm tổng dung lượng sau giải nén, mà phải giải nén xong mới biết. | Kiểm tổng `size()` khai báo trong zip **trước** khi giải nén, đồng thời đếm byte thực tế lúc ghi và dừng ngay khi vượt. Giới hạn số file (ví dụ 5 000). |
| 12 | Thấp | **`OverlayCoordinator` chưa test được không cần Windows.** Watcher Win32 gọi thẳng logic. | Logic nhận `SystemSnapshot` từ port `SystemProbe`. Test dùng probe giả đi qua kịch bản: phóng to cửa sổ → cắt phần tràn, explorer khởi động lại → đặt lại vị trí. |
| 13 | Thấp | **Thứ tự task**: phần UI cài đặt (15–17) dồn hết ở cuối, nên tới M2 bạn vẫn phải QA bằng cách sửa JSON tay. | Chấp nhận được với side project. Muốn dễ QA hơn thì đưa một bản tối giản của Task 16 (thêm/bớt instance) lên ngay sau M1. |
| 14 | Thấp | **Tên tạm `Taskbar Decor`** xuất hiện trong identifier. Đổi tên sau khi đã phát hành sẽ mất dữ liệu của người dùng, vì `app_data_dir` đổi theo identifier. | Chốt tên **trước Task 18**, hoặc đặt identifier trung tính ngay từ đầu. |

## Những điểm làm tốt (giữ nguyên)

- Iframe `sandbox="allow-scripts"` không có `allow-same-origin`, CSP theo từng plugin, kiểm nguồn tin nhắn bằng `contentWindow`.
- Registry tín hiệu kèm `optionalSignals`, quy tắc chỉ thêm không xóa trong cùng `apiVersion`.
- Ghi file nguyên tử, bản `.bak` khi file hỏng, `reconcile` khi gỡ plugin.
- Có plugin debug và các plugin "xấu" để kiểm tra những đường lỗi.
- Milestone QA thủ công đặt đúng chỗ, sau những phần chạm Win32.

## Việc cần làm với plan — **đã áp dụng vào plan v2 (2026-12-18)**

1. Thêm **Task 0 (spike WebView2)**.
2. Viết lại mục File Structure và đường dẫn của mọi task theo `docs/architecture.md`.
3. Gắn phát hiện 3–11 vào các task sở hữu tương ứng: specta → Task 1; `AppError` + `schema_version` → Task 5; zip bomb → Task 3; `InstanceRuntime` → Task 7/10; log file → Task 17.
4. Thêm test `architecture_rules` vào Task 1.
