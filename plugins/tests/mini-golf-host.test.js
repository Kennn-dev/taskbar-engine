// @vitest-environment jsdom
// Mini golf nói chuyện với host (main.js, save.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/mini-golf/manifest.json";

const DIR = "../external/mini-golf";
const GEO = { width: 614, height: 32, taskbarTop: 0, taskbarHeight: 32, overflowAllowed: false, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));

let sent = [];
let words = [];
let store;
let canvas;

function host(kind, data, { source = window, id } = {}) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, id, data }, source }));
}
const all = (kind) => sent.filter((m) => m.kind === kind);
const said = (text) => words.some((w) => w.includes(text));
const pass = (ms) => vi.advanceTimersByTime(ms);
const round = () => store.instance.round;

function mouse(type, x, y, button = 0) {
  canvas.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, button, bubbles: true }));
}
/** Kéo từ giữa sân rồi thả. */
function drag(dx, dy = 0) {
  mouse("pointerdown", 200, 16);
  mouse("pointermove", 200 + dx, 16 + dy);
  mouse("pointerup", 200 + dx, 16 + dy);
}

/** Mỗi test nạp plugin mới, như lúc mở lại app. */
async function open({ saved = {}, settings = SETTINGS, interactive = true, geometry = GEO, reply = true } = {}) {
  store = { instance: {}, plugin: {}, ...saved };
  sent = [];
  words = [];
  vi.resetModules();
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  window.postMessage = (m) => {
    sent.push(m);
    if (!reply || !m.kind.startsWith("storage")) return;
    const box = store[m.data.scope ?? "instance"];
    if (m.kind === "storageSet") box[m.data.key] = structuredClone(m.data.value);
    const { scope } = m.data;
    setTimeout(() => host("storageResult", { ok: true, value: box[m.data.key], ...(scope && { scope }) }, { id: m.id }), 0);
  };
  for (const f of ["course", "physics", "game", "golfer", "sheet", "save", "main"]) await import(`${DIR}/${f}.js`);
  host("init", { settings, geometry, locale: "vi", signals: [], interactive });
  pass(10);
}

const listeners = [];
beforeAll(() => {
  vi.useFakeTimers();
  // Gỡ được handler của lần nạp trước.
  const add = window.addEventListener.bind(window);
  window.addEventListener = (type, fn) => {
    listeners.push([type, fn]);
    add(type, fn);
  };
  const ctx = new Proxy(
    { measureText: (s) => ({ width: s.length * 6 }), fillText: (s) => words.push(s) },
    { get: (t, k) => t[k] ?? (() => {}), set: () => true },
  );
  HTMLCanvasElement.prototype.getContext = () => ctx;
});
afterAll(() => vi.useRealTimers());
beforeEach(() => {
  host("destroy");
  for (const [type, fn] of listeners.splice(0)) window.removeEventListener(type, fn);
});

it("answers init and ping, and ignores other senders and malformed messages", async () => {
  await open();
  expect(all("ready")).toHaveLength(1);
  host("ping", undefined, { source: null });
  window.dispatchEvent(new MessageEvent("message", { data: null, source: window }));
  expect(all("pong")).toHaveLength(0);
  host("ping");
  expect(all("pong")).toHaveLength(1);
});

it("has no timer left after pause, whatever arrives, and runs again after resume", async () => {
  await open();
  pass(3000);
  mouse("pointerdown", 200, 16);
  mouse("pointermove", 150, 16);
  host("pause");
  expect(vi.getTimerCount()).toBe(0);
  mouse("pointermove", 120, 16);
  mouse("pointerup", 120, 16);
  mouse("pointerdown", 200, 16);
  host("settingsChanged", { settings: { ...SETTINGS, paper: "white" } });
  host("resize", { geometry: { ...GEO, width: 500 } });
  host("interactionChanged", { enabled: false });
  host("interactionChanged", { enabled: true });
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
});

