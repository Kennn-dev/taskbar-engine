// @vitest-environment jsdom
// Đồng hồ gạch nói chuyện với host (main.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/zellige-clock/manifest.json";

const DIR = "../external/zellige-clock";
const GEO = { width: 345, height: 32, taskbarTop: 0, taskbarHeight: 32, overflowAllowed: false, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));

let sent = [];
let words = [];
let frames = 0;
const listeners = [];

function host(kind, data, source = window) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data }, source }));
}
const signal = (name, payload) => host("signal", { name, payload });
const time = (hour, minute, second, weekday = 6) => signal("time", { iso: "", hour, minute, second, weekday, timezone: "+07:00" });
const cursor = (x, y = 16, inside = true) => signal("cursor", { x, y, vx: 400, vy: 0, inside });
const all = (kind) => sent.filter((m) => m.kind === kind);
const pass = (ms) => vi.advanceTimersByTime(ms);
const face = () => words.join("");

function close() {
  host("destroy");
  for (const [type, fn] of listeners.splice(0)) window.removeEventListener(type, fn);
}
async function open({ settings = SETTINGS, geometry = GEO, locale = "vi" } = {}) {
  close();
  vi.setSystemTime(new Date(2026, 11, 26, 21, 4, 10));
  sent = [];
  vi.resetModules();
  document.body.innerHTML = '<canvas id="c"></canvas>';
  window.postMessage = (m) => sent.push(m);
  for (const f of ["tiles", "glaze", "mosaic", "wall", "main"]) await import(`${DIR}/${f}.js`);
  words = [];
  host("init", { settings, geometry, locale, signals: ["time", "cursor"], interactive: false });
}

beforeAll(() => {
  vi.useFakeTimers();
  const add = window.addEventListener.bind(window);
  window.addEventListener = (type, fn) => {
    listeners.push([type, fn]);
    add(type, fn);
  };
  HTMLCanvasElement.prototype.getContext = function () {
    const shown = this.id === "c";
    return new Proxy(
      { canvas: this, fillText: (s) => words.push(s), drawImage: () => shown && frames++ },
      { get: (t, k) => t[k] ?? (() => {}), set: () => true },
    );
  };
});
afterAll(() => vi.useRealTimers());
beforeEach(close);

it("shows the time at once, before the first signal, and answers ping", async () => {
  await open();
  expect(all("ready")).toHaveLength(1);
  expect(face()).toBe("2104T7 26");
  host("ping", undefined, null);
  expect(all("pong")).toHaveLength(0);
  host("ping");
  expect(all("pong")).toHaveLength(1);
});

it("rests without any timer once the tiles have turned", async () => {
  await open();
  expect(vi.getTimerCount()).toBe(0);
  words = [];
  time(21, 5, 0);
  expect(face()).toBe("2105T7 26");
  expect(vi.getTimerCount()).toBe(1);
  pass(7000);
  expect(vi.getTimerCount()).toBe(0);
});

it("does not lay the whole wall again when only the second changes", async () => {
  await open();
  words = [];
  time(21, 4, 11);
  time(21, 4, 12);
  expect(face()).toBe("");
  expect(vi.getTimerCount()).toBe(1);
  await open({ settings: { ...SETTINGS, seconds: false } });
  time(21, 4, 11);
  expect(vi.getTimerCount()).toBe(0);
});

it("has no timer left after pause, whatever arrives, and catches up on resume", async () => {
  await open();
  time(21, 5, 0);
  pass(200);
  host("pause");
  expect(vi.getTimerCount()).toBe(0);
  words = [];
  time(22, 30, 0);
  cursor(100);
  cursor(120);
  host("settingsChanged", { settings: { ...SETTINGS, glaze: "day" } });
  host("resize", { geometry: { ...GEO, width: 500 } });
  expect(vi.getTimerCount()).toBe(0);
  words = [];
  time(22, 31, 0);
  host("resume");
  expect(face()).toContain("2231");
  pass(8000);
  expect(vi.getTimerCount()).toBe(0);
});

it("ripples when the cursor passes over it, and only then", async () => {
  await open();
  cursor(100, 16);
  expect(vi.getTimerCount()).toBe(0);
  cursor(112, 16);
  expect(vi.getTimerCount()).toBe(1);
  pass(5000);
  expect(vi.getTimerCount()).toBe(0);
  cursor(100, -200, false);
  cursor(300, -200, false);
  expect(vi.getTimerCount()).toBe(0);
  host("settingsChanged", { settings: { ...SETTINGS, ripple: false } });
  cursor(100);
  cursor(112);
  expect(vi.getTimerCount()).toBe(0);
});

it("applies settings right away", async () => {
  await open();
  words = [];
  host("settingsChanged", { settings: { ...SETTINGS, hours: "12", date: false } });
  expect(face()).toBe("904");
  words = [];
  time(0, 7, 0);
  expect(face()).toBe("1207");
  await open({ locale: "en", settings: { ...SETTINGS, glaze: "không có", change: "x" } });
  expect(face()).toBe("2104SA 26");
  expect(all("error")).toHaveLength(0);
});

it("ignores broken signals", async () => {
  await open();
  words = [];
  signal("time", null);
  signal("time", { hour: 99, minute: "x" });
  signal("cursor", { inside: true });
  signal("cursor", null);
  expect(face()).toBe("");
  expect(all("error")).toHaveLength(0);
});
