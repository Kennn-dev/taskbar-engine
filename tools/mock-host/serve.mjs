#!/usr/bin/env node
// Host giả: chạy plugin trong trình duyệt bằng chính code overlay của app, không cần Windows.
//   npm run mock -- plugins/external/<tên> [thư mục plugin khác…] [--port 1430]
// Mỗi plugin một origin `http://tdpN.localhost:<port>`, cùng CSP và sandbox như app.
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = resolve(fileURLToPath(import.meta.url), "../../..");
const args = process.argv.slice(2);
let port = 1430;
const dirs = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--port") port = Number(args[++i]);
  else dirs.push(resolve(args[i]));
}
if (dirs.length === 0 || !Number.isInteger(port)) {
  console.error("Dùng: npm run mock -- <thư mục plugin> [thư mục khác…] [--port 1430]");
  process.exit(2);
}
for (const d of dirs) {
  if (!existsSync(join(d, "manifest.json"))) {
    console.error(`Không thấy manifest.json trong ${d}`);
    process.exit(2);
  }
}

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
  ".webp": "image/webp", ".avif": "image/avif", ".svg": "image/svg+xml",
  ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf",
  ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav",
};

const manifestOf = (d) => JSON.parse(readFileSync(join(d, "manifest.json"), "utf8"));

/** Phải giống `csp_for` trong src-tauri/src/infrastructure/plugin_protocol.rs. */
function csp(manifest, origin) {
  const own = `'self' ${origin}`;
  const hosts = (manifest.permissions?.network ?? []).map((h) => `https://${h}`).sort();
  return [
    "default-src 'none'",
    `script-src ${own} 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'`,
    `style-src ${own} 'unsafe-inline'`,
    `img-src ${own} data: blob:`,
    `font-src ${own} data:`,
    `media-src ${own} data: blob:`,
    `worker-src ${own} blob:`,
    `connect-src ${[own, ...hosts].join(" ")}`,
    "frame-src 'none'", "child-src 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'none'",
  ].join("; ");
}

// App thật đọc vị trí chuột từ Windows. Ở đây chuột nằm trên iframe thì trang ngoài không thấy
// gì, nên trang plugin được chèn đoạn này để báo ra. Plugin thật không có nó.
const POINTER = `<script>for (const k of ["pointermove", "pointerdown", "pointerup"])
  addEventListener(k, (e) => parent.postMessage({ mockPointer: k, x: e.clientX, y: e.clientY, buttons: e.buttons }, "*"), true);
</script>`;

function servePlugin(slot, url, res) {
  const dir = dirs[slot];
  const path = decodeURIComponent(new URL(url, "http://x").pathname);
  const file = path.startsWith("/p/") ? resolve(dir, path.slice(3)) : null;
  if (!dir || !file || !file.startsWith(dir + sep) || !existsSync(file) || !statSync(file).isFile()) {
    res.statusCode = 404;
    return res.end();
  }
  const manifest = manifestOf(dir);
  const type = TYPES[extname(file).toLowerCase()] ?? "application/octet-stream";
  res.setHeader("Content-Type", type);
  res.setHeader("Cache-Control", "no-store");
  // Iframe sandbox có origin mờ: app thật cũng phải cho phép như vậy để `fetch` và phông chạy.
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Security-Policy", csp(manifest, `http://tdp${slot}.localhost:${port}`));
  const body = readFileSync(file);
  res.end(type.startsWith("text/html") ? POINTER + body.toString("utf8") : body);
}

const server = await createServer({
  root,
  configFile: false,
  clearScreen: false,
  server: { port, strictPort: true, host: "localhost" },
  plugins: [
    {
      name: "mock-host",
      configureServer(s) {
        s.middlewares.use((req, res, next) => {
          const slot = /^tdp(\d+)\.localhost(:\d+)?$/.exec(req.headers.host ?? "");
          if (slot) return servePlugin(Number(slot[1]), req.url, res);
          const [path, query] = req.url.split("?", 2);
          if (path === "/") {
            res.statusCode = 302;
            res.setHeader("Location", "/tools/mock-host/index.html" + (query ? `?${query}` : ""));
            return res.end();
          }
          if (req.url === "/mock-plugins.json") {
            res.setHeader("Content-Type", "application/json");
            return res.end(JSON.stringify(dirs.map(manifestOf)));
          }
          next();
        });
      },
    },
  ],
});
await server.listen();
console.log(`Host giả: http://localhost:${port}/`);
