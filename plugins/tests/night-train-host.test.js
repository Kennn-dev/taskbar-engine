// @vitest-environment jsdom
// Phần nói chuyện với host của tàu đêm (main.js), kèm hình vẽ thật chạy trên canvas giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/night-train/manifest.json";

const sent = [];
const texts = [];
let clears = 0;
let canvas;

const GEO = { width: 480, height: 32, taskbarTop: 0, taskbarHeight: 32, overflowAllowed: false, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));

function host(kind, data, source = window) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data }, source }));
}
const time = (hour, minute, second, weekday = 2) => host("signal", { name: "time", payload: { iso: "", hour, minute, second, weekday, timezone: "Asia/Bangkok" } });
const last = (kind) => sent.filter((m) => m.kind === kind).at(-1);

beforeAll(async () => {
  vi.useFakeTimers();
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  HTMLCanvasElement.prototype.getContext = function () {
    const own = this;
    return new Proxy(
      {
        clearRect: () => own === canvas && clears++,
        measureText: (t) => ({ width: t.length * 5 }),
        fillText: (t) => texts.push(t),
      },
      { get: (t, k) => t[k] ?? (() => {}), set: () => true },
    );
  };
  window.postMessage = (m) => sent.push(m);
  for (const f of ["timetable", "light", "landscape", "trains", "folk", "main"]) await import(`../external/night-train/${f}.js`);
});
afterAll(() => vi.useRealTimers());

beforeEach(() => {
  host("pause");
  sent.length = 0;
  host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: ["time"], interactive: false });
  vi.advanceTimersByTime(100);
  texts.length = 0;
  clears = 0;
});

it("answers init and ping, and ignores other senders and malformed messages", () => {
  expect(last("ready")).toEqual({ td: 1, kind: "ready" });
  host("ping", undefined, null);
  window.dispatchEvent(new MessageEvent("message", { data: "ping", source: window }));
  window.dispatchEvent(new MessageEvent("message", { data: null, source: window }));
  expect(last("pong")).toBeUndefined();
  host("ping");
  expect(last("pong")).toEqual({ td: 1, kind: "pong" });
});

it("has no timer left after pause, whatever arrives, and runs again after resume", () => {
  expect(vi.getTimerCount()).toBe(1);
  host("pause");
  expect(vi.getTimerCount()).toBe(0);
  time(10, 0, 0);
  host("signal", { name: "time", payload: null });
  host("settingsChanged", { settings: SETTINGS });
  host("resize", { geometry: GEO });
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  host("destroy");
  expect(vi.getTimerCount()).toBe(0);
});

const frames = (ms = 1000) => {
  clears = 0;
  vi.advanceTimersByTime(ms);
  return clears;
};

it("draws at half speed while no train is moving", () => {
  time(10, 2, 30);
  frames(100);
  const quiet = frames();
  time(8, 0, 3);
  frames(100);
  const running = frames();
  expect(quiet).toBeLessThanOrEqual(16);
  expect(running).toBeGreaterThan(quiet + 8);
});

it("follows the clock it is given, also when it jumps, and starts over from the real time after a pause", () => {
  time(22, 26, 1);
  frames(200);
  expect(texts).toContain("22:30");
  texts.length = 0;
  time(7, 41, 0);
  frames(200);
  expect(texts).toContain("07:45");
  host("pause");
  vi.setSystemTime(new Date(2026, 11, 26, 13, 31, 0));
  texts.length = 0;
  host("resume");
  frames(200);
  expect(texts).toContain("13:35");
  expect(texts).not.toContain("07:45");
});

it("redraws at once on resize and on settings change, with the new station name", () => {
  host("resize", { geometry: { ...GEO, width: 600 } });
  expect(clears).toBe(1);
  host("settingsChanged", { settings: { ...SETTINGS, station: "Ga Đà Lạt" } });
  expect(clears).toBe(2);
  expect(texts).toContain("Ga Đà Lạt");
});

it("hides the board when asked", () => {
  host("settingsChanged", { settings: { ...SETTINGS, board: false } });
  texts.length = 0;
  frames();
  expect(texts.filter((t) => /^\d\d:\d\d$/.test(t))).toEqual([]);
});

it("draws every train at every kind of hour and any width without errors", () => {
  for (const width of [1, 40, 230, 540, 1920]) {
    host("resize", { geometry: { ...GEO, width } });
    for (let hour = 0; hour < 24; hour++) {
      for (const minute of [59, 4, 9, 14, 19]) {
        time(hour, minute, 45);
        frames(300);
        time(hour, minute, 59);
        frames(300);
      }
    }
  }
  host("settingsChanged", { settings: null });
  expect(last("error")).toBeUndefined();
});

it("covers exactly the taskbar, sharp on scaled screens", () => {
  host("resize", { geometry: { width: 481, height: 96, taskbarTop: 48, taskbarHeight: 48, overflowAllowed: true, dpr: 1.5 } });
  expect([canvas.width, canvas.height]).toEqual([722, 72]);
  expect(canvas.style.top).toBe("48px");
  expect(canvas.style.height).toBe("48px");
});

it("never asks for clicks", () => {
  vi.advanceTimersByTime(5000);
  expect(last("hitRegions")).toBeUndefined();
  expect(manifest.interactive).toBeUndefined();
});
