// @vitest-environment jsdom
// Phần nói chuyện với host của khay mực loang: DOM giả, đồng hồ giả, chỗ lưu giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

const GEO = { width: 345, height: 48, taskbarTop: 16, taskbarHeight: 32, overflowAllowed: false, dpr: 1 };
const SETTINGS = { palette: "koi", teeth: "3", auto: false, drift: 0 };
const [LIFT, SHOW] = [345 - 36, 345 - 12];
const sent = [];
const words = [];
const store = { plugin: {}, instance: {} };
let canvas;
let fail = null; // loại yêu cầu lưu đang bị host từ chối

function host(kind, data, source = window, id) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data, id }, source }));
}
const last = (kind) => sent.filter((m) => m.kind === kind).at(-1);
const wait = (ms) => vi.advanceTimersByTimeAsync(ms);
const mouse = (type, x, y) => canvas.dispatchEvent(new MouseEvent(type, { button: 0, clientX: x, clientY: y + 16 }));
const click = (x, y) => (mouse("pointerdown", x, y), mouse("pointerup", x, y));
async function boot(settings = {}) {
  sent.length = words.length = 0;
  host("init", { settings: { ...SETTINGS, ...settings }, geometry: GEO, locale: "vi", signals: ["cursor"], interactive: true });
  await wait(400);
}
const drops = () => store.instance.water ?? [];
/** Dừng rồi chạy lại: bản nước mới nhất được ghi xuống. */
async function flush() {
  host("pause");
  await wait(50);
  host("resume");
  await wait(50);
}

beforeAll(async () => {
  vi.useFakeTimers();
  const grad = { addColorStop() {} };
  HTMLCanvasElement.prototype.getContext = () => new Proxy(
    { createLinearGradient: () => grad, measureText: (s) => ({ width: s.length * 5 }), fillText: (s) => words.push(s) },
    { get: (o, k) => o[k] ?? (() => {}), set: () => true },
  );
  HTMLCanvasElement.prototype.toDataURL = () => "data:image/webp;base64,AAAA";
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  window.postMessage = (m) => {
    sent.push(structuredClone(m));
    if (!m.kind.startsWith("storage")) return;
    const { key, value, scope } = m.data;
    const ok = fail !== m.kind;
    if (ok && m.kind === "storageSet") store[scope][key] = structuredClone(value);
    if (ok && m.kind === "storageRemove") delete store[scope][key];
    setTimeout(() => host("storageResult", { ok, error: ok ? undefined : "x", value: m.kind === "storageGet" ? structuredClone(store[scope][key]) : undefined, scope }, window, m.id), 1);
  };
  for (const f of ["ink", "prints", "tray", "main"]) await import(`../external/ink-marbling/${f}.js`);
});
afterAll(() => vi.useRealTimers());
beforeEach(async () => {
  fail = null;
  host("pause");
  await wait(10);
});

it("waits for storage to answer before writing anything", async () => {
  fail = "storageGet";
  await boot();
  await wait(2000);
  expect(last("ready")).toBeTruthy();
  expect(sent.some((m) => m.kind === "storageSet")).toBe(false);
  expect(sent.filter((m) => m.kind === "log").length).toBeLessThan(3);
  fail = null;
  await wait(3500);
});

it("drips a drop with a clear ring inside on one click, and keeps it across restarts", async () => {
  await boot();
  click(120, 16);
  await wait(1500);
  await flush();
  expect(drops().map((d) => d[0])).toEqual([0, -1]);
});

it("spreads ring after ring while held", async () => {
  await boot();
  const before = drops().length;
  mouse("pointerdown", 200, 16);
  await wait(2000);
  mouse("pointerup", 200, 16);
  await flush();
  expect(drops().length).toBeGreaterThanOrEqual(before + 4);
});

it("lifts a print, clears the water, and stores the print for the whole plugin", async () => {
  await boot();
  click(LIFT, 16);
  await wait(4500);
  const { list } = store.plugin.prints;
  expect(list.length).toBe(1);
  expect(store.plugin[`print-${list[0].id}`]).toMatch(/^data:image/);
  await flush();
  expect(drops()).toEqual([]);
  click(SHOW, 16);
  mouse("pointermove", 200, 16);
  await wait(3000);
  expect(words.some((w) => w.startsWith("1/1"))).toBe(true);
  click(SHOW, 16);
});

it("does not list a print the host refused to store", async () => {
  await boot();
  click(120, 16);
  await wait(800);
  fail = "storageSet";
  click(LIFT, 16);
  await wait(4500);
  fail = null;
  expect(store.plugin.prints.list.length).toBe(1);
  expect(words).toContain("Chưa lưu được");
});

it("drips by itself only when left alone and allowed to", async () => {
  await boot();
  mouse("pointerleave", 0, 0);
  await wait(40_000);
  await flush();
  expect(drops()).toEqual([]);
  host("settingsChanged", { settings: { ...SETTINGS, auto: true } });
  await wait(40_000);
  await flush();
  expect(drops().length).toBeGreaterThan(3);
  expect(last("error")).toBeUndefined();
});

it("leaves no timer after pause and gives up its click area when interaction is off", async () => {
  await boot();
  host("pause");
  await wait(20);
  host("settingsChanged", { settings: { ...SETTINGS, palette: "??", teeth: 9, drift: "x" } });
  host("resize", { geometry: { ...GEO, width: 200 } });
  await wait(20);
  expect(vi.getTimerCount()).toBe(0);
  host("interactionChanged", { enabled: false });
  expect(last("hitRegions").data).toEqual([]);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  host("ping");
  expect(last("pong")).toBeTruthy();
});

it("lets the oldest prints go when there are too many or they weigh too much", () => {
  const { trim, MAX_PRINTS, MAX_BYTES, parseIndex } = globalThis.MarblePrints;
  const many = Array.from({ length: MAX_PRINTS + 2 }, (_, i) => ({ id: i, at: i, bytes: 10 }));
  expect(trim(many).gone.map((p) => p.id)).toEqual([0, 1]);
  const heavy = [1, 2, 3].map((id) => ({ id, at: id, bytes: MAX_BYTES * 0.45 }));
  expect(trim(heavy).keep.map((p) => p.id)).toEqual([2, 3]);
  expect(parseIndex({ schemaVersion: 9, list: many }).newer).toBe(true);
  expect(parseIndex({ list: [null, { id: "a" }, many[0]] }).list.length).toBe(1);
});
