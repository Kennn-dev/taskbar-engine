# Plugin viết trong repo

- `builtin/`: đi kèm app.
- `external/`: plugin bên thứ ba, **không** vào bộ cài, không ghi vào spec; người dùng cài bằng file zip. Hiện có `virtual-pet`, `paper-aquarium`, `ink-bonsai`.
- `external/`: plugin bên thứ ba, **không** vào bộ cài, không ghi vào spec; người dùng cài bằng file zip. Hiện có `virtual-pet`, `bauhaus-strings`, `weather-island`.

Mỗi thư mục trong `builtin/` là một plugin đi kèm app: HTML/JS/CSS thường, cùng một hợp đồng với plugin của người ngoài (`docs/superpowers/specs/2026-12-18-plugin-api-spec.md`). Không có đặc quyền, cũng chạy trong iframe sandbox.

**Ranh giới:** plugin không import code của app; app không biết tên hay id của plugin nào, chỉ quét cả thư mục `builtin/`. `check-architecture` kiểm cả hai chiều. Sửa plugin thì chỉ sửa trong `plugins/`; plugin hỏng thì app bỏ qua nó và vẫn chạy.

**Hình dựng bằng code:** nguồn nằm ở `art/<tên>/`, không đi kèm bộ cài (hiện có `virtual-pet`).

**Plugin trong `external/`:** `id` dạng `tácgiả.tên`, không dùng tiền tố `builtin.`. Khi viết thì nạp thẳng thư mục ở tab Dev. Đóng gói sau khi commit:

```
git archive --format=zip -o thu-nuoi-ao-1.1.1.zip HEAD:plugins/external/virtual-pet
```

**Thử không cần Windows:** `npm run mock -- plugins/external/<tên>` (xem `tools/mock-host/README.md`).

**Cách viết** (ADR 0011): tách file nói chuyện với host khỏi logic và hình (mẫu: `white-cat`), để sau này thay bằng thư viện. Có tiến trình thì lưu ngay sau mỗi thay đổi. API thiếu gì, đoạn nào lặp lại giữa các plugin thì ghi vào `docs/backlog.md`.

- **Sửa plugin:** sửa file trong `builtin/<tên>/`, tăng `version` trong `manifest.json`, thêm test ở `tests/`, chạy `npx vitest run plugins/`. Khi chạy `npm run tauri dev`, app đọc thẳng thư mục này: mở lại app là thấy bản mới.
- **Thêm plugin:** tạo thư mục mới có `manifest.json`, `id` dạng `builtin.<tên>`. Không phải sửa code app.
- **Có mặt trên taskbar từ lần mở đầu:** thêm `id` vào `firstRun` trong `builtin/builtin.json`. Hiện để rỗng: Nhat muốn người dùng tự bật plugin, đừng thêm khi chưa hỏi. Chỉ áp dụng cho người dùng mới; người đang dùng thấy plugin trong danh sách và tự thêm vào cảnh.
- **Phát hành:** bộ cài chép `builtin/` vào thư mục app. Muốn đưa bản mới của riêng một plugin mà chưa ra bản app mới thì nén nội dung thư mục thành zip và cài qua tab Plugin: bản cao hơn được dùng.
