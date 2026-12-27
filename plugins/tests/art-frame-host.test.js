// @vitest-environment jsdom
// Phần nói chuyện với host của Khung ảnh động (main.js); việc đọc file ảnh là bản giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../builtin/art-frame/manifest.json";

const sent = [];
const draws = [];
let canvas;
let files; // url → kết quả đọc

const GEO = { width: 200, height: 72, taskbarTop: 24, taskbarHeight: 48, overflowAllowed: true, dpr: 1 };
const SETTINGS = {
  ...Object.fromEntries(manifest.settings.map((s) => [s.key, s.default])),
  art: "a.gif",
};
const pic = (width, height) => ({ width, height });

function host(kind, data, source = window) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data }, source }));
}
const change = async (patch) => {
  host("settingsChanged", { settings: { ...SETTINGS, ...patch } });
  await vi.advanceTimersByTimeAsync(0);
};
const last = (kind) => sent.filter((m) => m.kind === kind).at(-1);
const at = () => canvas.style.transform.match(/-?[\d.]+/g).map(Number);

beforeAll(async () => {
  vi.useFakeTimers();
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  const ctx = new Proxy({ drawImage: (...a) => draws.push(a) }, { get: (t, k) => t[k] ?? (() => {}), set: () => true });
  canvas.getContext = () => ctx;
  window.postMessage = (m) => sent.push(m);
  await import("../builtin/art-frame/stage.js");
  globalThis.ArtFile = {
    load: vi.fn(async (url) => {
      if (!files[url]) throw new Error("hỏng");
      return files[url];
    }),
  };
  await import("../builtin/art-frame/main.js");
});
afterAll(() => vi.useRealTimers());

beforeEach(async () => {
  host("pause");
  files = {
    "a.gif": { frames: [pic(20, 16), pic(20, 16)], durations: [100, 100] },
    "still.png": { frames: [pic(20, 16)], durations: [], width: 20, height: 16 },
    "sheet.png": { frames: [pic(64, 16)], durations: [], width: 64, height: 16 },
    "demo.gif": { frames: [pic(18, 16)], durations: [], width: 18, height: 16 },
  };
  host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: [], interactive: false });
  await vi.advanceTimersByTimeAsync(0);
  sent.length = 0;
  draws.length = 0;
});

it("answers init and ping, and ignores other senders and malformed messages", () => {
  host("init", { settings: SETTINGS, geometry: GEO });
  expect(last("ready")).toEqual({ td: 1, kind: "ready" });
  host("ping", undefined, null);
  window.dispatchEvent(new MessageEvent("message", { data: null, source: window }));
  expect(last("pong")).toBeUndefined();
  host("ping");
  expect(last("pong")).toEqual({ td: 1, kind: "pong" });
});

it("stands on the taskbar floor and plays its frames", async () => {
  expect([canvas.width, canvas.height]).toEqual([60, 48]);
  expect(at()).toEqual([70, 24]);
  await vi.advanceTimersByTimeAsync(110);
  expect(draws).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(100);
  expect(draws).toHaveLength(2);
});

it("has no timer left after pause, whatever arrives, and runs again after resume", async () => {
  expect(vi.getTimerCount()).toBe(1);
  host("pause");
  await change({ move: "patrol" });
  host("resize", { geometry: GEO });
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  host("destroy");
  expect(vi.getTimerCount()).toBe(0);
});

it("a still picture standing in place needs no timer at all", async () => {
  await change({ art: "still.png" });
  expect(vi.getTimerCount()).toBe(0);
});

it("applies size, position and height at once", async () => {
  await change({ x: 100, size: 50 });
  expect([canvas.width, canvas.height]).toEqual([20, 16]);
  expect(at()).toEqual([180, 56]);
  await change({ x: 0, size: 50, lift: 100 });
  expect(at()).toEqual([0, 0]);
  // Không được vẽ phần tràn thì nằm gọn trong taskbar.
  host("resize", { geometry: { ...GEO, overflowAllowed: false } });
  expect(at()).toEqual([0, 24]);
});

it("walks when asked", async () => {
  await change({ move: "patrol", x: 0 });
  await vi.advanceTimersByTimeAsync(1000);
  expect(at()[0]).toBeGreaterThan(20);
});

it("plays a row of square frames from one picture", async () => {
  await change({ art: "sheet.png" });
  expect(draws.at(-1).slice(1, 5)).toEqual([0, 0, 16, 16]);
  await vi.advanceTimersByTimeAsync(130);
  expect(draws.at(-1).slice(1, 5)).toEqual([16, 0, 16, 16]);
  await change({ art: "sheet.png", frames: 1 });
  expect(draws.at(-1).slice(1, 5)).toEqual([0, 0, 64, 16]);
});

it("falls back to the sample when the file cannot be read", async () => {
  await change({ art: "broken.png" });
  expect(last("log").data[0]).toContain("Không mở được ảnh");
  expect(canvas.width).toBe(54);
});

it("keeps the newest picture when an older one finishes loading late", async () => {
  let finish;
  globalThis.ArtFile.load.mockImplementationOnce(() => new Promise((r) => (finish = r)));
  host("settingsChanged", { settings: { ...SETTINGS, art: "slow.gif" } });
  await change({ art: "still.png" });
  finish(files["sheet.png"]);
  await vi.advanceTimersByTimeAsync(0);
  expect(canvas.width).toBe(60);
});
