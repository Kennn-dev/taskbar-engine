#!/usr/bin/env node
// PreToolUse hook: chặn sửa các file được bảo vệ. Thoát 2 = chặn, stderr được gửi lại cho Claude.
import { existsSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
let input = {};
try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch { process.exit(0); }
const p = input?.tool_input?.file_path || input?.tool_input?.notebook_path;
if (!p) process.exit(0);
const rel = relative(root, resolve(root, p)).split(sep).join("/");

if (rel === "src/shared/bindings.ts") {
  console.error("CHẶN: src/shared/bindings.ts do tauri-specta sinh ra. Sửa struct/command bên Rust rồi chạy `npm run tauri dev` (debug build tự export) hoặc test `bindings_are_up_to_date`.");
  process.exit(2);
}
if (rel.startsWith("docs/superpowers/specs/") && rel.endsWith("plugin-api-spec.md")) {
  if (!existsSync(join(root, ".claude", "spec-change.lock"))) {
    console.error("CHẶN: plugin-api-spec.md là hợp đồng chung giữa host và session plugin. Chỉ được sửa qua lệnh /spec-change (cần Nhat đồng ý).");
    process.exit(2);
  }
}
if (rel.startsWith("docs/decisions/") && existsSync(join(root, rel))) {
  console.error("CHẶN: ADR đã ghi thì không sửa. Muốn đổi quyết định, viết ADR mới có dòng `Thay thế: NNNN`.");
  process.exit(2);
}
process.exit(0);
