import { beforeAll, describe, expect, it } from "vitest";

let S;
beforeAll(async () => {
  await import("../builtin/art-frame/stage.js");
  S = globalThis.ArtStage;
});

it("guesses square frames in a row, and lets the user decide", () => {
  expect(S.sheetFrames(96, 16, 0)).toBe(6);
  expect(S.sheetFrames(32, 16, 0)).toBe(1); // ảnh ngang 2:1 thường gặp
  expect(S.sheetFrames(100, 16, 0)).toBe(1);
  expect(S.sheetFrames(3000, 1000, 0)).toBe(1); // ảnh chụp toàn cảnh
  expect(S.sheetFrames(96, 16, 1)).toBe(1);
  expect(S.sheetFrames(100, 16, 5)).toBe(5);
  expect(S.sheetFrames(16, 16, undefined)).toBe(1);
});

it("shows each frame for its own time and loops", () => {
  const d = [100, 50, 200];
  expect(S.frameAt(d, 0)).toEqual({ index: 0, left: 100 });
  expect(S.frameAt(d, 120)).toEqual({ index: 1, left: 30 });
  expect(S.frameAt(d, 350)).toEqual({ index: 0, left: 100 });
  expect(S.frameAt([125], 999).left).toBe(Infinity);
  expect(S.frameAt([], 5)).toEqual({ index: 0, left: Infinity });
  expect([S.frameMs(0), S.frameMs(10), S.frameMs(40)]).toEqual([100, 100, 40]);
});

describe("fit", () => {
  const box = { target: 48, maxW: 400, maxH: 72, look: "auto" };
  it("scales pixel art by whole numbers only", () => {
    expect(S.fit(20, 16, box)).toEqual({ w: 60, h: 48, sharp: true });
    expect(S.fit(18, 20, box)).toEqual({ w: 36, h: 40, sharp: true });
  });
  it("scales other art smoothly, to the exact size", () => {
    expect(S.fit(300, 200, box)).toEqual({ w: 72, h: 48, sharp: false });
    expect(S.fit(18, 20, { ...box, look: "smooth" })).toMatchObject({ h: 48, sharp: false });
  });
  it("never leaves its area", () => {
    expect(S.fit(1000, 100, box)).toEqual({ w: 400, h: 40, sharp: false });
    expect(S.fit(50, 50, { ...box, target: 500 }).h).toBeLessThanOrEqual(72);
  });
});

describe("walker", () => {
  const o = { room: 100, w: 20, at: 0.5, v: 10 };
  it("stands where the user put it", () => {
    const w = S.createWalker();
    expect(w.step(1000, { ...o, move: "still" })).toEqual({ x: 40, dir: 0 });
    expect(w.step(0, { ...o, move: "still", w: 300 })).toEqual({ x: 0, dir: 0 });
  });
  it("walks to the edge and back", () => {
    const w = S.createWalker();
    const p = { ...o, move: "patrol" };
    expect(w.step(0, p)).toEqual({ x: 40, dir: 1 });
    expect(w.step(3000, p)).toEqual({ x: 70, dir: 1 });
    expect(w.step(3000, p)).toEqual({ x: 60, dir: -1 });
    expect(w.step(7000, p)).toEqual({ x: 10, dir: 1 });
    expect(w.step(1000, { ...p, w: 100 })).toEqual({ x: 0, dir: 0 }); // không còn chỗ đi
  });
  it("crosses and comes back in from the left", () => {
    const w = S.createWalker();
    const p = { ...o, move: "cross" };
    expect(w.step(0, p).x).toBe(40);
    expect(w.step(5900, p).x).toBe(99);
    expect(w.step(200, p).x).toBe(-19);
  });
  it("flips only when the picture faces the other way", () => {
    expect([S.flipped("right", 1), S.flipped("right", -1)]).toEqual([false, true]);
    expect([S.flipped("left", 1), S.flipped("left", -1)]).toEqual([true, false]);
    expect([S.flipped("none", -1), S.flipped("left", 0)]).toEqual([false, false]);
  });
});
