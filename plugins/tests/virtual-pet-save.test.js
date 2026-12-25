// Đọc, sửa, ghi thú qua chỗ lưu chung của plugin (save.js).
import { beforeAll, beforeEach, expect, it } from "vitest";

const H = 3600_000;
const NOON = Date.UTC(2027, 0, 1, 12);
const cfg = { sleepFrom: 23, sleepTo: 7, hourOf: (ts) => (ts / H) % 24 };

let Save;
let Life;
let now;
let sent;
let store;
let seen;
let logs;
beforeAll(async () => {
  await import("../external/virtual-pet/life.js");
  await import("../external/virtual-pet/save.js");
  Save = globalThis.PetSave;
  Life = globalThis.PetLife;
});
beforeEach(() => {
  now = NOON;
  sent = [];
  seen = [];
  logs = [];
  store = new Map();
});

const make = () =>
  Save.createSave({
    send: (kind, data, id) => sent.push({ kind, data, id }),
    now: () => now,
    cfg: () => cfg,
    onChange: (state, events, done) => seen.push({ state, events, done }),
    log: (m) => logs.push(m),
  });
/** Host giả: trả lời mọi yêu cầu đang chờ. */
function answer(save, { fail } = {}) {
  while (sent.length) {
    const { kind, data, id } = sent.shift();
    expect(data.scope).toBe("plugin");
    if (fail?.(kind)) save.result(id, { ok: false, error: "Io: đĩa đầy" });
    else if (kind === "storageGet") save.result(id, { ok: true, value: structuredClone(store.get(data.key)), scope: "plugin" });
    else {
      store.set(data.key, structuredClone(data.value));
      save.result(id, { ok: true, scope: "plugin" });
    }
  }
}
const born = () => Life.newPet({ species: "dog", seed: 4, now });
const kid = () => ({ ...Life.advance(born(), now + 1.5 * H, cfg).pet, at: now, food: 1, fun: 4, poops: 0 });

it("writes a change right away and re-reads first, so another instance's earlier work is kept", () => {
  store.set("pet", kid());
  const a = make();
  const b = make();
  a.sync();
  answer(a);
  b.change("feed");
  answer(b);
  expect(store.get("pet").food).toBe(2);
  a.change("feed");
  answer(a);
  expect(store.get("pet").food).toBe(3);
  expect(seen.at(-1)).toMatchObject({ done: { act: "feed", ok: true } });
});

it("does not write when nothing worth keeping changed", () => {
  store.set("pet", kid());
  const a = make();
  a.sync();
  expect(sent.map((m) => m.kind)).toEqual(["storageGet"]);
  answer(a);
  now += 60_000;
  a.sync();
  sent.length = 1;
  answer(a);
  expect(store.get("pet").at).toBe(NOON);
  now += 20 * 60_000;
  a.sync();
  answer(a);
  expect(store.get("pet").at).toBe(now);
});

it("keeps what happened while the app was off", () => {
  store.set("pet", born());
  now += 2 * H;
  const a = make();
  a.sync();
  answer(a);
  expect(seen.at(-1).events).toEqual([{ type: "hatched" }]);
  expect(store.get("pet").stage).toBe("baby");
});

it("starts an egg only where there is none, and a new one only after death", () => {
  const a = make();
  a.sync();
  answer(a);
  expect(seen.at(-1).state).toEqual({ ready: true, pet: null });
  expect(store.size).toBe(0);
  a.change("begin", { species: "sea", seed: 9 });
  answer(a);
  expect(store.get("pet")).toMatchObject({ species: "sea", stage: "egg", born: now });
  a.change("begin", { species: "cat", seed: 1 });
  answer(a);
  expect(store.get("pet").species).toBe("sea");
  store.set("pet", { ...kid(), dead: { at: now, cause: "age" } });
  a.change("begin", { species: "cat", seed: 1 });
  answer(a);
  expect(store.get("pet")).toMatchObject({ species: "cat", dead: null });
});

