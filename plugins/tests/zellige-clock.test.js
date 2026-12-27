// Hình học, màu men và chuyển động của đồng hồ gạch.
import { expect, it } from "vitest";
import "../external/zellige-clock/tiles.js";
import "../external/zellige-clock/glaze.js";
import "../external/zellige-clock/mosaic.js";
import "../external/zellige-clock/wall.js";

const { H, arrange, area, lattices, lozenges, ticks } = globalThis.ZelligeTiles;
const { GLAZES, PATTERNS, periodOf, patternAt, contrast } = globalThis.ZelligeGlaze;
const { createWall } = globalThis.ZelligeWall;

const sum = (tiles) => tiles.reduce((a, t) => a + area(t.pts), 0);

it("covers each panel with tiles, without gaps or overlaps", () => {
  const box = { x: 10, y: 1.4, w: 93, h: 29.2 };
  for (const [name, lay] of [...Object.entries(lattices), ["lozenges", lozenges], ["ticks", ticks]]) {
    const tiles = lay(box);
    const share = sum(tiles) / (box.w * box.h);
    expect(share, name).toBeGreaterThan(0.97);
    expect(share, name).toBeLessThan(1.001);
    for (const t of tiles) for (const [x, y] of t.pts) expect(x >= 9.99 && x <= 103.01 && y >= 1.39 && y <= 30.61).toBe(true);
  }
  expect(ticks(box)).toHaveLength(60);
});

it("fits the wall in any width, dropping the date and then the patterns", () => {
  const kinds = (w) => arrange(w, { date: true, seconds: true }).zones.map((z) => z.kind).join(" ");
  expect(kinds(345)).toBe("field time ticks date field");
  expect(kinds(160)).toBe("time ticks date");
  expect(kinds(130)).toBe("field time ticks field");
  expect(kinds(90)).toBe("time ticks");
  expect(arrange(345, { date: false, seconds: false }).zones.map((z) => z.kind)).toEqual(["field", "time", "field"]);
  for (let w = 40; w < 1900; w += 7) {
    const plan = arrange(w, { date: true, seconds: true });
    expect(plan.w * plan.fit).toBeLessThanOrEqual(w + 0.001);
    for (const z of plan.zones) expect(z.x + z.w <= plan.w && z.y + z.h <= H).toBe(true);
  }
});

it("keeps the digits readable in every glaze", () => {
  for (const g of Object.values(GLAZES)) {
    expect(contrast(g.ink, g.ground)).toBeGreaterThan(6);
    expect(contrast(g.done, g.todo)).toBeGreaterThan(2);
    expect(g.tiles).toHaveLength(5);
  }
});

it("follows the time of day", () => {
  expect([0, 4, 5, 7, 8, 15, 16, 18, 19, 23].map(periodOf)).toEqual(["night", "night", "dawn", "dawn", "day", "day", "sunset", "sunset", "night", "night"]);
});

it("changes the pattern on time, always to another kind of tiling, also over midnight", () => {
  for (const every of [1, 5, 60]) {
    let before = null;
    for (let m = 0; m < 2880; m += every) {
      const p = patternAt(20814 + Math.floor(m / 1440), m % 1440, every);
      expect(patternAt(20814 + Math.floor(m / 1440), (m % 1440) + every - 1, every)).toBe(p);
      if (before !== null) expect(PATTERNS[p].lattice).not.toBe(PATTERNS[before].lattice);
      before = p;
    }
  }
});

it("gives every tile a colour", () => {
  for (const p of PATTERNS) for (const t of lattices[p.lattice]({ x: 0, y: 0, w: 120, h: 29 })) expect([0, 1, 2, 3, 4]).toContain(p.pick(t));
});

const row = (keys) => keys.map((key, i) => ({ id: `1:${i}`, zone: "time", key, x: i * 4 + 2, y: 16, pts: [[i * 4, 14], [i * 4 + 4, 14], [i * 4 + 4, 18], [i * 4, 18]] }));
function run(wall, seconds) {
  const done = [];
  for (let t = 0; t < seconds; t += 0.025) done.push(...wall.step(0.025));
  return done;
}

it("turns over only the tiles that changed, one after another", () => {
  const wall = createWall();
  wall.reset(row(["a", "a", "a", "a", "a", "a"]));
  expect(wall.change(row(["a", "b", "b", "a", "b", "b"]))).toBe(4);
  const order = [];
  for (let k = 0; k < 200; k++) order.push(wall.step(0.025).length);
  expect(order.reduce((a, b) => a + b)).toBe(4);
  expect(Math.max(...order)).toBeLessThan(4);
  expect(wall.busy).toBe(false);
});

it("keeps each tile's turn when the time moves on before it is done", () => {
  const wall = createWall();
  wall.reset(row(["a", "a", "a", "a"]));
  let keys = ["b", "b", "b", "b"];
  let finished = 0;
  // Mỗi giây lại có thay đổi mới: gạch vẫn phải lật xong, không bị bắt đầu lại mãi.
  for (let s = 0; s < 5; s++) {
    wall.change(row(keys));
    finished += run(wall, 1).length;
    keys = [...keys.slice(0, 3), `c${s}`];
  }
  run(wall, 1.5);
  expect(finished).toBeGreaterThanOrEqual(4);
  expect(wall.turning).toBeLessThanOrEqual(1);
});

it("sways only near the cursor and settles down", () => {
  const wall = createWall();
  wall.reset(row(Array(60).fill("a")));
  wall.push(20, 16, 30, 16, 600);
  const drawn = [];
  const ctx = new Proxy({}, { get: (_, k) => (k === "translate" ? (x) => x > 0 && drawn.push(x) : () => {}), set: () => true });
  wall.step(0.05);
  wall.draw(ctx, 1, { width: 240, height: 32 }, { width: 240, height: 32 }, "#000");
  expect(drawn.length).toBeGreaterThan(3);
  expect(Math.max(...drawn)).toBeLessThan(46);
  run(wall, 4);
  expect(wall.busy).toBe(false);
});
