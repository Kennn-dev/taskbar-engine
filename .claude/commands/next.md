---
description: Bắt đầu task kế tiếp trong plan (đọc progress, kiểm điều kiện trước, làm theo TDD)
---
Dùng skill `task-workflow`, phần "Bắt đầu".

1. Đọc `docs/progress.md`. Nếu có câu hỏi trong mục "Cần Nhat" chặn task kế tiếp thì dừng và nhắc lại cho Nhat.
2. Tìm task đầu tiên còn checkbox chưa tick trong `docs/superpowers/plans/2026-12-18-taskbar-decor-host.md`. Chỉ đọc task đó và phần Global Constraints.
3. Báo một dòng: số task, tên task, mức rủi ro (theo bảng trong `task-workflow`), các skill sẽ dùng.
4. Đảm bảo đang ở nhánh của mốc hiện tại (`m0-spike`, `m1-…`); nếu chưa có thì tạo.
5. Làm từng step theo TDD. Gặp tình huống "dừng lại" thì làm đúng theo bảng trong skill.

$ARGUMENTS
