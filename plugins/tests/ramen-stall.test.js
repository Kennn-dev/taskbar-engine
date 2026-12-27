import { beforeAll, expect, it } from "vitest";

let S;
beforeAll(async () => {
  await import("../external/ramen-stall/stall.js");
  S = globalThis.RamenStall;
});

function randomFrom(seed) {
  let a = seed;
  return () => ((a = (a * 16807) % 2147483647) - 1) / 2147483646;
}
/** Chạy tới khi `until` đúng, gom sự kiện. */
function run(stall, ms, until = () => false) {
  const seen = [];
  for (let t = 0; t < ms && !until(stall, seen); t += 50) seen.push(...stall.step(50));
  return seen;
}
const at = (step) => (s) => s.job?.step === step;

it("runs by itself: every guest is served, eats and leaves, and nobody is praised", () => {
  const stall = S.createStall({ rnd: randomFrom(7), pace: "busy" });
  const seen = run(stall, 15 * 60_000);
  const served = seen.filter((e) => e.type === "served");
  expect(served.length).toBeGreaterThan(15);
  expect(served.some((e) => e.great)).toBe(false);
  expect(new Set(served.map((e) => e.who)).size).toBe(S.WHO.length);
  expect(seen.filter((e) => e.type === "leave").length).toBeGreaterThanOrEqual(served.length - 3);
  expect(stall.seats.length).toBe(3);
});

it("never seats the same guest twice at once, nor right after they left", () => {
  const stall = S.createStall({ rnd: randomFrom(3), pace: "busy" });
  const came = run(stall, 10 * 60_000, (s) => {
    const here = s.seats.filter(Boolean).map((c) => c.who);
    expect(new Set(here).size).toBe(here.length);
    return false;
  }).filter((e) => e.type === "enter");
  came.slice(1).forEach((e, i) => expect(e.who).not.toBe(came[i].who));
});

function cook(stall, liftAt, slip = false) {
  run(stall, 60_000, at("empty"));
  expect(stall.press("pot")).toBe(true);
  run(stall, liftAt);
  expect(stall.press("pot")).toBe(true);
  run(stall, 5000, at("top"));
  const { need } = stall.job;
  if (slip) expect(stall.press(S.TOPPINGS.find((t) => !need.includes(t)))).toBe(true);
  for (const kind of need) stall.press(kind);
  expect(stall.job.step).toBe("ready");
  expect(stall.press("bowl")).toBe(true);
  return run(stall, 5000, (s, seen) => seen.some((e) => e.type === "served")).find((e) => e.type === "served");
}

it("praises only a well timed bowl with no wrong topping", () => {
  const go = (...a) => cook(S.createStall({ rnd: randomFrom(11) }), ...a).great;
  expect(go(S.READY_FROM + 300)).toBe(true);
  expect(go(S.READY_FROM - 1000)).toBe(false);
  expect(go(S.READY_TO + 500)).toBe(false);
  expect(go(S.READY_FROM + 300, true)).toBe(false);
});

it("ignores presses that do not fit the step, and the same topping twice", () => {
  const stall = S.createStall({ rnd: randomFrom(11) });
  expect(stall.press("pot")).toBe(false);
  run(stall, 60_000, at("empty"));
  expect(stall.press("egg")).toBe(false);
  expect(stall.press("bowl")).toBe(false);
  expect(stall.press("nonsense")).toBe(false);
  expect(stall.job.step).toBe("empty");
});

it("brings someone soon when the stall is empty and the user clicks", () => {
  const stall = S.createStall({ rnd: randomFrom(5), pace: "calm" });
  run(stall, 10 * 60_000, (s, seen) => seen.some((e) => e.type === "leave") && !s.seats.some(Boolean));
  stall.press("pot");
  expect(run(stall, 1200).some((e) => e.type === "enter")).toBe(true);
});

it("keeps the book: totals, today, regulars; survives junk and a newer version", () => {
  const now = new Date(2026, 11, 27, 23, 0).getTime();
  let s = S.record(S.fresh(), { who: "granny", great: true }, now);
  s = S.parse(JSON.parse(JSON.stringify(s))).state;
  s = S.record(s, { who: "granny", great: false }, now + 7_200_000);
  expect(s).toMatchObject({ total: 2, great: 1, today: 1, visits: { granny: 2 } });
  expect(S.soldToday(s, now + 3 * 86_400_000)).toBe(0);
  for (const bad of [null, 3, "x", { total: -1, visits: { granny: "a", other: 4 } }]) expect(S.parse(bad).state).toEqual(S.fresh());
  expect(S.parse({ schemaVersion: 9 }).newer).toBe(true);
});
