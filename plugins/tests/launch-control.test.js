// Diễn biến chuyến bay (mission.js), đường bay (charts.js) và sổ bay (save.js) của phòng điều khiển tên lửa.
import { describe, expect, it } from "vitest";
import "../external/launch-control/mission.js";
import "../external/launch-control/save.js";
import "../external/launch-control/charts.js";

const { createMission, MISSIONS, WINDOW } = globalThis.LaunchMission;
const { clean, addFlight } = globalThis.LaunchSave;
const { place } = globalThis.LaunchCharts;

function run(o, seconds, each) {
  const events = [];
  for (let t = 0; t < seconds - 1e-9; t += 0.05) {
    each?.(o);
    events.push(...o.step(0.05));
  }
  return events;
}
const types = (events) => events.map((e) => e.type);
function ready(o) {
  for (const i of o.mission.order) o.flip(i);
}

describe("checklist", () => {
  it("accepts switches only in the order of the mission, power always first", () => {
    for (const [index, m] of MISSIONS.entries()) {
      expect([...m.order].sort()).toEqual([0, 1, 2, 3]);
      expect(m.order[0]).toBe(0);
      const o = createMission({ index });
      expect(o.flip(m.order[1])).toBe(false);
      expect(o.on).toEqual([false, false, false, false]);
      ready(o);
      expect(o.phase).toBe("armed");
    }
  });

  it("does not launch before the checklist is done", () => {
    const o = createMission();
    o.flip(0);
    expect(o.press()).toBe(false);
    expect(o.phase).toBe("check");
  });

  it("starts the checklist again when another mission is chosen, but not in flight", () => {
    const o = createMission();
    ready(o);
    expect(o.choose(-1)).toBe(true);
    expect(o.index).toBe(MISSIONS.length - 1);
    expect(o.on).toEqual([false, false, false, false]);
    ready(o);
    o.press();
    expect(o.choose(0)).toBe(false);
  });
});

describe("flight", () => {
  function fly(o, off) {
    ready(o);
    o.press();
    return run(o, 75, () => {
      if (o.cue && o.cue.in <= off * -WINDOW + 0.026) o.press();
    });
  }

  it.each(MISSIONS.map((m, i) => [m.id, i]))("%s goes from countdown to the log and on to the next mission", (_, index) => {
    const o = createMission({ index });
    const events = fly(o, 0);
    expect(types(events).filter((t) => t !== "burn" && t !== "switch")).toEqual(["armed", "count", "lift", "fly", "arrive", "log", "check"]);
    const arrive = events.find((e) => e.type === "arrive");
    expect(arrive).toMatchObject({ mine: true, index });
    expect(arrive.score).toBeGreaterThanOrEqual(97);
    expect(o.index).toBe((index + 1) % MISSIONS.length);
  });

  it("scores a sloppy press lower, and a missed one lowest, but always arrives", () => {
    const score = (off) => fly(createMission(), off).find((e) => e.type === "arrive").score;
    expect(score(0.5)).toBeLessThan(80);
    expect(score(0.5)).toBeGreaterThan(70);
    const o = createMission();
    ready(o);
    o.press();
    expect(run(o, 75).find((e) => e.type === "arrive").score).toBe(50);
  });

  it("counts one press per manoeuvre", () => {
    const o = createMission();
    ready(o);
    o.press();
    run(o, 75, () => o.press());
    expect(o.errors).toHaveLength(2);
  });

  it.each(MISSIONS.map((m, i) => [m.id, i]))("%s is back on the planned path when it arrives, even after missed manoeuvres", (_, index) => {
    const o = createMission({ index });
    ready(o);
    o.press();
    let worst = 0;
    run(o, 75, () => {
      if (o.phase === "fly") worst = Math.max(worst, Math.abs(o.drift(o.t)));
      if (o.phase === "arrive") expect(Math.abs(o.drift(o.mission.fly))).toBeLessThan(0.1);
    });
    expect(worst).toBeGreaterThan(3);
  });
});

describe("left alone", () => {
  it("rehearses by itself without counting the flight as the player's, then rests", () => {
    const o = createMission({ rnd: () => 0.5 });
    const events = run(o, 80);
    const arrive = events.find((e) => e.type === "arrive");
    expect(arrive.mine).toBe(false);
    run(o, 20);
    expect(o.phase).toBe("check");
    expect(o.on.some(Boolean)).toBe(false);
  });

  it("stops rehearsing on a touch, takes over again later, and never when turned off", () => {
    const o = createMission();
    run(o, 3);
    o.touch();
    const on = [...o.on];
    run(o, 30);
    expect(o.on).toEqual(on);
    run(o, 30);
    expect(o.phase).not.toBe("check");
    const quiet = createMission({ autoplay: false });
    expect(run(quiet, 200)).toEqual([]);
  });
});

describe("flight paths", () => {
  it.each(MISSIONS.map((m, i) => [m.id, i]))("%s stays on the screen and never jumps, at every width", (_, i) => {
    for (const w of [120, 240, 372, 520]) {
      const m = MISSIONS[i];
      let last = null;
      for (let t = 0; t <= m.fly; t += 0.05) {
        const p = place(m.id, t / m.fly, w);
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(w);
        expect(p.y).toBeGreaterThanOrEqual(1);
        expect(p.y).toBeLessThanOrEqual(26);
        if (last) expect(Math.hypot(p.x - last.x, p.y - last.y)).toBeLessThan(3);
        last = p;
      }
    }
  });
});

describe("flight log", () => {
  it("adds flights and keeps the best score", () => {
    let l = addFlight(null, { index: 1, score: 80 });
    l = addFlight(l, { index: 1, score: 60 });
    expect(l).toMatchObject({ flights: 2, done: [0, 2, 0, 0, 0, 0], best: [0, 80, 0, 0, 0, 0], next: 2 });
  });
  it.each([null, "x", [], { flights: -1, done: 4, best: [900, "a"], next: 44 }])("survives a broken log: %j", (bad) => {
    expect(clean(bad)).toEqual({ schemaVersion: 1, flights: 0, done: Array(6).fill(0), best: Array(6).fill(0), next: 0 });
  });
});
