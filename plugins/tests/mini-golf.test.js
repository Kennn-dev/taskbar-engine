// Luật chơi của mini golf: sân, vật lý bóng, và hố nào cũng đánh được trong số gậy chuẩn.
import { beforeAll, describe, expect, it } from "vitest";

let C;
let P;
beforeAll(async () => {
  await import("../external/mini-golf/course.js");
  await import("../external/mini-golf/physics.js");
  C = globalThis.GolfCourse;
  P = globalThis.GolfPhysics;
});

const bare = (extra) => ({ L: 300, start: [20, 16], cup: [280, 16], walls: [], sand: [], water: [], slopes: [], bumpers: [], rotors: [], gates: [], pipes: [], ...extra });
const inside = (c, b) => b.x >= C.RIM && b.x <= c.L - C.RIM && b.y >= C.RIM && b.y <= C.H - C.RIM;

/** Đánh lần lượt, mỗi gậy thử nhiều hướng rồi giữ vài thế tốt nhất. */
function fewest(c, limit) {
  const free = (b) => Math.hypot(b.x - c.cup[0], b.y - c.cup[1]);
  let spots = [{ x: c.start[0], y: c.start[1] }];
  for (let n = 1; n <= limit; n++) {
    const next = [];
    for (const s of spots) {
      for (let a = 0; a < 90; a++) {
        for (const power of [0.35, 0.5, 0.65, 0.8, 1]) {
          const r = P.rehearse(c, s, (a / 90) * 2 * Math.PI, power, 3.3 * n + (a % 5));
          if (r.end === "cup") return n;
          if (r.end === "rest") next.push(r.ball);
        }
      }
    }
    // Giữ các thế trải đều theo chiều ngang, ưu tiên gần lỗ.
    const best = new Map();
    for (const b of next.sort((p, q) => free(p) - free(q))) {
      const key = `${Math.round(b.x / 25)}:${Math.round(b.y / 8)}`;
      if (!best.has(key) && best.size < 10) best.set(key, b);
    }
    spots = [...best.values()];
  }
  return Infinity;
}

describe("holes", () => {
  for (const length of [220, 400, 620]) {
    it(`can all be finished within par on a course ${length} units long, also mirrored`, () => {
      for (let i = 0; i < C.COUNT; i++) {
        const c = C.build(i, length, i % 2 === 1);
        expect([i + 1, fewest(c, c.par) <= c.par]).toEqual([i + 1, true]);
      }
    }, 60_000);
  }

  it("start and cup are free of walls, water and moving parts", () => {
    for (let i = 0; i < C.COUNT; i++) {
      for (const flip of [false, true]) {
        const c = C.build(i, 220, flip);
        const b = P.newBall(c.start);
        for (let n = 0; n < 4000; n++) expect(P.step(c, b, n * P.STEP)).toBe(null);
        expect([b.x, b.y]).toEqual(c.start);
        expect(inside(c, { x: c.cup[0], y: c.cup[1] })).toBe(true);
      }
    }
  });

  it("keeps the length inside its limits", () => {
    expect(C.build(0, 10).L).toBe(C.MIN_L);
    expect(C.build(0, 5000).L).toBe(C.MAX_L);
  });
});

describe("ball", () => {
  it("never leaves the course and always comes to rest", () => {
    for (let i = 0; i < C.COUNT; i++) {
      const c = C.build(i, 300);
      for (let n = 0; n < 40; n++) {
        const r = P.rehearse(c, { x: c.start[0], y: c.start[1] }, n * 0.61, 1, n * 0.7, { seconds: 30 });
        expect(inside(c, r.ball)).toBe(true);
        expect(r.ball.moving).toBe(false);
      }
    }
  });

  it("rolls farther with more power, and stops short in sand", () => {
    const go = (c, p) => P.rehearse(c, { x: 20, y: 6 }, 0, p, 0).ball.x;
    expect(go(bare(), 0.5)).toBeGreaterThan(go(bare(), 0.3) + 30);
    expect(go(bare({ sand: [{ x: 90, y: 6, rx: 30, ry: 10 }] }), 0.5)).toBeLessThan(go(bare(), 0.5) - 20);
  });

  it("drops in the cup when slow, runs over it when fast", () => {
    const c = bare({ cup: [100, 16] });
    expect(P.rehearse(c, { x: 60, y: 16 }, 0, 0.4, 0).end).toBe("cup");
    expect(P.rehearse(c, { x: 60, y: 16 }, 0, 1, 0, { seconds: 0.3 }).end).toBe("rest");
  });

  it("falls into water, and comes out at the other end of a pipe", () => {
    expect(P.rehearse(bare({ water: [{ x: 60, y: 2, w: 20, h: 28 }] }), { x: 20, y: 16 }, 0, 0.6, 0).end).toBe("splash");
    const c = bare({ walls: [[[150, 2], [154, 2], [154, 30], [150, 30]]], pipes: [{ x: 100, y: 16, out: [170, 8], dir: 0 }] });
    expect(P.rehearse(c, { x: 60, y: 16 }, 0, 0.6, 0).ball.x).toBeGreaterThan(170);
  });

  it("is pushed aside by a closing gate instead of being crushed", () => {
    const c = bare({ gates: [{ x: 100, w: 3, h: 17, mid: 16, amp: 5.5, speed: 1.1, phase: 0 }] });
    const b = P.newBall([101.5, 27.7]);
    for (let n = 0; n < 4000; n++) P.step(c, b, n * P.STEP);
    expect(inside(c, b)).toBe(true);
    expect(b.x < 100 || b.x > 103).toBe(true);
  });

  it("leaves the real ball alone when rehearsing", () => {
    const from = { x: 20, y: 16 };
    const r = P.rehearse(bare(), from, 0.2, 0.7, 0, { length: 80, path: true });
    expect(from).toEqual({ x: 20, y: 16 });
    expect(r.points.length).toBeGreaterThan(4);
  });
});