it("never overwrites a pet it could not read", () => {
  store.set("pet", kid());
  const a = make();
  a.change("begin", { species: "cat", seed: 1 });
  answer(a, { fail: (k) => k === "storageGet" });
  expect(store.get("pet").species).toBe("dog");
  expect(seen).toEqual([]);
  expect(logs[0]).toContain("Io");
  store.set("pet", { ...kid(), v: 2 });
  a.change("begin", { species: "cat", seed: 1 });
  answer(a);
  expect(store.get("pet").v).toBe(2);
  expect(seen.at(-1).state).toMatchObject({ newer: true });
});

it("sets broken data aside before starting over", () => {
  store.set("pet", { v: 1, food: "nhiều" });
  const a = make();
  a.sync();
  answer(a);
  expect(store.get("pet-broken")).toEqual({ v: 1, food: "nhiều" });
  a.change("begin", { species: "cat", seed: 1 });
  answer(a);
  expect(store.get("pet").species).toBe("cat");
});

it("reports a failed write and shows the pet as it really is on disk", () => {
  store.set("pet", kid());
  const a = make();
  a.change("feed");
  answer(a, { fail: (k) => k === "storageSet" });
  expect(logs[0]).toContain("Io");
  a.sync();
  answer(a);
  expect(seen.at(-1).state.pet.food).toBe(1);
});

it("gives up on a lost reply instead of waiting forever, and ignores strangers", () => {
  store.set("pet", kid());
  const a = make();
  a.change("feed");
  sent.length = 0; // host không trả lời
  a.result("lạ", { ok: true, value: 1 });
  a.sync();
  expect(sent).toHaveLength(0);
  now += 6000;
  a.sync();
  answer(a);
  expect(store.get("pet").food).toBe(1);
  expect(seen).toHaveLength(1);
});

/** Đọc, làm, ghi trọn một lượt, như lúc app chạy. */
function turn(save, act) {
  if (act) save.change(act);
  else save.sync();
  answer(save);
}

it("survives a clock that goes back for a while and is then put right", () => {
  store.set("pet", kid());
  const a = make();
  turn(a);
  now -= 20 * 24 * H;
  turn(a);
  turn(a, "feed");
  now += 2 * H;
  turn(a);
  now = NOON + 3 * H;
  turn(a);
  expect(store.get("pet")).toMatchObject({ dead: null });
  expect(store.get("pet").age).toBeLessThan(8 * H);
});

it("keeps living after a clock that ran ahead is corrected", () => {
  now += 3 * 24 * H;
  store.set("pet", born());
  now = NOON;
  const a = make();
  for (let i = 0; i < 24; i++) {
    turn(a);
    now += H / 4;
  }
  expect(store.get("pet").stage).toBe("baby");
});

it("brings back a pet that only died because the clock jumped ahead", () => {
  store.set("pet", kid());
  const a = make();
  now += 30 * 24 * H;
  turn(a);
  expect(store.get("pet").dead).not.toBeNull();
  now = NOON + H;
  turn(a);
  expect(store.get("pet")).toMatchObject({ dead: null, stage: "baby" });
  // Còn chết thật vì bỏ đói thì ở lại là chết.
  now = NOON + 30 * 24 * H;
  turn(a);
  now += H;
  turn(a);
  expect(store.get("pet").dead).not.toBeNull();
});

it("sets broken data aside only once", () => {
  store.set("pet", "hỏng");
  const a = make();
  a.sync();
  answer(a);
  store.delete("pet-broken");
  a.sync();
  answer(a);
  expect(store.has("pet-broken")).toBe(false);
  expect(logs).toHaveLength(1);
});

it("remembers the name, so adding the plugin again does not lose it", () => {
  store.set("pet", kid());
  const a = Save.createSave({ send: (kind, data, id) => sent.push({ kind, data, id }), now: () => now, cfg: () => ({ ...cfg, name: "Mun" }), onChange: () => {}, log: () => {} });
  turn(a, "feed");
  const b = make();
  turn(b, "feed");
  expect(store.get("pet").name).toBe("Mun");
});
