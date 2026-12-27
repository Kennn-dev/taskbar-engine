// @vitest-environment jsdom
// Bưu điện ống hơi nói chuyện với host (main.js, save.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/tube-post/manifest.json";

const DIR = "../external/tube-post";
const GEO = { width: 614, height: 32, taskbarTop: 0, taskbarHeight: 32, overflowAllowed: false, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));
const FIRST = 112; // chỗ rẽ đầu tiên

let sent = [];
let words = "";
let store;
let canvas;
let failing;

function host(kind, data, { source = window, id } = {}) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, id, data }, source }));
}
const all = (kind) => sent.filter((m) => m.kind === kind);
const pass = (ms) => vi.advanceTimersByTime(ms);
const click = (x, button = 0) => canvas.dispatchEvent(new MouseEvent("pointerdown", { clientX: x, clientY: 20, button, bubbles: true }));

async function open({ ledger, settings = SETTINGS, interactive = true, geometry = GEO } = {}) {
  store = ledger === undefined ? {} : { ledger };
  sent = [];
  words = "";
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
  for (const f of ["office", "people", "poster", "save", "main"]) await import(`${DIR}/${f}.js`);
  host("init", { settings, geometry, locale: "vi", signals: [], interactive });
  pass(10);
}

const listeners = [];
beforeAll(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 27, 9) });
  const add = window.addEventListener.bind(window);
  window.addEventListener = (type, fn) => {
    listeners.push([type, fn]);
    add(type, fn);
  };
  const ctx = new Proxy(
    { measureText: (s) => ({ width: s.length * 5 }), fillText: (s) => (words += s) },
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
  pass(3000);
  host("pause");
  expect(vi.getTimerCount()).toBe(0);
  click(FIRST);
  host("settingsChanged", { settings: { ...SETTINGS, paper: "black", pace: 200 } });
  host("resize", { geometry: { ...GEO, width: 500 } });
  host("interactionChanged", { enabled: false });
  host("interactionChanged", { enabled: true });
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
});

it("takes clicks exactly on the poster, and nowhere when clicks are off", async () => {
  await open({ geometry: { ...GEO, width: 1900 } });
  expect(all("hitRegions").at(-1).data).toEqual([{ x: 0, y: 0, w: 98 + 5 * 170, h: 32 }]);
  host("interactionChanged", { enabled: false });
  expect(all("hitRegions").at(-1).data).toEqual([]);
});

it("sorts by itself and keeps the count in the shared ledger, adding to what another copy wrote", async () => {
  await open({ ledger: { schemaVersion: 1, total: 50, today: 7, day: "2026-12-27", best: 12 } });
  pass(100);
  expect(words).toContain("7 THƯ");
  store.ledger.total = 60; // chỗ đặt khác vừa ghi
  pass(60_000);
  const { total, today, best } = store.ledger;
  expect(today).toBeGreaterThan(9);
  expect(total - 60).toBe(today - 7);
  expect(best).toBe(12);
  expect(all("error")).toHaveLength(0);
}, 20_000);

it("lets a click change the route: everything falls to the first desk", async () => {
  await open();
  click(FIRST, 2); // nút phải: không tính
  click(40); // máy bơm: không có ghi
  pass(400);
  // Người bẻ ghi có thể đã mở sẵn ghi đầu cho viên đang chờ, nên bấm tới khi có viên nhầm.
  let tries = 0;
  while (!words.includes("NHẦM BÀN!") && tries++ < 40) {
    click(tries % 2 ? FIRST : FIRST + 129);
    pass(3000);
  }
  expect(words).toContain("NHẦM BÀN!");
}, 20_000);

it("does not lose or overwrite the ledger when storage fails for a while", async () => {
  await open({ ledger: { schemaVersion: 1, total: 100, today: 0, day: "2026-12-27", best: 3 } });
  failing = "storageGet";
  pass(40_000);
  expect(store.ledger.total).toBe(100);
  failing = "storageSet";
  pass(40_000);
  expect(store.ledger.total).toBe(100);
  failing = null;
  pass(40_000);
  expect(store.ledger.total).toBeGreaterThan(108);
}, 30_000);

it("says how to play when clicks are off, and survives odd geometry", async () => {
  await open({ interactive: false });
  click(FIRST);
  pass(16_000);
  expect(words).toContain("HÃY BẬT CLICK");
  host("resize", { geometry: { ...GEO, width: 0 } });
  host("resize", { geometry: { ...GEO, width: 90 } });
  host("resize", {});
  pass(2000);
  expect(all("error")).toHaveLength(0);
}, 20_000);
