// @vitest-environment jsdom
// Phần nói chuyện với host của origami (main.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/origami/manifest.json";

const sent = [];
const texts = [];
let clears = 0;
let canvas;
let disk = {};
let readable = false;
let savedBlind = true;

const GEO = { width: 1000, height: 32, taskbarTop: 0, taskbarHeight: 32, overflowAllowed: false, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));

function host(kind, data, source = window, id) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data, id }, source }));
}
const last = (kind) => sent.filter((m) => m.kind === kind).at(-1);
const init = (settings = SETTINGS) => host("init", { settings, geometry: GEO, locale: "vi", signals: [], interactive: true });
const at = () => {
  const [r] = last("hitRegions").data;
  return { clientX: r.x + r.w / 2, clientY: 16 };
};
const mouse = (type) => canvas.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true, ...at() }));

beforeAll(async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 27, 9, 0) });
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  HTMLCanvasElement.prototype.getContext = () =>
    new Proxy(
      {
        clearRect: () => clears++,
        fillText: (s) => texts.push(s),
        measureText: (s) => ({ width: s.length * 6 }),
        createLinearGradient: () => ({ addColorStop() {} }),
      },
      { get: (t, k) => t[k] ?? (() => {}), set: () => true },
    );
  window.postMessage = (m) => {
    sent.push(m);
    if (m.kind === "storageGet") host("storageResult", readable ? { ok: true, value: disk[m.data.key] } : { ok: false }, window, m.id);
    if (m.kind === "storageSet") {
      disk[m.data.key] = m.data.value;
      host("storageResult", { ok: true }, window, m.id);
    }
  };
  for (const f of ["fold", "models", "scene", "paper", "main"]) await import(`../external/origami/${f}.js`);
  // Trang vừa mở mà không đọc được bản lưu: gấp xong cũng không được ghi đè.
  init();
  vi.advanceTimersByTime(40_000);
  savedBlind = !!last("storageSet");
  readable = true;
});
afterAll(() => vi.useRealTimers());

let width = 1000;
beforeEach(() => {
  host("pause");
  sent.length = 0;
  init();
  // Đổi bề rộng để mỗi test có một tờ giấy mới.
  host("resize", { geometry: { ...GEO, width: ++width } });
  vi.advanceTimersByTime(1500);
  texts.length = 0;
  clears = 0;
});

it("never overwrites a save it could not read", () => {
  expect(savedBlind).toBe(false);
});

it("answers init and ping, and ignores other senders and malformed messages", () => {
  expect(last("ready")).toBeTruthy();
  host("ping", undefined, null);
  window.dispatchEvent(new MessageEvent("message", { data: null, source: window }));
  expect(last("pong")).toBeUndefined();
  host("ping");
  expect(last("pong")).toEqual({ td: 1, kind: "pong" });
});

it("has no timer left after pause, whatever arrives, and goes on after resume", () => {
  host("pause");
  host("settingsChanged", { settings: SETTINGS });
  host("resize", { geometry: { ...GEO, width } });
  host("interactionChanged", { enabled: true });
  mouse("pointermove");
  mouse("pointerdown");
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  host("destroy");
  expect(vi.getTimerCount()).toBe(0);
});

it("counts and saves every animal it folds", () => {
  const before = disk.folded?.count ?? 0;
  vi.advanceTimersByTime(60_000);
  expect(disk.folded.count).toBeGreaterThan(before);
});

it("stands still without drawing while the sheet waits", () => {
  host("settingsChanged", { settings: { ...SETTINGS, rest: 300 } });
  while (sent.at(-1).kind !== "storageSet" && vi.getTimerCount()) {
    vi.advanceTimersByTime(500);
    if (sent.some((m) => m.kind === "storageSet")) break;
  }
  // Con vật đi hết taskbar, tờ mới đã nằm yên.
  vi.advanceTimersByTime(150_000);
  clears = 0;
  vi.advanceTimersByTime(60_000);
  expect(clears).toBeLessThan(5);
});

it("says what a click will do, and a click changes the animal", () => {
  mouse("pointermove");
  expect(texts.at(-1)).toMatch(/bấm để đổi$/);
  const name = texts.at(-1).split(",")[0];
  mouse("pointerdown");
  vi.advanceTimersByTime(700);
  expect(texts.at(-1).split(",")[0]).not.toBe(name);
});

it("takes clicks only where the sheet is, and none when interaction is off", () => {
  expect(last("hitRegions").data).toHaveLength(1);
  expect(last("hitRegions").data[0].w).toBeLessThanOrEqual(32);
  host("interactionChanged", { enabled: false });
  expect(last("hitRegions").data).toEqual([]);
});

it("redraws at once on resize and keeps the canvas on the taskbar", () => {
  host("resize", { geometry: { width: 600, height: 96, taskbarTop: 48, taskbarHeight: 48, overflowAllowed: true, dpr: 1.5 } });
  expect(clears).toBeGreaterThan(0);
  expect(canvas.height).toBe(72);
  expect(canvas.style.top).toBe("48px");
});
