// @vitest-environment jsdom
// Rối nước nói chuyện với host (main.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/water-puppets/manifest.json";

const GEO = { width: 556, height: 32, taskbarTop: 0, taskbarHeight: 32, overflowAllowed: false, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));
const sent = [];
const words = [];
let clears = 0;
let canvas;

function host(kind, data, source = window) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data }, source }));
}
const all = (kind) => sent.filter((m) => m.kind === kind);
const said = (text) => words.includes(text);
const click = (x) => canvas.dispatchEvent(new MouseEvent("pointerdown", { clientX: x, clientY: 16, button: 0 }));

beforeAll(async () => {
  vi.useFakeTimers();
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  const ctx = new Proxy(
    { measureText: (s) => ({ width: s.length * 6 }), fillText: (s) => words.push(s), clearRect: () => clears++ },
    { get: (t, k) => t[k] ?? (() => {}), set: () => true },
  );
  HTMLCanvasElement.prototype.getContext = () => ctx;
  window.postMessage = (m) => sent.push(m);
  for (const f of ["puppets", "scenes", "show", "stage", "main"]) await import(`../external/water-puppets/${f}.js`);
});
afterAll(() => vi.useRealTimers());

beforeEach(() => {
  host("pause");
  vi.setSystemTime(new Date(2027, 0, 2, 9, 10));
  host("init", { settings: { ...SETTINGS, every: "off" }, geometry: GEO, locale: "vi", signals: [], interactive: true });
  vi.advanceTimersByTime(60_000); // tích của test trước diễn cho xong
  host("settingsChanged", { settings: SETTINGS });
  vi.advanceTimersByTime(200);
  sent.length = words.length = 0;
});

it("answers init and ping, and ignores other senders and malformed messages", () => {
  host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: [], interactive: true });
  expect(all("ready")).toHaveLength(1);
  host("ping", undefined, null);
  window.dispatchEvent(new MessageEvent("message", { data: null, source: window }));
  expect(all("pong")).toHaveLength(0);
  host("ping");
  expect(all("pong")).toHaveLength(1);
});

it("has no timer left after pause, whatever arrives, and runs again after resume", () => {
  host("pause");
  click(20);
  host("settingsChanged", { settings: { ...SETTINGS, paper: "do" } });
  host("resize", { geometry: { ...GEO, width: 400 } });
  host("interactionChanged", { enabled: false });
  host("interactionChanged", { enabled: true });
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
});

it("draws less often between shows than during one", () => {
  const count = (ms) => {
    clears = 0;
    vi.advanceTimersByTime(ms);
    return clears;
  };
  expect(count(2000)).toBeLessThan(30);
  click(20);
  vi.advanceTimersByTime(1000);
  expect(count(2000)).toBeGreaterThan(40);
});

it("greets, then plays the hourly scene at the full hour", () => {
  vi.setSystemTime(new Date(2027, 0, 2, 9, 59, 50));
  vi.advanceTimersByTime(13_000);
  expect(said("BÀ CON!")).toBe(true);
  vi.advanceTimersByTime(8000);
  expect(said("ẾCH")).toBe(true); // 10 giờ: tích thứ ba
});

it("calls a scene from the pavilion or the board, but not from the water", () => {
  click(250);
  vi.advanceTimersByTime(3000);
  expect(said("BÀ CON!")).toBe(false);
  click(530);
  vi.advanceTimersByTime(3000);
  expect(said("BÀ CON!")).toBe(true);
});

it("tells when the next show is, and offers a click only when clicks are on", () => {
  vi.advanceTimersByTime(15_000);
  expect(said("10:00")).toBe(true);
  expect(said("XEM NGAY")).toBe(true);
  host("interactionChanged", { enabled: false });
  expect(all("hitRegions").at(-1).data).toEqual([]);
  words.length = 0;
  vi.advanceTimersByTime(15_000);
  expect(said("XEM NGAY")).toBe(false);
  click(530);
  vi.advanceTimersByTime(3000);
  expect(said("BÀ CON!")).toBe(false);
});

it("takes clicks exactly on the sheet, also in a very narrow or very wide place", () => {
  host("interactionChanged", { enabled: false });
  host("interactionChanged", { enabled: true });
  expect(all("hitRegions").at(-1).data).toEqual([{ x: 0, y: 0, w: 556, h: 32 }]);
  host("resize", { geometry: { ...GEO, width: 1900 } });
  expect(all("hitRegions").at(-1).data[0].w).toBe(58 + 620 + 68);
  host("resize", { geometry: { ...GEO, width: 138 } });
  const [r] = all("hitRegions").at(-1).data;
  expect(r.w).toBeCloseTo(138);
  expect(r.y + r.h).toBeLessThanOrEqual(32);
});
