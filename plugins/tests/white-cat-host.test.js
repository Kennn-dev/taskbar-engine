// @vitest-environment jsdom
// Phần nói chuyện với host của plugin mèo (main.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

const sent = [];
let draws = 0;
let canvas;

const GEO = { width: 480, height: 96, taskbarTop: 48, taskbarHeight: 48, overflowAllowed: true, dpr: 1 };
const SETTINGS = { name: "Mun", yarnColor: "#e25478", activity: "normal", sleepFrom: 23, sleepTo: 7, micReaction: true };

function host(kind, data, source = window) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data }, source }));
}
const signal = (name, payload) => host("signal", { name, payload });
const last = (kind) => sent.filter((m) => m.kind === kind).at(-1);

beforeAll(async () => {
  vi.useFakeTimers();
  // Cả file dùng chung một con mèo: số ngẫu nhiên cố định để lần nào nó cũng đi như nhau.
  let seed = 1;
  vi.spyOn(Math, "random").mockImplementation(() => (seed = (seed * 48271) % 2147483647) / 2147483647);
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  const ctx = new Proxy(
    { clearRect: () => draws++, measureText: () => ({ width: 20 }) },
    { get: (t, k) => t[k] ?? (() => {}), set: () => true },
  );
  canvas.getContext = () => ctx;
  window.postMessage = (m) => sent.push(m);
  await import("../builtin/white-cat/sprites.js");
  await import("../builtin/white-cat/brain.js");
  await import("../builtin/white-cat/main.js");
});
afterAll(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

beforeEach(() => {
  host("pause");
  sent.length = 0;
  host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: ["cursor", "time", "mic"], interactive: true });
  signal("time", { hour: 12 });
  vi.advanceTimersByTime(100);
});

it("answers init and ping, and ignores other senders and malformed messages", () => {
  expect(last("ready")).toEqual({ td: 1, kind: "ready" });
  host("ping", undefined, null);
  window.dispatchEvent(new MessageEvent("message", { data: "ping", source: window }));
  expect(last("pong")).toBeUndefined();
  host("ping");
  expect(last("pong")).toEqual({ td: 1, kind: "pong" });
});

it("has no timer left after pause, whatever arrives, and runs again after resume", () => {
  expect(vi.getTimerCount()).toBe(1);
  host("pause");
  expect(vi.getTimerCount()).toBe(0);
  signal("mic", { supported: true, active: true, level: 0.8 });
  signal("cursor", { x: 10, y: 60 });
  host("settingsChanged", { settings: SETTINGS });
  host("resize", { geometry: GEO });
  host("interactionChanged", { enabled: true });
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  host("destroy");
  expect(vi.getTimerCount()).toBe(0);
});

it("redraws at once on resize and settings change, even while asleep", () => {
  signal("time", { hour: 2 });
  vi.advanceTimersByTime(60_000);
  draws = 0;
  host("resize", { geometry: { ...GEO, overflowAllowed: false } });
  expect(draws).toBe(1);
  host("settingsChanged", { settings: { ...SETTINGS, yarnColor: "#00ff00" } });
  expect(draws).toBe(2);
});

it("reports regions that hug the drawing and withdraws them when interaction is off", () => {
  signal("mic", { supported: true, active: true, level: 0.8 });
  vi.advanceTimersByTime(200);
  const [cat, yarn] = last("hitRegions").data;
  expect(cat.y + cat.h).toBe(96);
  expect(cat.h).toBe(45);
  expect(yarn).toMatchObject({ y: 72, w: 24, h: 24 });
  signal("mic", { supported: true, active: false, level: 0 });
  signal("time", { hour: 2 });
  vi.advanceTimersByTime(60_000);
  expect(last("hitRegions").data[0].h).toBe(27); // cuộn tròn: thấp hơn
  host("interactionChanged", { enabled: false });
  expect(last("hitRegions").data).toEqual([]);
});

it("does not meow from a mic value left over from before the pause", () => {
  const meowing = () => last("hitRegions").data[0].h === 45;
  signal("time", { hour: 2 });
  vi.advanceTimersByTime(60_000);
  expect(meowing()).toBe(false);
  host("pause");
  signal("mic", { supported: true, active: true, level: 0.9 });
  host("pause");
  host("resume");
  vi.advanceTimersByTime(1000);
  expect(meowing()).toBe(false);
});

