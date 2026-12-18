#!/usr/bin/env node
// PostToolUse hook: sau mỗi lần sửa file, kiểm luật kiến trúc cho đúng file đó.
// Thoát 2 + stderr: Claude thấy lỗi ngay và phải sửa trước khi làm tiếp.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
let input = {};
try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch { process.exit(0); }
const p = input?.tool_input?.file_path;
if (!p) process.exit(0);
process.chdir(root);
const { checkFile } = await import(pathToFileURL(join(root, ".claude/skills/architecture-guard/scripts/check-architecture.mjs")).href);
const v = checkFile(resolve(root, p));
if (v.length) {
  console.error(`Vi phạm kiến trúc trong file vừa sửa:\n${v.join("\n")}\nSửa ngay theo skill architecture-guard. Không lách luật bằng comment hay đổi tên import.`);
  process.exit(2);
}
process.exit(0);
