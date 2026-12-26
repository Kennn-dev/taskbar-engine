// @vitest-environment jsdom
// Ô ăn quan nói chuyện với host (main.js, save.js, table.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/o-an-quan/manifest.json";

const DIR = "../external/o-an-quan";
const GEO = { width: 576, height: 32, taskbarTop: 0, taskbarHeight: 32, overflowAllowed: false, dpr: 1 };
const SETTINGS = { ...Object.fromEntries(manifest.settings.map((s) => [s.key, s.default])), pace: 5 };

let sent = [];
let words = [];
let store;
let canvas;

function host(kind, data, { source = window, id } = {}) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, id, data }, source }));
}
const all = (kind) => sent.filter((m) => m.kind === kind);
const said = (text) => words.some((w) => String(w).includes(text));
const pass = (ms) => vi.advanceTimersByTime(ms);
const saved = () => store.instance.game?.state;
const mouse = (type, x, y = 24) => canvas.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true }));

/** Bấm vào nửa trái (-1) hay nửa phải (1) của ô `cell` ở hàng dưới. */
function sow(cell, dir) {
  const c = globalThis.QuanCeramic.arrange(576).cells[cell];
  mouse("pointermove", c.x + c.w / 2 + dir * 12);
  mouse("pointerdown", c.x + c.w / 2 + dir * 12);
}

/** Mỗi test nạp plugin mới, như lúc mở lại app. */
async function open({ data = {}, settings = SETTINGS, interactive = true, geometry = GEO } = {}) {
  close();
  store = { instance: {}, plugin: {}, ...data };
  sent = [];
  words = [];
  vi.resetModules();
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  window.postMessage = (m) => {
    sent.push(m);
    if (!m.kind.startsWith("storage")) return;
    const box = store[m.data.scope ?? "instance"];
    if (m.kind === "storageSet") box[m.data.key] = structuredClone(m.data.value);
    const { scope } = m.data;
    setTimeout(() => host("storageResult", { ok: true, value: box[m.data.key], ...(scope && { scope }) }, { id: m.id }), 0);
  };
  for (const f of ["rules", "rival", "ceramic", "hands", "table", "save", "main"]) await import(`${DIR}/${f}.js`);
  host("init", { settings, geometry, locale: "vi", signals: [], interactive });
  pass(30);
}

const listeners = [];
/** Bỏ hẳn lần nạp trước: chỉ một bản plugin nghe tin nhắn. */
function close() {
  host("destroy");
  for (const [type, fn] of listeners.splice(0)) window.removeEventListener(type, fn);
}
beforeAll(() => {
  vi.useFakeTimers();
  const add = window.addEventListener.bind(window);
  window.addEventListener = (type, fn) => {
    listeners.push([type, fn]);
    add(type, fn);
  };
  const ctx = new Proxy(
    { measureText: (s) => ({ width: s.length * 6 }), fillText: (s) => words.push(s), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }) },
    { get: (t, k) => t[k] ?? (() => {}), set: () => true },
  );
  HTMLCanvasElement.prototype.getContext = () => ctx;
});
afterAll(() => vi.useRealTimers());
beforeEach(close);

const midGame = () => {
  const { fresh, play } = globalThis.QuanRules;
  return play(play(fresh(), { cell: 2, dir: 1 }).state, { cell: 7, dir: 1 }).state;
};

it("answers init and ping, and ignores other senders", async () => {
  await open();
  expect(all("ready")).toHaveLength(1);
  host("ping", undefined, { source: null });
  expect(all("pong")).toHaveLength(0);
  host("ping");
  expect(all("pong")).toHaveLength(1);
});

it("has no timer left after pause, whatever arrives, and runs again after resume", async () => {
  await open();
  sow(2, 1);
  pass(300);
  host("pause");
  expect(vi.getTimerCount()).toBe(0);
  sow(1, 1);
  host("settingsChanged", { settings: { ...SETTINGS, level: "hard" } });
  host("resize", { geometry: { ...GEO, width: 500 } });
  host("interactionChanged", { enabled: false });
  host("interactionChanged", { enabled: true });
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
});

it("takes clicks exactly on the tray, and nowhere when clicks are off", async () => {
  await open({ geometry: { ...GEO, width: 1900, height: 48, taskbarHeight: 48 } });
  expect(all("hitRegions").at(-1).data).toEqual([{ x: 0, y: 0, w: (140 + 84 + 330) * 1.5, h: 48 }]);
  host("interactionChanged", { enabled: false });
  expect(all("hitRegions").at(-1).data).toEqual([]);
});

it("saves a move at once, then the computer answers by itself", async () => {
  await open();
  sow(2, 1);
  pass(0);
  expect(saved()).toEqual(globalThis.QuanRules.play(globalThis.QuanRules.fresh(), { cell: 2, dir: 1 }).state);
  sow(0, 1); // chưa tới lượt: chỉ tua nhanh
  pass(20_000);
  expect(saved()).toMatchObject({ turn: 0, turns: 2 });
});

