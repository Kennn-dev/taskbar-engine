// @vitest-environment jsdom
// Phần nói chuyện với host của bonsai (main.js), chạy với DOM giả, đồng hồ giả và chỗ lưu giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

const DAY = 86_400_000;
const NOW = new Date(2027, 0, 1, 12).getTime();
const GEO = { width: 288, height: 48, taskbarTop: 16, taskbarHeight: 32, overflowAllowed: false, dpr: 1.5 };
const SETTINGS = { season: "auto", pace: "real", bird: true, wind: 4 };
const sent = [];
const words = [];
let store = {};
let canvas;

function host(kind, data, source = window, id) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data, id }, source }));
}
const last = (kind) => sent.filter((m) => m.kind === kind).at(-1);
const wait = (ms) => vi.advanceTimersByTimeAsync(ms);
const click = (x, y) => canvas.dispatchEvent(new MouseEvent("pointerdown", { button: 0, clientX: x, clientY: y + 16 }));

beforeAll(async () => {
  vi.useFakeTimers();
  const grad = { addColorStop() {} };
  const ctx = () => new Proxy(
    { createLinearGradient: () => grad, createRadialGradient: () => grad, measureText: (s) => ({ width: s.length * 5 }), fillText: (s) => words.push(s) },
    { get: (o, k) => o[k] ?? (() => {}), set: () => true },
  );
  HTMLCanvasElement.prototype.getContext = ctx;
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  window.postMessage = (m) => {
    sent.push(m);
    if (!m.kind.startsWith("storage")) return;
    const { key, value, scope } = m.data;
    if (m.kind === "storageSet") store[key] = structuredClone(value);
    setTimeout(() => host("storageResult", { ok: true, value: m.kind === "storageGet" ? structuredClone(store[key]) : undefined, scope }, window, m.id), 1);
  };
  for (const f of ["grow", "save", "bird", "ink", "main"]) await import(`../external/ink-bonsai/${f}.js`);
});
afterAll(() => vi.useRealTimers());

beforeEach(async () => {
  host("pause");
  await wait(6000);
  vi.setSystemTime(NOW);
  store = { tree: globalThis.BonsaiGrow.advance(globalThis.BonsaiGrow.newTree({ seed: 7, now: NOW - 15 * DAY }), NOW, { reach: 230 }).tree };
  sent.length = words.length = 0;
  host("interactionChanged", { enabled: false });
  host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: ["cursor"], interactive: true });
  await wait(3000);
});

it("gets ready, loads the tree and stamps its age on the seal", () => {
  expect(last("ready")).toBeTruthy();
  expect([canvas.height, canvas.style.top]).toEqual([48, "16px"]);
  expect(words).toContain("16");
});

it("takes clicks on the paper only, as wide as it has unrolled", () => {
  const [r] = last("hitRegions").data;
  expect(r).toMatchObject({ x: 0, y: 16, h: 32 });
  expect(r.w).toBeGreaterThanOrEqual(96);
  expect(r.w).toBeLessThan(288);
});

it("leaves no timer running after pause, and one after resume", async () => {
  host("pause");
  await wait(10);
  expect(vi.getTimerCount()).toBe(0);
  host("settingsChanged", { settings: { ...SETTINGS, season: "autumn" } });
  host("resize", { geometry: { ...GEO, width: 200 } });
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
});

it("prunes a twig on one click and saves it", async () => {
  const tip = store.tree.nodes.filter((n) => !store.tree.nodes.some((m) => m.p === n.i) && n.o > 0 && n.x > 45).at(-1);
  const before = store.tree.nodes.length;
  click(tip.x, tip.y);
  await wait(200);
  expect(store.tree.nodes.length).toBeLessThan(before);
  expect(last("error")).toBeUndefined();
});

it("asks once more before cutting at the base", async () => {
  const { x, y } = store.tree.nodes[0];
  const { born } = store.tree;
  click(x, y + 0.5);
  await wait(300);
  expect(store.tree.born).toBe(born);
  expect(words).toContain("Bấm lần nữa để trồng mới");
  click(x, y + 0.5);
  await wait(300);
  expect(store.tree.born).toBeGreaterThan(born);
});

it("keeps drawing while the tree grows shoot after shoot", async () => {
  const before = store.tree.nodes.length;
  host("settingsChanged", { settings: { ...SETTINGS, season: "summer", pace: "demo" } });
  await wait(5 * 60_000);
  expect(store.tree.nodes.length).toBeGreaterThan(before + 15);
  expect(last("error")).toBeUndefined();
});

it("ignores clicks and drops its click area when interaction is off", async () => {
  host("interactionChanged", { enabled: false });
  expect(last("hitRegions").data).toEqual([]);
  const before = store.tree.nodes.length;
  click(60, 14);
  await wait(300);
  expect(store.tree.nodes.length).toBe(before);
});

it("answers ping, ignores strangers, survives odd input", async () => {
  host("ping");
  expect(last("pong")).toBeTruthy();
  host("pause", undefined, null);
  host("signal", { name: "cursor", payload: { x: 80, y: 30, vx: 90000, vy: 0, inside: true } });
  host("settingsChanged", { settings: { season: "??", pace: 3, wind: "x" } });
  host("settingsChanged", {});
  await wait(120_000);
  expect(vi.getTimerCount()).toBeGreaterThan(0);
  expect(last("error")).toBeUndefined();
});
