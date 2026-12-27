// @vitest-environment jsdom
// Phần nói chuyện với host của khung thêu (main.js, save.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/embroidery-hoop/manifest.json";

const sent = [];
const texts = [];
let clears = 0;
let canvas;
let disk = {};
let mute = false;

const GEO = { width: 1000, height: 32, taskbarTop: 0, taskbarHeight: 32, overflowAllowed: false, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));
const NOON = new Date(2026, 11, 27, 14, 30);
const LEFT = 20;
const [HOOP, SPOOL, BASKET, STORK] = [70, 178, 240, 156];

function host(kind, data, source = window, id) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data, id }, source }));
}
const last = (kind) => sent.filter((m) => m.kind === kind).at(-1);
const mouse = (type, x) => canvas.dispatchEvent(new MouseEvent(type, { button: 0, clientX: LEFT + x, clientY: 16 }));
const click = (x) => {
  mouse("pointerdown", x);
  vi.advanceTimersByTime(60);
};
const fox = (over = {}) => ({ schemaVersion: 1, today: { day: "2026-12-27", motif: "fox", extra: 0, dye: [], ...over }, pieces: [{ day: "2026-12-25", motif: "tea", dye: [] }, { day: "2026-12-26", motif: "lotus", dye: [] }] });

function open(sewing, over = {}) {
  host("pause");
  disk = sewing ? { sewing } : {};
  sent.length = texts.length = 0;
  host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: [], interactive: true, ...over });
  vi.advanceTimersByTime(500);
}

beforeAll(async () => {
  vi.useFakeTimers({ now: NOON });
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  HTMLCanvasElement.prototype.getContext = () =>
    new Proxy(
      { clearRect: () => clears++, measureText: (s) => ({ width: s.length * 6 }), fillText: (s) => texts.push(s) },
      { get: (t, k) => t[k] ?? (() => {}), set: () => true },
    );
  window.postMessage = (m) => {
    sent.push(m);
    if (mute) return;
    if (m.kind === "storageSet") disk[m.data.key] = m.data.value;
    if (m.kind.startsWith("storage")) host("storageResult", { ok: true, value: disk[m.data.key], scope: m.data.scope }, window, m.id);
  };
  for (const f of ["motifs", "day", "thread", "save", "main"]) await import(`../external/embroidery-hoop/${f}.js`);
});
afterAll(() => vi.useRealTimers());
beforeEach(() => {
  mute = false;
  vi.setSystemTime(NOON);
  open(fox());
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
  mouse("pointermove", HOOP);
  mouse("pointerdown", HOOP);
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  host("destroy");
  expect(vi.getTimerCount()).toBe(0);
});

it("begins a piece on the first day and saves it, then leaves the disk alone", () => {
  open(null);
  expect(disk.sewing.today).toMatchObject({ day: "2026-12-27", extra: 0 });
  sent.length = 0;
  vi.advanceTimersByTime(130_000);
  expect(last("storageGet")).toBeTruthy();
  expect(last("storageSet")).toBeUndefined();
});

it("sews a stitch early for each click on the hoop, and counts them all", () => {
  for (let i = 0; i < 5; i++) click(HOOP);
  vi.advanceTimersByTime(4000);
  expect(disk.sewing.today.extra).toBe(5);
  mouse("pointermove", HOOP);
  vi.advanceTimersByTime(300);
  expect(texts).toContain("Cáo ngủ");
  expect(texts.at(-1)).toBe("115/220 mũi");
});

it("loses no click while the host is slow to answer", () => {
  mute = true;
  for (let i = 0; i < 4; i++) click(HOOP);
  mute = false;
  vi.advanceTimersByTime(130_000);
  expect(disk.sewing.today.extra).toBeGreaterThanOrEqual(3);
});

it("changes a spool's thread from the stitch it has reached", () => {
  click(SPOOL);
  const [[at, role, color]] = disk.sewing.today.dye;
  expect(at).toBeGreaterThanOrEqual(110);
  expect([role, color]).toEqual([0, 2]);
});

it("shows finished pieces from the basket, newest first, and closes by itself", () => {
  click(BASKET);
  expect(texts.slice(-2)).toEqual(["Hồ sen", "26/12 · 1/2"]);
  click(BASKET);
  expect(texts.slice(-2)).toEqual(["Ấm trà", "25/12 · 2/2"]);
  // Đang xem khăn cũ thì bấm khung là đóng, không thêu thêm.
  click(HOOP);
  expect(disk.sewing.today.extra).toBe(0);
  click(BASKET);
  mouse("pointerleave", 0);
  vi.advanceTimersByTime(10_000);
  texts.length = 0;
  vi.advanceTimersByTime(500);
  expect(texts).toEqual([]);
});

it("moves on at midnight while running", () => {
  vi.setSystemTime(new Date(2026, 11, 27, 23, 59, 50));
  vi.advanceTimersByTime(20_000);
  expect(disk.sewing.today.day).toBe("2026-12-28");
  expect(disk.sewing.pieces.at(-1)).toMatchObject({ day: "2026-12-27", motif: "fox" });
});

it("leaves a save from a newer version untouched", () => {
  const newer = { schemaVersion: 7, today: "?" };
  open(newer);
  click(HOOP);
  click(SPOOL);
  vi.advanceTimersByTime(70_000);
  expect(disk.sewing).toBe(newer);
});

it("takes clicks only while interaction is on, and works without it", () => {
  open(fox(), { interactive: false });
  expect(last("hitRegions")).toBeUndefined();
  click(HOOP);
  click(STORK);
  expect(disk.sewing.today.extra).toBe(0);
  host("interactionChanged", { enabled: true });
  expect(last("hitRegions").data).toHaveLength(7);
  host("interactionChanged", { enabled: false });
  expect(last("hitRegions").data).toEqual([]);
});

it("redraws at once on resize and settings, and stays inside a narrow or tall instance", () => {
  for (const [place, width] of [["left", 1000], ["center", 100], ["right", 200]]) {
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
