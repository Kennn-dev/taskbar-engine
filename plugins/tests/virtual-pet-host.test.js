// @vitest-environment jsdom
// Phần nói chuyện với host của thú nuôi (main.js), chạy với DOM giả, đồng hồ giả và chỗ lưu giả.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

const H = 3600_000;
const NOON = new Date(2027, 0, 1, 12).getTime();
const GEO = { width: 480, height: 96, taskbarTop: 48, taskbarHeight: 48, overflowAllowed: true, dpr: 1 };
const SETTINGS = { species: "dog", name: "Mun", place: "left", sleepFrom: 23, sleepTo: 7 };

const sent = [];
const words = [];
const drawnFrom = [];
let store = {};
let online = true;
let canvas;
let measure = 5;

function host(kind, data, source = window, id) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data, id }, source }));
}
const last = (kind) => sent.filter((m) => m.kind === kind).at(-1);
const wait = (ms) => vi.advanceTimersByTime(ms);

// Plugin giữ Math.random từ lúc nạp, nên phải thay trước khi nạp.
let dice = null;
const realRandom = Math.random;

beforeAll(async () => {
  Math.random = () => dice ?? realRandom();
  vi.useFakeTimers();
  document.body.innerHTML = '<canvas id="c"></canvas>';
  canvas = document.getElementById("c");
  const ctx = new Proxy(
    { measureText: (s) => ({ width: s.length * measure }), fillText: (s) => words.push(s), drawImage: (img) => drawnFrom.push(img.src) },
    { get: (t, k) => t[k] ?? (() => {}), set: () => true },
  );
  canvas.getContext = () => ctx;
  globalThis.Image = class {
    set src(v) {
      this.url = v;
      queueMicrotask(() => this.onload());
    }
    get src() {
      return this.url;
    }
  };
  window.postMessage = (m) => {
    sent.push(m);
    if (!online || !m.kind.startsWith("storage")) return;
    const { key, value, scope } = m.data;
    if (m.kind === "storageSet") store[key] = structuredClone(value);
    const data = m.kind === "storageGet" ? { ok: true, value: structuredClone(store[key]), scope } : { ok: true, scope };
    setTimeout(() => host("storageResult", data, window, m.id), 1);
  };
  for (const f of ["scenes", "life", "show", "save", "panel", "main"]) await import(`../external/virtual-pet/${f}.js`);
});
afterAll(() => {
  Math.random = realRandom;
  vi.useRealTimers();
});

async function open(pet, { interactive = true, settings = SETTINGS, at = NOON, geometry = GEO } = {}) {
  host("pause");
  host("interactionChanged", { enabled: false });
  // Bỏ việc còn treo của test trước (host không trả lời sau 5 giây thì plugin tự bỏ).
  online = true;
  store = pet ? { pet } : {};
  vi.setSystemTime(Math.max(at, Date.now() + 10_000));
  words.length = sent.length = drawnFrom.length = 0;
  host("init", { settings, geometry, locale: "vi", signals: [], interactive });
  // Cảnh đứng yên chạy nhịp 500 ms, nên chờ hơn hai nhịp.
  await vi.advanceTimersByTimeAsync(1200);
}
const grown = (over) => {
  const { pet } = globalThis.PetLife.advance(globalThis.PetLife.newPet({ species: "cat", seed: 3, now: Date.now() - 2 * H }), Date.now(), {
    sleepFrom: 0, sleepTo: 0, hourOf: () => 12,
  });
  return { ...pet, at: Date.now() + 10_000, ...over };
};
/** Bấm vào giữa vùng thứ `i` (âm: đếm từ cuối; vùng cuối là thân thú). */
function click(i = -1, dx = 0.5) {
  const r = last("hitRegions").data.at(i);
  canvas.dispatchEvent(new MouseEvent("pointerdown", { button: 0, clientX: r.x + r.w * dx, clientY: r.y + r.h / 2 }));
}
const settle = () => vi.advanceTimersByTimeAsync(600);

beforeEach(() => {
  dice = null;
  vi.setSystemTime(Math.max(Date.now(), NOON));
});

it("answers init and ping, and ignores other senders and malformed messages", async () => {
  await open(null);
  expect(last("ready")).toEqual({ td: 1, kind: "ready" });
  host("ping", undefined, null);
  window.dispatchEvent(new MessageEvent("message", { data: "ping", source: window }));
  expect(last("pong")).toBeUndefined();
  host("ping");
  expect(last("pong")).toEqual({ td: 1, kind: "pong" });
});

