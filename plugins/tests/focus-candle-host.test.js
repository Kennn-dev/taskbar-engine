// @vitest-environment jsdom
// Phần nói chuyện với host của nến (main.js), chạy với DOM giả và đồng hồ giả.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import manifest from "../external/focus-candle/manifest.json";

const sent = [];
const texts = [];
let clears = 0;
let canvas;
let disk = {};

const GEO = { width: 1000, height: 32, taskbarTop: 0, taskbarHeight: 32, overflowAllowed: false, dpr: 1 };
const SETTINGS = Object.fromEntries(manifest.settings.map((s) => [s.key, s.default]));
const MIN = 60_000;

function host(kind, data, source = window, id) {
  window.dispatchEvent(new MessageEvent("message", { data: { td: 1, kind, data, id }, source }));
}
const last = (kind) => sent.filter((m) => m.kind === kind).at(-1);
const init = (over = {}) => host("init", { settings: SETTINGS, geometry: GEO, locale: "vi", signals: [], interactive: true, ...over });

/** Tâm ngọn nến trong instance. */
const at = () => {
  const [r] = last("hitRegions").data;
  return { clientX: r.x + r.w / 2, clientY: 16 };
};
const mouse = (type, more = {}) => canvas.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true, ...at(), ...more }));
function click() {
  mouse("pointerdown");
  vi.advanceTimersByTime(60);
  mouse("pointerup");
  vi.advanceTimersByTime(200);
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
        createRadialGradient: () => ({ addColorStop() {} }),
      },
      { get: (t, k) => t[k] ?? (() => {}), set: () => true },
    );
  HTMLCanvasElement.prototype.getContext = fake;
  window.postMessage = (m) => {
    sent.push(m);
    if (m.kind === "storageGet") host("storageResult", { ok: true, value: disk[m.data.key], scope: m.data.scope }, window, m.id);
    if (m.kind === "storageSet") {
      disk[m.data.key] = m.data.value;
      host("storageResult", { ok: true, scope: m.data.scope }, window, m.id);
    }
  };
  for (const f of ["timer", "glass", "candle", "save", "main"]) await import(`../external/focus-candle/${f}.js`);
});
afterAll(() => vi.useRealTimers());

beforeEach(() => {
  host("pause");
  disk = {};
  sent.length = 0;
  init();
  vi.advanceTimersByTime(500);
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

it("has no timer left after pause, whatever arrives, and catches up after resume", () => {
  click();
  expect(disk.session.mode).toBe("burn");
  host("pause");
  host("signal", { name: "cursor", payload: { x: 10, y: 20, vx: 900, vy: 0, inside: true } });
  host("settingsChanged", { settings: SETTINGS });
  host("resize", { geometry: GEO });
  host("interactionChanged", { enabled: true });
  mouse("pointermove");
  expect(vi.getTimerCount()).toBe(0);
  vi.setSystemTime(Date.now() + 26 * MIN);
  host("resume");
  host("resume");
  expect(vi.getTimerCount()).toBe(1);
  vi.advanceTimersByTime(300);
  expect(disk.session).toMatchObject({ mode: "rest", today: 1 });
  host("destroy");
  expect(vi.getTimerCount()).toBe(0);
});

it("click lights, pauses and goes on; holding blows out; letting go early changes nothing", () => {
  click();
  expect(disk.session.mode).toBe("burn");
  click();
  expect(disk.session.mode).toBe("paused");
  click();
  expect(disk.session.mode).toBe("burn");
  mouse("pointerdown");
  vi.advanceTimersByTime(700);
  mouse("pointerup");
  vi.advanceTimersByTime(200);
  expect(disk.session.mode).toBe("burn");
  mouse("pointerdown");
  vi.advanceTimersByTime(1500);
  expect(disk.session).toMatchObject({ mode: "idle", today: 0 });
  mouse("pointerup");
  vi.advanceTimersByTime(200);
  expect(disk.session.mode).toBe("idle");
});

it("finishes on time by itself and says so", () => {
  host("settingsChanged", { settings: { ...SETTINGS, minutes: 5 } });
  click();
  vi.advanceTimersByTime(5 * MIN + 1500);
  expect(disk.session).toMatchObject({ mode: "rest", today: 1 });
  expect(texts).toContain("Xong phiên!");
});

it("takes clicks only on the candle, and none when interaction is off", () => {
  const rects = last("hitRegions").data;
  expect(rects).toHaveLength(1);
  expect(rects[0].w).toBeLessThanOrEqual(32);
  host("interactionChanged", { enabled: false });
  expect(last("hitRegions").data).toEqual([]);
});

it("shows the time only when pointed at, or always when asked", () => {
  click();
  vi.advanceTimersByTime(2000);
  expect(texts).toEqual([]);
  mouse("pointermove");
  vi.advanceTimersByTime(100);
  expect(texts.at(-1)).toMatch(/^24:5\d$/);
  canvas.dispatchEvent(new MouseEvent("pointerleave"));
  vi.advanceTimersByTime(100);
  texts.length = 0;
  host("settingsChanged", { settings: { ...SETTINGS, clock: "always" } });
  expect(texts.at(-1)).toMatch(/^24:5\d$/);
});

it("redraws at once on resize, stays inside the instance, and rests when nothing moves", () => {
  for (const place of ["left", "center", "right"]) {
    host("settingsChanged", { settings: { ...SETTINGS, place } });
    host("resize", { geometry: { width: 150, height: 96, taskbarTop: 48, taskbarHeight: 48, overflowAllowed: true, dpr: 1.5 } });
    expect(canvas.height).toBe(72);
    expect(canvas.style.top).toBe("48px");
    expect(parseFloat(canvas.style.left) + parseFloat(canvas.style.width)).toBeLessThanOrEqual(150.01);
  }
  expect(clears).toBeGreaterThan(0);
  vi.advanceTimersByTime(5000);
  clears = 0;
  // Nến chưa thắp: chỉ vẽ lại khi có vệt sáng lướt qua (một lượt dưới 35 hình).
  vi.advanceTimersByTime(15_000);
  expect(clears).toBeLessThan(35);
});
