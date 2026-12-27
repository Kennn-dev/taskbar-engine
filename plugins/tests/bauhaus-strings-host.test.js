// @vitest-environment jsdom
// Phần nói chuyện với host của đàn gảy (main.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/bauhaus-strings/manifest.json";

const sent = [];
let clears = 0;
let canvas;
const GEO = { width: 384, height: 32, taskbarTop: 0, taskbarHeight: 32, overflowAllowed: true, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));

function host(kind, data, source = window, id) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data, id }, source }));
}
const all = (kind) => sent.filter((m) => m.kind === kind);
function mouse(type, x, buttons = 0, button = 0) {
  const e = new MouseEvent(type, { buttons, button });
  Object.defineProperties(e, { offsetX: { value: x }, offsetY: { value: 16 } });
  canvas.dispatchEvent(e);
}
function click(x) {
  mouse("pointerdown", x, 1);
  mouse("pointerup", x);
}
const init = (over = {}) =>
  host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: [], interactive: true, capabilities: ["audio.play"], ...over });

beforeAll(async () => {
  vi.useFakeTimers();
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  const ctx = new Proxy({ clearRect: () => clears++ }, { get: (t, k) => t[k] ?? (() => {}), set: () => true });
  canvas.getContext = () => ctx;
  window.postMessage = (m) => sent.push(m);
  for (const f of ["sound", "strings", "stage", "main"]) await import(`../external/bauhaus-strings/${f}.js`);
});
afterAll(() => vi.useRealTimers());

beforeEach(() => {
  host("pause");
  vi.advanceTimersByTime(2000);
  sent.length = 0;
  init();
  clears = 0;
});

it("answers init and ping, and ignores other senders and malformed messages", () => {
  expect(all("ready")).toHaveLength(1);
  host("ping", undefined, null);
  window.dispatchEvent(new MessageEvent("message", { data: null, source: window }));
  host("toString");
  expect(all("pong")).toHaveLength(0);
  host("ping");
  expect(all("pong")).toHaveLength(1);
});

it("asks the host for the sound of the plucked string, one voice per string", () => {
  click(100);
  click(100);
  click(200);
  const asks = all("request");
  expect(asks.map((m) => m.data.name)).toEqual(["audio.play", "audio.play", "audio.play"]);
  expect(new Set(asks.map((m) => m.id)).size).toBe(3);
  expect(asks[0].data.args.voice).toBe(asks[1].data.args.voice);
  expect(asks[2].data.args.voice).not.toBe(asks[0].data.args.voice);
  const { samples, sampleRate, volume } = asks[0].data.args;
  expect(samples).toBeInstanceOf(Float32Array);
  expect(sampleRate).toBe(44100);
  expect(volume).toBeGreaterThan(0);
  expect(volume).toBeLessThanOrEqual(0.6);
});

it("stays under the host's limit however hard it is strummed", () => {
  for (let k = 0; k < 10; k++) {
    mouse("pointerdown", 20, 1);
    mouse("pointermove", 40, 1);
    mouse("pointermove", 330, 1);
    mouse("pointerup", 330);
    vi.advanceTimersByTime(50);
  }
  expect(all("request").length).toBeLessThanOrEqual(30);
});

it("never asks without the capability or at zero volume, but still moves", () => {
  host("capabilitiesChanged", { capabilities: [] });
  click(100);
  expect(vi.getTimerCount()).toBeGreaterThan(0);
  init({ capabilities: undefined });
  click(100);
  init({ settings: { ...SETTINGS, volume: 0 } });
  click(100);
  expect(all("request")).toHaveLength(0);
});

it("the dancer plays a phrase, and pause cuts it short", () => {
  click(370);
  vi.advanceTimersByTime(3000);
  expect(all("request")).toHaveLength(8);
  sent.length = 0;
  click(370);
  vi.advanceTimersByTime(300);
  host("pause");
  const n = all("request").length;
  vi.advanceTimersByTime(5000);
  expect(all("request")).toHaveLength(n);
});

it("has no timer left after pause, whatever arrives, and runs again after resume", () => {
  click(100);
  host("pause");
  expect(vi.getTimerCount()).toBe(0);
  click(100);
  mouse("pointermove", 150);
  host("settingsChanged", { settings: { ...SETTINGS, strings: 8 } });
  host("resize", { geometry: { ...GEO, width: 400 } });
  host("signal", { name: "system", payload: { theme: "light" } });
  host("result", { ok: false, code: "denied" }, window, "p1");
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  host("destroy");
  expect(vi.getTimerCount()).toBe(0);
});

it("stops drawing once everything is still", () => {
  click(100);
  vi.advanceTimersByTime(4800);
  clears = 0;
  vi.advanceTimersByTime(150);
  expect(clears).toBe(0);
});

it("covers the taskbar only, and gives clicks back when interaction is off", () => {
  host("resize", { geometry: { width: 384, height: 64, taskbarTop: 32, taskbarHeight: 32, overflowAllowed: true, dpr: 1.5 } });
  expect([canvas.width, canvas.height, canvas.style.top]).toEqual([576, 48, "32px"]);
  expect(all("hitRegions").at(-1).data).toEqual([{ x: 0, y: 32, w: 384, h: 32 }]);
  host("interactionChanged", { enabled: false });
  expect(all("hitRegions").at(-1).data).toEqual([]);
  click(100);
  expect(all("request")).toHaveLength(0);
});
