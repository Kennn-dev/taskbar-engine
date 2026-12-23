# 0008 — Phát triển theo hướng có thể mở mã nguồn
- **Ngày:** 2026-12-23 · **Trạng thái:** Chấp nhận (hướng đi). Giấy phép: tạm ghi, chốt lại trước khi công khai.
- **Bối cảnh:** Nhat muốn app có thể trở thành dự án open source. Repo hiện private, chưa có giấy phép. Bản đã công khai thì không thu lại được, nên mọi thứ cần sẵn sàng từ trước.
- **Quyết định:** từ nay chọn kiến trúc và công nghệ sao cho công khai được bất cứ lúc nào. Chưa công khai repo.
  1. **Thư viện:** chỉ thêm crate hay package có giấy phép mở dễ dùng (MIT, Apache-2.0, BSD, ISC, Zlib, MPL-2.0…). Tránh thư viện GPL/AGPL khi giấy phép của app chưa chốt. Không thêm thành phần đóng mã. Khi hỏi Nhat về thư viện mới thì ghi kèm giấy phép.
  2. **Build:** ai clone repo cũng build và test được bằng các lệnh trong `CLAUDE.md`, không cần file, khóa hay máy chủ riêng của Nhat. Khóa ký chỉ nằm trong secret của CI, bản build không ký vẫn chạy được.
  3. **Lõi không phụ thuộc dịch vụ riêng:** app chạy đủ khi không có mạng. Dịch vụ ngoài (cập nhật, danh mục plugin) nằm sau một port trong `application/ports.rs` và thay được.
  4. **Điểm mở rộng có tài liệu:** plugin qua `plugin-api-spec.md`, tín hiệu qua `docs/adding-a-signal.md`. Người ngoài thêm được mà không phải sửa lõi.
  5. **Tài nguyên:** hình, âm thanh, font đưa vào repo phải ghi nguồn và giấy phép.
  6. **Nội dung repo:** không có khóa, email cá nhân hay đường dẫn máy cá nhân.
- **Giấy phép (tạm ghi):** GPL-3.0 cho app; MIT cho SDK và plugin mẫu.
- **Đã kiểm 2026-12-23:** đọc trường `license` của mọi crate (đích Windows) và package npm trong lockfile; không thấy giấy phép nào không tương thích GPL-3.0. Tất cả tải từ crates.io và npm. Chưa đọc từng file giấy phép.
- **Trước khi công khai:**
  - [ ] Xong M3, có bộ cài chạy trên máy sạch.
  - [x] Kiểm và bịt đường rò mạng của plugin (ADR 0010, 2026-12-23).
  - [ ] Tạo repo công khai mới với lịch sử sạch, vì lịch sử hiện tại chứa email cá nhân.
  - [ ] Nhat chốt giấy phép; thêm `LICENSE`, trường `license` trong `Cargo.toml` và `package.json`, danh sách giấy phép của thư viện đi kèm bộ cài.
  - [ ] README và hướng dẫn đóng góp tiếng Anh, cách báo lỗi bảo mật, bản tiếng Anh của spec plugin.
  - [ ] Ghi nguồn của icon trong `src-tauri/icons/`.
- **Hệ quả:** loại bớt một số thư viện; docs nội bộ vẫn viết tiếng Việt. Kiến trúc phân lớp (0003), registry tín hiệu (0004) và sandbox plugin (0002) đã hợp với hướng này, không phải đổi.
