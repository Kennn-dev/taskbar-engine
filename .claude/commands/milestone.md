---
description: Đóng một mốc (M0–M3) — review cả nhánh, sinh checklist QA cho Nhat, mở PR
---
Mốc: $ARGUMENTS (ví dụ `M1`).

1. Kiểm mọi task thuộc mốc đã ✅ trong plan và progress. Nếu còn task chưa xong thì liệt kê ra và dừng.
2. Gọi subagent `reviewer` cho toàn nhánh: `git diff main..HEAD`. Xử lý phát hiện như `/review`.
3. **Khám sức khỏe**:
   - `check-architecture` toàn repo;
   - tìm code chết (`cargo clippy -W dead_code`, export TS không ai dùng);
   - liệt kê dependency có bản mới, **không tự nâng**, chỉ ghi vào backlog.
4. Gom mọi mục kiểm thủ công của các task trong mốc vào `docs/qa/<mốc>.md` (theo `docs/qa/TEMPLATE.md`), sắp theo thứ tự Nhat bấm thử. Mỗi mục có cột "Kết quả" để trống.
5. Commit, push nhánh, mở PR bằng `gh pr create`. Tiêu đề `Mốc <mốc>: …`; nội dung gồm tóm tắt, link checklist QA, và các phát hiện còn mở.
6. Báo Nhat: link PR và file checklist. **Không merge**: Nhat QA xong mới merge. Góp ý của Nhat ghi vào `docs/backlog.md`, không chặn việc duyệt mốc.
