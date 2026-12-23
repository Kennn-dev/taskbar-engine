// Phần mô phỏng của plugin tuyết (snow.js): hạt rơi, lớp tuyết đọng, gió từ chuột.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

let api;
let snow;
beforeAll(async () => {
  await import("../builtin/weather-fall/snow.js");
  api = globalThis.SnowSim;
});

/** Số ngẫu nhiên lặp lại được. */
function seeded(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

const CONFIG = { density: 80, speed: 5, drift: 5, settle: true, depth: 20 };
const W = 1920;
const H = 48;

function run(ms, each) {
  for (let t = 0; t < ms; t += 33) {
    snow.step(33);
    each?.();
  }
}
const heights = () => Array.from({ length: W / 10 }, (_, i) => snow.heightAt(i * 10));
const average = (a) => a.reduce((s, v) => s + v, 0) / a.length;

beforeEach(() => {
  snow = api.createSnow(seeded(7));
  snow.configure(CONFIG);
  snow.resize(W, H);
});

describe("flakes", () => {
  it("fill the whole taskbar from the first frame and keep doing so", () => {
    const everywhere = () => {
      const tenths = new Set(snow.flakes.map((f) => Math.floor((f.x / W) * 10)));
      expect(tenths.size).toBeGreaterThanOrEqual(9);
      expect(snow.flakes.some((f) => f.y < H / 3)).toBe(true);
      expect(snow.flakes.some((f) => f.y > H / 2)).toBe(true);
    };
    everywhere();
    run(60_000);
    everywhere();
  });

  it("only move down, and stay inside the bar's width", () => {
    const before = snow.flakes.map((f) => f.y);
    snow.step(33);
    snow.flakes.forEach((f, i) => expect(f.y > before[i] || f.y <= 0).toBe(true));
    run(30_000, () => {
      for (const f of snow.flakes) {
        expect(f.x).toBeGreaterThanOrEqual(-10);
        expect(f.x).toBeLessThanOrEqual(W + 10);
      }
    });
  });

  it("follow density per width, so a short region is not crowded", () => {
    expect(snow.flakes).toHaveLength(80);
    snow.resize(480, H);
    expect(snow.flakes).toHaveLength(20);
    snow.configure({ ...CONFIG, density: 300 });
    expect(snow.flakes).toHaveLength(75);
  });

  it("fall faster with a higher speed", () => {
    const fallen = (speed) => {
      const s = api.createSnow(seeded(3));
      s.configure({ ...CONFIG, speed });
      s.resize(W, 10_000);
      const y0 = average(s.flakes.map((f) => f.y));
      s.step(100);
      return average(s.flakes.map((f) => f.y)) - y0;
    };
    expect(fallen(10)).toBeGreaterThan(fallen(5) * 1.5);
    expect(fallen(1)).toBeGreaterThan(0);
  });

  it("does not jump after a long gap between frames", () => {
    const before = snow.flakes.map((f) => f.y);
    snow.step(3_600_000);
    snow.flakes.forEach((f, i) => expect(f.y - before[i]).toBeLessThan(10));
  });
});

describe("snow bed", () => {
  it("starts empty, builds up along the whole bottom, and never passes the chosen depth", () => {
    expect(Math.max(...heights())).toBe(0);
    run(20_000);
    const early = average(heights());
    expect(early).toBeGreaterThan(1);
    run(400_000);
    const h = heights();
    expect(average(h)).toBeGreaterThan(early);
    expect(Math.min(...h)).toBeGreaterThan(H * 0.2 * 0.4);
    expect(Math.max(...h)).toBeLessThanOrEqual(H * 0.2 + 0.001);
  });

  it("has gentle waves, not a flat strip or spikes", () => {
    run(400_000);
    const h = heights();
    expect(Math.max(...h) - Math.min(...h)).toBeGreaterThan(1);
    for (let x = 1; x < W; x++) expect(Math.abs(snow.heightAt(x) - snow.heightAt(x - 1))).toBeLessThan(1);
  });

  it("catches flakes on its surface instead of letting them sink in", () => {
    run(300_000);
    run(5_000, () => {
      for (const f of snow.flakes) expect(f.y).toBeLessThanOrEqual(H - snow.heightAt(f.x) + 1.5);
    });
  });

  it("melts away when turned off, and sinks when the depth is lowered", () => {
    run(300_000);
    snow.configure({ ...CONFIG, depth: 10 });
    run(5_000);
    expect(Math.max(...heights())).toBeLessThanOrEqual(H * 0.1 + 0.1);
    expect(average(heights())).toBeGreaterThan(1);
    snow.configure({ ...CONFIG, settle: false });
    run(5_000);
    expect(Math.max(...heights())).toBe(0);
  });

  it("survives a resize", () => {
    run(120_000);
    const before = snow.heightAt(100);
    snow.resize(W / 2, H);
    expect(snow.heightAt(100)).toBeCloseTo(before, 5);
    snow.resize(W, H);
    expect(snow.heightAt(100)).toBeCloseTo(before, 5);
  });
});

describe("cursor wind", () => {
  const shift = (drift, vx) => {
    const make = () => {
      const s = api.createSnow(seeded(11));
      s.configure({ ...CONFIG, drift });
      s.resize(W, H);
      return s;
    };
    const calm = make();
    const windy = make();
    const near = calm.flakes.map((f) => Math.abs(f.x - 960) < 40);
    windy.moveCursor({ x: 960, y: 24, vx, vy: 0 });
    calm.step(33);
    windy.step(33);
    const d = windy.flakes.map((f, i) => f.x - calm.flakes[i].x);
    return { near: d.filter((_, i) => near[i]), far: d.filter((_, i) => Math.abs(calm.flakes[i].x - 960) > 300) };
  };

  it("pushes nearby flakes the way the cursor moves and leaves distant ones alone", () => {
    const right = shift(5, 800);
    expect(right.near.length).toBeGreaterThan(0);
    expect(average(right.near)).toBeGreaterThan(0.2);
    expect(right.far.every((d) => d === 0)).toBe(true);
    expect(average(shift(5, -800).near)).toBeLessThan(-0.2);
  });

  it("is off at 0", () => expect(shift(0, 800).near.every((d) => d === 0)).toBe(true));

  it("ignores broken cursor data", () => {
    snow.moveCursor({ x: 960, y: 24, vx: NaN });
    snow.moveCursor({});
    snow.step(33);
    expect(snow.flakes.every((f) => Number.isFinite(f.x) && Number.isFinite(f.y))).toBe(true);
  });
});

it("falls back to sane values for missing or broken settings", () => {
  snow.configure({ density: "x", speed: undefined, drift: null, depth: NaN });
  run(5_000);
  expect(snow.flakes).toHaveLength(80);
  expect(snow.flakes.every((f) => Number.isFinite(f.x) && Number.isFinite(f.y))).toBe(true);
  expect(average(heights())).toBeGreaterThan(0);
});
