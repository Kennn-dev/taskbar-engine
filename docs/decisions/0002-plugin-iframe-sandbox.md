# 0002 — Plugin là gói web chạy trong iframe sandbox
- **Ngày:** 2026-12-18 · **Trạng thái:** Chấp nhận (chờ kết quả spike ở Task 0)
- **Bối cảnh:** muốn tùy biến tối đa; người viết plugin biết code; đã cân nhắc sân khấu vẽ chung và plugin native.
- **Quyết định:** HTML/JS chạy trong `iframe sandbox="allow-scripts"`, CSP theo quyền, giao tiếp bằng `postMessage` (giống web wallpaper của Wallpaper Engine).
- **Hệ quả:** mỗi plugin tốn thêm RAM; một plugin treo có thể treo cả overlay → Task 0 kiểm chứng.
