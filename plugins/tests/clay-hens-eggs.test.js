// Luật đẻ và sưu tập trứng (eggs.js), bản lưu (save.js) và việc của đàn gà (flock.js), không có hình.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

let E;
let createSave;
let createFlock;
let SKINS;
const MIN = 60_000;
const T0 = new Date(2026, 11, 27, 12, 0).getTime();
const CFG = { pace: "normal", hourOf: (ts) => new Date(ts).getHours() };
const HALF = () => 0.5;

function dice(seed) {
  let a = seed;
  return () => ((a = (a * 16807) % 2147483647) - 1) / 2147483646;
}

beforeAll(async () => {
  for (const f of ["eggs", "clay", "flock", "save"]) await import(`../external/clay-hens/${f}.js`);
  E = globalThis.HenEggs;
  ({ createSave } = globalThis.HenSave);
  ({ createFlock } = globalThis.HenFlock);
  ({ SKINS } = globalThis.HenClay);
});

/** Chạy từ `state` tới `now`, mỗi bước một phút. */
function live(state, from, to, rnd = dice(3)) {
  let s = state;
  for (let t = from; t <= to; t += MIN) s = E.advance(s, t, CFG, rnd).state;
  return s;
}

describe("laying", () => {
  it("gives the first egg within a minute, then keeps the pace", () => {
    let s = E.advance(E.fresh(), T0, CFG, HALF).state;
    expect(s.eggs).toEqual([]);
    s = E.advance(s, T0 + MIN, CFG, HALF).state;
    expect(s.eggs).toHaveLength(1);
    expect(E.advance(s, T0 + 5 * MIN, CFG, HALF).laid).toEqual([]);
    expect(E.advance(s, T0 + 12 * MIN, CFG, HALF).laid).toHaveLength(1);
  });

  it("stops at six eggs, each in a place of its own, even after a week away", () => {
    const s = E.advance(E.advance(E.fresh(), T0, CFG, HALF).state, T0 + 7 * 24 * 60 * MIN, CFG, dice(5)).state;
    expect(s.eggs).toHaveLength(E.MAX);
    expect(new Set(s.eggs.map((e) => e.slot)).size).toBe(E.MAX);
    expect(E.advance(s, T0 + 8 * 24 * 60 * MIN, CFG, HALF).state).toBe(s);
  });

  it("starts laying again only some time after room is made", () => {
    const full = live(E.fresh(), T0, T0 + 200 * MIN);
    const now = T0 + 500 * MIN;
    const s = E.pick(full, full.eggs[0].id).state;
    const r = E.advance(s, now, CFG, HALF);
    expect(r.laid).toEqual([]);
    expect(r.state.next).toBe(now + 10 * MIN);
  });

  it("does not go silent for hours when the PC clock is set back", () => {
    const s = live(E.fresh(), T0, T0 + 5 * MIN);
    const back = T0 - 600 * MIN;
    expect(E.advance(s, back, CFG, HALF).state.next).toBeLessThanOrEqual(back + 14 * MIN);
  });

  it("lays the two timed kinds only at their hour", () => {
    const kinds = (hour) => new Set(Array.from({ length: 400 }, (_, i) => E.choose({}, hour, () => i / 400)));
    expect(kinds(12).has("moon") || kinds(12).has("sunrise")).toBe(false);
    expect(kinds(23).has("moon") && kinds(2).has("moon")).toBe(true);
    expect(kinds(6).has("sunrise")).toBe(true);
  });

  it("can fill the whole collection", () => {
    const rnd = dice(11);
    let s = E.fresh();
    let t = T0;
    for (let i = 0; i < 12_000 && E.kindsFound(s) < E.KINDS.length; i++, t += 10 * MIN) {
      s = E.advance(s, t, CFG, rnd).state;
      for (const e of s.eggs) s = E.pick(s, e.id).state;
    }
    expect(E.kindsFound(s)).toBe(24);
  });

  it("has a clay skin and both names for every kind", () => {
    expect(Object.keys(SKINS).sort()).toEqual(E.KINDS.map((k) => k.id).sort());
    for (const k of E.KINDS) expect(k.name.vi && k.name.en).toBeTruthy();
  });
});