it("shows on the tray exactly what the rules say, all the way through whole games", async () => {
  await open();
  const { fresh, play, moves, score } = globalThis.QuanRules;
  const { createTable } = globalThis.QuanTable;
  const { arrange } = globalThis.QuanCeramic;
  let seed = 5;
  for (let g = 0; g < 60; g++) {
    let s = fresh(g % 2);
    const table = createTable(arrange(576));
    table.set(s);
    while (!s.over) {
      const list = moves(s);
      seed = (seed * 16807) % 2147483647;
      const r = play(s, list[seed % list.length]);
      table.perform(r.steps, s.turn);
      for (let k = 0; table.busy; k++) {
        table.step(0.4);
        if (k > 3000) throw new Error("diễn mãi không xong");
      }
      s = r.state;
      for (let i = 0; i < 12; i++) expect(table.count(i)).toBe(s.dan[i] + 10 * globalThis.QuanRules.quanAt(s, i));
      expect([table.points(0), table.points(1)]).toEqual([score(s, 0), score(s, 1)]);
      expect(table.held).toHaveLength(0);
    }
  }
});

it("goes on with the saved game after a restart", async () => {
  await open();
  const state = midGame();
  await open({ data: { instance: { game: { schemaVersion: 1, state, first: 0 } } } });
  pass(500);
  expect(said("BẤM NỬA")).toBe(false);
  const cell = state.dan.findIndex((n) => n > 0);
  sow(cell, 1);
  pass(0);
  expect(saved().turns).toBe(state.turns + 1);
});

it("starts a new game from a broken save", async () => {
  await open({ data: { instance: { game: { schemaVersion: 1, state: { dan: "x" } } }, plugin: { record: 7 } } });
  pass(500);
  expect(all("error")).toHaveLength(0);
  sow(0, 1);
  pass(0);
  expect(saved().turns).toBe(1);
});

it("counts the result once, tells it, and a click starts the next game with the other side first", async () => {
  await open();
  const dan = [0, 0, 1, 0, 0, 5, 3, 0, 0, 0, 0, 0];
  const state = { ...globalThis.QuanRules.fresh(), dan, quan: [1, 0], got: [{ dan: 20, quan: 1 }, { dan: 21, quan: 0 }], turns: 30 };
  await open({ data: { instance: { game: { schemaVersion: 1, state, first: 0 } }, plugin: { record: { schemaVersion: 1, medium: [2, 1, 0] } } } });
  sow(2, 1);
  pass(20_000);
  expect(store.plugin.record.medium).toEqual([3, 1, 0]);
  expect(said("BẠN THẮNG 46 – 24 · 3 THẮNG 1 THUA")).toBe(true);
  mouse("pointerdown", 288);
  pass(0);
  expect(store.instance.game).toMatchObject({ first: 1, state: { turn: 1, turns: 0 } });
  pass(20_000);
  expect(saved()).toMatchObject({ turn: 0, turns: 1 });
  expect(store.plugin.record.medium).toEqual([3, 1, 0]);
});

it("asks twice before throwing a game away", async () => {
  await open();
  const data = () => ({ instance: { game: { schemaVersion: 1, state: midGame(), first: 0 } } });
  await open({ data: data() });
  mouse("pointerdown", 560);
  pass(5000);
  words = [];
  pass(1000);
  expect(said("VÁN MỚI?")).toBe(false); // không bấm lần hai thì thôi
  mouse("pointerdown", 560);
  expect(saved().turns).toBe(2);
  pass(100);
  expect(said("VÁN MỚI?")).toBe(true);
  mouse("pointerdown", 560);
  pass(0);
  expect(saved().turns).toBe(0);
});

it("plays by itself when left alone without touching the player's game", async () => {
  await open();
  sow(2, 1);
  pass(20_000);
  const mine = structuredClone(store);
  words = [];
  pass(260_000);
  expect(said("TỰ CHƠI")).toBe(true);
  expect(store).toEqual(mine);
  mouse("pointerdown", 288);
  words = [];
  pass(1000);
  expect(said("TỰ CHƠI")).toBe(false);
  expect(store).toEqual(mine);
}, 30_000);

it("does not play by itself when that is off, but shows both hands when clicks are off", async () => {
  await open({ settings: { ...SETTINGS, autoplay: false } });
  pass(300_000);
  expect(said("TỰ CHƠI")).toBe(false);
  host("interactionChanged", { enabled: false });
  pass(8000);
  expect(said("TỰ CHƠI")).toBe(true);
  expect(saved()).toBeUndefined();
}, 30_000);
