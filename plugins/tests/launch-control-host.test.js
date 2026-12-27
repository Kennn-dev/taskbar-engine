// @vitest-environment jsdom
// Phòng điều khiển tên lửa nói chuyện với host (main.js, save.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/launch-control/manifest.json";

const DIR = "../external/launch-control";
const GEO = { width: 614, height: 32, taskbarTop: 0, taskbarHeight: 32, overflowAllowed: false, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));
const SWITCH = [16, 43, 70, 97];
const BUTTON = 130;

let sent = [];
let words = [];
let store;
let canvas;
let failing;

function host(kind, data, { source = window, id } = {}) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, id, data }, source }));
}
const all = (kind) => sent.filter((m) => m.kind === kind);
const pass = (ms) => vi.advanceTimersByTime(ms);
const click = (x, button = 0) => canvas.dispatchEvent(new MouseEvent("pointerdown", { clientX: x, clientY: 16, button, bubbles: true }));
const said = (text) => words.some((w) => w.includes(text));

async function open({ log, settings = SETTINGS, interactive = true, geometry = GEO } = {}) {
  store = log === undefined ? {} : { flightlog: log };
  sent = [];
  words = [];
  failing = null;
  vi.resetModules();
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  window.postMessage = (m) => {
    sent.push(structuredClone(m));
    if (!m.kind.startsWith("storage")) return;
    expect(m.data.scope).toBe("plugin");
    const ok = failing !== m.kind;
    if (ok && m.kind === "storageSet") store[m.data.key] = structuredClone(m.data.value);
    const data = ok ? { ok, value: structuredClone(store[m.data.key]), scope: "plugin" } : { ok, error: "đầy" };
    setTimeout(() => host("storageResult", data, { id: m.id }), 0);
  };
  for (const f of ["mission", "charts", "crew", "console", "save", "main"]) await import(`${DIR}/${f}.js`);
  host("init", { settings, geometry, locale: "vi", signals: [], interactive });
  pass(10);
}
/** Bật cả bốn công tắc của chuyến thả vệ tinh rồi bấm phóng. */
function launch(order = [0, 1, 2, 3]) {
  for (const i of order) click(SWITCH[i]);
  pass(400);
  click(BUTTON);
}

const listeners = [];
beforeAll(() => {
  vi.useFakeTimers();
  const add = window.addEventListener.bind(window);
  window.addEventListener = (type, fn) => {
    listeners.push([type, fn]);
    add(type, fn);
  };
  const ctx = new Proxy(
    { measureText: (s) => ({ width: s.length * 5 }), fillText: (s) => words.push(s), createLinearGradient: () => ({ addColorStop() {} }) },
    { get: (o, k) => o[k] ?? (() => {}), set: () => true },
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

it("has no timer left after pause, whatever arrives, and runs one loop after resume", async () => {
  await open();
  launch();
  pass(3000);
  host("pause");
  expect(vi.getTimerCount()).toBe(0);
  click(BUTTON);
  host("settingsChanged", { settings: { ...SETTINGS, phosphor: "amber", countdown: 3 } });
  host("resize", { geometry: { ...GEO, width: 500 } });
  host("interactionChanged", { enabled: false });
  host("interactionChanged", { enabled: true });
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
});

it("takes clicks exactly on the console, and nowhere when clicks are off", async () => {
  await open({ geometry: { ...GEO, width: 500 } });
  expect(all("hitRegions").at(-1).data).toEqual([{ x: 0, y: 0, w: 500, h: 32 }]);
  host("resize", { geometry: { ...GEO, width: 1900 } });
  expect(all("hitRegions").at(-1).data[0].w).toBeLessThan(800);
  host("interactionChanged", { enabled: false });
  expect(all("hitRegions").at(-1).data).toEqual([]);
});

it("flies a mission launched by the player and writes it in the shared log once", async () => {
  await open({ log: { schemaVersion: 1, flights: 4, done: [1, 0, 0, 0, 0, 3], best: [60, 0, 0, 0, 0, 90], next: 0 } });
  launch();
  pass(19_000);
  store.flightlog.flights = 9; // chỗ đặt khác vừa ghi
  let pressed = 0;
  for (let i = 0; i < 700; i++) {
    pass(50);
    if (pressed < 2 && globalThis.LaunchCharts && words.slice(-40).some((w) => w === "TÁCH TẦNG!" || w === "ĐỐT ĐẨY!")) {
      pass(2900);
      click(BUTTON);
      pressed++;
      words = [];
    }
  }
  expect(store.flightlog).toMatchObject({ flights: 10, done: [2, 0, 0, 0, 0, 3], next: 1 });
  expect(store.flightlog.best[0]).toBeGreaterThan(90);
  expect(all("storageSet")).toHaveLength(1);
}, 30_000);

it("opens on the next mission of the log, and tells which switch comes first", async () => {
  await open({ log: { schemaVersion: 1, flights: 1, done: [1], best: [50], next: 1 } });
  pass(300);
  click(SWITCH[1], 2); // nút phải: không tính
  click(SWITCH[1]);
  pass(200);
  click(SWITCH[0]);
  pass(900);
  words = [];
  pass(1000);
  expect(said("VÒNG QUANH TRĂNG")).toBe(true);
  expect(said("NẠP DẦU")).toBe(true);
});

it("rehearses by itself without writing the log, and says how to turn clicks on", async () => {
  await open({ interactive: false });
  pass(1500);
  expect(said("HÃY BẬT CHO PHÉP CLICK")).toBe(true);
  click(BUTTON);
  pass(90_000);
  expect(said("DIỄN TẬP XONG")).toBe(true);
  expect(all("storageSet")).toHaveLength(0);
}, 30_000);

it("stays quiet when rehearsals are off", async () => {
  await open({ settings: { ...SETTINGS, autoplay: false }, interactive: false });
  pass(120_000);
  expect(said("CẤT CÁNH!")).toBe(false);
}, 30_000);

it("keeps a flight that could not be written and writes it with the next one", async () => {
  await open({ settings: { ...SETTINGS, countdown: 3 }, log: { schemaVersion: 1, flights: 2, done: [2], best: [70], next: 0 } });
  failing = "storageSet";
  launch();
  pass(56_000);
  expect(store.flightlog.flights).toBe(2);
  failing = null;
  launch([0, 2, 1, 3]);
  pass(56_000);
  expect(store.flightlog).toMatchObject({ flights: 4, done: [3, 1, 0, 0, 0, 0] });
}, 30_000);

it("survives odd geometry and settings", async () => {
  await open({ settings: { phosphor: "x", countdown: "abc" }, geometry: { ...GEO, width: 90 } });
  host("resize", { geometry: { ...GEO, width: 0 } });
  host("resize", {});
  host("settingsChanged", {});
  pass(60_000);
  expect(all("error")).toHaveLength(0);
}, 20_000);
