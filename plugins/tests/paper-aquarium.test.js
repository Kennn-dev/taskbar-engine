// Nết các loài cá và mồi (tank.js), chạy với số ngẫu nhiên cố định.
import { beforeAll, expect, it } from "vitest";

let createTank;
beforeAll(async () => {
  await import("../external/paper-aquarium/tank.js");
  ({ createTank } = globalThis.PaperTank);
});

function seeded(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function tankOf({ width = 480, fish = 6, school = true, seed = 7 } = {}) {
  const tank = createTank(seeded(seed));
  tank.configure({ fish, school });
  tank.resize(width);
  return tank;
}
const run = (tank, seconds, each) => {
  for (let i = 0; i < seconds * 30; i++) {
    tank.step(1000 / 30);
    each?.();
  }
};
const one = (tank, kind) => tank.fish.find((f) => f.kind === kind);

it("keeps every fish inside the tank for minutes, whatever the seed", () => {
  for (const seed of [1, 2, 3]) {
    const tank = tankOf({ seed, fish: 8 });
    run(tank, 120, () => {
      for (const f of tank.fish) {
        expect(f.x).toBeGreaterThanOrEqual(5);
        expect(f.x).toBeLessThanOrEqual(475);
        expect(f.y).toBeGreaterThan(tank.SURFACE);
        expect(f.y).toBeLessThan(tank.SAND);
      }
    });
  }
});

it("holds fewer fish in a narrow tank and still works when tiny", () => {
  expect(tankOf({ width: 80, fish: 8 }).fish).toHaveLength(2);
  const tiny = tankOf({ width: 4, fish: 8 });
  run(tiny, 5);
  expect(tiny.fish.every((f) => Number.isFinite(f.x) && Number.isFinite(f.y))).toBe(true);
});

it("keeps the same fish when the count or the width changes", () => {
  const tank = tankOf({ fish: 3, school: false });
  const before = [...tank.fish];
  tank.configure({ fish: 5 });
  expect(tank.fish.slice(0, 3)).toEqual(before);
  expect(tank.fish).toHaveLength(5);
  tank.resize(240);
  expect(tank.fish[0]).toBe(before[0]);
});

it("turns head first, tail following", () => {
  const tank = tankOf({ fish: 1, school: false });
  const f = tank.fish[0];
  run(tank, 1);
  f.yaw.fill(0);
  f.facing = 1;
  f.x = 400;
  Object.assign(f, { mode: "swim", tx: 60, left: 9 });
  run(tank, 0.2);
  expect(f.yaw[0]).toBeGreaterThan(f.yaw[7] + 0.2);
  run(tank, 2);
  expect(Math.cos(f.yaw[7])).toBeLessThan(-0.95);
});

it("brings the goldfish to food from across the tank, and eats all of it", () => {
  const tank = tankOf({ fish: 1, school: false });
  tank.fish[0].x = 30;
  tank.feed(400, 3);
  run(tank, 25);
  expect(tank.food).toHaveLength(0);
  expect(Math.abs(tank.fish[0].x - 30)).toBeGreaterThan(100);
});

it("leaves food that sank to the catfish, and clears what nobody eats", () => {
  const tank = tankOf({ fish: 5, school: false });
  const cat = one(tank, "cat");
  tank.fish.splice(0, tank.fish.length, cat);
  cat.x = 200;
  tank.feed(230, 2);
  run(tank, 2);
  expect(tank.food).toHaveLength(2);
  run(tank, 20);
  expect(tank.food).toHaveLength(0);

  tank.fish.length = 0;
  tank.feed(100, 2);
  run(tank, 45);
  expect(tank.food).toHaveLength(0);
});

it("stops eating when full, then gets hungry again", () => {
  const tank = tankOf({ fish: 1, school: false });
  tank.feed(tank.fish[0].x, 12);
  run(tank, 8);
  expect(tank.food.length).toBeGreaterThan(4);
  expect(tank.fish[0].eaten).toBeGreaterThan(2.5);
  run(tank, 80);
  expect(tank.fish[0].eaten).toBe(0);
});

it("never piles up more food than the limit", () => {
  const tank = tankOf();
  for (let i = 0; i < 50; i++) tank.feed(100, 5);
  expect(tank.food.length).toBeLessThanOrEqual(24);
});

it("makes the puffer puff up when poked, then deflate", () => {
  const tank = tankOf({ fish: 3, school: false });
  const p = one(tank, "puffer");
  expect(tank.poke(p.x + 30, p.y)).toBe(false);
  expect(tank.poke(p.x, p.y)).toBe(true);
  run(tank, 1);
  expect(p.puff).toBe(1);
  run(tank, 6);
  expect(p.puff).toBe(0);
});

it("scares the school with a fast cursor, but draws the goldfish closer", () => {
  const tank = tankOf();
  run(tank, 3);
  const small = one(tank, "neon");
  const from = small.x;
  tank.moveCursor(small.x - 3, small.y, 900);
  run(tank, 0.8);
  expect(small.x - from).toBeGreaterThan(6);

  const gold = one(tank, "gold");
  const hand = gold.x > 240 ? gold.x - 50 : gold.x + 50;
  for (let i = 0; i < 6; i++) {
    tank.moveCursor(hand, 16, 0);
    run(tank, 1);
  }
  expect(Math.abs(gold.x - hand)).toBeLessThan(16);
});

it("keeps the clownfish near its anemone", () => {
  const tank = tankOf({ school: false });
  const c = one(tank, "clown");
  run(tank, 30);
  let far = 0;
  run(tank, 60, () => { if (Math.abs(c.x - tank.homeOf(0)) > 45) far++; });
  expect(far).toBe(0);
});

it("slows down asleep, but still wakes for food close by", () => {
  const tank = tankOf({ fish: 1, school: false });
  tank.sleep(true);
  const f = tank.fish[0];
  run(tank, 3);
  let top = 0;
  run(tank, 20, () => { top = Math.max(top, Math.abs(f.v)); });
  expect(top).toBeLessThan(3);
  tank.feed(f.x, 2);
  run(tank, 20);
  expect(f.eaten).toBeGreaterThan(0);
});
