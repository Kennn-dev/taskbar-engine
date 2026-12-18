# 0005 — Tổ chức AI agent: lai theo rủi ro, chạy Claude Code trên Windows
- **Ngày:** 2026-12-18 · **Trạng thái:** Chấp nhận
- **Quyết định:** task rủi ro thấp làm tuần tự; task rủi ro cao (0, 3, 4, 6, 7, 10, 11, 14) có reviewer độc lập; review cả nhánh ở cuối mỗi mốc; Nhat QA thủ công. Claude Code chạy trên máy Windows của Nhat, CI chạy trên `windows-latest`.
- **Hệ quả:** chi phí chỉ nhỉnh hơn cách tuần tự; lỗi khó sửa được bắt sớm.
