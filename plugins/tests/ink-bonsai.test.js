// Cây mọc, bị tỉa, và bản lưu của nó (grow.js, save.js).
import { beforeAll, beforeEach, expect, it } from "vitest";

const DAY = 86_400_000;
const NOW = new Date(2027, 0, 1, 12).getTime();
let G;
let createSave;
beforeAll(async () => {
  await import("../external/ink-bonsai/grow.js");
  await import("../external/ink-bonsai/save.js");
  G = globalThis.BonsaiGrow;
  ({ createSave } = globalThis.BonsaiSave);
});

const aged = (days, seed = 7, opts) => G.advance(G.newTree({ seed, now: NOW }), NOW + days * DAY, opts).tree;
const shape = (tree) => tree.nodes.map((n) => [n.i, n.p, n.x, n.y]);

it("starts as a small tree that already looks like one", () => {
  const t = G.newTree({ seed: 1, now: NOW });
  expect(t.nodes.length).toBeGreaterThan(8);
  expect(G.extent(t)).toBeLessThan(80);
  expect(G.ripe(t, t.nodes.at(-1))).toBe(1);
});

it("grows a few shoots a day, longer over weeks, and stops at the limit", () => {
  const sizes = [1, 7, 21, 60, 300].map((d) => aged(d).nodes.length);
  expect(sizes[0]).toBeGreaterThan(15);
  expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
  expect(sizes.at(-1)).toBeLessThanOrEqual(G.MAX);
  expect(G.extent(aged(40))).toBeGreaterThan(G.extent(aged(7)) + 40);
});

it("ends up as the same tree whether the PC was on all week or off", () => {
  let t = G.newTree({ seed: 9, now: NOW });
  for (let h = 1; h <= 7 * 24 * 4; h++) t = G.advance(t, NOW + (h * DAY) / 96).tree;
  const off = aged(7, 9);
  expect(shape(t)).toEqual(shape(off));
  expect(t.age).toBeCloseTo(off.age, 6);
});

it("keeps every shoot on the paper for many seeds", () => {
  for (let seed = 1; seed < 40; seed++) {
    for (const n of aged(60, seed).nodes) {
      expect(n.y).toBeGreaterThanOrEqual(5);
      expect(n.y).toBeLessThanOrEqual(25);
    }
  }
});

it("never moves an old shoot when new ones grow", () => {
  const young = aged(10);
  const old = G.advance(young, NOW + 40 * DAY).tree;
  expect(shape(old).slice(0, young.nodes.length)).toEqual(shape(young));
});

it("does not grow while the clock runs backwards, then carries on from there", () => {
  const t = aged(5);
  const back = G.advance(t, NOW - 100 * DAY).tree;
  expect(shape(back)).toEqual(shape(t));
  expect(back.age).toBe(t.age);
  expect(G.advance(back, NOW - 99 * DAY).tree.age).toBeCloseTo(t.age + 1, 6);
});

it("stays within the reach it is given", () => {
  expect(G.extent(aged(200, 7, { reach: 60 }))).toBeLessThan(G.ROOT.x + 60 + 25);
});

it("prunes a limb with everything on it, keeps the trunk's girth, and regrows bushier there", () => {
  const t = aged(20);
  const limb = t.nodes.find((n) => n.o === 1 && G.limb(t, n.i).size > 4);
  const gone = G.limb(t, limb.i);
  const before = G.loads(t).get(t.nodes[0].i);
  const { tree, removed } = G.prune(t, limb.i, { now: NOW, seed: 1 });
  expect(removed).toBe(gone.size);
  expect(tree.nodes.some((n) => gone.has(n.i))).toBe(false);
  expect(tree.nodes.every((n) => n.p < 0 || tree.nodes.some((m) => m.i === n.p))).toBe(true);
  expect(G.loads(tree).get(tree.nodes[0].i)).toBe(before);
  expect(tree.nodes.find((n) => n.i === limb.p).cut).toBeCloseTo(20, 1);
  // Cây cũ không bị sửa.
  expect(t.nodes.length).toBe(tree.nodes.length + removed);
  const later = G.advance(tree, tree.at + 30 * DAY).tree;
  expect(later.nodes.filter((n) => n.p === limb.p && n.o === 1).length).toBeGreaterThanOrEqual(1);
});

