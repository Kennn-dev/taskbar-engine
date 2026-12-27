// @vitest-environment jsdom
// Phần nói chuyện với host của cỗ máy (main.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/chain-machine/manifest.json";

const sent = [];
let clears = 0;
const areas = [];
let base = 1; // trang giữ số lượt đã chạy qua các test, nên chỉ đếm phần thêm
let canvas;
let disk = {};
let readable = true;
let savedBlind = true;

const GEO = { width: 1920, height: 32, taskbarTop: 0, taskbarHeight: 32, overflowAllowed: false, dpr: 1 };
const SETTINGS = { ...Object.fromEntries(manifest.settings.map((s) => [s.key, s.default])), auto: "off", steam: 0 };

function host(kind, data, source = window, id) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data, id }, source }));
}
const last = (kind) => sent.filter((m) => m.kind === kind).at(-1);
const init = (settings = SETTINGS) => host("init", { settings, geometry: GEO, locale: "vi", signals: [], interactive: true });
const mouse = (type, x, y = 16) => canvas.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true, clientX: x, clientY: y }));
const middle = (i) => {
  const r = last("hitRegions").data[i];
  return r.x + r.w / 2;
};
const total = () => disk.machine?.runs ?? base;
const runs = () => total() - base;

beforeAll(async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 27, 9, 0) });
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  HTMLCanvasElement.prototype.getContext = () =>
    new Proxy(
      {
        clearRect: (x, y, w) => {
          clears++;
          areas.push(w);
        },
        measureText: (s) => ({ width: s.length * 6 }),
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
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
  for (const f of ["physics", "parts", "machine", "brass", "main"]) await import(`../external/chain-machine/${f}.js`);
  readable = false;
  init();
  vi.advanceTimersByTime(300);
  mouse("pointerdown", middle(0));
  vi.advanceTimersByTime(60_000);
  savedBlind = !!last("storageSet");
  readable = true;
  host("pause");
});
afterAll(() => vi.useRealTimers());

beforeEach(() => {
  host("pause");
  base = total();
  disk = {};
  sent.length = 0;
  init();
  vi.advanceTimersByTime(300);
  clears = 0;
});

// Phải chạy đầu tiên: chỉ trang vừa mở mới ở trạng thái "chưa đọc được bản lưu".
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

it("runs when the lever is clicked, counts it and saves it", () => {
  mouse("pointerdown", middle(0));
  vi.advanceTimersByTime(60_000);
  expect(runs()).toBe(1);
  mouse("pointerdown", middle(0));
  vi.advanceTimersByTime(60_000);
  expect(runs()).toBe(2);
});

it("has no timer or frame left after pause, whatever arrives, and goes on after resume", () => {
  mouse("pointerdown", middle(0));
  vi.advanceTimersByTime(3000);
  host("pause");
  host("settingsChanged", { settings: SETTINGS });
  host("resize", { geometry: GEO });
  host("interactionChanged", { enabled: true });
  mouse("pointermove", 60);
  mouse("pointerdown", 60);
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  vi.advanceTimersByTime(60_000);
  expect(runs()).toBe(1);
  host("destroy");
  expect(vi.getTimerCount()).toBe(0);
});

it("stops drawing when nothing moves", () => {
  vi.advanceTimersByTime(20_000);
  clears = 0;
  vi.advanceTimersByTime(30_000);
  expect(clears).toBeLessThan(20);
});

it("runs once by itself when added, then on the chosen schedule, and never when that is off", () => {
  vi.advanceTimersByTime(40 * 60_000);
  expect(runs()).toBe(0);
  host("pause");
  init({ ...SETTINGS, auto: "10" });
  vi.advanceTimersByTime(60_000);
  expect(runs()).toBe(1);
  vi.advanceTimersByTime(10 * 60_000);
  expect(runs()).toBe(2);
});

it("dragging and clicking parts is remembered the next time", () => {
  const first = middle(1);
  mouse("pointermove", first);
  mouse("pointerdown", first);
  mouse("pointermove", first + 60);
  mouse("pointermove", first + 110);
  mouse("pointerup", first + 110);
  vi.advanceTimersByTime(1500);
  expect(disk.machine.order.slice(0, 2)).toEqual(["loop", "domino"]);
  mouse("pointerdown", middle(1));
  mouse("pointerup", middle(1));
  const order = disk.machine.order;
  expect(order[0]).not.toBe("loop");
  host("pause");
  init();
  mouse("pointerdown", middle(0));
  vi.advanceTimersByTime(60_000);
  expect(disk.machine.order).toEqual(order);
});

it("leaves the taskbar between the parts free, and takes no clicks when interaction is off", () => {
  const rects = last("hitRegions").data;
  expect(rects.length).toBe(7);
  expect(rects.reduce((s, r) => s + r.w, 0)).toBeLessThan(1920 * 0.2);
  host("interactionChanged", { enabled: false });
  expect(last("hitRegions").data).toEqual([]);
});

it("repaints only the part that moves", () => {
  mouse("pointermove", 1900);
  mouse("pointerdown", middle(0));
  vi.advanceTimersByTime(1000);
  areas.length = 0;
  vi.advanceTimersByTime(200);
  expect(areas.length).toBeGreaterThan(5);
  expect(Math.max(...areas)).toBeLessThan(400);
});

it("redraws at once on resize and keeps the canvas on the taskbar", () => {
  host("resize", { geometry: { width: 900, height: 96, taskbarTop: 48, taskbarHeight: 48, overflowAllowed: true, dpr: 1.5 } });
  expect(clears).toBeGreaterThan(0);
  expect(canvas.height).toBe(72);
  expect(canvas.width).toBe(1350);
  expect(canvas.style.top).toBe("48px");
});
