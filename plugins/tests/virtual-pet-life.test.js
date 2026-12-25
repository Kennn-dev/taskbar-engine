// Luật sống của thú (life.js): chỉ số, lớn lên, chết. Giờ là số ms, "giờ địa phương" tính theo UTC.
import { beforeAll, describe, expect, it } from "vitest";

const H = 3600_000;
const D = 24 * H;
/** Thứ Sáu 2027-01-01. */
const FRI = Date.UTC(2027, 0, 1);
const cfg = { sleepFrom: 23, sleepTo: 7, hourOf: (ts) => (ts % D) / H };

let L;
beforeAll(async () => {
  await import("../external/virtual-pet/life.js");
  L = globalThis.PetLife;
});

const born = (at, seed = 1) => L.newPet({ species: "cat", seed, now: at });
/** Thú vừa được chăm đủ ở `at`. */
const cared = (at) => ({ ...L.advance(born(at - 10 * H), at, cfg).pet, food: 4, fun: 4, poops: 0, poopIn: 8 * H, hungryFor: 0, sickFor: null });
const see = (pet, at) => L.view(L.advance(pet, at, cfg).pet, cfg);

/** Chăm mỗi 4 giờ khi thú thức. */
function raise(pet, days, { skip = () => false } = {}) {
  const log = [];
  for (let t = pet.at + 4 * H, end = pet.at + days * D; t < end && !pet.dead; t += 4 * H) {
    const r = L.advance(pet, t, cfg);
    pet = r.pet;
    log.push(...r.events.map((e) => ({ ...e, day: pet.age / D })));
    if (pet.dead || skip(pet)) continue;
    for (const act of ["feed", "stroke", "clean", "cure"]) pet = L[act](pet).pet;
  }
  return { pet, log };
}

describe("needs", () => {
  it("hatches about an hour after the first touch, and needs nothing before that", () => {
    const egg = born(FRI + 10 * H);
    expect(see(egg, FRI + 10.5 * H)).toMatchObject({ phase: "egg", food: 4, poops: 0 });
    const r = L.advance(egg, FRI + 11.1 * H, cfg);
    expect(r.events).toEqual([{ type: "hatched" }]);
    expect(L.view(r.pet, cfg)).toMatchObject({ phase: "alive", stage: "baby" });
  });

  it("gets hungry, bored and dirty only while awake", () => {
    const pet = cared(FRI + 8 * H);
    expect(see(pet, FRI + 14.1 * H)).toMatchObject({ food: 3, fun: 4, poops: 0 });
    expect(see(pet, FRI + 16.1 * H)).toMatchObject({ food: 3, fun: 3, poops: 1 });
    const night = L.advance(pet, FRI + 23 * H, cfg).pet;
    const morning = L.advance(night, FRI + D + 7 * H, cfg).pet;
    expect(morning.food).toBeCloseTo(night.food, 5);
    expect(L.view(night, cfg).asleep).toBe(true);
    expect(L.view(morning, cfg).asleep).toBe(false);
  });

  it("each care action adds one, and refuses when not needed", () => {
    const pet = { ...cared(FRI + 8 * H), food: 1.2, fun: 0, poops: 2, sickFor: 1 };
    expect(L.feed(pet)).toMatchObject({ ok: true, pet: { food: 2.2 } });
    expect(L.stroke(pet).pet.fun).toBe(1);
    expect(L.clean(pet).pet.poops).toBe(1);
    expect(L.cure(pet).pet.sickFor).toBeNull();
    const fine = cared(FRI + 8 * H);
    for (const act of ["feed", "stroke", "clean", "cure"]) expect(L[act](fine).ok).toBe(false);
    expect(L.stroke(fine).pet.fun).toBe(4);
  });

  it("falls sick at the fourth mess", () => {
    const pet = { ...cared(FRI + 8 * H), poops: 3, poopIn: H };
    const r = L.advance(pet, FRI + 9.5 * H, cfg);
    expect(r.events).toEqual([{ type: "sick" }]);
    expect(L.view(r.pet, cfg)).toMatchObject({ poops: 4, sick: true });
  });
});