it("shows an egg of the chosen species, saves nothing until it is touched", async () => {
  await open(null);
  expect(drawnFrom.at(-1)).toBe("art/dog/egg.webp");
  expect(words).toContain("Chạm vào trứng");
  expect(store.pet).toBeUndefined();
  click();
  await settle();
  expect(store.pet).toMatchObject({ species: "dog", stage: "egg" });
  // Trứng đang ấp vẫn trả lời khi được bấm, nhưng không đổi gì trong bản lưu.
  const before = structuredClone(store.pet);
  words.length = 0;
  click();
  await settle();
  expect(words).toContain("Đang ấp…");
  expect(store.pet).toEqual(before);
  // Đổi loài khi đang nuôi: con hiện tại không đổi.
  host("settingsChanged", { settings: { ...SETTINGS, species: "sea" } });
  await settle();
  expect(drawnFrom.at(-1)).toBe("art/dog/egg.webp");
});

it("has no timer left after pause, whatever arrives, and catches up after resume", async () => {
  await open(grown());
  await vi.advanceTimersByTimeAsync(5000);
  host("pause");
  await vi.advanceTimersByTimeAsync(5);
  expect(vi.getTimerCount()).toBe(0);
  host("settingsChanged", { settings: SETTINGS });
  host("resize", { geometry: { ...GEO, width: 300 } });
  host("interactionChanged", { enabled: true });
  canvas.dispatchEvent(new MouseEvent("pointerdown", { button: 0, clientX: 100, clientY: 90 }));
  expect(vi.getTimerCount()).toBe(0);
  vi.setSystemTime(Date.now() + 6.5 * H);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  await vi.advanceTimersByTimeAsync(300);
  expect(store.pet.food).toBeLessThan(3);
});

it("opens the panel on a click and feeds from it, saving at once", async () => {
  await open(grown({ food: 1.5 }));
  expect(last("hitRegions").data).toHaveLength(1);
  click();
  await settle();
  expect(words).toContain("Mun");
  const panel = last("hitRegions").data[0];
  // Hai nút 40 px nằm sát mép phải bảng: ăn rồi vuốt ve.
  canvas.dispatchEvent(new MouseEvent("pointerdown", { button: 0, clientX: panel.x + panel.w - 65, clientY: 96 - 24 }));
  await settle();
  expect(store.pet.food).toBeCloseTo(2.5, 1);
  expect(drawnFrom.at(-1)).toBe("art/cat/baby-eat.webp");
  await vi.advanceTimersByTimeAsync(6000);
  expect(last("hitRegions").data).toHaveLength(1); // tự đóng
});

it("strokes when the pointer rubs back and forth over the pet", async () => {
  await open(grown({ fun: 1 }));
  const r = last("hitRegions").data.at(-1);
  for (const k of [0.2, 0.8, 0.2, 0.8, 0.2, 0.8]) {
    canvas.dispatchEvent(new MouseEvent("pointermove", { clientX: r.x + r.w * k, clientY: r.y + r.h / 2 }));
    wait(20);
  }
  await settle();
  expect(store.pet.fun).toBeCloseTo(2, 1);
  expect(sent.filter((m) => m.kind === "storageSet")).toHaveLength(1);
});

it("cleans the mess that is clicked and withdraws regions when interaction is off", async () => {
  await open(grown({ poops: 2 }));
  expect(last("hitRegions").data).toHaveLength(3);
  click(0);
  await settle();
  expect(store.pet.poops).toBe(1);
  expect(last("hitRegions").data).toHaveLength(2);
  host("interactionChanged", { enabled: false });
  expect(last("hitRegions").data).toEqual([]);
});

it("asks for a click on the stone before starting over", async () => {
  await open(grown({ dead: { at: Date.now(), cause: "age" } }));
  await vi.advanceTimersByTimeAsync(10_000); // diễn nốt cảnh của test trước
  expect(drawnFrom.at(-1)).toBe("art/cat/baby-death.webp");
  click();
  await settle();
  expect(store.pet.dead).not.toBeNull();
  const panel = last("hitRegions").data[0];
  canvas.dispatchEvent(new MouseEvent("pointerdown", { button: 0, clientX: panel.x + panel.w - 20, clientY: 96 - 24 }));
  await settle();
  expect(store.pet).toMatchObject({ species: "dog", stage: "egg", dead: null });
});

