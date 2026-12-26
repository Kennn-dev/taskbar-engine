// Tàu đêm: bảng giờ (timetable.js), ánh sáng (light.js), người và tín hiệu ở ga (folk.js) tính đúng theo giờ thật.
import { beforeAll, describe, expect, it } from "vitest";

let T;
let L;
let F;
let plan;
beforeAll(async () => {
  for (const f of ["timetable", "light", "landscape", "folk"]) await import(`../external/night-train/${f}.js`);
  T = globalThis.TrainTable;
  L = globalThis.TrainLight;
  F = globalThis.TrainFolk;
  plan = globalThis.TrainLand.plan;
});

const at = (h, m, s = 0) => h * 3600 + m * 60 + s;
const TUE = 2;

describe("timetable", () => {
  it("announces the next train that has not left yet", () => {
    expect(T.clock(T.next(at(22, 26), 5, TUE).minute)).toBe("22:30");
    expect(T.clock(T.next(at(22, 30), 5, TUE).minute)).toBe("22:30");
    expect(T.clock(T.next(at(22, 30, 1), 5, TUE).minute)).toBe("22:35");
    expect(T.clock(T.next(at(22, 26), 20, TUE).minute)).toBe("22:40");
  });

  it("rolls over midnight, for the board and for a train that is still on screen", () => {
    const next = T.next(at(23, 59, 30), 5, TUE);
    expect(T.clock(next.minute)).toBe("00:00");
    expect(next.at - at(23, 59, 30)).toBe(30);
    const before = T.near(at(23, 59, 59), 5, TUE).find((o) => o.minute === 0);
    const after = T.near(0, 5, TUE + 1).find((o) => o.minute === 0);
    expect(after.t - before.t).toBe(1);
    expect(after.kind).toBe(before.kind);
    const late = T.near(5, 5, TUE + 1).find((o) => o.minute === 23 * 60 + 55);
    expect(late?.t ?? 305).toBe(305);
  });

  it("runs sleepers and freight at night, no night trains at noon, steam more often at weekends", () => {
    const kinds = (from, to, day) => {
      const out = [];
      for (let m = from * 60; m < to * 60; m += 5) out.push(T.trip(m / 5, 5, day).kind);
      return out;
    };
    expect(new Set(kinds(0, 5, TUE))).toEqual(new Set(["sleeper", "freight"]));
    expect(kinds(9, 17, TUE)).not.toContain("sleeper");
    const steam = (day) => kinds(0, 24, day).filter((k) => k === "steam").length;
    expect(steam(TUE)).toBe(3);
    expect(steam(6)).toBeGreaterThan(steam(TUE));
    expect(steam(0)).toBe(steam(6));
  });

  it.each(["local", "sleeper", "steam"])("%s stands still for 30 seconds, then leaves on the dot", (kind) => {
    for (const t of [-30, -15, 0]) expect(T.offset(kind, t, 500)).toBeCloseTo(0);
    expect(T.offset(kind, -31, 500)).toBeLessThan(0);
    expect(T.offset(kind, 1, 500)).toBeGreaterThan(0);
  });

  it.each(["local", "sleeper", "steam", "express", "freight"])("%s never jumps or rolls back", (kind) => {
    let before = T.offset(kind, -150, 500);
    for (let t = -150; t <= 150; t += 1 / 30) {
      const now = T.offset(kind, t, 500);
      expect(now - before).toBeGreaterThanOrEqual(-1e-6);
      expect(now - before).toBeLessThan(5);
      before = now;
    }
  });

  it.each([200, 540, 1920])("has only one train at a time in a frame %i wide, whatever the frequency", (width) => {
    const a = plan(width);
    for (const every of [2, 5]) {
      for (let s = at(6, 0); s < at(8, 30); s += 1) {
        const seen = T.near(s, every, TUE).filter((o) => T.place(o, a.station, width).visible);
        expect(seen.length).toBeLessThanOrEqual(1);
      }
    }
  });

  it.each([540, 1920])("never makes a train appear in the middle of a frame %i wide", (width) => {
    const a = plan(width);
    for (const kind of Object.keys(T.KINDS)) {
      for (const dir of [1, -1]) for (const t of [-150, 150]) expect(T.place({ kind, dir, t }, a.station, width).visible).toBe(false);
    }
  });
});

