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
  await import("../builtin/virtual-pet/life.js");
  await import("../builtin/virtual-pet/save.js");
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

it("writes a change right away and re-reads first, so two instances do not undo each other", () => {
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
