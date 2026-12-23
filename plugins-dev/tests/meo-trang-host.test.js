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
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  const ctx = new Proxy(
    { clearRect: () => draws++, measureText: () => ({ width: 20 }) },
    { get: (t, k) => t[k] ?? (() => {}), set: () => true },
  );
  canvas.getContext = () => ctx;
  window.postMessage = (m) => sent.push(m);
  await import("../meo-trang/sprites.js");
  await import("../meo-trang/brain.js");
  await import("../meo-trang/main.js");
});
afterAll(() => vi.useRealTimers());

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