describe("light", () => {
  it("gives a valid color for every minute, with no jump between minutes", () => {
    let before = L.at(0);
    for (let m = 1; m < 1440; m++) {
      const p = L.at(m / 60);
      for (const name of ["sky1", "sky3", "farL", "ground", "water"]) {
        expect(p[name]).toMatch(/^#[0-9a-f]{6}$/);
        for (const i of [1, 3, 5]) expect(Math.abs(parseInt(p[name].slice(i, i + 2), 16) - parseInt(before[name].slice(i, i + 2), 16))).toBeLessThan(12);
      }
      before = p;
    }
    expect(L.at(0).sky1).toBe(L.at(23.99).sky1);
  });

  it("has the sun by day, the moon by night, lamps lit in the dark only", () => {
    expect(L.lamp(12).sun).toBe(true);
    expect(L.lamp(23).sun).toBe(false);
    for (let h = 0; h < 24; h += 0.25) {
      expect(L.lamp(h).y).toBeGreaterThanOrEqual(-0.01);
      expect(L.lamp(h).x).toBeLessThanOrEqual(0.93);
    }
    expect(L.at(12).lamp).toBe(0);
    expect(L.at(23).lamp).toBe(1);
  });

  it("follows the real hour unless a fixed light is chosen", () => {
    expect(L.hourFor("auto", 13.5)).toBe(13.5);
    expect(L.hourFor("something new", 13.5)).toBe(13.5);
    expect(L.at(L.hourFor("night", 13.5)).lamp).toBe(1);
    expect(L.at(L.hourFor("day", 2)).lamp).toBe(0);
  });
});

describe("the station", () => {
  const near = (h, m, s, every = 5) => T.near(at(h, m, s), every, TUE);

  it("has everyone waiting on board before the train leaves, and nobody walks past the platform", () => {
    const a = plan(540);
    for (let n = 0; n < 288; n++) {
      const one = T.trip(n, 5, TUE);
      const folk = F.travellers(one, a);
      if (!T.KINDS[one.kind].stops) {
        expect(folk).toEqual([]);
        continue;
      }
      expect(folk.some((m) => m.boards)).toBe(true);
      for (const m of folk) {
        if (m.boards) expect(F.whereabouts(m, -1)).toBeNull();
        else expect(F.whereabouts(m, -31)).toBeNull();
        for (let t = -120; t < 40; t += 2) {
          const w = F.whereabouts(m, t);
          if (!w) continue;
          expect(w.x).toBeGreaterThanOrEqual(a.platform.from - 3);
          expect(w.x).toBeLessThanOrEqual(a.platform.to + 3);
        }
      }
    }
  });

  it("raises the green light for a departure, and the station master never teleports", () => {
    const a = plan(540);
    const n = T.near(at(5, 0, 0), 5, TUE).find((o) => o.t === 0);
    expect(T.KINDS[n.kind].stops).toBe(true);
    expect(F.master(a, near(4, 59, 58), at(4, 59, 58)).act).toBe("signal");
    let before = null;
    for (let s = at(9, 0); s < at(9, 40); s += 0.5) {
      const m = F.master(a, T.near(s, 5, TUE), s);
      if (before !== null) expect(Math.abs(m.x - before)).toBeLessThan(3.5);
      before = m.x;
    }
  });

  it("closes the crossing before any train gets there and opens it after the last car", () => {
    const a = plan(540);
    let open = 0;
    for (let s = at(6, 0); s < at(9, 0); s += 1) {
      const trains = T.near(s, 5, TUE);
      const shut = F.guard(trains).shut;
      const over = trains.some((o) => {
        const { nose, tail } = T.place(o, a.station, 540);
        return Math.min(nose, tail) < a.crossing + 18 && Math.max(nose, tail) > a.crossing;
      });
      if (over) expect(shut).toBeGreaterThan(0.9);
      if (shut === 0) open++;
    }
    expect(open).toBeGreaterThan(3600);
  });

  it("writes the board in the user's language", () => {
    const next = T.next(at(22, 26, 1), 5, TUE);
    const texts = (locale) => [F.boardText(next, at(22, 26, 1), locale).text, F.boardText(next, at(22, 26, 6), locale).text];
    expect(texts("vi").join()).toContain("Còn 4 phút");
    expect(texts("en-US").join()).toContain("In 4 min");
    expect(F.boardText(next, at(22, 26), "vi").time).toBe("22:30");
  });
});
