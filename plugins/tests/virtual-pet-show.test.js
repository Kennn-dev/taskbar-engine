// Chọn cảnh và chỗ đứng cho thú (show.js).
import { beforeAll, expect, it } from "vitest";
import { existsSync } from "node:fs";

let Show;
let Life;
let Scenes;
beforeAll(async () => {
  await import("../external/virtual-pet/scenes.js");
  await import("../external/virtual-pet/life.js");
  await import("../external/virtual-pet/show.js");
  Show = globalThis.PetShow;
  Life = globalThis.PetLife;
  Scenes = globalThis.PetScenes;
});

const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const view = (over) => ({ phase: "alive", species: "cat", stage: "kid", asleep: false, growing: false, cracked: false, food: 4, fun: 4, poops: 0, sick: false, critical: false, ...over });

/** Chạy `ms`, trả các cảnh đã chiếu theo thứ tự (cảnh lặp liên tiếp tính một). */
function run(d, v, ms, each) {
  const names = [];
  for (let t = 0; t < ms; t += 70) {
    const f = d.step(70, v);
    if (names.at(-1) !== f.scene) names.push(f.scene);
    each?.(f);
  }
  return names;
}

it("has a picture file and a complete track for every scene of every species and stage", () => {
  const stage = ["idle", "walk", "eat", "pet", "sleep", "hungry", "sick", "sad", "death"];
  const want = ["egg", "egg-crack", "hatch"];
  for (const s of Life.STAGES.slice(1)) {
    want.push(...stage.map((n) => `${s}-${n}`));
    if (s !== "old") want.push(`${s}-grow`);
  }
  want.push("teen-special", "adult-special", "teen-dirty");
  for (const sp of Life.SPECIES) {
    expect(Object.keys(Scenes[sp]).sort()).toEqual([...want].sort());
    for (const n of want) {
      expect(existsSync(new URL(`../external/virtual-pet/art/${sp}/${n}.webp`, import.meta.url)), `${sp}/${n}`).toBe(true);
      expect(Scenes[sp][n].x).toHaveLength(13);
      if (/-(sleep|grow)$/.test(n)) expect(Scenes[sp][n].loop[1]).toBeGreaterThan(Scenes[sp][n].loop[0]);
    }
  }
});

it("stays inside its strip and never jumps sideways between scenes", () => {
  for (const sp of Life.SPECIES) {
    for (const stage of ["baby", "kid", "teen", "adult", "old"]) {
      const d = Show.createDirector({ rand: seeded(7), width: 200 });
      let last = null;
      const seen = run(d, view({ species: sp, stage }), 15 * 60_000, (f) => {
        expect(f.x).toBeGreaterThanOrEqual(12);
        expect(f.x).toBeLessThanOrEqual(188);
        if (last !== null) expect(Math.abs(f.x - last), `${sp} ${f.scene} ${f.frame}`).toBeLessThan(9);
        last = f.x;
      });
      expect(new Set(seen).size).toBeGreaterThan(1); // có đi lại, không đứng mãi
    }
  }
}, 20_000);

it("does not walk when the strip is too narrow", () => {
  const d = Show.createDirector({ rand: seeded(3), width: 60 });
  expect(run(d, view(), 5 * 60_000)).toEqual(["kid-idle"]);
});

it("shows what it needs", () => {
  const seen = (over) => new Set(run(Show.createDirector({ rand: seeded(5), width: 240 }), view(over), 10 * 60_000));
  expect(seen({ food: 1 })).toContain("kid-hungry");
  expect(seen({ fun: 1 })).toContain("kid-sad");
  expect(seen({ stage: "teen", poops: 2 })).toContain("teen-dirty");
  expect(seen({ sick: true, food: 0 })).toEqual(new Set(["kid-sick"]));
  const fine = seen({});
  for (const n of ["kid-hungry", "kid-sad", "kid-sick", "kid-sleep"]) expect(fine).not.toContain(n);
});

