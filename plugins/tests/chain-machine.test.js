// Cơ học và cách xếp của cỗ máy dây chuyền: mọi thứ tự đều phải chạy tới chuông, và chạy lại được.
import { beforeAll, describe, expect, it } from "vitest";

let M;
let P;
const seeded = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647;

beforeAll(async () => {
  for (const f of ["physics", "parts", "machine"]) await import(`../external/chain-machine/${f}.js`);
  M = globalThis.ChainMachine;
  P = globalThis.ChainParts;
});

const make = (over = {}) => M.createMachine({ width: 1920, rnd: seeded(7), ...over });
const types = (m) => m.movable().map((u) => u.part.type);
function until(m, state, limit = 90) {
  let t = 0;
  while (m.state !== state && t < limit) {
    m.step(1 / 60);
    t += 1 / 60;
  }
  return t;
}

describe("the chain reaction", () => {
  it("reaches the bell in any order, and can run again", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const rnd = seeded(seed * 7919);
      const order = Array.from({ length: 6 }, () => P.KIND_LIST[Math.floor(rnd() * P.KIND_LIST.length)]);
      const m = make({ order, rnd });
      for (let run = 1; run <= 2; run++) {
        expect(m.pull()).toBe(true);
        expect(until(m, "ring"), order.join()).toBeLessThan(60);
        expect(m.runs).toBe(run);
        until(m, "ready");
        expect(m.state).toBe("ready");
      }
    }
  });

  it("does not depend on the frame rate", () => {
    const end = (fps) => {
      const m = make({ rnd: seeded(3) });
      m.pull();
      let t = 0;
      while (m.state !== "ring" && t < 90) {
        m.step(1 / fps);
        t += 1 / fps;
      }
      return t;
    };
    expect(Math.abs(end(60) - end(30))).toBeLessThan(1.5);
  });

  it("runs differently when the parts are arranged differently", () => {
    const time = (order) => {
      const m = make({ order, parts: 3 });
      m.pull();
      return until(m, "ring");
    };
    expect(Math.abs(time(["cradle", "loop", "sling"]) - time(["screw", "domino", "lift"]))).toBeGreaterThan(1);
  });

  it("stands every domino up again and puts a marble back in every seat", () => {
    const m = make({ order: ["domino", "sling", "cradle"], parts: 3 });
    m.pull();
    until(m, "ring");
    const row = m.line.find((u) => u.part.type === "domino").part;
    expect(row.tiles.every((d) => d.a > 1)).toBe(true);
    until(m, "ready");
    expect(row.tiles.every((d) => d.a === 0)).toBe(true);
    for (const u of m.movable()) expect(u.part.balls[1].on).toBe(true);
    expect(m.line[0].part.balls[0].on).toBe(true);
  });

  it("ignores the lever while it is running", () => {
    const m = make();
    m.pull();
    expect(m.pull()).toBe(false);
  });
});

describe("the layout", () => {
  it.each([300, 500, 900, 1280, 1920, 3440])("fits in %i units, in every position", (width) => {
    for (const place of ["around", "left", "center", "right"]) {
      const m = make({ width, place, parts: 12 });
      const last = m.line.at(-1);
      expect(m.line[0].x).toBeGreaterThanOrEqual(0);
      expect(last.x + last.part.w).toBeLessThanOrEqual(width + 0.01);
      expect(m.movable().length).toBeGreaterThan(0);
    }
  });

  it("leaves only a thin tube in the middle of a wide taskbar", () => {
    const m = make({ width: 1920 });
    const tube = m.line.find((u) => u.part.type === "tube");
    expect(tube.x).toBeLessThan(1920 * 0.3);
    expect(tube.x + tube.part.w).toBeGreaterThan(1920 * 0.5);
  });

  it("falls back to the default for a missing or broken saved order", () => {
    expect(M.fullOrder(undefined)).toEqual(M.DEFAULT_ORDER);
    expect(M.fullOrder("x")).toEqual(M.DEFAULT_ORDER);
    expect(M.fullOrder(["lift", "nope", 3, null]).slice(0, 2)).toEqual(["lift", M.DEFAULT_ORDER[1]]);
  });
});

describe("rearranging", () => {
  it("dragging a part past its neighbour trades places", () => {
    const m = make({ place: "left" });
    const [a, b] = m.movable();
    expect(m.drag(a, a.x + a.part.w)).toBe(true);
    m.drop(a);
    expect(types(m).slice(0, 2)).toEqual([b.part.type, a.part.type]);
    expect(m.order.slice(0, 2)).toEqual([b.part.type, a.part.type]);
    for (let i = 0; i < 90; i++) m.step(1 / 60);
    expect(a.x).toBe(a.to);
  });

  it("carries a part across the tube to the other side", () => {
    const m = make();
    const part = m.movable()[2];
    const tube = m.line.find((u) => u.part.type === "tube");
    m.drag(part, tube.x + tube.part.w - 20);
    m.drop(part);
    expect(m.movable().indexOf(part)).toBe(3);
  });

  it("clicking a part changes its kind and still fits", () => {
    const m = make();
    const unit = m.movable()[0];
    const seen = new Set([unit.part.type]);
    for (let i = 0; i < 5; i++) {
      expect(m.swap(unit)).toBe(true);
      seen.add(unit.part.type);
      const last = m.line.at(-1);
      expect(last.to + last.part.w).toBeLessThanOrEqual(1920);
    }
    expect(seen.size).toBe(6);
    m.pull();
    expect(until(m, "ring")).toBeLessThan(60);
  });

  it("holds still while the machine runs", () => {
    const m = make();
    const unit = m.movable()[0];
    m.pull();
    expect(m.drag(unit, 500)).toBe(false);
    expect(m.swap(unit)).toBe(false);
  });
});