describe("absence", () => {
  const fri18 = () => cared(FRI + 18 * H);

  it("survives a weekend, but not almost a week", () => {
    expect(see(fri18(), FRI + D + 9 * H)).toMatchObject({ sick: false, critical: false });
    expect(see(fri18(), FRI + 2 * D + 9 * H)).toMatchObject({ food: 1, fun: 2, sick: false });
    expect(see(fri18(), FRI + 3 * D + 9 * H)).toMatchObject({ phase: "alive", food: 0, sick: true });
    expect(see(fri18(), FRI + 6.6 * D)).toMatchObject({ phase: "alive", critical: true });
    const gone = L.advance(fri18(), FRI + 7.5 * D, cfg);
    expect(gone.pet.dead).toMatchObject({ cause: "hunger" });
    expect(gone.events.at(-1)).toEqual({ type: "died" });
    expect((gone.pet.dead.at - FRI) / D).toBeCloseTo(7.42, 1); // thứ Sáu tuần sau, khoảng 10 giờ
  });

  it("dies of sickness left untreated for five days even when fed", () => {
    let pet = { ...cared(FRI + 8 * H), poops: 4, sickFor: 0 };
    for (let t = FRI + 12 * H; t < FRI + 6 * D && !pet.dead; t += 4 * H) {
      pet = L.feed(L.advance(pet, t, cfg).pet).pet;
    }
    expect(pet.dead.cause).toBe("sickness");
  });

  it("gives the same result in one jump or many small steps", () => {
    const end = FRI + 3.3 * D;
    let pet = fri18();
    for (let t = pet.at; t < end; t += 437_000) pet = L.advance(pet, t, cfg).pet;
    pet = L.advance(pet, end, cfg).pet;
    const jump = L.advance(fri18(), end, cfg).pet;
    expect(pet.food).toBeCloseTo(jump.food, 1);
    expect(pet).toMatchObject({ poops: jump.poops, stage: jump.stage });
  });

  it("does not lose or gain time when the clock is turned back", () => {
    const pet = fri18();
    const back = L.advance(pet, pet.at - 5 * D, cfg).pet;
    expect(back).toMatchObject({ age: pet.age, food: pet.food, at: pet.at - 5 * D });
  });

  it("nothing happens to a dead pet", () => {
    const { pet } = L.advance(fri18(), FRI + 20 * D, cfg);
    expect(L.advance(pet, FRI + 90 * D, cfg)).toEqual({ pet, events: [] });
    expect(L.feed(pet).ok).toBe(false);
  });
});

describe("growing up", () => {
  it("passes every stage in order over about 90 days, always changing at wake-up", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { pet, log } = raise(born(FRI + 10 * H, seed), 120);
      const grown = log.filter((e) => e.type === "grown");
      expect(grown.map((e) => e.to)).toEqual(["kid", "teen", "adult", "old"]);
      grown.forEach((e, i) => expect(Math.abs(e.day - [7, 25, 50, 80][i])).toBeLessThan(4.5));
      expect(pet.dead.cause).toBe("age");
      expect(pet.age / D).toBeGreaterThan(86);
      expect(pet.age / D).toBeLessThan(94);
    }
    const before = { ...cared(FRI + 8 * H), age: 9 * D };
    const night = L.advance(before, FRI + D + 6.9 * H, cfg);
    expect(night.pet.stage).toBe("baby");
    expect(L.view(night.pet, cfg)).toMatchObject({ asleep: true, growing: true });
    const r = L.advance(night.pet, FRI + D + 7.1 * H, cfg);
    expect(r.events).toEqual([{ type: "grown", from: "baby", to: "kid" }]);
  });

  it("grows without waiting when it never sleeps", () => {
    const pet = { ...cared(FRI + 8 * H), age: 9 * D };
    expect(L.advance(pet, FRI + 9 * H, { ...cfg, sleepTo: 23 }).pet.stage).toBe("kid");
  });

  it("lives about 70 days when poorly cared for", () => {
    // Hai ngày trong ba bị bỏ mặc tới khi hết tim vui.
    const lazy = (p) => Math.floor(p.age / D) % 3 !== 0;
    const { pet } = raise(born(FRI + 10 * H), 120, { skip: lazy });
    expect(pet.dead.cause).toBe("age");
    expect(pet.age / D).toBeGreaterThan(66);
    expect(pet.age / D).toBeLessThan(74);
  });
});

describe("saved data", () => {
  it("survives a JSON round trip", () => {
    const pet = cared(FRI + 8 * H);
    expect(L.parse(JSON.parse(JSON.stringify(pet)))).toEqual({ pet });
  });

  it("rejects broken data and refuses to touch data of a newer version", () => {
    const ok = cared(FRI + 8 * H);
    expect(L.parse(undefined)).toEqual({ pet: null });
    for (const bad of [null, 5, "x", [], {}, { ...ok, food: "4" }, { ...ok, stage: "dragon" }, { ...ok, at: NaN }, { ...ok, species: "__proto__" }, { ...ok, poops: 99 }, { ...ok, dead: {} }]) {
      expect(L.parse(bad)).toEqual({ pet: null, broken: true });
    }
    expect(L.parse({ ...ok, v: 2 })).toEqual({ pet: null, newer: true });
  });
});
