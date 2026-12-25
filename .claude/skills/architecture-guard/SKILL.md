---
name: architecture-guard
description: Use when creating, moving, or editing any file under src-tauri/src, src/ or plugins/, when unsure which layer or folder new code belongs in, when adding an import between modules, or when the architecture check / PostToolUse hook reports a violation (domain-pure, application-no-infra, presentation-thin, overlay-domain-pure, settings-via-client, sandbox-invariant, engine-knows-no-plugin, plugin-standalone).
---

# Architecture guard

Code của repo chia 4 lớp. **Phụ thuộc chỉ đi vào trong.** Các import bị cấm đã được script và hook kiểm tự động. Skill này giúp bạn quyết định **code thuộc lớp nào**, là phần máy không kiểm được.

## Code này đặt ở đâu?

Hỏi theo thứ tự, gặp câu "có" đầu tiên thì dừng:

| Câu hỏi | Nếu có → đặt ở |
|---|---|
| Có gọi Win32, đọc/ghi file, zip, cpal, WMI, mạng, hay Tauri API không? | `src-tauri/src/infrastructure/` (adapter), cài đặt một trait trong `application/ports.rs` |
| Có phải `#[tauri::command]`, tray, hay chỉ đổi DTO ↔ lời gọi use case? | `src-tauri/src/presentation/` |
| Có điều phối nhiều đối tượng domain, khóa state, lưu qua port, publish event không? | `src-tauri/src/application/` (use case / service) |
| Có phải quy tắc nghiệp vụ, kiểm tra hợp lệ, hay tính toán thuần không? | `src-tauri/src/domain/<context>/` |

Context trong domain: `catalog` (plugin, manifest), `scene` (cảnh, instance, settings), `signal`, `display` (hình học, ẩn/hiện, click), `shared`.

Phía TS:

| Code | Đặt ở |
|---|---|
| Vòng đời iframe, giao thức, watchdog, hit regions (logic) | `src/overlay/domain/` (class, không import Tauri) |
| Gọi `invoke`, `listen`, hay `postMessage` thật | `src/overlay/adapters/` |
| Màn hình cài đặt | `src/settings/features/<feature>/`, gọi Rust qua `src/settings/api/client.ts` |
| Hình, hành vi, tùy chỉnh của một plugin có sẵn | `plugins/builtin/<tên>/` (ADR 0009); plugin bên thứ ba: `plugins/external/<tên>/`, không vào bộ cài. Engine không nhắc tên plugin, plugin không import code engine |
| Kiểu dữ liệu dùng chung | Sinh ra trong `src/shared/bindings.ts`. Không viết tay |

## Dấu hiệu đặt sai chỗ

- Một hàm domain nhận `&Path`, `AppHandle` hay `HWND` → logic đang lẫn IO. Tách phần IO ra adapter, domain chỉ nhận dữ liệu thuần (ví dụ `ManifestValidator` nhận closure `files`, không nhận đường dẫn).
- Command có `if`/`match` nghiệp vụ → chuyển logic đó xuống use case.
- Service gọi trực tiếp `Win32SystemProbe::new()` → phải nhận qua trait được truyền vào từ `lib.rs` (composition root).
- Domain biết URL `tdplugin://…` → domain dùng `AssetRef`, adapter `plugin_protocol` mới đổi ra URL.
- Cần chia sẻ code giữa overlay và settings → đặt vào `src/shared/`, không import chéo.

## Khi hook báo vi phạm

1. Đọc `[rule]` trong thông báo, rồi tra bảng ở trên.
2. Sửa bằng cách **chuyển code về đúng lớp**, hoặc thêm trait vào `application/ports.rs`.
3. **Không lách luật**: không đổi tên import, không dùng `use` theo đường vòng, không thêm code vào thư mục `gen/` hay `spikes/`.
4. Nếu thấy luật sai thật thì dừng và hỏi Nhat. Không tự sửa script.

## Kiểm cả repo

```
node .claude/skills/architecture-guard/scripts/check-architecture.mjs
```

Script này cũng chạy trong pre-commit và CI.

## Lỗi thường gặp

| Lỗi | Cách tránh |
|---|---|
| Gõ lại bằng tay ở TS một danh sách mà Rust cũng giữ (đuôi ảnh, câu lỗi, tên event), rồi hai bên lệch nhau (review M1, 2026-12-21; trước đó chữ ký lệch plan 3 lần) | Hằng dùng chung thì sinh qua specta, hoặc lấy bằng một lệnh (`image_extensions`); nếu chưa làm được thì có test so khớp. `Record<AppErrorCode, …>` ở TS để `tsc` bắt mã thiếu |
| Lệnh ghi trạng thái mà UI gọi dồn dập (mỗi phím gõ) đổi sang `#[tauri::command(async)]`, lần gọi sau chạy trước lần gọi trước và bị ghi đè (review M1 vòng 2; lần thứ hai mất giá trị giữa UI và Rust) | `#[tauri::command(async)]` không giữ thứ tự: client gửi nối tiếp (`serial` trong `api/client.ts`) hoặc debounce |
| Điều khiển kéo liên tục gửi cả cụm giá trị dựng từ bản Rust trả về lần trước: kéo nhanh thì mất giá trị vừa kéo hoặc con trượt giật lùi (review Task 18, cùng loại với hai lần ở M1) | `serial` chỉ giữ thứ tự, không cứu payload cũ. Dùng `form/useLatest.ts` (dựng từ bản nháp mới nhất, gộp lệnh); test bằng API giả trả lời chậm |
| Trait port khai báo ngoài `application/ports.rs` (review Task 10: `GlobalSettingsSource` trong `overlay_coordinator.rs`) | Mọi `pub trait` của `application/` nằm trong `ports.rs`; script kiểm bằng luật `ports-in-ports-rs` |
| `lock().expect(...)`/`lock().unwrap()` trong code chạy thật: một panic làm poison mutex, sau đó mọi lời gọi đều panic (review Task 3 và Task 4, 2026-12-20/21) | Dùng `lock().unwrap_or_else(PoisonError::into_inner)` khi dữ liệu sau khóa không thể ở trạng thái dở dang. `expect` chỉ dùng trong test |
| Trạng thái do overlay báo lên (đăng ký tín hiệu, vùng nhận click) còn nguyên ở host sau khi trang overlay nạp lại (review Task 14 và review M2, 2026-12-22) | Mỗi trạng thái như vậy phải được xóa trong `AppState::overlay_page_started()` (gọi ở `PageLoadEvent::Started`), kèm test. Renderer chết thì không có event này: xem backlog |
| Luật regex mới vừa lách được vừa báo nhầm (review Task 22) | Luật mới phải có test với ca bắt được, ca lách và ca hợp lệ (mẫu: `plugins/tests/boundary.test.js`) |
| Cửa sổ trong `tauri.conf.json` được Tauri tạo trước `setup`, trang gọi lệnh khi chưa có state (máy Nhat, 2026-12-23: overlay trống 6/10 lần mở) | Cửa sổ nào cũng `create: false`; `presentation::windows::create` chạy sau mọi `app.manage` |
| Adapter giữ khóa khi gọi API hệ điều hành: bộ theo dõi thư mục, menu khay (review Task 19) | Để một thread sở hữu trạng thái và nhận việc qua hàng đợi, hoặc chụp dữ liệu, nhả khóa rồi mới gọi |
