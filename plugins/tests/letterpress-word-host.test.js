// @vitest-environment jsdom
// Phần nói chuyện với host của đố chữ (main.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/letterpress-word/manifest.json";

const sent = [];
const texts = [];
let clears = 0;
let canvas;
let disk = {};
let P, WORDS;

const GEO = { width: 1000, height: 32, taskbarTop: 0, taskbarHeight: 32, overflowAllowed: false, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));
const U = 32 / 48;

function host(kind, data, source = window, id) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data, id }, source }));
}
const last = (kind) => sent.filter((m) => m.kind === kind).at(-1);
const init = (over = {}) => host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: [], interactive: true, ...over });
const today = () => P.dayOf(Date.now());
const puzzle = () => P.puzzleOf(today(), "vi", WORDS);
const round = () => P.roundOf(P.parse(disk.press).state, today(), "vi", WORDS);

const mouse = (type, x) => canvas.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true, clientX: x, clientY: 16 }));
function slotX(s) {
  const [r] = last("hitRegions").data;
  return r.x + globalThis.PressForme.layout(puzzle().letters.length, puzzle().split).slots[s] * U - (84 + 114) * U;
}
function drag(from, to) {
  mouse("pointerdown", slotX(from));
  for (let i = 1; i <= 6; i++) mouse("pointermove", slotX(from) + ((slotX(to) - slotX(from)) * i) / 6);
  mouse("pointerup", slotX(to));
  vi.advanceTimersByTime(400);
}
function click(x) {
  mouse("pointerdown", x);
  mouse("pointerup", x);
  vi.advanceTimersByTime(100);
}
function crank() {
  const [r] = last("hitRegions").data;
  click(r.x + r.w - 10);
}
function arrangeRight() {
  const { letters } = puzzle();
  letters.forEach((c, slot) => {
    const { order } = round();
    if (letters[order[slot]] === c) return;
    drag(order.findIndex((k, s) => s > slot && letters[k] === c), slot);
  });
}

beforeAll(async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 27, 9, 0) });
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  const fake = () =>
    new Proxy(
      {
        clearRect: () => clears++,
        measureText: (s) => ({ width: s.length * 6 }),
        fillText: (s) => texts.push(s),
        createLinearGradient: () => ({ addColorStop() {} }),
      },
      { get: (t, k) => t[k] ?? (() => {}), set: () => true },
    );
  HTMLCanvasElement.prototype.getContext = fake;
  window.postMessage = (m) => {
    sent.push(m);
    if (m.kind === "storageGet") host("storageResult", { ok: true, value: disk[m.data.key], scope: m.data.scope }, window, m.id);
    if (m.kind === "storageSet") {
      disk[m.data.key] = JSON.parse(JSON.stringify(m.data.value));
      host("storageResult", { ok: true, scope: m.data.scope }, window, m.id);
    }
  };
  for (const f of ["words", "puzzle", "forme", "imp", "show", "save", "main"]) await import(`../external/letterpress-word/${f}.js`);
  P = globalThis.PressPuzzle;
  WORDS = globalThis.PressWords;
});
afterAll(() => vi.useRealTimers());

beforeEach(() => {
  host("pause");
  vi.setSystemTime(new Date(2026, 11, 27, 9, 0));
  vi.advanceTimersByTime(10_000);
  disk = {};
  sent.length = 0;
  init();
  vi.advanceTimersByTime(8000); // lần in của test trước, nếu còn, đã xong
  texts.length = 0;
  clears = 0;
});

it("answers init and ping, and ignores other senders and malformed messages", () => {
  expect(last("ready")).toBeTruthy();
  host("ping", undefined, null);
  window.dispatchEvent(new MessageEvent("message", { data: null, source: window }));
  expect(last("pong")).toBeUndefined();
  host("ping");
  expect(last("pong")).toEqual({ td: 1, kind: "pong" });
});

