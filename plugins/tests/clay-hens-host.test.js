// @vitest-environment jsdom
// Phần nói chuyện với host của đàn gà (main.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/clay-hens/manifest.json";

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
const rects = () => last("hitRegions").data;
const press = (r) => canvas.dispatchEvent(new MouseEvent("pointerdown", { button: 0, clientX: r.x + r.w / 2, clientY: r.y + r.h / 2 }));
const eggs = (...kinds) => ({ schemaVersion: 1, serial: 9, next: Date.now() + 300 * MIN, found: {}, last: [], eggs: kinds.map((kind, i) => ({ id: i + 1, kind, slot: i })) });

function open(flock, over = {}) {
  host("pause");
  disk = flock ? { flock } : {};
  sent.length = texts.length = 0;
  host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: [], interactive: true, ...over });
  vi.advanceTimersByTime(500);
}

beforeAll(async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 27, 12, 0) });
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  const gradient = () => ({ addColorStop() {} });
  HTMLCanvasElement.prototype.getContext = () =>
    new Proxy(
      { clearRect: () => clears++, measureText: (s) => ({ width: s.length * 6 }), fillText: (s) => texts.push(s), createLinearGradient: gradient, createRadialGradient: gradient },
      { get: (t, k) => t[k] ?? (() => {}), set: () => true },
    );
  window.postMessage = (m) => {
    sent.push(m);
    if (m.kind === "storageSet") disk[m.data.key] = m.data.value;
    if (m.kind.startsWith("storage")) host("storageResult", { ok: true, value: disk[m.data.key], scope: m.data.scope }, window, m.id);
  };
  for (const f of ["eggs", "clay", "flock", "save", "main"]) await import(`../external/clay-hens/${f}.js`);
});
afterAll(() => vi.useRealTimers());
beforeEach(() => open(eggs("gold", "sky")));

it("answers init and ping, and ignores other senders and malformed messages", () => {
  expect(last("ready")).toBeTruthy();
  host("ping", undefined, null);
  window.dispatchEvent(new MessageEvent("message", { data: null, source: window }));
  expect(last("pong")).toBeUndefined();
  host("ping");
  expect(last("pong")).toEqual({ td: 1, kind: "pong" });
});

it("has no timer left after pause, whatever arrives, and runs once after resume", () => {
  host("pause");
  host("signal", { name: "cursor", payload: { x: 60, y: 20, vx: 3000, vy: 0, inside: true } });
  host("settingsChanged", { settings: SETTINGS });
  host("resize", { geometry: GEO });
  host("interactionChanged", { enabled: true });
  canvas.dispatchEvent(new MouseEvent("pointermove", { clientX: 40, clientY: 20 }));
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  host("destroy");
  expect(vi.getTimerCount()).toBe(0);
});

it("picks an egg into the collection with one click and names it", () => {
  press(rects()[0]);
  vi.advanceTimersByTime(100);
  expect(disk.flock).toMatchObject({ found: { gold: 1 }, eggs: [{ kind: "sky" }] });
  expect(texts).toContain("Trứng vàng");
  expect(texts).toContain("Mới!");
  vi.advanceTimersByTime(4000);
  texts.length = 0;
  vi.advanceTimersByTime(500);
  expect(texts).toEqual([]);
});

it("opens the collection from the basket, turns the page, and closes by itself", () => {
  const basket = rects()[2];
  press(basket);
  expect(rects()).toHaveLength(1);
  expect(texts).toContain("0/24 loại");
  const at = (x) => canvas.dispatchEvent(new MouseEvent("pointermove", { clientX: rects()[0].x + x, clientY: 16 }));
  // Quả đầu trang một là trứng trắng, đầu trang hai là trứng trái tim: đều chưa có nên không lộ tên.
  at(10);
  vi.advanceTimersByTime(100);
  expect(texts).toContain("Chưa gặp");
  press({ x: rects()[0].x + 185, y: 0, w: 15, h: 32 });
  texts.length = 0;
  at(5 + 15 * 10.5);
  vi.advanceTimersByTime(100);
  expect(texts).toContain("Đêm khuya…");
  canvas.dispatchEvent(new MouseEvent("pointerleave"));
  vi.advanceTimersByTime(8000);
  expect(rects().length).toBeGreaterThan(1);
});

it("shows an egg laid just now only once a hen has laid it", () => {
  const flock = eggs("gold");
  flock.next = Date.now() + 2000;
  open(flock);
  const eggRects = () => rects().filter((r) => r.y === 12).length;
  expect(eggRects()).toBe(1);
  vi.advanceTimersByTime(3000);
  expect(disk.flock.eggs).toHaveLength(2);
  expect(eggRects()).toBe(1);
  vi.advanceTimersByTime(60_000);
  expect(eggRects()).toBe(2);
});

it("shows eggs laid while it was paused at once", () => {
  host("pause");
  vi.setSystemTime(Date.now() + 24 * 60 * MIN);
  host("resume");
  vi.advanceTimersByTime(400);
  expect(disk.flock.eggs).toHaveLength(6);
  expect(rects().filter((r) => r.y === 12)).toHaveLength(6);
});

it("takes no clicks when interaction is off, and says why once six eggs wait", () => {
  open(eggs("gold", "sky", "mint", "pink", "white", "brown"), { interactive: false });
  expect(last("hitRegions")).toBeUndefined();
  expect(texts).toContain("Bật cho phép click");
  host("interactionChanged", { enabled: true });
  expect(rects().length).toBeGreaterThan(6);
  expect(rects().length).toBeLessThanOrEqual(32);
  host("interactionChanged", { enabled: false });
  expect(rects()).toEqual([]);
});

it("redraws at once on resize and settings, and stays inside a narrow or tall instance", () => {
  for (const [place, width] of [["left", 1000], ["center", 140], ["right", 320]]) {
    host("settingsChanged", { settings: { ...SETTINGS, place } });
    clears = 0;
    host("resize", { geometry: { width, height: 96, taskbarTop: 48, taskbarHeight: 48, overflowAllowed: true, dpr: 1.25 } });
    expect(clears).toBeGreaterThan(0);
    expect(canvas.height).toBe(60);
    expect(canvas.style.top).toBe("48px");
    expect(parseFloat(canvas.style.left) + parseFloat(canvas.style.width)).toBeLessThanOrEqual(width + 0.01);
    vi.advanceTimersByTime(1000);
    for (const r of rects()) expect(r.y + r.h).toBeLessThanOrEqual(96.01);
  }
});
