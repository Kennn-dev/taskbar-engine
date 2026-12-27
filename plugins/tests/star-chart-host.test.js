// @vitest-environment jsdom
// Phần nói chuyện với host của bản đồ sao (main.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/star-chart/manifest.json";

const sent = [];
const texts = [];
let clears = 0;
let canvas;
let disk = {};
let mute = false;

const GEO = { width: 1000, height: 32, taskbarTop: 0, taskbarHeight: 32, overflowAllowed: false, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));

function host(kind, data, source = window, id) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data, id }, source }));
}
const last = (kind) => sent.filter((m) => m.kind === kind).at(-1);
const mouse = (type, x, y) => canvas.dispatchEvent(new MouseEvent(type, { button: 0, clientX: x, clientY: y }));

/** Chỗ một ngôi sao trên màn hình, tính lại độc lập với main.js. */
function star(id, i) {
  const S = globalThis.StarSky;
  const s = S.BY_ID.get(id);
  const here = S.along(S.starHour(Date.now(), -new Date().getTimezoneOffset()));
  return [20 + (120 + 440 - 4) / 2 + S.arc(here, s.along) + s.stars[i].x, 16 + s.stars[i].y];
}
const click = (id, i) => {
  mouse("pointerdown", ...star(id, i));
  mouse("pointerup", ...star(id, i));
  vi.advanceTimersByTime(60);
};

function open(atlas, over = {}) {
  host("pause");
  disk = atlas ? { atlas } : {};
  sent.length = texts.length = 0;
  host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: [], interactive: true, ...over });
  vi.advanceTimersByTime(500);
}

beforeAll(async () => {
  vi.useFakeTimers();
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  HTMLCanvasElement.prototype.getContext = () =>
    new Proxy(
      { clearRect: () => clears++, measureText: (s) => ({ width: s.length * 5 }), fillText: (s) => texts.push(s) },
      { get: (t, k) => t[k] ?? (() => {}), set: () => true },
    );
  window.postMessage = (m) => {
    sent.push(m);
    if (mute) return;
    if (m.kind === "storageSet") disk[m.data.key] = m.data.value;
    if (m.kind.startsWith("storage")) host("storageResult", { ok: true, value: disk[m.data.key], scope: m.data.scope }, window, m.id);
  };
  for (const f of ["sky", "figures", "engrave", "game", "main"]) await import(`../external/star-chart/${f}.js`);
});
afterAll(() => vi.useRealTimers());
beforeEach(() => {
  mute = false;
  // Chọn giờ sao có Orion ở chính nam, ở múi giờ nào chạy test cũng vậy.
  const S = globalThis.StarSky;
  let t = Date.UTC(2026, 11, 26, 12);
  while (Math.abs(S.starHour(t, -new Date(t).getTimezoneOffset()) - S.BY_ID.get("ori").ra) > 0.1) t += 300_000;
  vi.setSystemTime(t);
  open(null);
});

it("answers init and ping, and ignores other senders and malformed messages", () => {
  expect(last("ready")).toBeTruthy();
  host("ping", undefined, null);
  window.dispatchEvent(new MessageEvent("message", { data: null, source: window }));
  expect(last("pong")).toBeUndefined();
  host("ping");
  expect(last("pong")).toEqual({ td: 1, kind: "pong" });
});

it("has no timer left after pause, whatever arrives, and runs once after resume", () => {
  host("pause");
  host("settingsChanged", { settings: SETTINGS });
  host("resize", { geometry: GEO });
  host("interactionChanged", { enabled: true });
  mouse("pointermove", 300, 16);
  mouse("pointerdown", 300, 16);
  mouse("pointerup", 300, 16);
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  host("destroy");
  expect(vi.getTimerCount()).toBe(0);
});

it("links star after star, saves each link at once, and engraves the finished figure", () => {
  const { edges } = globalThis.StarSky.BY_ID.get("ori");
  click("ori", edges[0][0]);
  click("ori", edges[0][1]);
  expect(disk.atlas.links).toEqual({ ori: [0] });
  for (const [a, b] of edges.slice(1)) {
    click("ori", a);
    click("ori", b);
  }
  expect(disk.atlas.found.ori).toBeGreaterThan(0);
  expect(disk.atlas.links).toEqual({});
  vi.advanceTimersByTime(300);
  expect(texts).toContain("Lạp Hộ");
});

it("ignores a link that is not part of the figure", () => {
  click("ori", 0);
  click("ori", 5);
  expect(disk.atlas).toBeUndefined();
});

it("links by dragging from star to star too", () => {
  mouse("pointerdown", ...star("ori", 0));
  mouse("pointermove", ...star("ori", 1));
  mouse("pointerup", ...star("ori", 1));
  vi.advanceTimersByTime(60);
  expect(disk.atlas.links).toEqual({ ori: [0] });
});

it("keeps what another instance found, and its own links when the host is slow to answer", () => {
  mute = true;
  click("ori", 0);
  click("ori", 1);
  mute = false;
  disk = { atlas: { schemaVersion: 1, found: { leo: 5 }, links: {} } };
  vi.advanceTimersByTime(130_000);
  expect(disk.atlas).toMatchObject({ found: { leo: 5 }, links: { ori: [0] } });
});

it("turns the sky from the cartouche and comes back to the real hour by itself", () => {
  const [x, y] = star("ori", 0);
  mouse("pointerdown", 40, 16);
  mouse("pointerup", 40, 16);
  mouse("pointerleave", 0, 0);
  vi.advanceTimersByTime(3000);
  mouse("pointerdown", x, y);
  mouse("pointerup", x, y);
  vi.advanceTimersByTime(60);
  expect(disk.atlas).toBeUndefined();
  mouse("pointerleave", 0, 0);
  vi.advanceTimersByTime(45_000);
  click("ori", 0);
  click("ori", 1);
  expect(disk.atlas.links).toEqual({ ori: [0] });
});

it("takes clicks only while interaction is on, over exactly its own plate", () => {
  open(null, { interactive: false });
  expect(last("hitRegions")).toBeUndefined();
  expect(texts).toContain("cần bật click");
  click("ori", 0);
  click("ori", 1);
  expect(disk.atlas).toBeUndefined();
  host("interactionChanged", { enabled: true });
  expect(last("hitRegions").data).toEqual([{ x: 20, y: 0, w: 440, h: 32 }]);
  host("interactionChanged", { enabled: false });
  expect(last("hitRegions").data).toEqual([]);
});

it("redraws at once on resize and settings, and stays inside a narrow or tall instance", () => {
  for (const [place, width] of [["left", 1000], ["center", 170], ["right", 320]]) {
    host("settingsChanged", { settings: { ...SETTINGS, place } });
    clears = 0;
    host("resize", { geometry: { width, height: 96, taskbarTop: 48, taskbarHeight: 48, overflowAllowed: true, dpr: 1.25 } });
    expect(clears).toBeGreaterThan(0);
    expect(canvas.height).toBe(60);
    expect(canvas.style.top).toBe("48px");
    expect(parseFloat(canvas.style.left) + parseFloat(canvas.style.width)).toBeLessThanOrEqual(width + 0.01);
    vi.advanceTimersByTime(1000);
  }
});

it("draws only a few times a second while nothing happens", () => {
  vi.spyOn(Math, "random").mockReturnValue(0.99);
  vi.advanceTimersByTime(3000);
  clears = 0;
  vi.advanceTimersByTime(10_000);
  expect(clears).toBeLessThan(110);
  vi.restoreAllMocks();
});
