// @vitest-environment jsdom
// Phần nói chuyện với host của plugin tuyết (main.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../builtin/weather-fall/manifest.json";

const sent = [];
const fills = [];
let clears = 0;
let canvas;

const GEO = { width: 480, height: 48, taskbarTop: 0, taskbarHeight: 48, overflowAllowed: true, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));

function host(kind, data, source = window) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data }, source }));
}
const last = (kind) => sent.filter((m) => m.kind === kind).at(-1);

beforeAll(async () => {
  vi.useFakeTimers();
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  const ctx = new Proxy(
    { clearRect: () => clears++ },
    {
      get: (t, k) => t[k] ?? (() => {}),
      set: (_, k, v) => (k === "fillStyle" && fills.push(v), true),
    },
  );
  canvas.getContext = () => ctx;
  window.postMessage = (m) => sent.push(m);
  await import("../builtin/weather-fall/snow.js");
  await import("../builtin/weather-fall/main.js");
});
afterAll(() => vi.useRealTimers());

beforeEach(() => {
  host("pause");
  sent.length = 0;
  host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: ["cursor"], interactive: false });
  vi.advanceTimersByTime(100);
  fills.length = 0;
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
  host("signal", { name: "cursor", payload: { x: 10, y: 20, vx: 500, vy: 0, inside: true } });
  host("signal", { name: "cursor", payload: null });
  host("settingsChanged", { settings: SETTINGS });
  host("resize", { geometry: GEO });
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  host("destroy");
  expect(vi.getTimerCount()).toBe(0);
});

it("redraws at once on resize and settings change", () => {
  host("resize", { geometry: { ...GEO, width: 600 } });
  expect(clears).toBe(1);
  host("settingsChanged", { settings: { ...SETTINGS, color: "#ffcc00" } });
  expect(clears).toBe(2);
  expect(fills).toContain("#ffcc00");
});

it("covers exactly the taskbar, sharp on scaled screens, also when there is room above it", () => {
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
