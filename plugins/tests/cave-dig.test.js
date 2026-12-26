// Luật của plugin khảo cổ: mảnh vỡ, độ cứng của đất, ghép, bảo tàng, bản lưu.
import { beforeAll, describe, expect, it } from "vitest";

let F;
let D;
beforeAll(async () => {
  await import("../external/cave-dig/finds.js");
  await import("../external/cave-dig/dig.js");
  F = globalThis.CaveFinds;
  D = globalThis.CaveDig;
});
const site = (find = "pot", cols = 380, seed = 3) => D.newSite({ seed, cols, find });
const sweep = (s, x, y, times) => {
  let freed = [];
  for (let k = 0; k < times; k++) for (let dy = -12; dy <= 12; dy += 3) freed = freed.concat(D.brush(s, x - 14, y + dy, x + 14, y + dy).freed);
  return freed;
};

describe("finds", () => {
  it("breaks every find into its parts, all inside the strip and none empty", () => {
    expect(F.FINDS.length).toBe(12);
    for (const f of F.FINDS) {
      const p = F.pieces(f.id);
      expect(p.length).toBe(f.parts);
      for (const q of p) expect(q.pts.length, f.id).toBeGreaterThan(12);
      for (const [x, y] of f.outline) expect(Math.abs(y) <= 12.5 && Math.abs(x) <= 23, f.id).toBe(true);
    }
  });
});

describe("a new site", () => {
  it("buries the fragments apart from each other, one of them already peeking out", () => {
    for (const f of F.FINDS) {
      const s = site(f.id);
      const p = F.pieces(f.id);
      const xs = s.frags.map((g, i) => [g.x - p[i].hw, g.x + p[i].hw]).sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < xs.length; i++) expect(xs[i][0], f.id).toBeGreaterThanOrEqual(xs[i - 1][1] - 1);
      expect(s.frags.some((g) => g.seen > 0.05), f.id).toBe(true);
      expect(s.frags.every((g) => g.state === 0), f.id).toBe(true);
      expect(D.dug(s)).toBeLessThan(0.3);
    }
  });
  it("comes out the same from the same seed", () => expect(D.pack({ museum: {}, site: site() })).toEqual(D.pack({ museum: {}, site: site() })));
  it("starts with finds the museum lacks, then the rarest, never the same twice in a row", () => {
    const r = () => 0.5;
    const all = Object.fromEntries(F.FINDS.map((f) => [f.id, { n: 2 }]));
    expect(D.nextFind({ ...all, fish: undefined }, r, "pot")).toBe("fish");
    expect(D.nextFind({ ...all, fish: { n: 1 } }, r, "fish")).not.toBe("fish");
  });
});

describe("digging", () => {
  it("is slower the deeper you go", () => {
    const s = site();
    s.soil.fill(1);
    const top = D.brush(s, 40, 6, 60, 6).moved;
    const low = D.brush(s, 40, 27, 60, 27).moved;
    expect(top).toBeGreaterThan(low * 1.8);
  });
  it("frees a fragment once it is brushed clean", () => {
    const s = site();
    const f = s.frags[2];
    expect(sweep(s, f.x, f.y, 1)).not.toContain(2);
    expect(sweep(s, f.x, f.y, 25)).toContain(2);
    expect(f.state).toBe(1);
    expect(D.looseAt(s, f.x, f.y)).toBe(2);
  });
  it("chips a buried fragment hit by the pick, but not a bare one", () => {
    const s = site();
    const f = s.frags[3];
    s.soil.fill(1);
    expect(D.pick(s, f.x, f.y).chipped).toBe(3);
    expect(D.flawless(s)).toBe(false);
    s.soil.fill(0);
    s.frags[1].state = 0;
    expect(D.pick(s, s.frags[1].x, s.frags[1].y).chipped).toBe(-1);
  });
});

describe("putting it together", () => {
  const slab = { x: 405, y: 16 };
  it("snaps near its own place only, and is whole when all are in", () => {
    const s = site();
    const p = F.pieces("pot");
    s.frags.forEach((f) => (f.state = 1));
    expect(D.drop(s, 0, 100, 16, slab).fitted).toBe(false);
    p.forEach((q, i) => {
      const r = D.drop(s, i, slab.x + q.cx + 3, slab.y + q.cy - 2, slab);
      expect(r).toEqual({ fitted: true, done: i === p.length - 1 });
    });
    expect(s.state).toBe("whole");
    expect(D.brush(s, 10, 10, 30, 10).moved).toBe(0);
    const m = D.toMuseum(D.toMuseum({}, s, 100), s, 200);
    expect(m.pot).toEqual({ n: 2, fine: true, first: 100 });
  });
  it("leaves a buried fragment where it is", () => expect(D.drop(site(), 0, 405, 16, slab).fitted).toBe(false));
});

describe("save", () => {
  it("round-trips and stays small at the widest", () => {
    const s = site("mammoth", 9999);
    D.brush(s, 10, 10, 60, 12);
    const v = JSON.parse(JSON.stringify(D.pack({ museum: { pot: { n: 1, fine: true, first: 5 } }, site: s })));
    expect(JSON.stringify(v).length).toBeLessThan(20_000);
    const back = D.unpack(v);
    expect(back.broken).toBe(false);
    expect(D.pack(back)).toEqual(v);
  });
  it("keeps the museum when only the site is damaged, and refuses a newer save", () => {
    const v = D.pack({ museum: { pot: { n: 1, fine: false, first: 5 } }, site: site() });
    for (const bad of [{ ...v.site, soil: "zz" }, { ...v.site, find: "__proto__" }, { ...v.site, frags: [] }, null]) {
      const r = D.unpack({ ...v, site: bad });
      expect([r.museum.pot.n, r.site, r.broken]).toEqual([1, null, true]);
    }
    expect(D.unpack({ ...v, schemaVersion: 9 })).toEqual({ newer: true });
    expect(D.unpack("x").broken).toBe(true);
    expect(D.unpack(undefined).empty).toBe(true);
  });
  it("keeps holes and fragments in place when the strip changes width", () => {
    const s = site();
    const t = D.refit(s, 200);
    expect(t.soil.length).toBe(200 * D.H);
    expect(Math.abs(D.dug(t) - D.dug(s))).toBeLessThan(0.02);
    expect(t.frags[0].x / 200).toBeCloseTo(s.frags[0].x / 380, 1);
  });
});
