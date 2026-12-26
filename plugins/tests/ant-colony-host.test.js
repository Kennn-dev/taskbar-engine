// @vitest-environment jsdom
// Phần nói chuyện với host của đàn kiến (main.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/ant-colony/manifest.json";

const sent = [];
let canvas;
let texts = [];
const GEO = { width: 540, height: 72, taskbarTop: 40, taskbarHeight: 32, overflowAllowed: true, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));

const host = (kind, data, source = window, id) =>
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data, id }, source }));
const signal = (name, payload) => host("signal", { name, payload });
const all = (kind) => sent.filter((m) => m.kind === kind);
const last = (kind) => all(kind).at(-1);

beforeAll(async () => {
  vi.useFakeTimers();
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  const paint = { addColorStop() {} };
  const ctx = new Proxy({ fillText: (s) => texts.push(s) }, { get: (t, k) => t[k] ?? (() => paint), set: () => true });
  HTMLCanvasElement.prototype.getContext = () => ctx;
  window.postMessage = (m) => sent.push(m);
  await import("../external/ant-colony/colony.js");
  await import("../external/ant-colony/pen.js");
  await import("../external/ant-colony/main.js");
});
afterAll(() => vi.useRealTimers());

const init = () => host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: [], interactive: true });

it("does not save before the old save has been read, and keeps it when reading fails", () => {
  init();
  host("storageResult", { ok: false, error: "x" }, window, last("storageGet").id);
  vi.advanceTimersByTime(60000);
  host("pause");
  expect(all("storageSet")).toEqual([]);
});

it("restores the page and saves it again on pause", () => {
  init();
  host("storageResult", { ok: true, value: { v: 1, page: 4, dug: 0.7, seed: 99, mound: 5 } }, window, "lạ");
  host("storageResult", { ok: true, value: { v: 1, page: 4, dug: 0.7, seed: 99, mound: 5 } }, window, last("storageGet").id);
  vi.advanceTimersByTime(500);
  host("pause");
  const saved = last("storageSet").data;
  expect(saved.key).toBe("nest");
  expect(saved.value).toMatchObject({ v: 1, page: 4, seed: 99 });
  expect(saved.value.dug).toBeCloseTo(0.7, 1);
});

beforeEach(() => {
  host("pause");
  sent.length = 0;
  texts = [];
});

it("answers init and ping, and ignores other senders and malformed messages", () => {
  init();
  expect(last("ready")).toEqual({ td: 1, kind: "ready" });
  host("ping", undefined, null);
  for (const bad of ["ping", null, { td: 2, kind: "ping" }]) {
    window.dispatchEvent(new MessageEvent("message", { data: bad, source: window }));
  }
  expect(last("pong")).toBeUndefined();
  host("ping");
  expect(last("pong")).toEqual({ td: 1, kind: "pong" });
});

it("has no timer after pause, whatever arrives, and runs again after resume", () => {
  init();
  host("pause");
  signal("sys.load", { supported: true, cpu: 0.9, memory: 0.5 });
  signal("system", { theme: "light" });
  signal("system", null);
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

it("writes the load in the margin only when it knows it, and only when asked to", () => {
  init();
  signal("sys.load", { supported: false, cpu: 0, memory: 0 });
  texts = [];
  vi.advanceTimersByTime(300);
  expect(texts.join()).not.toMatch(/%/);
  signal("sys.load", { supported: true, cpu: 0.42, memory: 0.5 });
  vi.advanceTimersByTime(300);
  expect(texts).toContain("42%");
  host("settingsChanged", { settings: { ...SETTINGS, note: false } });
  texts = [];
  vi.advanceTimersByTime(300);
  expect(texts).toEqual([]);
});

it("takes clicks on the paper only while feeding is allowed", () => {
  init();
  host("interactionChanged", { enabled: false });
  expect(last("hitRegions").data).toEqual([]);
  host("interactionChanged", { enabled: true });
  expect(last("hitRegions").data).toEqual([{ x: 0, y: 40, w: 540, h: 32 }]);
  host("settingsChanged", { settings: { ...SETTINGS, crumbs: false } });
  expect(last("hitRegions").data).toEqual([]);
});

it("covers the taskbar and a little above it, never more than there is", () => {
  init();
  expect(parseFloat(canvas.style.top) + parseFloat(canvas.style.height)).toBe(72);
  expect(parseFloat(canvas.style.height)).toBe(43);
  host("resize", { geometry: { ...GEO, height: 32, taskbarTop: 0 } });
  expect([canvas.style.top, canvas.style.height]).toEqual(["0px", "32px"]);
});
