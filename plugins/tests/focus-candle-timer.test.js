// Phiên làm việc của nến (timer.js) và bản lưu (save.js), không có hình.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

let T;
let createSave;
const CFG = { minutes: 25, rest: 5 };
const MIN = 60_000;
const T0 = new Date(2026, 11, 27, 9, 0).getTime();

beforeAll(async () => {
  await import("../external/focus-candle/timer.js");
  await import("../external/focus-candle/save.js");
  T = globalThis.CandleTimer;
  ({ createSave } = globalThis.CandleSave);
});

const lit = (now = T0) => T.acts.light(T.fresh(), now, CFG);

describe("session", () => {
  it("burns down, counts one flower, rests, then stands ready again", () => {
    let s = lit();
    expect(T.left(s, T0 + 10 * MIN)).toBe(15 * MIN);
    let r = T.advance(s, T0 + 25 * MIN, CFG);
    expect(r).toMatchObject({ done: 1, state: { mode: "rest", today: 1, all: 1 } });
    r = T.advance(r.state, T0 + 30 * MIN, CFG);
    expect(r).toMatchObject({ done: 0, state: { mode: "idle", today: 1 } });
  });

  it("goes straight back to idle when breaks are off, or when the break passed while away", () => {
    expect(T.advance(lit(), T0 + 25 * MIN, { minutes: 25, rest: 0 }).state.mode).toBe("idle");
    expect(T.advance(lit(), T0 + 90 * MIN, CFG)).toMatchObject({ done: 1, state: { mode: "idle", today: 1 } });
  });

  it("keeps the time left while paused, however long", () => {
    const p = T.acts.pause(lit(), T0 + 10 * MIN);
    expect(T.advance(p, T0 + 600 * MIN, CFG)).toMatchObject({ done: 0, state: { mode: "paused" } });
    const g = T.acts.go(p, T0 + 600 * MIN);
    expect(T.left(g, T0 + 600 * MIN)).toBe(15 * MIN);
  });

  it("gives no flower for a candle blown out", () => {
    expect(T.acts.blow(lit(), T0 + 24 * MIN)).toMatchObject({ mode: "idle", today: 0, all: 0 });
  });

  it("starts each day with no flowers, but keeps the total", () => {
    const { state } = T.advance(lit(), T0 + 26 * MIN, CFG);
    expect(T.advance(state, T0 + 24 * 60 * MIN, CFG).state).toMatchObject({ today: 0, all: 1 });
  });

  it("never burns longer than a whole candle when the PC clock is set back", () => {
    const { state } = T.advance(lit(), T0 - 300 * MIN, CFG);
    expect(T.left(state, T0 - 300 * MIN)).toBe(25 * MIN);
  });

  it("does not add time to a burning candle when the setting changes", () => {
    expect(T.left(T.advance(lit(), T0 + MIN, { minutes: 90, rest: 5 }).state, T0 + MIN)).toBe(24 * MIN);
  });

  it("shows time like a clock, never 0:00 while burning", () => {
    expect([65_000, 400, 25 * MIN].map(T.clock)).toEqual(["1:05", "0:01", "25:00"]);
  });

  it.each([null, "x", {}, { mode: "burn" }, { mode: "burn", total: "a" }, { mode: "what", total: 5 }, { today: -3, all: 1.5 }])("reads a broken save as a fresh candle: %j", (v) => {
    expect(T.parse(v).state).toMatchObject({ mode: "idle", today: 0, all: 0 });
  });
});

describe("save", () => {
  let disk;
  let sent;
  let now;
  let seen;
  let save;
  let fail;
  beforeEach(() => {
    disk = {};
    sent = [];
    seen = [];
    fail = false;
    now = T0;
    save = createSave({ send: (kind, data, id) => sent.push({ kind, data, id }), now: () => now, cfg: () => CFG, log: () => {}, onChange: (s, e) => seen.push([s, e]) });
  });
  function host() {
    while (sent.length) {
      const { kind, data, id } = sent.shift();
      expect(data.scope).toBe("plugin");
      if (kind === "storageSet") disk[data.key] = JSON.parse(JSON.stringify(data.value));
      save.result(id, fail ? { ok: false, error: "x" } : { ok: true, value: disk[data.key], scope: "plugin" });
    }
  }

  it("stores a lit candle at once and picks it up after a restart", () => {
    save.act("light");
    host();
    expect(disk.session).toMatchObject({ mode: "burn", endsAt: T0 + 25 * MIN });
    now += 26 * MIN;
    save.sync();
    host();
    expect(seen.at(-1)).toMatchObject([{ mode: "rest", today: 1 }, { done: 1 }]);
    expect(disk.session.today).toBe(1);
    save.sync();
    host();
    expect(disk.session.today).toBe(1);
  });

  it("writes nothing when nothing changed", () => {
    save.sync();
    host();
    expect(disk).toEqual({});
  });

  it("leaves alone a save it cannot read or that a newer version wrote, but still works", () => {
    disk.session = { schemaVersion: 99, all: 7 };
    save.act("light");
    host();
    expect(disk.session).toEqual({ schemaVersion: 99, all: 7 });
    expect(seen.at(-1)[0].mode).toBe("burn");
    fail = true;
    save.act("pause");
    host();
    expect(disk.session).toEqual({ schemaVersion: 99, all: 7 });
    expect(seen.at(-1)[0].mode).toBe("paused");
  });

  it("goes on after a reply that never comes", () => {
    save.sync();
    sent.length = 0;
    save.act("light");
    expect(sent).toEqual([]);
    now += 6000;
    save.sync();
    host();
    expect(disk.session.mode).toBe("burn");
  });
});