it("takes clicks exactly on the sheet, and nowhere when clicks are off", async () => {
  await open({ geometry: { ...GEO, width: 1900 } });
  expect(all("hitRegions").at(-1).data).toEqual([{ x: 0, y: 0, w: 620 + 178, h: 32 }]);
  host("interactionChanged", { enabled: false });
  expect(all("hitRegions").at(-1).data).toEqual([]);
});

it("hits the ball on release, counts it and saves where it stopped", async () => {
  await open();
  pass(2000);
  drag(-50);
  pass(6000);
  expect(round().strokes).toBe(1);
  expect(round().ball[0]).toBeGreaterThan(0.1);
  drag(-3); // kéo quá ngắn: bỏ
  pass(1000);
  expect(round().strokes).toBe(1);
});

it("goes on after a restart, on a course of another length", async () => {
  await open({ saved: { instance: { round: { schemaVersion: 1, hole: 4, rev: 1, strokes: 2, scores: [2, 3, 2, 4, null, null, null, null, null], ball: [0.7, 0.5] } } }, geometry: { ...GEO, width: 420 } });
  pass(2000);
  expect(said("HỐ 5/9")).toBe(true);
  drag(-15);
  pass(5000);
  expect(round()).toMatchObject({ hole: 4, rev: 1, strokes: 3 });
});

it("keeps the best score shared by the whole plugin, and never makes it worse", async () => {
  const last = { schemaVersion: 1, hole: 8, rev: 0, strokes: 0, scores: [2, 2, 2, 3, 3, 3, 3, 3, null], ball: [0.92, 0.7] };
  await open({ saved: { instance: { round: last }, plugin: { best: { schemaVersion: 1, holes: [1, null, null, null, null, null, null, null, 5], round: 40 } } } });
  pass(2000);
  // Lỗ ở (0,94; 22), bóng ngay bên trái: đẩy nhẹ sang phải.
  drag(-14);
  pass(700);
  expect(store.plugin.best).toMatchObject({ holes: [1, null, null, null, null, null, null, null, 1], round: 22 });
  expect(round()).toMatchObject({ hole: 0, rev: 1, strokes: 0, scores: Array(9).fill(null) });
  pass(1000);
  expect(said("TỔNG 22")).toBe(true);
});

it("starts fresh from a broken save", async () => {
  await open({ saved: { instance: { round: { hole: "x", strokes: -4, scores: 7, ball: [9, "a"] } }, plugin: { best: "no" } } });
  pass(2000);
  expect(all("error")).toHaveLength(0);
  expect(said("KÉO RỒI THẢ")).toBe(true);
});

it("plays by itself when left alone without touching the player's round", async () => {
  await open();
  pass(2000);
  drag(-50);
  pass(6000);
  const mine = structuredClone(store);
  words = [];
  pass(150_000);
  expect(said("TỰ CHƠI")).toBe(true);
  expect(store).toEqual(mine);
  mouse("pointerdown", 200, 16);
  mouse("pointerup", 200, 16);
  words = [];
  pass(200);
  expect(said("GẬY 1")).toBe(true);
  expect(said("TỰ CHƠI")).toBe(false);
}, 30_000);

it("does not play by itself when that is turned off, but shows a demo when clicks are off", async () => {
  await open({ settings: { ...SETTINGS, autoplay: false } });
  pass(120_000);
  expect(said("TỰ CHƠI")).toBe(false);
  host("interactionChanged", { enabled: false });
  pass(6000);
  expect(said("CẦN BẬT CLICK")).toBe(true);
}, 30_000);

it("moves between holes with the buttons and restarts one", async () => {
  await open();
  pass(2000);
  const x = 614 - 178;
  mouse("pointerdown", x + 178 - 40, 16);
  pass(50);
  expect(round().hole).toBe(1);
  mouse("pointerdown", x + 10, 16);
  mouse("pointerdown", x + 10, 16);
  pass(50);
  expect(round().hole).toBe(8);
  mouse("pointerdown", 614 - 10, 16);
  pass(50);
  expect(round()).toMatchObject({ hole: 8, strokes: 0 });
});
