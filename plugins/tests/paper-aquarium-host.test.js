// @vitest-environment jsdom
// Phần nói chuyện với host của bể cá (main.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

const GEO = { width: 480, height: 48, taskbarTop: 16, taskbarHeight: 32, overflowAllowed: false, dpr: 1.5 };
const SETTINGS = { fish: 6, school: true, paper: "auto", sleep: true, anywhere: true };
const sent = [];
let draws = 0;
let canvas;

function host(kind, data, source = window) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data }, source }));
}
const last = (kind) => sent.filter((m) => m.kind === kind).at(-1);

beforeAll(async () => {
  vi.useFakeTimers();
  Object.defineProperty(window, "screen", { value: { width: 1920 }, configurable: true });
  const ctx = () => new Proxy({ createLinearGradient: () => ({ addColorStop() {} }), drawImage: () => draws++ }, { get: (t, k) => t[k] ?? (() => {}), set: () => true });
  HTMLCanvasElement.prototype.getContext = ctx;
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  window.postMessage = (m) => sent.push(m);
  for (const f of ["tank", "paper", "main"]) await import(`../external/paper-aquarium/${f}.js`);
});
afterAll(() => vi.useRealTimers());

beforeEach(() => {
  host("pause");
  sent.length = 0;
  vi.setSystemTime(new Date(2027, 0, 1, 12));
  host("interactionChanged", { enabled: false });
  host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: ["cursor"], interactive: true });
});

it("gets ready, sizes the canvas in device pixels and keeps drawing", () => {
  expect(last("ready")).toBeTruthy();
  expect([canvas.width, canvas.height, canvas.style.top]).toEqual([720, 48, "16px"]);
  draws = 0;
  vi.advanceTimersByTime(1000);
  expect(draws).toBeGreaterThan(50);
});

it("leaves no timer running after pause, and runs again after resume", () => {
  host("pause");
  expect(vi.getTimerCount()).toBe(0);
  host("settingsChanged", { settings: SETTINGS });
  host("resize", { geometry: { ...GEO, width: 300 } });
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
});

it("answers ping and ignores messages from strangers", () => {
  host("ping");
  expect(last("pong")).toBeTruthy();
  host("pause", undefined, null);
  expect(vi.getTimerCount()).toBe(1);
});

it("takes clicks on the whole tank when it is narrow", () => {
  expect(last("hitRegions").data).toEqual([{ x: 0, y: 16, w: 480, h: 32 }]);
});

it("takes clicks only on the boat when the tank covers most of the taskbar, or when asked to", () => {
  host("resize", { geometry: { ...GEO, width: 1920 } });
  expect(last("hitRegions").data[0].w).toBeLessThan(30);
  host("resize", { geometry: GEO });
  host("settingsChanged", { settings: { ...SETTINGS, anywhere: false } });
  const [r] = last("hitRegions").data;
  expect(r.w).toBeLessThan(30);
  expect(r.w).toBeGreaterThanOrEqual(24);
  expect(r.x).toBeGreaterThanOrEqual(0);
});

it("gives up its click area when interaction is turned off", () => {
  host("interactionChanged", { enabled: false });
  expect(last("hitRegions").data).toEqual([]);
});

it("survives a cursor signal, a click and odd settings", () => {
  host("signal", { name: "cursor", payload: { x: 100, y: 30, vx: 900, vy: 0, inside: true } });
  canvas.dispatchEvent(new MouseEvent("pointerdown", { button: 0, clientX: 200, clientY: 30 }));
  host("settingsChanged", { settings: { fish: "abc", paper: "không có" } });
  host("settingsChanged", {});
  vi.advanceTimersByTime(3000);
  expect(last("error")).toBeUndefined();
  expect(vi.getTimerCount()).toBe(1);
});
