// Mực và nước của khay mực loang: giọt đẩy nhau, dòng nước, bản lưu.
import { beforeAll, describe, expect, it } from "vitest";

let M;
beforeAll(async () => {
  await import("../external/ink-marbling/ink.js");
  M = globalThis.MarbleInk;
});
const settle = (w, s = 3) => {
  for (let i = 0; i < s * 30; i++) w.step(1 / 30);
};
const box = (p) => {
  const x = p.filter((_, i) => i % 2 === 0);
  const y = p.filter((_, i) => i % 2);
  return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
};

describe("drops", () => {
  it("spreads to its full size as a circle", () => {
    const w = M.createWater(300);
    w.drip(100, 14, 6, 0);
    expect(w.busy).toBe(true);
    settle(w);
    expect(w.busy).toBe(false);
    expect(M.area(w.drops[0].p)).toBeGreaterThan(Math.PI * 36 * 0.93);
    expect(M.area(w.drops[0].p)).toBeLessThan(Math.PI * 36 * 1.03);
  });
  it("pushes older ink outward into a ring around a new drop, taking no room from it", () => {
    const w = M.createWater(300);
    w.drip(100, 14, 5, 0);
    settle(w);
    w.drip(100, 14, 5, 1);
    settle(w);
    expect(M.area(w.drops[0].p) / (Math.PI * 50)).toBeCloseTo(1, 1);
    expect(M.area(w.drops[1].p) / (Math.PI * 25)).toBeCloseTo(1, 1);
  });
  it("shoves a neighbour aside without changing its area", () => {
    const w = M.createWater(300);
    w.drip(120, 14, 4, 0);
    settle(w);
    const before = [box(w.drops[0].p)[0], M.area(w.drops[0].p)];
    w.drip(108, 14, 7, 1);
    settle(w);
    expect(box(w.drops[0].p)[0]).toBeGreaterThan(before[0] + 1);
    expect(M.area(w.drops[0].p) / before[1]).toBeCloseTo(1, 1);
  });
});

describe("the water", () => {
  it("carries ink along the comb, then comes to rest", () => {
    const w = M.createWater(300);
    w.drip(100, 14, 6, 0);
    settle(w);
    const right = box(w.drops[0].p)[2];
    for (let i = 0; i < 12; i++) {
      w.comb(96 + i * 2, 14, 60, 0);
      w.step(1 / 30);
    }
    expect(box(w.drops[0].p)[2]).toBeGreaterThan(right + 5);
    settle(w, 12);
    expect(w.busy).toBe(false);
  });
  it("does not pile up: what flows in flows out", () => {
    const f = M.createFlow(200);
    f.push(100, 14, 80, 0, 3);
    const before = f.divergence;
    f.step(1 / 30);
    expect(f.divergence).toBeLessThan(before * 0.45);
  });
  it("keeps the point count bounded and every point finite under wild stirring", () => {
    const w = M.createWater(400);
    for (let i = 0; i < 90; i++) {
      w.drip((i * 37) % 400, (i * 11) % 28, 3 + (i % 5), i % 4 - 1);
      w.comb((i * 53) % 400, (i * 7) % 28, 150 * Math.cos(i), 150 * Math.sin(i), 5, 1);
      for (let k = 0; k < 8; k++) w.step(1 / 30);
    }
    expect(w.drops.length).toBeLessThanOrEqual(M.MAX_DROPS);
    expect(w.points).toBeLessThan(M.MAX_POINTS * 1.6);
    expect(w.drops.every((d) => d.p.every(Number.isFinite))).toBe(true);
    expect(JSON.stringify(w.pack()).length).toBeLessThan(120_000);
  });
  it("drifts gently by itself without letting ink through the walls", () => {
    const w = M.createWater(200);
    w.drip(60, 14, 8, 0);
    settle(w);
    const before = box(w.drops[0].p);
    w.drift = 1;
    settle(w, 20);
    const after = box(w.drops[0].p);
    expect(after).not.toEqual(before);
    expect(after[1]).toBeGreaterThan(-0.5);
    expect(after[3]).toBeLessThan(28.5);
  });
});

it("saves the pattern compactly and refuses a damaged one", () => {
  const w = M.createWater(300);
  w.drip(100, 14, 6, 0);
  w.drip(100, 14, 4, -1);
  settle(w);
  const v = JSON.parse(JSON.stringify(w.pack()));
  const b = M.createWater(300);
  expect(b.unpack(v, 3)).toBe(true);
  expect(b.drops.map((d) => d.ink)).toEqual([0, -1]);
  expect(M.area(b.drops[0].p) / M.area(w.drops[0].p)).toBeCloseTo(1, 1);
  for (const bad of [null, "x", [[9, [1, 2, 3, 4, 5, 6]]], [[0, [1, 2]]], [[0, [1, 2, 3, 4, 5, null]]]]) expect(b.unpack(bad, 3)).toBe(false);
  expect(b.drops.length).toBe(2);
});
