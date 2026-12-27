// @vitest-environment jsdom
// Phần nói chuyện với host của đĩa than (main.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/vinyl-player/manifest.json";

const sent = [];
let canvas;
const GEO = { width: 540, height: 72, taskbarTop: 40, taskbarHeight: 32, overflowAllowed: true, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));
const SONG = {
  supported: true, status: "playing", title: "A", artist: "X", album: null, cover: null,
  position: 5, duration: 200, updatedAt: 0, canToggle: true, canNext: true, canPrevious: false,
};

const host = (kind, data, source = window, id) =>
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data, id }, source }));
const signal = (name, payload) => host("signal", { name, payload });
const all = (kind) => sent.filter((m) => m.kind === kind);
const last = (kind) => all(kind).at(-1);
function click(x, y) {
  const ev = new MouseEvent("pointerdown", { button: 0, bubbles: true });
  Object.defineProperties(ev, { offsetX: { value: x }, offsetY: { value: y } });
  canvas.dispatchEvent(ev);
}
const middle = (r) => [r.x + r.w / 2 - parseFloat(canvas.style.left), r.y + r.h / 2 - parseFloat(canvas.style.top)];

beforeAll(async () => {
  vi.useFakeTimers();
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  const paint = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get: (t, k) => t[k] ?? (k === "measureText" ? (s) => ({ width: s.length * 6 }) : () => paint),
    set: () => true,
  });
  HTMLCanvasElement.prototype.getContext = () => ctx;
  window.postMessage = (m) => sent.push(m);
  await import("../external/vinyl-player/deck.js");
  await import("../external/vinyl-player/hifi.js");
  await import("../external/vinyl-player/main.js");
});
afterAll(() => vi.useRealTimers());

function init(over = {}) {
  host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: [], interactive: true, capabilities: ["media.control"], ...over });
}
beforeEach(() => {
  host("pause");
  signal("media.nowPlaying", { supported: true, status: "stopped" });
  signal("audio", { level: 0, bands: [] });
  init({ capabilities: [] });
  vi.advanceTimersByTime(20000);
  sent.length = 0;
  init();
});

it("answers init and ping, and ignores other senders and malformed messages", () => {
  expect(last("ready")).toEqual({ td: 1, kind: "ready" });
  host("ping", undefined, null);
  for (const bad of ["ping", null, { td: 2, kind: "ping" }]) {
    window.dispatchEvent(new MessageEvent("message", { data: bad, source: window }));
  }
  expect(last("pong")).toBeUndefined();
  host("ping");
  expect(last("pong")).toEqual({ td: 1, kind: "pong" });
});

it("sleeps when nothing plays, and wakes for a song", () => {
  vi.advanceTimersByTime(3000);
  expect(vi.getTimerCount()).toBe(0);
  signal("media.nowPlaying", SONG);
  vi.advanceTimersByTime(3000);
  expect(vi.getTimerCount()).toBe(1);
});

it("has no timer after pause, whatever arrives, and runs again after resume", () => {
  signal("media.nowPlaying", SONG);
  host("pause");
  signal("media.nowPlaying", { ...SONG, title: "B" });
  signal("audio", { level: 0.5, bands: [] });
  host("settingsChanged", { settings: SETTINGS });
  host("resize", { geometry: GEO });
  host("result", { ok: false, code: "denied" });
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  host("destroy");
  expect(vi.getTimerCount()).toBe(0);
});

it("asks the host for the action under the pointer, with a fresh id each time", () => {
  signal("media.nowPlaying", SONG);
  const [disc, prev, play, next] = last("hitRegions").data;
  click(...middle(disc));
  click(...middle(play));
  click(...middle(next));
  click(...middle(prev)); // app nhạc không nhận "bài trước"
  expect(all("request").map((m) => m.data)).toEqual(
    ["toggle", "toggle", "next"].map((action) => ({ name: "media.control", args: { action } })),
  );
  expect(new Set(all("request").map((m) => m.id)).size).toBe(3);
});

it("asks for clicks only on the record and keys, inside the instance, and only when it can act", () => {
  const rects = last("hitRegions").data;
  expect(rects).toHaveLength(4);
  for (const r of rects) {
    expect(Math.min(r.w, r.h)).toBeGreaterThanOrEqual(24);
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.x + r.w).toBeLessThanOrEqual(GEO.width);
    expect(r.y).toBeGreaterThanOrEqual(GEO.taskbarTop);
    expect(r.y + r.h).toBeLessThanOrEqual(GEO.height);
  }
  host("interactionChanged", { enabled: false });
  expect(last("hitRegions").data).toEqual([]);
  host("interactionChanged", { enabled: true });
  expect(last("hitRegions").data).toHaveLength(4);
  host("capabilitiesChanged", { capabilities: [] });
  expect(last("hitRegions").data).toEqual([]);
  click(100, 12);
  expect(all("request")).toEqual([]);
});

it("works on a host that has none of the new parts", () => {
  host("init", { settings: SETTINGS, geometry: GEO, locale: "en", signals: ["audio"], interactive: true });
  expect(last("hitRegions").data).toEqual([]);
  signal("audio", { level: 0.5, bands: Array(32).fill(0.5) });
  vi.advanceTimersByTime(2000);
  expect(vi.getTimerCount()).toBe(1);
  expect(all("error")).toEqual([]);
});

it.each([120, 200, 300, 420, 1900])("fits an area %i px wide", (width) => {
  host("resize", { geometry: { ...GEO, width } });
  expect(parseFloat(canvas.style.left) + parseFloat(canvas.style.width)).toBeLessThanOrEqual(width + 1);
  host("settingsChanged", { settings: { ...SETTINGS, align: "right", meters: false } });
  expect(parseFloat(canvas.style.left) + parseFloat(canvas.style.width)).toBeLessThanOrEqual(width + 1);
});
