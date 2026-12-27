// Luật chơi của bưu điện ống hơi (office.js) và sổ lưu (save.js).
import { describe, expect, it } from "vitest";
import "../external/tube-post/office.js";
import "../external/tube-post/save.js";

const { createOffice, floorPlan, INTAKE } = globalThis.PostOffice;
const { addTo, dayOf } = globalThis.PostSave;

/** Số ngẫu nhiên lặp lại được. */
function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
function run(o, seconds, each) {
  const events = [];
  for (let t = 0; t < seconds; t += 0.05) {
    each?.(o);
    events.push(...o.step(0.05));
  }
  return events;
}
const count = (events, type) => events.filter((e) => e.type === type).length;

describe("floor plan", () => {
  it("fits the strip at every width, and shrinks instead of cutting bays off", () => {
    for (let w = 60; w < 2500; w += 7) {
      const p = floorPlan(w);
      expect(p.bays).toBeGreaterThanOrEqual(2);
      expect(p.bays).toBeLessThanOrEqual(5);
      expect(p.width * p.shrink).toBeLessThanOrEqual(w + 1e-6);
      expect(p.bay).toBeGreaterThanOrEqual(100 - 1e-6);
    }
  });
});

describe("left alone", () => {
  it.each([300, 460, 614, 900])("the switchman sorts everything right, slowly, at width %i", (w) => {
    const o = createOffice(floorPlan(w), { rnd: seeded(w) });
    const events = run(o, 600);
    expect(count(events, "wrong")).toBe(0);
    expect(count(events, "sorted")).toBeGreaterThan(30);
    expect(count(events, "sorted")).toBeLessThan(220);
    expect(o.streak).toBe(0);
  });

  it("never sends capsules to one desk more than three times in a row", () => {
    const o = createOffice(floorPlan(614), { rnd: seeded(5) });
    const bays = run(o, 900).filter((e) => e.type === "sorted").map((e) => e.bay);
    expect(bays.some((b, i) => i > 2 && [1, 2, 3].every((k) => bays[i - k] === b))).toBe(false);
  });
});

describe("a player", () => {
  /** Bẻ ghi đúng cho viên ống gần từng chỗ rẽ nhất. */
  function perfect(o) {
    for (let i = 0; i < o.plan.bays - 1; i++) {
      const c = o.capsules.filter((c) => c.on === null && c.x < o.plan.junction[i]).sort((a, b) => b.x - a.x)[0];
      if (c && c.dest >= i && (o.want[i] ?? o.open[i]) !== (c.dest === i)) o.toggle(i);
    }
    o.wake();
  }

  it("can keep a long streak going at every width: no capsule is ever impossible", () => {
    for (const w of [300, 420, 614, 900]) {
      const o = createOffice(floorPlan(w), { rnd: seeded(w + 1) });
      o.wake();
      const events = run(o, 400, perfect);
      expect(count(events, "wrong")).toBe(0);
      expect(o.streak).toBeGreaterThan(80);
    }
  });

  it("gets the capsule back after a wrong desk, and loses the streak", () => {
    const o = createOffice(floorPlan(614), { rnd: seeded(3) });
    o.toggle(0); // mọi viên ống rơi xuống bàn đầu
    const seen = [];
    const events = run(o, 60, () => {
      o.wake();
      for (const c of o.capsules) if (c.again && !seen.includes(c.id)) seen.push(c.id);
    });
    expect(events.filter((e) => e.type === "sorted").every((e) => e.bay === 0)).toBe(true);
    expect(count(events, "wrong")).toBeGreaterThan(2);
    expect(seen.length).toBeGreaterThan(1);
  });

  it("cannot cut a capsule in half: a click while one passes takes effect afterwards", () => {
    const o = createOffice(floorPlan(614), { rnd: seeded(4) });
    o.wake();
    const x = o.plan.junction[0];
    run(o, 20, () => {
      const c = o.capsules.find((c) => c.on === null && Math.abs(c.x - x) < 5);
      if (c && o.want[0] === null && !o.open[0]) {
        o.toggle(0);
        expect(o.open[0]).toBe(false);
        expect(o.want[0]).toBe(true);
      }
    });
    expect(o.open[0]).toBe(true);
  });

  it("has no switch at the last desk", () => {
    const o = createOffice(floorPlan(614), { rnd: seeded(1) });
    expect(o.toggle(o.plan.bays - 1)).toBe(false);
    expect(o.toggle(-1)).toBe(false);
    expect(o.auto).toBe(true);
  });

  it("hands the switches back after a while without a click", () => {
    const o = createOffice(floorPlan(614), { rnd: seeded(8) });
    o.toggle(1);
    expect(o.auto).toBe(false);
    run(o, 5);
    expect(o.helper.state).toMatch(/walk|read/);
    run(o, 41);
    expect(o.auto).toBe(true);
    expect(count(run(o, 90), "sorted")).toBeGreaterThan(3);
  });
});

it("moves things smoothly: nothing jumps between two steps", () => {
  const o = createOffice(floorPlan(614), { rnd: seeded(9) });
  o.wake();
  let before = new Map();
  let man = o.helper.x;
  run(o, 200, () => {
    if (Math.floor(o.t) % 7 === 0) o.toggle(Math.floor(o.t / 7) % 3);
    const now = new Map(o.capsules.map((c) => [c.id, c.on === null ? c.x : o.plan.junction[c.on] + c.s]));
    for (const [id, x] of now) if (before.has(id)) expect(Math.abs(x - before.get(id))).toBeLessThan(10);
    expect(Math.abs(o.helper.x - man)).toBeLessThan(3);
    before = now;
    man = o.helper.x;
  });
  for (const c of o.capsules) expect(c.x).toBeLessThan(o.plan.width);
});

describe("ledger", () => {
  it("adds to what is there, starts today's count again on a new day, never lowers the record", () => {
    const a = addTo(null, { sorted: 3, streak: 5 }, "2026-12-27");
    expect(a).toMatchObject({ total: 3, today: 3, day: "2026-12-27", best: 5 });
    const b = addTo(a, { sorted: 2, streak: 1 }, "2026-12-28");
    expect(b).toMatchObject({ total: 5, today: 2, day: "2026-12-28", best: 5 });
  });

  it.each([null, "x", [], { total: -4, today: "9", best: NaN }, { total: 1e99 }])("survives a broken ledger: %j", (bad) => {
    const r = addTo(bad, { sorted: 1, streak: 0 }, "2026-12-27");
    expect(r.today).toBe(1);
    expect(Number.isSafeInteger(r.total)).toBe(true);
  });

  it("uses the local day", () => {
    expect(dayOf(new Date(2026, 11, 7, 23, 59))).toBe("2026-12-07");
  });
});

it("starts right of the intake block", () => {
  expect(floorPlan(614).junction[0]).toBeGreaterThan(INTAKE);
});
