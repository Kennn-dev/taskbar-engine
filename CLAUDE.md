# Taskbar Engine (host app) — hướng dẫn cho AI agent

App Windows chạy plugin web (HTML/JS trong iframe sandbox) trên một overlay trong suốt đè lên taskbar. Stack: Tauri 2 + Rust (lõi) + TypeScript (overlay) + React (cài đặt). Toàn bộ code do AI viết; Nhat (chủ dự án) QA thủ công ở mỗi mốc.

## Đọc gì, khi nào

| Khi | Đọc |
|---|---|
| Đầu mỗi session | `docs/progress.md` (trạng thái, task kế tiếp, việc đang vướng) |
| Lấy task | `docs/superpowers/plans/2026-12-18-taskbar-decor-host.md` (đúng task đó) |
| Viết hay di chuyển code | skill `architecture-guard`; chi tiết ở `docs/architecture.md` |
| Đụng tới plugin, giao thức, CSP, sandbox | skill `plugin-contract`; `docs/superpowers/specs/2026-12-18-plugin-api-spec.md` |
| Sửa hay thêm plugin có sẵn | `plugins/README.md`; `docs/decisions/0011-huong-nen-tang-plugin.md` |
| Thêm hay đổi thứ plugin dùng được (tín hiệu, tin nhắn, quyền, lưu trữ, bố cục) | `docs/decisions/0011-huong-nen-tang-plugin.md` |
| Định đổi một quyết định cũ | `docs/decisions/` (ADR) |

Đừng đọc cả docs/ "cho chắc". Chỉ đọc phần task đang cần.

## Lệnh

```
npm run tauri dev                                   # chạy app; debug build tự export src/shared/bindings.ts
cargo test --manifest-path src-tauri/Cargo.toml     # test Rust (có architecture_rules, bindings_are_up_to_date)
npx vitest run                                      # test TS
node .claude/skills/architecture-guard/scripts/check-architecture.mjs   # luật kiến trúc, Rust + TS
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
```

## Quy tắc cứng (máy kiểm, đỏ là dừng)

1. **Phụ thuộc chỉ đi vào trong**: presentation → infrastructure → application → domain. `domain/` là Rust thuần. Hook tự kiểm sau mỗi lần sửa file.
2. **Không sửa `src/shared/bindings.ts`**: file sinh tự động từ Rust (`tauri-specta`). Hook chặn.
3. **Không sửa `plugin-api-spec.md`**, trừ khi qua `/spec-change`. Hook chặn.
4. **Iframe plugin**: `sandbox="allow-scripts"`, không bao giờ có `allow-same-origin`.
5. **Khóa**: khóa → sửa → lưu → **nhả khóa** → publish event. Không giữ khóa khi gọi Win32, IO chậm hay emit.
6. **Lỗi lên UI** là `AppError { code, detail }`. UI dịch theo `code`.
7. **TDD**: viết test trước, thấy test đỏ, rồi mới implement. Task chỉ "xong" khi `cargo test`, `vitest`, `clippy` và `check-architecture` đều xanh.
8. **Plugin tách khỏi engine** (ADR 0009): plugin có sẵn đi kèm app nhưng code chỉ nằm trong `plugins/`. Sửa, cập nhật plugin thì chỉ đụng `plugins/`, không sửa `src/` hay `src-tauri/`. Engine không nhắc tên plugin nào, plugin không import code engine. Plugin cần thứ engine chưa có thì thêm khả năng chung qua `/spec-change`, không viết riêng cho một plugin.

**Hướng open source** (ADR 0008, chưa có máy kiểm): thư viện mới phải có giấy phép mở dễ dùng (MIT, Apache-2.0, BSD, MPL-2.0…), tránh GPL khi app chưa chốt giấy phép; build được từ bản clone sạch, không cần khóa hay máy chủ riêng; không đưa khóa, email hay đường dẫn cá nhân vào repo; tài nguyên phải ghi nguồn và giấy phép.

**Hướng nền tảng plugin** (ADR 0011, chưa có máy kiểm): về sau engine chạy nhiều loại plugin, kể cả game, và có thư viện kèm tài liệu kiểu discord.js cho người ngoài. Đừng xây trước khi Nhat bảo, nhưng đừng chặn đường: API chỉ thêm khả năng chung và không đổi nghĩa thứ đã có; plugin tách phần nói chuyện với host khỏi logic và hình; thấy API thiếu hay đoạn code lặp giữa các plugin thì ghi vào `docs/backlog.md`.

## Quy trình

- Mỗi session làm **một task**: `/next` → làm → (task rủi ro cao thì `/review`) → `/handoff`. Sau đó `/clear`.
- Hết một mốc thì chạy `/milestone`.
- Skill `task-workflow` có bảng rủi ro và mẫu ghi `progress.md`.

## Dừng lại và hỏi Nhat khi

- cần đổi spec, thêm crate hay package npm mới, hoặc phá một luật ở trên;
- sửa 2 lần mà test vẫn đỏ;
- bước cần kiểm thủ công trên Windows (ghi checklist vào `docs/qa/`);
- thực tế khác plan. Khi đó viết ADR mới, sửa plan, rồi mới làm tiếp.

Ghi câu hỏi vào mục "Cần Nhat" trong `docs/progress.md`, rồi dừng. Ý tưởng hay góp ý mới ghi vào `docs/backlog.md`. **Không tự làm** những thứ ngoài plan.

## Ngôn ngữ

Docs, commit message và chuỗi hiển thị trên UI viết tiếng Việt (UI có thêm bản en). Code, tên biến và tên test viết tiếng Anh.