it("falls asleep once, then loops the calm part slowly until morning", () => {
  const d = Show.createDirector({ rand: () => 0.5, width: 240 });
  run(d, view(), 7000);
  const [a, b] = Scenes.cat["kid-sleep"].loop;
  const v = view({ asleep: true });
  run(d, v, 40_000);
  run(d, v, 60_000, (f) => {
    expect(f.scene).toBe("kid-sleep");
    expect(f.frame).toBeGreaterThanOrEqual(a);
    expect(f.frame).toBeLessThan(b);
    expect(f.delay).toBeGreaterThan(100);
  });
  expect(run(d, view(), 20_000).at(-1)).not.toBe("kid-sleep");
});

it("starts already asleep when the app opens at night", () => {
  const d = Show.createDirector({ rand: () => 0.5, width: 240 });
  expect(d.step(0, view({ asleep: true })).frame).toBe(Scenes.cat["kid-sleep"].loop[0]);
});

it("hides under the blanket the night before it changes, and peeks out before the new look appears", () => {
  const d = Show.createDirector({ rand: () => 0.5, width: 240 });
  run(d, view({ asleep: true, growing: true }), 60_000, (f) => expect(f.scene).toBe("kid-grow"));
  const teen = view({ stage: "teen" });
  d.happen({ type: "grown", from: "kid", to: "teen" }, teen);
  const seen = run(d, teen, 10_000);
  expect(seen[0]).toBe("kid-grow");
  expect(seen[1]).toMatch(/^teen-/);
});

it("plays a care scene at once, even in the middle of another one or asleep", () => {
  const d = Show.createDirector({ rand: () => 0.5, width: 240 });
  run(d, view(), 700);
  d.happen({ type: "fed" }, view());
  expect(d.step(70, view()).scene).toBe("kid-eat");
  const night = view({ asleep: true });
  run(d, night, 20_000);
  d.happen({ type: "stroked" }, night);
  expect(run(d, night, 20_000)).toEqual(["kid-pet", "kid-sleep"]);
});

it("hatches, and leaves a stone after death", () => {
  const d = Show.createDirector({ rand: () => 0.5, width: 240 });
  const egg = view({ phase: "egg", stage: "egg" });
  expect(run(d, egg, 10_000)).toEqual(["egg"]);
  expect(run(d, { ...egg, cracked: true }, 20_000).at(-1)).toBe("egg-crack");
  const baby = view({ stage: "baby" });
  d.happen({ type: "hatched" }, baby);
  expect(run(d, baby, 9000).slice(0, 1)).toEqual(["hatch"]);
  const dead = view({ stage: "baby", phase: "dead" });
  d.happen({ type: "died" }, dead);
  expect(run(d, dead, 60_000)).toEqual(["baby-death"]);
  expect(d.step(70, dead)).toMatchObject({ frame: 95, still: true });
  // Mở app khi thú đã chết từ trước: chỉ thấy bia, không diễn lại.
  expect(Show.createDirector({ rand: Math.random, width: 240 }).step(0, dead).frame).toBe(95);
  // Trứng mới của loài khác.
  expect(d.step(70, view({ phase: "egg", stage: "egg", species: "sea" }))).toMatchObject({ species: "sea", scene: "egg" });
});

it("stands still while the menu is open", () => {
  const d = Show.createDirector({ rand: seeded(11), width: 240 });
  d.settle(true);
  expect(run(d, view({ stage: "teen" }), 5 * 60_000)).toEqual(["teen-idle"]);
});

it("rocks the egg at once when it is nudged, then waits again", () => {
  for (const [cracked, scene, first] of [[false, "egg", 30], [true, "egg-crack", 6]]) {
    const v = view({ phase: "egg", stage: "egg", cracked });
    const d = Show.createDirector({ rand: seeded(2), width: 240 });
    d.step(0, v);
    d.happen({ type: "nudged" }, v);
    expect(d.step(70, v)).toMatchObject({ scene, frame: first });
    run(d, v, 2000);
    expect(d.step(70, v).scene).toBe(scene);
  }
});