describe("picking and saves", () => {
  it("counts each kind and tells a new one", () => {
    const s = { ...E.fresh(), eggs: [{ id: 1, kind: "gold", slot: 0 }, { id: 2, kind: "gold", slot: 1 }] };
    const a = E.pick(s, 1);
    expect(a.picked).toMatchObject({ kind: "gold", isNew: true });
    const b = E.pick(a.state, 2);
    expect(b.picked.isNew).toBe(false);
    expect(b.state).toMatchObject({ found: { gold: 2 }, eggs: [], last: ["gold", "gold"] });
    expect(E.pick(b.state, 2).picked).toBeNull();
  });

  it("keeps what it can of a damaged save, and kinds it does not know", () => {
    const { state } = E.parse({ schemaVersion: 1, eggs: [{ id: 4, kind: "gold", slot: 2 }, { id: 5, kind: "nope", slot: 1 }, null, { id: 6, kind: "sky", slot: 99 }], found: { gold: 2, future: 1, sky: "x" }, next: "soon", last: ["sky", 5] });
    expect(state).toMatchObject({ eggs: [{ id: 4 }], found: { gold: 2, future: 1 }, next: 0, last: ["sky"], serial: 5 });
    for (const v of [null, 5, "x", { eggs: 4, found: 3, last: {} }]) expect(E.parse(v).state).toEqual(E.fresh());
  });

  it("goes through the disk for every pick, in the store shared by the plugin", () => {
    const disk = { flock: { ...E.fresh(), serial: 3, next: T0 + 9 * MIN, eggs: [{ id: 1, kind: "sky", slot: 0 }, { id: 2, kind: "mint", slot: 3 }] } };
    const sent = [];
    const seen = [];
    let ok = true;
    const save = createSave({ send: (kind, data, id) => sent.push({ kind, data, id }), now: () => T0, cfg: () => CFG, rnd: HALF, log() {}, onChange: (s, e) => seen.push(e) });
    const host = () => {
      while (sent.length) {
        const { kind, data, id } = sent.shift();
        expect(data.scope).toBe("plugin");
        if (kind === "storageSet") disk[data.key] = structuredClone(data.value);
        save.result(id, ok ? { ok, value: disk[data.key], scope: "plugin" } : { ok, error: "x" });
      }
    };
    save.pick(1);
    save.pick(1);
    save.pick(2);
    host();
    expect(disk.flock).toMatchObject({ eggs: [], found: { sky: 1, mint: 1 } });
    expect(seen.map((e) => e.picked?.kind ?? null)).toEqual(["sky", null, "mint"]);
    const before = JSON.stringify(disk);
    ok = false;
    save.sync();
    host();
    expect(JSON.stringify(disk)).toBe(before);
    ok = true;
    disk.flock = { schemaVersion: 9, found: { gold: 5 } };
    save.sync();
    host();
    expect(disk.flock).toEqual({ schemaVersion: 9, found: { gold: 5 } });
  });
});

describe("flock", () => {
  let flock;
  beforeEach(() => {
    flock = createFlock({ rnd: dice(17) });
    flock.configure({ width: 300, left: 26, hens: 3, night: false });
  });
  const run = (ms, each = () => {}) => {
    for (let t = 0; t < ms; t += 83) each(flock.step(83));
  };

  it("keeps every hen on the grass and every joint a number, whatever happens", () => {
    let n = 0;
    run(400_000, (s) => {
      if (n++ % 90 === 0) flock.startle(150);
      if (n % 70 === 0) flock.poke(n % 3);
      for (const h of s.hens) {
        expect(h.x).toBeGreaterThanOrEqual(26);
        expect(h.x).toBeLessThanOrEqual(300);
        expect([h.pose.hx, h.pose.hy, h.pose.tilt, h.pose.wing, h.pose.low, ...h.pose.feet.flat()].every(Number.isFinite)).toBe(true);
      }
    });
  });

  it("walks a hen over to lay each egg, once, also with a single hen", () => {
    for (const hens of [3, 1]) {
      flock.configure({ hens });
      const laid = [];
      [40, 160, 288].forEach((x, i) => flock.lay({ id: hens * 10 + i, x }));
      run(120_000, (s) => laid.push(...s.laid.map((id) => id)));
      expect(laid.sort()).toEqual([0, 1, 2].map((i) => hens * 10 + i));
    }
  });

  it("still lays an egg after its hen was taken away, and drops one that is gone", () => {
    [40, 160, 280].forEach((x, id) => flock.lay({ id: id + 1, x }));
    run(200);
    flock.configure({ hens: 1 });
    flock.forget([2]);
    const laid = [];
    run(120_000, (s) => laid.push(...s.laid));
    expect(laid.sort()).toEqual([1, 3]);
  });

  it("mostly sleeps at night", () => {
    const asleep = (night) => {
      flock.configure({ night });
      let n = 0;
      run(300_000, (s) => (n += s.hens.filter((h) => h.act === "doze").length));
      return n;
    };
    expect(asleep(true)).toBeGreaterThan(asleep(false) * 1.5);
  });
});