it("never treats an unanswered or failed read as an empty nest", async () => {
  online = false;
  await open(grown());
  online = false;
  store = {};
  sent.length = 0;
  host("pause");
  host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: [], interactive: true });
  await vi.advanceTimersByTimeAsync(20_000);
  expect(sent.filter((m) => m.kind === "storageSet")).toEqual([]);
});

it("ships nothing that tells the player what is coming", () => {
  const m = readFileSync("plugins/external/virtual-pet/manifest.json", "utf8");
  expect(m).not.toMatch(/thiếu niên|trưởng thành|già|teen|adult|form|tiến hóa|evol/i);
});

it("counts the mess that is part of the scene, and drops that scene once all is clean", async () => {
  dice = 0.1;
  await open(grown({ stage: "teen", age: 30 * 24 * H, poops: 2, fun: 4, food: 4 }));
  await vi.advanceTimersByTimeAsync(20_000); // hết các cảnh của test trước
  expect(drawnFrom.at(-1)).toBe("art/cat/teen-dirty.webp");
  const [a, b, pet] = last("hitRegions").data;
  const middle = (r) => r.x + r.w / 2; // vùng bấm được nới rộng, giữa vẫn là bãi phân
  expect([a, b].some((r) => middle(r) > pet.x + pet.w && middle(r) < pet.x + pet.w + 20)).toBe(true); // bãi ngay cạnh thú
  click(0);
  await settle();
  click(0);
  await settle();
  expect(store.pet.poops).toBe(0);
  await settle();
  expect(drawnFrom.at(-1)).not.toBe("art/cat/teen-dirty.webp");
  expect(last("hitRegions").data).toHaveLength(1);
});

const press = (x, y) => canvas.dispatchEvent(new MouseEvent("pointerdown", { button: 0, clientX: x, clientY: y }));
/** Taskbar thấp 32 px như trên máy thật, ở các mức scale của Windows. */
const small = (dpr) => ({ width: 1920, height: 48, taskbarTop: 16, taskbarHeight: 32, overflowAllowed: false, dpr });

it.each([1, 1.25, 1.5, 2])("keeps the panel in a 32 px taskbar with buttons of 28 px at scale %s", async (dpr) => {
  await open(grown({ food: 1.5 }), { geometry: small(dpr) });
  click();
  await settle();
  const panel = last("hitRegions").data[0];
  expect(panel.y).toBeGreaterThanOrEqual(16);
  expect(panel.y + panel.h).toBeLessThanOrEqual(48);
  // Mép trái của nút cho ăn, cách mép phải bảng hai nút.
  press(panel.x + panel.w - 2 * 28, 18 + 3);
  await settle();
  expect(store.pet.food).toBeCloseTo(2.5, 1);
});

it.each(["left", "center", "right"])("opens the whole panel beside the pet when it lives at the %s", async (place) => {
  await open(grown({ sickFor: 1000 }), { geometry: small(1), settings: { ...SETTINGS, place } });
  click();
  await settle();
  const [panel, pet] = last("hitRegions").data;
  expect(panel.w).toBeGreaterThan(170);
  expect(panel.x >= pet.x + pet.w || panel.x + panel.w <= pet.x).toBe(true);
  if (place === "right") expect(panel.x + panel.w).toBeLessThanOrEqual(1920 * 0.81 + 1); // chừa khay hệ thống
});

it("says the pet is full while the panel is open", async () => {
  await open(grown({ food: 4 }), { geometry: small(1) });
  click();
  await settle();
  const panel = last("hitRegions").data[0];
  words.length = 0;
  press(panel.x + panel.w - 2 * 28, 32);
  await settle();
  expect(words).toContain("No rồi!");
});

it("makes a small mess easy to hit", async () => {
  await open(grown({ poops: 1 }), { geometry: small(1) });
  const [mess] = last("hitRegions").data;
  expect(mess.w).toBeGreaterThanOrEqual(24);
  expect(mess.h).toBeGreaterThanOrEqual(24);
  press(mess.x + 1, mess.y + 1);
  await settle();
  expect(store.pet.poops).toBe(0);
});

it("shortens a long name instead of squeezing it", async () => {
  await open(grown(), { geometry: small(1), settings: { ...SETTINGS, name: "W".repeat(20) } });
  measure = 10;
  click();
  await settle();
  measure = 5;
  expect(words.some((w) => /^W+…$/.test(w))).toBe(true);
  expect(words).not.toContain("W".repeat(20));
});
