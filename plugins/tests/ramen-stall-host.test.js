// @vitest-environment jsdom
// Phần nói chuyện với host của quán ramen (main.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/ramen-stall/manifest.json";

const sent = [];
const texts = [];
let clears = 0;
let canvas;
let disk = {};

const GEO = { width: 1000, height: 32, taskbarTop: 0, taskbarHeight: 32, overflowAllowed: false, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));
const MIN = 60_000;

function host(kind, data, source = window, id) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data, id }, source }));
}
const last = (kind) => sent.filter((m) => m.kind === kind).at(-1);
const init = (over = {}) => host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: ["cursor"], interactive: true, ...over });
const region = () => last("hitRegions").data[0];
const mouse = (type, x) => canvas.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true, clientX: x, clientY: 16 }));
const cook = () => mouse("pointerdown", region().x + 30);
/** Chờ tới khi chữ này được vẽ. */
function until(text, ms = MIN) {
  texts.length = 0;
  for (let t = 0; t < ms; t += 100) {
    vi.advanceTimersByTime(100);
    if (texts.includes(text)) return true;
  }
  return false;
}

beforeAll(async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 27, 21, 0) });
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  const fake = () =>
    new Proxy(
      { clearRect: () => clears++, measureText: (s) => ({ width: s.length * 6 }), fillText: (s) => texts.push(s), createPattern: () => ({}) },
      { get: (t, k) => t[k] ?? (() => {}), set: () => true },
    );
  HTMLCanvasElement.prototype.getContext = fake;
  window.postMessage = (m) => {
    sent.push(m);
    if (m.kind === "storageGet") host("storageResult", { ok: true, value: disk[m.data.key], scope: m.data.scope }, window, m.id);
    if (m.kind === "storageSet") {
      disk[m.data.key] = JSON.parse(JSON.stringify(m.data.value));
      host("storageResult", { ok: true, scope: m.data.scope }, window, m.id);
    }
  };
  for (const f of ["stall", "ink", "folks", "kitchen", "show", "save", "main"]) await import(`../external/ramen-stall/${f}.js`);
});
afterAll(() => vi.useRealTimers());

beforeEach(() => {
  host("pause");
  disk = {};
  sent.length = 0;
  init();
  vi.advanceTimersByTime(200);
  texts.length = 0;
  clears = 0;
});

it("answers init and ping, and ignores other senders and malformed messages", () => {
  expect(last("ready")).toBeTruthy();
  host("ping", undefined, null);
  window.dispatchEvent(new MessageEvent("message", { data: null, source: window }));
  expect(last("pong")).toBeUndefined();
  host("ping");
  expect(last("pong")).toEqual({ td: 1, kind: "pong" });
});

it("sells bowls by itself when left alone, and writes each one down", () => {
  disk.book = { schemaVersion: 1, total: 10, great: 3, day: "2026-12-27", today: 2, visits: { granny: 1 } };
  host("settingsChanged", { settings: { ...SETTINGS, pace: "busy" } });
  vi.advanceTimersByTime(4 * MIN);
  expect(disk.book.total).toBeGreaterThan(14);
  expect(disk.book.great).toBe(3);
  expect(disk.book.today).toBe(disk.book.total - 8);
});

it("lets the user cook: timing the lift right is praised", () => {
  host("settingsChanged", { settings: { ...SETTINGS, pace: "busy" } });
  expect(until("THẢ MÌ!")).toBe(true);
  cook();
  expect(until("VỚT!", 5000)).toBe(true);
  cook();
  expect(until("CHUẨN!", 500)).toBe(true);
  // Bấm sai một món thì bị nhắc, và tô đó không còn hoàn hảo.
  vi.advanceTimersByTime(1000);
  for (let i = 0; i < 4; i++) mouse("pointerdown", region().x + ((313 + i * 24.2 + 11 - 215) * 32) / 48);
  expect(until("BƯNG!", 3000)).toBe(true);
  cook();
  expect(until("VÈO!", 500)).toBe(true);
});

it("has no timer left after pause, whatever arrives, and goes on after resume", () => {
  host("pause");
  host("signal", { name: "cursor", payload: { x: 40, y: 16, vx: 0, vy: 0, inside: true } });
  host("settingsChanged", { settings: { ...SETTINGS, name: "Phở" } });
  host("resize", { geometry: GEO });
  host("interactionChanged", { enabled: true });
  mouse("pointermove", region().x + 5);
  cook();
  expect(vi.getTimerCount()).toBe(0);
  expect(texts).toContain("Ở");
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  host("destroy");
  expect(vi.getTimerCount()).toBe(0);
});

it("takes clicks only on the kitchen side; none, and no prompts, when interaction is off", () => {
  expect(region().x).toBeGreaterThan(140);
  host("interactionChanged", { enabled: false });
  expect(last("hitRegions").data).toEqual([]);
  host("settingsChanged", { settings: { ...SETTINGS, pace: "busy" } });
  expect(until("THẢ MÌ!", MIN)).toBe(false);
});

it("names the guest under the pointer without needing clicks", () => {
  disk.book = { schemaVersion: 1, total: 1, great: 0, day: "", today: 0, visits: {} };
  host("settingsChanged", { settings: { ...SETTINGS, pace: "busy" } });
  let named = false;
  for (let i = 0; i < 600 && !named; i++) {
    host("signal", { name: "cursor", payload: { x: 20 + 30 * (2 / 3), y: 16, vx: 0, vy: 0, inside: true } });
    vi.advanceTimersByTime(100);
    named = texts.some((s) => s.includes(" · "));
  }
  expect(named).toBe(true);
});

it("shows no lettering when it is turned off", () => {
  host("settingsChanged", { settings: { ...SETTINGS, pace: "busy", sfx: false } });
  host("interactionChanged", { enabled: false });
  expect(until("SỤP!", 2 * MIN)).toBe(false);
});

it("stays inside the instance at any size and place", () => {
  for (const place of ["left", "center", "right"]) {
    for (const width of [150, 420, 1900]) {
      host("settingsChanged", { settings: { ...SETTINGS, place } });
      host("resize", { geometry: { width, height: 96, taskbarTop: 48, taskbarHeight: 48, overflowAllowed: true, dpr: 1.5 } });
      expect(parseFloat(canvas.style.left)).toBeGreaterThanOrEqual(0);
      expect(parseFloat(canvas.style.left) + parseFloat(canvas.style.width)).toBeLessThanOrEqual(width + 0.01);
      expect(parseFloat(canvas.style.top)).toBeGreaterThanOrEqual(48);
    }
  }
  expect(clears).toBeGreaterThan(0);
});