it("lives in the chosen part of the taskbar and moves there at once", () => {
  const wide = { ...GEO, width: 1920 };
  const spot = () => {
    const [cat, yarn] = last("hitRegions").data;
    return [Math.min(cat.x, yarn.x), Math.max(cat.x + cat.w, yarn.x + yarn.w)];
  };
  host("resize", { geometry: wide });
  const bounds = { left: [0, 500], center: [700, 1220], right: [1150, 1580] };
  for (const [place, [from, to]] of Object.entries(bounds)) {
    host("settingsChanged", { settings: { ...SETTINGS, place } });
    vi.advanceTimersByTime(200);
    const [a, b] = spot();
    expect(a, place).toBeGreaterThanOrEqual(from);
    expect(b, place).toBeLessThanOrEqual(to);
    expect(parseFloat(canvas.style.left), place).toBeGreaterThanOrEqual(from);
    expect(canvas.width, place).toBeLessThanOrEqual(to - from);
  }
  host("settingsChanged", { settings: { ...SETTINGS, place: "all" } });
  expect([canvas.style.left, canvas.width]).toEqual(["0px", 1920]);
});

it("sees the cursor and clicks at the right spot when living on the right", () => {
  host("resize", { geometry: { ...GEO, width: 1920 } });
  host("settingsChanged", { settings: { ...SETTINGS, place: "right" } });
  vi.advanceTimersByTime(200);
  const before = last("hitRegions").data[0];
  signal("cursor", { x: before.x + before.w / 2, y: 70 });
  vi.advanceTimersByTime(100);
  // Mèo ngồi lại nhìn chuột: vùng click là dáng ngồi, đúng chỗ cũ.
  const cat = last("hitRegions").data[0];
  expect(Math.abs(cat.x - before.x)).toBeLessThan(12);
  expect(cat.h).toBe(45);
});

it("keeps enough room to play when its instance is narrow", () => {
  host("resize", { geometry: { ...GEO, width: 300 } });
  host("settingsChanged", { settings: { ...SETTINGS, place: "right" } });
  vi.advanceTimersByTime(200);
  expect(last("hitRegions").data).toHaveLength(2);
  const { x, w } = last("hitRegions").data[1];
  expect(x + w).toBeLessThanOrEqual(300);
});

function pointer(type, x, y) {
  const e = new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true });
  Object.defineProperty(e, "pointerId", { value: 1 });
  canvas.dispatchEvent(e);
}

it("drags the yarn inside the cat's area and lets go on release, pause or when turned off", () => {
  const yarn = () => {
    host("settingsChanged", { settings: SETTINGS });
    vi.advanceTimersByTime(150);
    return last("hitRegions").data[1];
  };
  const grab = () => {
    const y = yarn();
    pointer("pointerdown", y.x + y.w / 2, y.y + y.h / 2);
    pointer("pointermove", 5000, -500);
    return yarn();
  };
  const right = canvas.offsetLeft + parseFloat(canvas.style.left) + canvas.width;
  const held = grab();
  expect(held.x + held.w).toBeLessThanOrEqual(right);
  expect(held.x + held.w).toBeGreaterThan(right - 6);
  expect(held.y).toBeGreaterThanOrEqual(0);
  expect(held.y).toBeLessThan(6);
  pointer("pointerup", 5000, -500);
  vi.advanceTimersByTime(3000);
  expect(yarn().y).toBe(72);
  for (const letGo of [() => (host("pause"), host("resume")), () => (host("interactionChanged", { enabled: false }), host("interactionChanged", { enabled: true }))]) {
    expect(grab().y).toBeLessThan(6);
    letGo();
    vi.advanceTimersByTime(3000);
    expect(yarn().y).toBe(72);
    pointer("pointermove", 0, 0);
    expect(yarn().y).toBe(72);
  }
});

it.each(["pointercancel", "lostpointercapture"])("lets the yarn fall on %s", (type) => {
  const y = last("hitRegions").data[1];
  pointer("pointerdown", y.x + 5, y.y + 5);
  pointer("pointermove", y.x + 5, -500);
  vi.advanceTimersByTime(200);
  expect(last("hitRegions").data[1].y).toBeLessThan(6);
  pointer(type, 0, 0);
  vi.advanceTimersByTime(3000);
  expect(last("hitRegions").data[1].y).toBe(72);
});

it("keeps a held yarn inside the new area when the place changes mid-drag", () => {
  host("resize", { geometry: { ...GEO, width: 1920 } });
  host("settingsChanged", { settings: { ...SETTINGS, place: "all" } });
  vi.advanceTimersByTime(150);
  const y = last("hitRegions").data[1];
  pointer("pointerdown", y.x + 5, y.y + 5);
  pointer("pointermove", 1900, 60);
  vi.advanceTimersByTime(150);
  host("settingsChanged", { settings: { ...SETTINGS, place: "left" } });
  vi.advanceTimersByTime(150);
  const held = last("hitRegions").data[1];
  expect(held.x + held.w).toBeLessThanOrEqual(1920 * 0.25 + 1);
  pointer("pointerup", 0, 0);
});
