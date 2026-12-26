// @vitest-environment jsdom
// Phần nói chuyện với host của phố neon (main.js), kèm hình vẽ thật chạy trên canvas giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/neon-street/manifest.json";

const sent = [];
const texts = [];
let clears = 0;
let canvas;

const GEO = { width: 480, height: 32, taskbarTop: 0, taskbarHeight: 32, overflowAllowed: false, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));
const LOUD = { level: 0.6, bands: Array(32).fill(0.5) };

function host(kind, data, source = window) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data }, source }));
}
const audio = (payload) => host("signal", { name: "audio", payload });
const last = (kind) => sent.filter((m) => m.kind === kind).at(-1);

beforeAll(async () => {
  vi.useFakeTimers();
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  globalThis.Path2D = class {};
  const gradient = { addColorStop() {} };
  HTMLCanvasElement.prototype.getContext = function () {
    const own = this;
    return new Proxy(
      {
        clearRect: () => own === canvas && clears++,
        createLinearGradient: () => gradient,
        measureText: (t) => ({ width: t.length * 5 }),
        fillText: (t) => texts.push(t),
      },
      { get: (t, k) => t[k] ?? (() => {}), set: () => true },
    );
  };
  window.postMessage = (m) => sent.push(m);
  for (const f of ["pulse", "street", "signs", "paint", "main"]) await import(`../external/neon-street/${f}.js`);
});
afterAll(() => vi.useRealTimers());

beforeEach(() => {
  host("pause");
  sent.length = 0;
  host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: ["audio"], interactive: false });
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
  audio(LOUD);
  audio(null);
  host("settingsChanged", { settings: SETTINGS });
  host("resize", { geometry: GEO });
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  host("destroy");
  expect(vi.getTimerCount()).toBe(0);
});

it("draws more often while music plays, and calms down after it stops", () => {
  const frames = () => {
    clears = 0;
    vi.advanceTimersByTime(1000);
    return clears;
  };
  const calm = frames();
  audio(LOUD);
  frames();
  const lively = frames();
  expect(lively).toBeGreaterThan(calm + 5);
  expect(lively).toBeLessThanOrEqual(31);
  audio({ level: 0, bands: Array(32).fill(0) });
  frames();
  expect(frames()).toBe(calm);
});

it("redraws at once on resize and on settings change, with the new words on the sign", () => {
  host("resize", { geometry: { ...GEO, width: 600 } });
  expect(clears).toBe(1);
  host("settingsChanged", { settings: { ...SETTINGS, sign: "Bình Dân" } });
  expect(clears).toBe(2);
  expect(texts).toContain("Bình Dân");
});

it("draws every palette and any width without errors", () => {
  for (const palette of ["miami", "sunset", "arcade", "unknown"]) {
    for (const width of [1, 40, 300, 1920]) {
      host("settingsChanged", { settings: { ...SETTINGS, palette, sign: width > 100 ? "A" : "", traffic: 5 } });
      host("resize", { geometry: { ...GEO, width } });
      audio(LOUD);
      vi.advanceTimersByTime(8000);
    }
  }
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
