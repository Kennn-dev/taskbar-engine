#!/usr/bin/env node
// Kiểm luật kiến trúc (docs/architecture.md mục 1.4 và 6).
//   node .claude/skills/architecture-guard/scripts/check-architecture.mjs           -> quét toàn repo
//   node .claude/skills/architecture-guard/scripts/check-architecture.mjs --file p  -> một file
// Thoát 0 nếu sạch, 1 nếu có vi phạm. Mỗi vi phạm: <file>:<dòng> [rule] thông điệp
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = process.cwd();
const rel = (p) => relative(ROOT, resolve(p)).split(sep).join("/");

export const RULES = [
  { id: "domain-pure", scope: "src-tauri/src/domain/", ext: [".rs"],
    deny: /\b(tauri|windows|windows_sys|cpal|wmi|zip|notify|tracing_appender|realfft)::|std::(fs|net|process|thread)\b|use\s+crate::(application|infrastructure|presentation)\b/,
    msg: "domain/ chỉ dùng Rust thuần và domain khác. IO, Win32, Tauri thuộc infrastructure/." },
  { id: "application-no-infra", scope: "src-tauri/src/application/", ext: [".rs"],
    deny: /use\s+crate::(infrastructure|presentation)\b|\b(tauri|windows|windows_sys|cpal|wmi|zip|notify)::|std::fs\b/,
    msg: "application/ không biết adapter hay Tauri. Khai báo trait trong application/ports.rs, để infrastructure/ cài đặt." },
  { id: "ports-in-ports-rs", scope: "src-tauri/src/application/", ext: [".rs"],
    skip: ["src-tauri/src/application/ports.rs"],
    deny: /^\s*pub(\([^)]*\))?\s+(unsafe\s+)?trait\s/,
    msg: "Trait port của application/ khai báo trong application/ports.rs." },
  { id: "infra-no-presentation", scope: "src-tauri/src/infrastructure/", ext: [".rs"],
    deny: /use\s+crate::presentation\b/,
    msg: "infrastructure/ không phụ thuộc presentation/." },
  { id: "presentation-thin", scope: "src-tauri/src/presentation/", ext: [".rs"],
    deny: /use\s+crate::infrastructure::(?!plugin_protocol\b)|std::fs\b/,
    msg: "presentation/ chỉ gọi use case trong application/. Không đọc file, không gọi adapter trực tiếp." },
  { id: "overlay-domain-pure", scope: "src/overlay/domain/", ext: [".ts"],
    deny: /from\s+["'](@tauri-apps\/[^"']*|[^"']*\/adapters\/[^"']*|[^"']*\/settings\/[^"']*)["']/,
    msg: "overlay/domain/ chỉ dùng interface HostBridge/PluginChannel. Tauri chỉ được dùng trong overlay/adapters/." },
  { id: "settings-via-client", scope: "src/settings/features/", ext: [".ts", ".tsx"],
    deny: /from\s+["'](@tauri-apps\/api[^"']*|[^"']*shared\/bindings[^"']*)["']/,
    msg: "features/ gọi Rust qua src/settings/api/client.ts, không import bindings hay @tauri-apps trực tiếp." },
  { id: "no-cross-window-import", scope: "src/overlay/", ext: [".ts", ".tsx"],
    deny: /from\s+["'][^"']*\/settings\/[^"']*["']/, msg: "overlay không import code của settings (dùng src/shared/)." },
  { id: "no-cross-window-import", scope: "src/settings/", ext: [".ts", ".tsx"],
    deny: /from\s+["'][^"']*\/overlay\/[^"']*["']/, msg: "settings không import code của overlay (dùng src/shared/)." },
  { id: "sandbox-invariant", scope: "src/", ext: [".ts", ".tsx", ".html"],
    deny: /allow-same-origin/,
    msg: "Iframe plugin tuyệt đối không có allow-same-origin (plugin-api-spec mục 7)." },
];

const SKIP = new Set(["node_modules", "target", "dist", ".git", "spikes", "gen"]);

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir)) {
    if (SKIP.has(n)) continue;
    const p = join(dir, n);
    statSync(p).isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
}

/** Plugin viết trong repo: `builtin` đi kèm app, `external` chỉ cài bằng zip. */
const PLUGIN_DIRS = ["plugins/builtin", "plugins/external"];

/** Tên thư mục và id của các plugin trong một thư mục, đọc từ đĩa: thêm plugin thì luật tự áp dụng. */
export function shippedPluginNames(root = join(ROOT, "plugins/builtin")) {
  if (!existsSync(root)) return [];
  return readdirSync(root).filter((n) => statSync(join(root, n)).isDirectory()).flatMap((n) => {
    try { return [n, JSON.parse(readFileSync(join(root, n, "manifest.json"), "utf8")).id]; }
    catch { return [n]; }
  }).filter(Boolean);
}

/** Engine không nhắc tên plugin nào, cũng không import từ thư mục của chúng (ADR 0009). */
export function engineNamesPlugin(line, names) {
  const word = (n) => new RegExp(`(^|[^\\w-])${n.replace(/[.\\]/g, "\\$&")}(?![\\w-])`);
  return names.some((n) => word(n).test(line)) || /["'`][^"'`]*plugins\/(builtin|external)\/[\w-]/.test(line);
}

/** Plugin chỉ trỏ tới file trong thư mục của nó. Trả đích đầu tiên trỏ ra ngoài. */
export function pluginReachesOut(line, ext) {
  if (/@tauri-apps|__TAURI/.test(line)) return "Tauri";
  const inside = (t) => /^(\.\/)?[\w-]/.test(t) && !/^[a-z][a-z0-9+.-]*:/i.test(t) && !t.split("/").includes("..");
  const js = [/\bimport\s*\(?\s*["'`]([^"'`]+)/g, /\b(?:import|export)\b[^"'`]*\bfrom\s*["']([^"']+)/g];
  for (const re of js) for (const m of line.matchAll(re)) if (!m[1].startsWith("./") || !inside(m[1])) return m[1];
  const links = [/\b(?:src|href)\s*=\s*["']([^"']+)/g, /\burl\(\s*["']?([^"')\s]+)/g];
  if (ext === ".html") links.push(/\b(?:src|href)\s*=\s*([^"'\s>]+)/g);
  for (const re of links) for (const m of line.matchAll(re)) if (!/^(#|data:|blob:)/.test(m[1]) && !inside(m[1])) return m[1];
  return null;
}

function checkBoundary(r, line, names) {
  if (/^(src-tauri\/src|src)\//.test(r) && engineNamesPlugin(line, names)) {
    return ["engine-knows-no-plugin", "App không nhắc tên hay import code của plugin có sẵn: nó quét thư mục plugins/builtin và đọc builtin.json (ADR 0009)."];
  }
  const ext = /\.(js|mjs|html|css)$/.exec(r)?.[0];
  if (PLUGIN_DIRS.some((d) => r.startsWith(`${d}/`)) && ext && pluginReachesOut(line, ext)) {
    return ["plugin-standalone", "Plugin chỉ dùng file trong thư mục của nó và giao thức postMessage, không import code của app (ADR 0009)."];
  }
  return null;
}

let names;
export function checkFile(path) {
  const r = rel(path);
  if (r === "src/shared/bindings.ts" || !existsSync(path)) return [];
  names ??= PLUGIN_DIRS.flatMap((d) => shippedPluginNames(join(ROOT, d)));
  const rules = RULES.filter(
    (x) => r.startsWith(x.scope) && x.ext.some((e) => r.endsWith(e)) && !(x.skip ?? []).includes(r),
  );
  const out = [];
  let block = false;
  readFileSync(path, "utf8").split(/\r?\n/).forEach((line, i) => {
    const t = line.trim();
    if (block) { if (t.includes("*/")) block = false; return; }
    if (t.startsWith("/*")) { block = !t.includes("*/"); return; }
    if (t.startsWith("//") || t.startsWith("*")) return;
    const b = checkBoundary(r, line, names);
    if (b) out.push(`${r}:${i + 1} [${b[0]}] ${b[1]}\n    > ${t}`);
    for (const x of rules) if (x.deny.test(line)) out.push(`${r}:${i + 1} [${x.id}] ${x.msg}\n    > ${t}`);
  });
  return out;
}

function main() {
  const i = process.argv.indexOf("--file");
  const files = i > -1 ? [resolve(process.argv[i + 1])] : [...walk(join(ROOT, "src-tauri/src")), ...walk(join(ROOT, "src")), ...PLUGIN_DIRS.flatMap((d) => walk(join(ROOT, d)))];
  const all = files.flatMap(checkFile);
  if (all.length) {
    console.error(`Vi phạm kiến trúc (${all.length}):\n${all.join("\n")}\nĐọc skill architecture-guard để biết code nên nằm ở đâu.`);
    process.exit(1);
  }
  if (i === -1) console.log("check-architecture: sạch.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
