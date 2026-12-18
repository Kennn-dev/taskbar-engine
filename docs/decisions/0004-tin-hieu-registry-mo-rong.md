# 0004 — Tín hiệu quản lý bằng registry, mở rộng được
- **Ngày:** 2026-12-18 · **Trạng thái:** Chấp nhận
- **Quyết định:** mỗi tín hiệu là một `SignalProvider` đăng ký vào registry; không hardcode danh sách ở đâu khác; trong cùng `apiVersion` chỉ được thêm, không phá; có `optionalSignals`.
- **Hệ quả:** thêm tín hiệu chỉ cần viết một provider; registry phải có test chứng minh điều đó.
