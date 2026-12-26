// @vitest-environment jsdom
// Phần nói chuyện với host của đảo thời tiết (main.js), chạy với DOM giả, mạng giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/weather-island/manifest.json";

const sent = [];
const texts = [];
let clears = 0;
let canvas;
let saved;
const GEO = { width: 230, height: 32, taskbarTop: 0, taskbarHeight: 32, overflowAllowed: true, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));
const reply = (temp) => ({ ok: true, json: async () => ({ utc_offset_seconds: 25200, current: { temperature_2m: temp, weather_code: 1 } }) });

function host(kind, data, id, source = window) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data, id }, source }));
}
const all = (kind) => sent.filter((m) => m.kind === kind);
const tick = (ms) => vi.advanceTimersByTimeAsync(ms);
const init = (settings = SETTINGS) => host("init", { settings, geometry: GEO, locale: "vi", signals: ["cursor"], interactive: false });

beforeAll(async () => {
  vi.useFakeTimers();
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  const ctx = new Proxy({ clearRect: () => clears++, fillText: (t) => texts.push(t) }, { get: (t, k) => t[k] ?? (() => {}), set: () => true });
  HTMLCanvasElement.prototype.getContext = () => ctx;
  window.postMessage = (m) => {
    sent.push(m);
    if (m.kind === "storageSet") saved = m.data.value;
    if (m.kind === "storageGet") queueMicrotask(() => host("storageResult", { ok: true, value: saved }, m.id));
  };
  for (const f of ["cities", "weather", "feed", "poly", "island", "main"]) await import(`../external/weather-island/${f}.js`);
});
afterAll(() => vi.useRealTimers());

beforeEach(async () => {
  host("pause");
  saved = undefined;
  sent.length = 0;
  // Plugin còn nhớ lần đọc của test trước: cho nó cũ đi.
  vi.setSystemTime(Date.now() + 20 * 60_000);
  globalThis.fetch = vi.fn(async () => reply(24));
  init();
  await tick(200);
  texts.length = 0;
  clears = 0;
});

it("is ready at once, answers ping, and ignores other senders and malformed messages", () => {
  expect(all("ready")).toHaveLength(1);
  host("ping", undefined, undefined, null);
  window.dispatchEvent(new MessageEvent("message", { data: null, source: window }));
  host("toString");
  expect(all("pong")).toHaveLength(0);
  host("ping");
  expect(all("pong")).toHaveLength(1);
});

it("fetches the chosen city without cookies or referrer, saves it, and shows it", async () => {
  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, opt] = fetch.mock.calls[0];
  expect(url).toMatch(/^https:\/\/api\.open-meteo\.com\/v1\/forecast\?latitude=21\.03&longitude=105\.85&/);
  expect(opt).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
  expect(saved.key).toBe("ha-noi");
  await tick(100);
  expect(texts.at(-1)).toBe("24°");
  host("signal", { name: "cursor", payload: { x: 100, y: 10, vx: 0, vy: 0, inside: true } });
  await tick(100);
  expect(texts.at(-1)).toBe("Hà Nội 24°");
  host("signal", { name: "cursor", payload: { x: 900, y: 10, vx: 0, vy: 0, inside: false } });
});

it("has no timer and no network left after pause, whatever arrives, and runs again after resume", async () => {
  host("pause");
  expect(vi.getTimerCount()).toBe(0);
  host("settingsChanged", { settings: { ...SETTINGS, city: "paris" } });
  host("resize", { geometry: { ...GEO, width: 200 } });
  host("signal", { name: "cursor", payload: null });
  await tick(60 * 60_000);
  expect(vi.getTimerCount()).toBe(0);
  expect(fetch).toHaveBeenCalledTimes(1);
  host("resume");
  host("resume");
  await tick(100);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[1][0]).toContain("latitude=48.86");
  host("destroy");
  expect(vi.getTimerCount()).toBe(0);
});

it("waits until typing stops before asking about new coordinates", async () => {
  for (const coords of ["4", "48", "48.8", "48.8, 2", "48.8, 2.3"]) {
    host("settingsChanged", { settings: { ...SETTINGS, city: "custom", coords } });
    await tick(150);
  }
  expect(fetch).toHaveBeenCalledTimes(1);
  await tick(1000);
  expect(fetch).toHaveBeenCalledTimes(2);
  host("settingsChanged", { settings: { ...SETTINGS, city: "custom", coords: "??" } });
  expect(texts.at(-1)).toBe("Sai tọa độ");
});

it("still shows the island when the network and the storage both fail", async () => {
  host("pause");
  saved = undefined;
  globalThis.fetch = vi.fn(async () => ({ ok: false, status: 500 }));
  init({ ...SETTINGS, city: "tokyo" });
  await tick(300);
  expect(texts.at(-1)).toBe("—°");
  expect(all("error")).toHaveLength(0);
});

it("covers the taskbar only and redraws at once on resize and settings change", () => {
  host("resize", { geometry: { width: 230, height: 64, taskbarTop: 32, taskbarHeight: 32, overflowAllowed: true, dpr: 1.5 } });
  expect([canvas.width, canvas.height, canvas.style.top]).toEqual([345, 48, "32px"]);
  expect(clears).toBeGreaterThan(0);
  clears = 0;
  host("settingsChanged", { settings: { ...SETTINGS, temperature: false } });
  expect(clears).toBeGreaterThan(0);
  expect(all("hitRegions")).toHaveLength(0);
});
