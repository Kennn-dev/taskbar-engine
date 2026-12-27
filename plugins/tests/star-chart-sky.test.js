// Bầu trời, hình khắc và luật nối sao của bản đồ sao: thuần tính toán.
import { beforeAll, describe, expect, it } from "vitest";

let S, G, F;
beforeAll(async () => {
  for (const f of ["sky", "figures", "game"]) await import(`../external/star-chart/${f}.js`);
  [S, G, F] = [globalThis.StarSky, globalThis.StarGame, globalThis.StarFigures.FIGURES];
});
const at = (iso) => Date.parse(iso);

describe("sky", () => {
  it.each([
    ["2026-12-24T01:28Z", 0.5, "Trăng tròn"],
    ["2027-01-07T20:24Z", 0, "Trăng non"],
    ["2024-04-08T18:21Z", 0, "Trăng non"], // nhật thực toàn phần
    ["2024-09-18T02:34Z", 0.5, "Trăng tròn"],
  ])("knows the moon of %s", (iso, age, name) => {
    const m = S.moon(at(iso));
    expect(Math.abs(((m.age - age + 1.5) % 1) - 0.5)).toBeLessThan(0.004);
    expect(S.phaseName(m.age).vi).toBe(name);
  });

  it("puts the sun and moon together at an eclipse, and the sun near 18h RA in late December", () => {
    const t = at("2024-04-08T18:21Z");
    expect(Math.abs(S.moon(t).ra - S.sun(t).ra)).toBeLessThan(0.05);
    expect(S.sun(at("2026-12-21T20:50Z")).ra).toBeCloseTo(18, 1);
  });

  it("has Orion near the meridian around midnight in late December, and drifts west with the hour", () => {
    const hour = S.starHour(at("2026-12-26T17:00Z"), 420);
    expect(Math.abs(hour - S.BY_ID.get("ori").ra)).toBeLessThan(1);
    expect(S.starHour(at("2026-12-26T18:00Z"), 420) - hour).toBeCloseTo(1.0027, 2);
    const x = (h) => S.arc(S.along(h), S.BY_ID.get("ori").along);
    expect(x(hour + 1)).toBeGreaterThan(x(hour)); // sang phải là sang tây
  });

  it("maps every right ascension onto the strip in order, without a jump at 24h", () => {
    let before = S.along(0);
    for (let ra = 0.05; ra <= 24; ra += 0.05) {
      const now = S.along(ra);
      const step = S.arc(now, before);
      expect(step).toBeGreaterThan(0);
      expect(step).toBeLessThan(60);
      before = now;
    }
  });

  it("gives each of the 20 constellations sane stars, links that reach them all, and a figure", () => {
    expect(S.SIGNS).toHaveLength(20);
    for (const s of S.SIGNS) {
      const touched = new Set(s.edges.flat());
      expect(touched.size, s.id).toBe(s.stars.length);
      for (const p of s.stars) expect(Math.max(Math.abs(p.x) - 26, Math.abs(p.y) - 10), s.id).toBeLessThanOrEqual(0);
      for (const [i, a] of s.stars.entries()) for (const b of s.stars.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y), `${s.id} ${i}`).toBeGreaterThan(4);
      expect(F[s.id].parts.length, s.id).toBeGreaterThan(5);
      // Hình phải có phần cử động riêng, không phải một khối.
      expect(F[s.id].parts.some((p) => p.joint || p.bob), s.id).toBe(true);
      for (const p of F[s.id].parts) for (const q of p.line || []) expect(Math.abs(q[1]), s.id).toBeLessThan(15.5);
    }
  });
});

describe("game", () => {
  it("engraves a constellation once every link is made, in any order", () => {
    const leo = S.BY_ID.get("leo");
    let state = G.fresh();
    const order = leo.edges.map((_, i) => i).reverse();
    order.forEach((e, i) => {
      const r = G.connect(state, "leo", e, 1000);
      expect(r.result).toBe(i === order.length - 1 ? "done" : "link");
      state = r.state;
    });
    expect(state).toMatchObject({ found: { leo: 1000 }, links: {} });
    expect(G.connect(state, "leo", 0, 2000).result).toBe("old");
    expect(G.nextStars(state, leo, 0)).toEqual([]);
  });

  it("refuses links that are not in the figure", () => {
    const leo = S.BY_ID.get("leo");
    expect(G.edgeOf(leo, 0, 5)).toBe(-1);
    expect(G.edgeOf(leo, 1, 0)).toBe(G.edgeOf(leo, 0, 1));
    expect(G.connect(G.fresh(), "leo", -1, 1).result).toBe("no");
    expect(G.connect(G.fresh(), "nope", 0, 1).result).toBe("no");
  });

  it("survives any saved junk, and leaves a newer save alone", () => {
    for (const raw of [null, 5, "x", [], { found: 3, links: { leo: "a" } }, { found: { leo: "soon", nope: 1 }, links: { leo: [99, -1, "0"] } }])
      expect(G.parse(raw).state).toEqual(G.fresh());
    expect(G.parse({ schemaVersion: 2, found: {} }).newer).toBe(true);
    expect(G.parse({ schemaVersion: 1, links: { leo: [1, 1, 0] } }).state.links).toEqual({ leo: [0, 1] });
  });

  it("merges two saves without losing either side's stars", () => {
    const a = { ...G.fresh(), links: { leo: [0, 1] }, found: { ori: 50 } };
    const b = { ...G.fresh(), links: { leo: [1, 3], ori: [0] }, found: { cma: 9 } };
    expect(G.merge(a, b)).toMatchObject({ links: { leo: [0, 1, 3] }, found: { ori: 50, cma: 9 } });
    expect(G.merge(a, b).links.ori).toBeUndefined();
  });
});
