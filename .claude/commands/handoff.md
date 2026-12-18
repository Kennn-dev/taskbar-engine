---
description: Kết thúc task — kiểm xanh, tick plan, ghi progress, commit
---
Dùng skill `task-workflow`, phần "Kết thúc".

1. Chạy `check-architecture`, `cargo test`, `clippy`, `vitest`. Nếu có lệnh đỏ thì **không handoff**: sửa, hoặc ghi ⛔ vào progress rồi dừng.
2. Nếu task thuộc mức rủi ro cao mà chưa có kết quả `/review` PASS hoặc PASS_WITH_NOTES trong session này thì chạy `/review` trước.
3. Tick các checkbox đã xong trong plan. Thêm mục nhật ký lên đầu `docs/progress.md` theo mẫu, cập nhật "Trạng thái hiện tại".
4. Commit đúng message trong plan, kèm plan và progress.
5. Báo cho Nhat 2–3 dòng: đã xong gì, cần Nhat làm gì (nếu có), task kế tiếp là gì. Nhắc Nhat `/clear` trước khi chạy `/next`.
