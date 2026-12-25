---
name: plugin-contract
description: Use when touching anything plugins can observe — src/shared/protocol.ts, MessageRouter, InstanceRuntime messages, manifest fields or validation, setting types, CSP (plugin_protocol.rs), iframe sandbox attributes, hit regions, storage quota — or when the host behavior seems to disagree with plugin-api-spec.md.
---

# Hợp đồng plugin

`docs/superpowers/specs/2026-12-18-plugin-api-spec.md` là **hợp đồng chung** giữa repo này và session viết plugin (Tuyết / mưa, SDK, host giả). Hai bên làm việc độc lập, chỉ nối với nhau qua file này. Host lệch spec thì plugin của người khác vỡ.

## Quy tắc

1. **Spec thắng.** Host khác spec thì sửa host. Nếu spec sai hoặc thiếu thì dùng `/spec-change`, không "tạm làm khác".
2. **Chỉ thêm, không phá, trong cùng `apiVersion` 1.**
   - Được: thêm `kind` tin nhắn mới, thêm trường mới vào payload, thêm loại tùy chỉnh mới (có `default`).
   - Không được: đổi tên, xóa, hay đổi ý nghĩa của thứ đã có.
3. **Bất biến bảo mật**, không có ngoại lệ:
   - iframe chỉ có `sandbox="allow-scripts"`;
   - CSP `connect-src` chỉ có origin riêng của plugin (đọc file trong gói, spec mục 7, đổi 2026-12-20) và domain khai báo trong `permissions.network`; không bao giờ có origin plugin khác hay `*`;
   - trang overlay có `frame-src` đúng 32 origin plugin, và mọi file trong gói trả về kèm `Connection-Allowlist` không mở `webrtc` (ADR 0010); CSP của plugin không chặn được tự chuyển trang và WebRTC;
   - không có script từ nguồn ngoài;
   - `MessageRouter` chỉ nhận tin từ đúng `contentWindow` và đúng định dạng `{ td: 1, kind }`;
   - plugin không nhận phím, không có Tauri IPC, không đọc ổ đĩa;
   - đường dẫn trong gói không được thoát ra ngoài thư mục plugin.
4. **Mọi thay đổi chạm hợp đồng** phải:
   - (a) qua `/spec-change`;
   - (b) cập nhật plugin debug (`plugins-dev/debug/`) để dùng được tính năng mới;
   - (c) chạy `/review`, vì đây là task rủi ro cao.

5. **Nghĩ tới nhiều loại plugin** (ADR 0011, đọc trước khi đề xuất API): khả năng chung chứ không riêng cho một plugin, có plugin thật cần rồi mới thêm, hành động mới theo một khuôn chung. Thư viện tương lai sẽ dựa trên hợp đồng này, nên bản cũ phải chạy được mãi.

## Checklist khi sửa phía host

- [ ] Tên `kind` và tên trường khớp **từng chữ** với spec (camelCase).
- [ ] Payload có trường mới → plugin cũ bỏ qua được (không bắt buộc phải có).
- [ ] Tin nhắn sai định dạng thì bị bỏ qua, không ném lỗi làm sập router.
- [ ] Có test với dữ liệu xấu: thiếu trường, sai kiểu, `source` lạ, path traversal, zip bomb.
- [ ] Mở plugin debug trên overlay thật thì thấy đúng giá trị.

## Lỗi thường gặp

| Sai | Đúng |
|---|---|
| Thêm `allow-same-origin` để plugin dùng `localStorage` | Plugin dùng `decor.storage` (spec mục 8) |
| Timeout tính bằng `now - lastSeen` mà coi mọi tick đều đặn | Máy sleep, cửa sổ ẩn (Chromium bóp timer ~1 lần/phút) làm hai tick cách xa: khoảng trống lớn thì tính giờ lại, không báo treo; có test "clock gap" (`Watchdog.clock_gap_does_not_fail`) |
| Đổi `init.instanceId` thành `init.id` | Giữ nguyên; spec là hợp đồng |
| Mở `connect-src *` cho tiện debug | Khai báo domain trong manifest của plugin debug |
| Sửa spec trực tiếp | Hook chặn → dùng `/spec-change` |
| Lưu JSON từ plugin hay gói mà không giới hạn độ sâu và kích thước: `serde_json` ghi được nhưng chỉ đọc lại 128 tầng, cả file bị coi là hỏng; khóa `$serde_json::private::RawValue` cũng vậy (review M2 storage, review Task 17 hai vòng) | Adapter lưu JSON phải tự đọc lại bytes trước khi thay file cũ; thêm trần độ sâu và kích thước ở chỗ nhận, kèm test ghi rồi mở lại từ đầu |
| Gửi `destroy` rồi gỡ iframe ngay cùng tick; plugin không kịp nhận (review Task 7) | Gửi `destroy`, ẩn và cắt kênh, gỡ iframe sau một khoảng ân hạn |
| Bỏ qua `load` lần hai của iframe (plugin tự điều hướng), vẫn coi `contentWindow` là của instance (review Task 4 và Task 7) | `load` lần hai → `fail("navigated")` |
| Plugin mẫu chỉ test phần logic, không test file nói chuyện với host (review Task 21; cùng loại với "chỗ nối dây" ở M2) | Test nạp file đó với jsdom và đồng hồ giả: `pause` còn 0 timer, `ping`, vùng click, `resize`, `settingsChanged` (mẫu: `plugins/tests/white-cat-host.test.js`) |
| Nguồn của plugin đổi (cập nhật zip, nạp thư mục dev, gỡ bản che) mà cùng version thì URL không đổi, overlay giữ code cũ (Task 17, 19, review M3) | Mọi đường đổi nguồn đi qua `DevReloader::restart` hoặc phát `PluginReloaded`; test với **cùng version** |
| Gán `canvas.width` khi `resize` rồi chờ nhịp sau mới vẽ: hình nháy (review Task 21) | Chỉ gán khi kích thước đổi, và vẽ lại ngay trong cùng handler |
| Plugin có tiến trình theo giờ thật chỉ test hàm tính với đồng hồ lùi, không qua lưu rồi đọc lại (review thú nuôi ảo) | Test đồng hồ lùi, nhảy tới, rồi được chỉnh lại qua đủ vòng lưu → đọc (mẫu: `plugins/tests/virtual-pet-save.test.js`). `get` rồi `set` trên `storage.plugin` không liền một bước giữa các instance |
| Test cách ưu tiên plugin theo từng cặp nguồn, bỏ sót ca đủ ba nguồn và ca mở lại app (review Task 22) | Đổi nguồn hay cách ưu tiên thì test đủ builtin + zip + thư mục dev cùng id, kèm dựng lại service từ đĩa |
| Dựng lại iframe khi renderer cũ đang treo: iframe mới cùng origin vào lại đúng renderer đó và không chạy (review Task 19, ADR 0007) | Mọi đường tải lại phải giết renderer cũ trước (`SceneService::stop_renderer`), khi frame cũ còn |
