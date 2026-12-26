// Đàn kiến (colony.js): hang, đường đi, công việc. Không cần canvas hay host.
import { describe, expect, it } from "vitest";
import "../external/ant-colony/colony.js";

const { createColony, activityOf } = globalThis.AntColony;

const make = (over = {}) => {
  const c = createColony(7);
  c.resize(520, 32);
  if (over.saved) c.restore(over.saved);
  return c;
};
function run(c, seconds, watch) {
  for (let t = 0; t < seconds * 20; t++) {
    c.step(50);
    watch?.(t);
  }
}
const travelled = (c, seconds) => {
  let sum = 0;
  let before = new Map();
  run(c, seconds, () => {
    for (const a of c.ants) sum += Math.abs(a.phase - (before.get(a) ?? a.phase));
    before = new Map(c.ants.map((a) => [a, a.phase]));
  });
  return sum;
};

describe("load", () => {
  it("turns into more ants moving, faster, and more digging", () => {
    const [idle, busy] = [0.02, 0.95].map((cpu) => {
      const c = make();
      c.setLoad({ supported: true, cpu, memory: 0.4 });
      run(c, 60);
      const dug = c.world.dug;
      const walked = travelled(c, 60);
      return { walked, dug: c.world.dug - dug, awake: c.ants.filter((a) => a.task !== "rest").length };
    });
    expect(busy.walked).toBeGreaterThan(idle.walked * 4);
    expect(busy.dug).toBeGreaterThan(idle.dug);
    expect(busy.awake).toBeGreaterThan(idle.awake);
    expect(idle.walked).toBeGreaterThan(0);
  });

  it.each([null, 3, { supported: false, cpu: 0, memory: 0 }, { supported: true, cpu: "x" }, undefined])(
    "keeps a gentle rhythm of its own when the signal is %j",
    (bad) => {
      const c = make();
      if (bad !== undefined) c.setLoad(bad);
      expect(travelled(c, 60)).toBeGreaterThan(10);
      expect(c.load()).toBeNull();
      expect(c.activity).toBeGreaterThan(0.1);
      expect(c.activity).toBeLessThan(0.6);
    },
  );

  it("maps cpu to activity without leaving 0..1", () => {
    expect(activityOf(0)).toBeGreaterThan(0);
    expect(activityOf(0.2)).toBeLessThan(activityOf(0.5));
    expect(activityOf(1)).toBe(1);
    expect(activityOf(7)).toBe(1);
  });
});

it("keeps every ant on the walls of the nest or on the paper's edge", () => {
  const c = make();
  c.setLoad({ supported: true, cpu: 0.8, memory: 0.5 });
  run(c, 240, () => {
    for (const a of c.ants) {
      const p = c.pose(a);
      expect(Number.isFinite(p.x + p.y)).toBe(true);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(520);
      expect(p.y).toBeGreaterThan(-8);
      expect(p.y).toBeLessThan(32);
    }
  });
});

it("carries soil out before the pile outside grows", () => {
  const c = make();
  c.setLoad({ supported: true, cpu: 0.7, memory: 0.5 });
  const mound = c.world.mound;
  let carried = false;
  run(c, 120, () => {
    if (c.ants.some((a) => a.carry === "soil")) carried = true;
    if (c.world.mound > mound) expect(carried).toBe(true);
  });
  expect(c.world.mound).toBeGreaterThan(mound);
});

describe("a crumb", () => {
  it("is fetched into the store, even when the machine is idle", () => {
    const c = make();
    c.setLoad({ supported: true, cpu: 0.01, memory: 0.5 });
    run(c, 5);
    c.drop(330);
    expect(c.crumbs).toHaveLength(1);
    let held = false;
    run(c, 90, () => (held ||= c.ants.some((a) => a.carry === "food" && a.task === "fetch")));
    expect(held).toBe(true);
    expect(c.crumbs).toHaveLength(0);
  });

  it("lands inside the dug part, and there is a limit", () => {
    const c = make();
    for (let i = 0; i < 40; i++) c.drop(i % 2 ? 5000 : -50);
    run(c, 1);
    expect(c.crumbs.length).toBeLessThanOrEqual(8);
    for (const k of c.crumbs) expect(k.x).toBeLessThan(c.world.dug);
  });
});

it("starts a new page when this one is full", () => {
  const c = make({ saved: { v: 1, page: 2, dug: 0.999, seed: 5 } });
  c.setLoad({ supported: true, cpu: 1, memory: 0.5 });
  let turned = 0;
  c.onPage = () => turned++;
  run(c, 200);
  expect(turned).toBe(1);
  expect(c.world.page).toBe(3);
  expect(c.world.dug).toBeLessThan(400);
});

it("comes back to the same page and tunnel after a restart, whatever the width", () => {
  const c = make();
  c.setLoad({ supported: true, cpu: 1, memory: 0.5 });
  run(c, 200);
  const saved = JSON.parse(JSON.stringify(c.save()));
  const d = make({ saved });
  expect(d.world.dug).toBeCloseTo(c.world.dug, 0);
  expect(d.world.page).toBe(c.world.page);
  d.resize(300, 32);
  run(d, 20);
  expect(d.world.dug).toBeLessThan(300);
});

it.each([null, "x", {}, { v: 1, page: -3, dug: "9", seed: null }, { v: 99 }])("ignores a broken save %j", (bad) => {
  const c = make({ saved: bad });
  run(c, 5);
  expect(c.world.page).toBeGreaterThanOrEqual(1);
  expect(Number.isFinite(c.world.dug)).toBe(true);
});

it.each([60, 140, 220, 1900])("lives in a strip %i wide", (w) => {
  const c = createColony(1);
  c.resize(w, 32);
  c.setLoad({ supported: true, cpu: 0.9, memory: 0.9 });
  run(c, 60);
  expect(c.ants.length).toBeGreaterThan(0);
  for (const a of c.ants) expect(Number.isFinite(c.pose(a).x)).toBe(true);
});
