# 0003 — Kiến trúc phân lớp theo domain (DDD-lite)
- **Ngày:** 2026-12-18 · **Trạng thái:** Chấp nhận
- **Quyết định:** 4 lớp domain / application / infrastructure / presentation, phụ thuộc chỉ đi vào trong; kiểu dữ liệu Rust ↔ TS sinh bằng tauri-specta. Chi tiết ở `docs/architecture.md`.
- **Hệ quả:** có thêm trait và boilerplate; bù lại quy tắc test được không cần Windows, và luật được máy kiểm (hook, pre-commit, CI).