it("dragging a block moves the others over and is saved at once", () => {
  const before = round().order;
  drag(0, 2);
  expect(round().order).toEqual([before[1], before[2], before[0], ...before.slice(3)]);
});

it("clicking two blocks swaps them", () => {
  const before = round().order;
  click(slotX(1));
  click(slotX(3));
  const after = round().order;
  expect([after[1], after[3]]).toEqual([before[3], before[1]]);
});

it("a wrong pull locks what is right; a right one wins, shows the streak and gives the taskbar back", () => {
  disk.press = { ...P.fresh(), last: today() - 1, streak: 4, best: 6, total: 9 };
  host("pause");
  host("resume");
  vi.advanceTimersByTime(300);
  crank();
  expect(round()).toMatchObject({ pulls: 1, won: false });
  vi.advanceTimersByTime(6000);
  arrangeRight();
  const wide = last("hitRegions").data[0].w;
  texts.length = 0;
  crank();
  expect(round()).toMatchObject({ pulls: 2, won: true });
  // Chưa lộ bản in thì chưa khoe chuỗi ngày.
  vi.advanceTimersByTime(1500);
  expect(texts).not.toContain("5");
  vi.advanceTimersByTime(4000);
  expect(texts).toContain("5");
  expect(disk.press).toMatchObject({ streak: 5, total: 10, best: 6 });
  expect(last("hitRegions").data[0].w).toBeLessThan(wide / 2);
});

it("cannot be cranked twice while the press runs", () => {
  crank();
  crank();
  vi.advanceTimersByTime(1000);
  crank();
  expect(round().pulls).toBe(1);
});

it("brings a new word at midnight without a restart", () => {
  host("pause");
  vi.setSystemTime(new Date(2026, 11, 27, 23, 59, 58));
  host("resume");
  vi.advanceTimersByTime(300);
  const old = puzzle().word;
  texts.length = 0;
  vi.advanceTimersByTime(4000);
  expect(puzzle().word).not.toBe(old);
  for (const ch of puzzle().letters) expect(texts).toContain(ch);
});

it("has no timer left after pause, whatever arrives, and keeps a drag that was under way", () => {
  const before = round().order;
  mouse("pointerdown", slotX(0));
  mouse("pointermove", slotX(1));
  host("pause");
  expect(round().order[1]).toBe(before[0]);
  host("settingsChanged", { settings: { ...SETTINGS, lang: "en" } });
  host("settingsChanged", { settings: SETTINGS });
  host("resize", { geometry: GEO });
  host("interactionChanged", { enabled: true });
  mouse("pointermove", 100);
  mouse("pointerup", 100);
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  host("destroy");
  expect(vi.getTimerCount()).toBe(0);
});

it("takes no clicks when interaction is off, and says so", () => {
  host("interactionChanged", { enabled: false });
  expect(last("hitRegions").data).toEqual([]);
  expect(texts.join(" ")).toContain("Bật cho phép click");
});

it("stays inside the instance at any size and place, and rests when nothing moves", () => {
  for (const place of ["left", "center", "right"]) {
    for (const width of [150, 420, 1900]) {
      host("settingsChanged", { settings: { ...SETTINGS, place } });
      host("resize", { geometry: { width, height: 96, taskbarTop: 48, taskbarHeight: 48, overflowAllowed: true, dpr: 1.5 } });
      expect(parseFloat(canvas.style.left)).toBeGreaterThanOrEqual(0);
      expect(parseFloat(canvas.style.left) + parseFloat(canvas.style.width)).toBeLessThanOrEqual(width + 0.01);
      expect(parseFloat(canvas.style.top)).toBeGreaterThanOrEqual(48);
    }
  }
  expect(clears).toBeGreaterThan(0);
  clears = 0;
  vi.advanceTimersByTime(60_000);
  // Chỉ vẽ khi chú thợ chớp mắt hay làm việc vặt: dưới 10 hình mỗi giây tính trung bình.
  expect(clears).toBeLessThan(600);
});
