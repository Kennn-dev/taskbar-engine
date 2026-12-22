---
name: task-workflow
description: Use when starting a session, picking the next plan task, finishing or handing off a task, deciding whether a task needs an independent review, deviating from the plan, or when blocked (failing tests after two fixes, needs a new dependency, needs a manual Windows check, needs a spec change).
---

# Quy trình làm task

Mỗi session bắt đầu **không có trí nhớ**. Trạng thái nằm trong file, không nằm trong đầu bạn.

## Bắt đầu (`/next`)

1. Đọc `docs/progress.md`. Nếu mục "Cần Nhat" còn câu hỏi **chặn** task kế tiếp thì dừng và nhắc Nhat.
2. Mở plan và đọc **đúng một task**: task đầu tiên còn checkbox chưa tick.
3. Kiểm điều kiện trước: các task mà phần `Consumes` của task này cần đã xong chưa.
4. Đọc skill liên quan theo bảng dưới.
5. Làm theo đúng các step của task: **test đỏ → implement → test xanh** → `check-architecture` → `clippy`.

## Rủi ro và review

| Task (plan v2) | Rủi ro | Model gợi ý | Sau khi xong |
|---|---|---|---|
| 0, 3, 4, 6, 7, 10, 11, 14 | **Cao** (Win32, bảo mật, giao thức, đồng thời) | Opus | **Bắt buộc `/review`** trước `/handoff` |
| Còn lại | Thấp (domain, UI, provider có test thuần) | Sonnet | `/handoff` luôn |

Task chạm `plugin-contract` hoặc thêm crate mới thì tính là **Cao**, dù số task không nằm trong bảng (review M2: Task 12, 13, 15, 16 xếp thấp, bỏ qua `/review`, và lỗi của chúng chỉ lộ ra ở review cả nhánh). Cũng **Cao**: task thêm capability/permission của Tauri, hoặc thêm command nhận đường dẫn file từ webview (review M1: Task 9 tự xếp thấp, lần thứ ba sau Task 5 và 8).

Kiểm thủ công phần nhập liệu phải gõ phím thật, kể cả bộ gõ tiếng Việt. Gán giá trị qua CDP chỉ ghi là "đo tự động", không ghi "Đạt" (review M1: cách này che mất lỗi mất chữ khi gõ).

## Skill theo task

- Mọi task code: `architecture-guard`.
- Domain: `domain-modeling`.
- Xuyên các lớp: `vertical-slice`.
- Tín hiệu: `signal-provider`.
- Protocol, CSP, manifest: `plugin-contract`.
- Win32: `win32-adapter`.

## Kết thúc (`/handoff`)

1. Toàn bộ test, `clippy` và `check-architecture` xanh. Nếu chưa thì **chưa xong**.
2. Tick checkbox các step đã làm trong plan.
3. Thêm một mục vào **đầu** phần Nhật ký của `docs/progress.md`, và cập nhật "Trạng thái hiện tại":
   ```
   ### 2026-12-20 · Task 5 — Domain Scene, SceneService · ✅ xong | ⏸ dừng | ⛔ chặn
   - Đã làm: (2–4 gạch, chỉ nêu kết quả)
   - Quyết định: (link ADR nếu có)
   - Review: (tóm tắt /review, hoặc "không cần — rủi ro thấp")
   - Cần Nhat: (câu hỏi, hoặc checklist QA ở docs/qa/…; "không" nếu không có)
   - Session sau bắt đầu từ: (một câu)
   ```
4. Commit theo plan (`feat: …`), kèm `docs/progress.md` và plan.

## Dừng lại (⛔) khi

| Tình huống | Làm |
|---|---|
| Sửa 2 lần mà test vẫn đỏ | Ghi giả thuyết và những gì đã thử vào progress, rồi dừng |
| Cần crate hoặc package mới | Ghi tên, lý do, phương án thay thế vào "Cần Nhat", rồi dừng |
| Cần đổi spec | `/spec-change` |
| Plan sai hoặc thiếu | Viết ADR mới (`docs/decisions/NNNN-*.md`), sửa plan, ghi progress, rồi mới làm tiếp |
| Cần kiểm thủ công trên Windows | Ghi checklist `docs/qa/`, đánh dấu ⏸ |
| Có ý tưởng hay góp ý ngoài plan | Ghi `docs/backlog.md`. **Không làm** |

## Skill tự tốt lên

Khi `/review` hoặc hook bắt được **cùng một loại lỗi lần thứ hai**, thêm một dòng vào bảng "Lỗi thường gặp" của skill tương ứng, rồi ghi vào progress. Skill được sửa từ lỗi thật, không đoán trước.

## Lỗi thường gặp

| Lỗi | Cách tránh |
|---|---|
| Sửa ADR và plan nhưng quên đồng bộ doc phụ (doc spike, comment trong `architecture.md`) (review Task 0, 2026-12-19) | Khi đổi một ADR, grep mọi doc có link tới ADR đó và sửa cho khớp trước `/handoff` |
| Đổi chữ ký so với phần Interfaces của plan mà không sửa plan; task sau đọc chữ ký sai (review Task 3, 4 và 7, 2026-12-20/21) | Trước `/handoff`, so code với phần Interfaces; lệch thì sửa plan (cả task nào Consumes nó) trong cùng commit. Chạy `git diff HEAD -- docs/superpowers/plans`: rỗng mà code có thêm file hay method công khai thì **chưa được handoff** |
| Test chỉ phủ đơn vị con, không phủ chỗ nối dây: xóa lời gọi `touch`/`publish` mà không test nào đỏ (review Task 11 vòng 2 và Task 14, 2026-12-22) | Mỗi lời gọi nối dây cần một test qua đối tượng bên ngoài (manager, composition) sẽ đỏ khi xóa nó. Áp dụng cả phía TypeScript: `client.ts`, `App.tsx` (review Task 17) |
| Mục backlog đã gán cho task đang làm nhưng không xử lý, cũng không ghi là dời (review Task 7) | Khi `/next`, grep `docs/backlog.md` theo số task; trước `/handoff`, mỗi mục đó phải xử lý xong hoặc ghi rõ dời sang task nào |
| Mục backlog hẹn theo mốc ("Trước M3") bị bỏ qua vì chỉ grep theo số task (review Task 17) | Khi `/next`, grep `docs/backlog.md` theo cả số task và tên mốc |
