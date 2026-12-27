// Bộ máy gấp giấy và diễn biến của origami: giấy không giãn, không rách, và con nào cũng gấp xong rồi rời đi.
import { beforeAll, describe, expect, it } from "vitest";

let F;
let M;
let S;
const seeded = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const area = (p) => Math.abs(p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - a[1] * p[(i + 1) % p.length][0], 0)) / 2;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0));

beforeAll(async () => {
  for (const f of ["fold", "models", "scene"]) await import(`../external/origami/${f}.js`);
  F = globalThis.OrigamiFold;
  M = globalThis.OrigamiModels;
  S = globalThis.OrigamiScene;
});

describe("folding", () => {
  const half = { line: [[-1, 0], [1, 0]], side: [0, -1] };

  it("folds the chosen side over and shows the other face", () => {
    const { after } = F.fold(F.sheet(true), half);
    expect(after).toHaveLength(2);
    const [still, moved] = [after.find((f) => f.up), after.find((f) => !f.up)];
    expect(moved.z).toBeGreaterThan(still.z);
    for (const p of moved.p) expect(F.at(moved.m, p)[1]).toBeGreaterThanOrEqual(-1e-9);
  });

  it("puts a mountain fold behind, and leaves only a crease when undone", () => {
    const back = F.fold(F.sheet(true), { ...half, dir: -1 }).after;
    expect(back.find((f) => !f.up).z).toBeLessThan(back.find((f) => f.up).z);
    const crease = F.fold(F.sheet(true), { ...half, undo: true }).after;
    expect(crease).toHaveLength(2);
    expect(crease.every((f) => f.up)).toBe(true);
  });

  it("never stretches the paper while a flap turns", () => {
    const done = F.fold(F.sheet(true), half);
    for (const t of [0, 0.2, 0.5, 0.8, 1]) {
      F.during(done, half, t).forEach((f, i) => {
        const flat = done.before[i].p;
        f.pts.forEach((p, j) => expect(dist(p, f.pts[(j + 1) % flat.length])).toBeCloseTo(dist(flat[j], flat[(j + 1) % flat.length]), 6));
      });
    }
  });

  it("collapses the crane without stretching a single triangle", () => {
    const states = [0, 0.3, 0.7, 1].map((c) => M.gather(c)).concat([[0.4, 0], [1, 0], [1, 0.6], [1, 1]].map(([a, b]) => M.petal(a, b)));
    for (const v of states) {
      for (const f of M.CRANE) {
        f.v.forEach((n, i) => {
          const o = f.v[(i + 1) % 3];
          expect(dist(v[n], v[o])).toBeCloseTo(dist(M.PAPER[n], M.PAPER[o]), 6);
        });
      }
    }
  });
});

describe("the animals", () => {
  it("keeps every bit of the sheet, unstretched, to the last fold", () => {
    for (const m of M.LIST) {
      const { facets } = M.compile(m.start(), m.steps);
      expect(facets.reduce((s, f) => s + area(f.p), 0), m.id).toBeCloseTo(4, 5);
      for (const f of facets) expect(Math.abs(f.m[0] * f.m[3] - f.m[1] * f.m[2])).toBeCloseTo(1, 6);
    }
  });

  it("does not tear: the two sides of every crease stay together", () => {
    for (const m of M.LIST) {
      const { facets } = M.compile(m.start(), m.steps);
      for (const a of facets) {
        for (const b of facets) {
          if (a === b) continue;
          for (const p of a.p) {
            for (const q of b.p) {
              if (dist(p, q) < 1e-6) expect(dist(F.at(a.m, p), F.at(b.m, q)), m.id).toBeLessThan(1e-6);
            }
          }
        }
      }
    }
  });

  it("moves on smoothly from one step to the next", () => {
    for (const m of M.LIST) {
      const { phases } = M.compile(m.start(), m.steps);
      for (let i = 1; i < phases.length; i++) {
        const [a, b] = [S.box(phases[i - 1].shape(1)), S.box(phases[i].shape(0))];
        for (const k of ["x0", "y0", "x1", "y1"]) expect(Math.abs(a[k] - b[k]), `${m.id} ${i} ${k}`).toBeLessThan(0.02);
      }
    }
  });
});

describe("the scene", () => {
  const make = (over = {}) => {
    const s = S.createScene({ width: 900, rnd: seeded(5), ...over });
    s.options = { rest: 5, animal: "mix", speed: 5, ...over.options };
    return s;
  };
  function run(s, seconds, each) {
    for (let t = 0; t < seconds; t += 1 / 30) {
      s.step(1 / 30);
      each?.(s);
    }
  }

  it("folds each animal once before repeating, and each one leaves the taskbar", () => {
    const s = make({ width: 400 });
    const seen = [];
    s.onDone = () => seen.push(s.walkers.at(-1).model.id);
    run(s, 240, () => {
      for (const item of s.items()) for (const f of item.shape) for (const p of f.pts) expect(p.every(Number.isFinite)).toBe(true);
    });
    expect(new Set(seen.slice(0, 5)).size).toBe(5);
    expect(s.walkers.length).toBeLessThan(4);
  });

  it("never has more than a few animals out at once", () => {
    const s = make({ width: 6000, options: { animal: "caterpillar", speed: 10 } });
    let most = 0;
    run(s, 300, () => (most = Math.max(most, s.walkers.length)));
    expect(most).toBe(4);
  });

  it("a click on the waiting sheet changes the animal, a click while folding hurries it", () => {
    const s = make();
    run(s, 1.6);
    expect(s.state).toBe("rest");
    const before = s.next.id;
    expect(s.click()).toBe("pick");
    expect(s.next.id).not.toBe(before);
    const time = (click) => {
      const q = make({ options: { animal: "crane" } });
      let t = 0;
      while (!q.walkers.length && t < 60) {
        q.step(1 / 30);
        if (click && q.state === "fold") q.click();
        t += 1 / 30;
      }
      return t;
    };
    expect(time(true)).toBeLessThan(time(false) * 0.6);
  });

  it("walks away from the side it was folded on", () => {
    for (const [place, sign] of [["left", 1], ["right", -1]]) {
      const s = make({ place });
      while (!s.walkers.length) s.step(1 / 30);
      run(s, 4);
      expect(Math.sign(s.walkers[0].x - s.home)).toBe(sign);
    }
  });

  it("folds every hundredth sheet out of gold paper", () => {
    const s = make({ count: 99 });
    run(s, 1);
    expect(s.gold).toBe(true);
    expect(make({ count: 5 }).gold).toBe(false);
  });
});
