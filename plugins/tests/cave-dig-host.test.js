// @vitest-environment jsdom
// Phần nói chuyện với host của plugin khảo cổ: DOM giả, đồng hồ giả, chỗ lưu giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

const GEO = { width: 480, height: 48, taskbarTop: 16, taskbarHeight: 32, overflowAllowed: false, dpr: 1 };
const SETTINGS = { soil: "normal", hints: true, life: 5 };
const NICHE = 27;
const sent = [];
const words = [];
let store = {};
let canvas;
let failRead = false;

function host(kind, data, source = window, id) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data, id }, source }));
}
const last = (kind) => sent.filter((m) => m.kind === kind).at(-1);
const wait = (ms) => vi.advanceTimersByTimeAsync(ms);
const mouse = (type, x, y) => canvas.dispatchEvent(new MouseEvent(type, { button: 0, clientX: x, clientY: y + 16 }));
const click = (x, y) => (mouse("pointerdown", x, y), mouse("pointerup", x, y));
const nearlyDone = (find) => {
  const s = globalThis.CaveDig.newSite({ seed: 5, cols: 401, find });
  s.frags.forEach((f, i) => (f.state = i ? 2 : 1));
  return s;
};
async function boot(extra = {}) {
  sent.length = words.length = 0;
  host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: ["cursor"], interactive: true, ...extra });
  await wait(400);
}

beforeAll(async () => {
  vi.useFakeTimers();
  const grad = { addColorStop() {} };
  const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
  HTMLCanvasElement.prototype.getContext = () => new Proxy(
    {
      createLinearGradient: () => grad, createPattern: () => ({}), measureText: (s) => ({ width: s.length * 5 }),
      fillText: (s) => words.push(s), createImageData: pixels, getImageData: (x, y, w, h) => pixels(w, h),
    },
    { get: (o, k) => o[k] ?? (() => {}), set: () => true },
  );
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  window.postMessage = (m) => {
    sent.push(structuredClone(m));
    if (!m.kind.startsWith("storage")) return;
    const { key, value, scope } = m.data;
    const ok = !(failRead && m.kind === "storageGet");
    if (m.kind === "storageSet") store[key] = structuredClone(value);
    setTimeout(() => host("storageResult", { ok, value: m.kind === "storageGet" ? structuredClone(store[key]) : undefined, scope }, window, m.id), 1);
  };
  for (const f of ["finds", "dig", "save", "figures", "troupe", "relics", "cave", "main"]) await import(`../external/cave-dig/${f}.js`);
});
afterAll(() => vi.useRealTimers());

beforeEach(async () => {
  host("pause");
  await wait(10);
});

it("does not start over, or write anything, while the save cannot be read; then fits the last fragment and carries the find home", async () => {
  const site = nearlyDone("pot");
  store = { dig: globalThis.CaveDig.pack({ museum: { fish: { n: 1, fine: false, first: 9 } }, site }) };
  failRead = true;
  await boot();
  await wait(4000);
  expect(last("ready")).toBeTruthy();
  expect(sent.filter((m) => m.kind === "log").length).toBeLessThan(4);
  expect(sent.some((m) => m.kind === "storageSet")).toBe(false);
  failRead = false;
  await wait(3500);
  click(NICHE + site.frags[0].x, site.frags[0].y);
  await wait(1500);
  expect(words).toContain("Nồi gốm văn thừng · 4.000 năm");
  expect(store.dig.museum.pot).toBeUndefined();
  await wait(60_000);
  expect(store.dig.museum).toMatchObject({ pot: { n: 1, fine: true }, fish: { n: 1 } });
  expect(store.dig.site.find).not.toBe("pot");
  expect(last("storageSet").data.scope).toBe("plugin");
  expect(last("error")).toBeUndefined();
});

it("takes clicks on its own strip", async () => {
  await boot();
  host("interactionChanged", { enabled: false });
  expect(last("hitRegions").data).toEqual([]);
  host("interactionChanged", { enabled: true });
  expect(last("hitRegions").data).toEqual([{ x: 0, y: 16, w: 480, h: 32 }]);
});

it("brushes soil away and saves it shortly after", async () => {
  await boot();
  const before = store.dig.site.soil;
  mouse("pointerdown", 100, 7);
  for (let x = 100; x < 160; x += 6) mouse("pointermove", x, 7);
  mouse("pointerup", 160, 7);
  await wait(2000);
  expect(store.dig.site.soil).not.toBe(before);
});

it("leaves no timer running after pause", async () => {
  await boot();
  host("pause");
  await wait(10);
  expect(vi.getTimerCount()).toBe(0);
  host("settingsChanged", { settings: { ...SETTINGS, soil: "soft" } });
  host("resize", { geometry: { ...GEO, width: 300 } });
  await wait(10);
  expect(vi.getTimerCount()).toBe(0);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  host("resize", { geometry: GEO });
});