it("grows the trunk again after its top is cut", () => {
  const t = aged(20);
  const mid = t.nodes.filter((n) => n.o === 0)[8];
  const { tree } = G.prune(t, mid.i, { now: NOW, seed: 1 });
  const later = G.advance(tree, tree.at + 20 * DAY).tree;
  expect(later.nodes.filter((n) => n.o === 0).length).toBeGreaterThan(10);
});

it("asks before a big cut only, and a cut at the base plants a new tree", () => {
  const t = aged(20);
  expect(G.isBig(t, t.nodes[0].i)).toBe(true);
  expect(G.isBig(t, t.nodes.at(-1).i)).toBe(false);
  const { tree, fresh } = G.prune(t, t.nodes[0].i, { now: NOW + 5, seed: 99 });
  expect(fresh).toBe(true);
  expect([tree.seed, tree.age, tree.born]).toEqual([99, 0, NOW + 5]);
});

it("reads back what it wrote, and refuses what it cannot read", () => {
  const t = aged(30);
  expect(G.parse(JSON.parse(JSON.stringify(t))).tree).toEqual(t);
  expect(JSON.stringify(aged(300)).length).toBeLessThan(60_000);
  expect(G.parse(undefined)).toEqual({ tree: null });
  expect(G.parse({ v: 2 }).newer).toBe(true);
  for (const bad of ["x", 5, {}, { ...t, nodes: [] }, { ...t, age: null }, { ...t, nodes: [{ ...t.nodes[0], p: 55 }] }, { ...t, nodes: [t.nodes[0], t.nodes[0]] }]) {
    expect(G.parse(bad).broken).toBe(true);
  }
});

// ---- Bản lưu ------------------------------------------------------------------------

let disk;
let clock;
let save;
let seen;
let fail;
beforeEach(() => {
  disk = {};
  clock = NOW;
  seen = [];
  fail = null;
  save = createSave({
    now: () => clock,
    seed: () => 5,
    cfg: () => ({ pace: 1, reach: 200 }),
    log: (m) => seen.push({ log: m }),
    onChange: (c) => seen.push(c),
    send(kind, { key, value, scope }, id) {
      expect(scope).toBe("plugin");
      if (kind === fail) return queueMicrotask(() => save.result(id, { ok: false, error: "ổ đĩa" }));
      if (kind === "storageSet") disk[key] = JSON.parse(JSON.stringify(value));
      const data = { ok: true, value: kind === "storageGet" ? disk[key] : undefined };
      queueMicrotask(() => save.result(id, data));
    },
  });
});
const settle = () => new Promise((r) => setTimeout(r, 5));

it("plants once and grows the saved tree on later syncs", async () => {
  save.sync();
  await settle();
  const first = disk.tree;
  clock += 3 * DAY;
  save.sync();
  await settle();
  expect(disk.tree.born).toBe(first.born);
  expect(disk.tree.nodes.length).toBeGreaterThan(first.nodes.length + 10);
});

it("writes a cut at once", async () => {
  disk.tree = aged(20);
  clock = NOW + 20 * DAY;
  const id = disk.tree.nodes.at(-1).i;
  save.prune(id);
  await settle();
  expect(disk.tree.nodes.some((n) => n.i === id)).toBe(false);
  expect(seen.at(-1).removed).toBe(1);
});

it("does not overwrite the tree when reading fails or a newer plugin wrote it", async () => {
  disk.tree = aged(20);
  const before = JSON.stringify(disk.tree);
  fail = "storageGet";
  save.sync();
  await settle();
  expect(JSON.stringify(disk.tree)).toBe(before);
  fail = null;
  disk.tree = { v: 99 };
  save.sync();
  await settle();
  expect(disk.tree).toEqual({ v: 99 });
  expect(seen.at(-1).newer).toBe(true);
});

it("puts a broken save aside before planting again", async () => {
  disk.tree = { v: 1, oops: true };
  save.sync();
  await settle();
  expect(disk["tree-broken"]).toEqual({ v: 1, oops: true });
  expect(disk.tree.nodes.length).toBeGreaterThan(5);
});

it("books growth at the old pace when the pace changes", async () => {
  disk.tree = aged(0);
  clock = NOW + DAY / 24;
  save.settle(24);
  await settle();
  expect(disk.tree.age).toBeCloseTo(1, 5);
  expect(disk.tree.at).toBe(clock);
});
