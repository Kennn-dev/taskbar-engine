// Phố neon: nghe nhịp từ tín hiệu audio (pulse.js) và con phố cử động theo nhịp đó (street.js).
import { beforeAll, describe, expect, it } from "vitest";

let createPulse;
let createStreet;
beforeAll(async () => {
  await import("../external/neon-street/pulse.js");
  await import("../external/neon-street/street.js");
  ({ createPulse } = globalThis.NeonPulse);
  ({ createStreet } = globalThis.NeonStreet);
});

const DT = 1 / 60;
/** Một khung nhạc 120 nhịp/phút: trống trầm mỗi 0,5 giây, tiếng gõ ở nhịp chẵn. `volume` là mức to theo thang dB của app. */
function frame(t, volume, drums = true) {
  const since = t % 0.5;
  const kick = drums ? Math.max(0, 0.3 - since * 1.4) : 0;
  const clap = drums && Math.floor(t / 0.5) % 2 ? Math.max(0, 0.3 - since * 2) : 0;
  const bands = Array.from({ length: 32 }, (_, i) => volume + (i < 9 ? kick : i >= 12 && i < 22 ? clap : 0));
  return { level: volume + 0.1, bands };
}
function listen(pulse, seconds, make, each) {
  for (let i = 0; i < seconds * 60; i++) {
    pulse.hear(make(i * DT));
    pulse.step(DT);
    if (each) each();
  }
}
const SILENCE = { level: 0, bands: Array(32).fill(0) };

describe("hearing the beat", () => {
  it.each([0.25, 0.45, 0.65])("counts the same drums at volume %f", (volume) => {
    const p = createPulse();
    listen(p, 10, (t) => frame(t, volume));
    expect(p.beats).toBeGreaterThanOrEqual(18);
    expect(p.beats).toBeLessThanOrEqual(21);
    expect(p.claps).toBeGreaterThanOrEqual(8);
    expect(p.claps).toBeLessThanOrEqual(11);
  });

  it("does not take the start of steady sound for a drum, but keeps a slow beat of its own", () => {
    const p = createPulse();
    listen(p, 1, (t) => frame(t, 0.5, false));
    expect(p.claps).toBe(0);
    listen(p, 10, (t) => frame(t, 0.5, false));
    expect(p.beats).toBeGreaterThan(10);
    expect(p.beats).toBeLessThan(20);
  });

  it("settles down in silence and ignores broken payloads", () => {
    const p = createPulse();
    listen(p, 4, (t) => frame(t, 0.5));
    expect(p.playing).toBe(true);
    const beats = p.beats;
    for (const bad of [SILENCE, null, {}, { level: 1 }, { level: 1, bands: [1] }, { level: 1, bands: "x" }]) {
      p.hear(bad);
      p.step(DT);
      expect(p.playing).toBe(false);
    }
    for (let i = 0; i < 600; i++) p.step(DT);
    expect(p.beats).toBe(beats);
    expect(p.energy).toBeLessThan(0.01);
    p.hear({ level: 0.5, bands: Array(32).fill(NaN) });
    p.step(DT);
    expect(Number.isFinite(p.energy)).toBe(true);
  });

  it("hears weaker drums when sensitivity goes up", () => {
    const soft = (t) => {
      const f = frame(t, 0.5, false);
      f.bands = f.bands.map((b, i) => b + (i < 9 ? Math.max(0, 0.05 - (t % 0.5) * 0.2) : 0));
      return f;
    };
    const count = (sensitivity) => {
      const p = createPulse();
      p.configure({ sensitivity });
      let kicks = 0;
      let before = 0;
      listen(p, 8, soft, () => {
        if (p.beats !== before && p.power > 0.45) kicks++;
        before = p.beats;
      });
      return kicks;
    };
    expect(count(10)).toBeGreaterThan(count(1));
  });
});

describe("the street", () => {
  const still = () => ({ playing: false, energy: 0, beats: 0, sinceBeat: 9, power: 0, claps: 0, shimmer: 0 });
  function street(width = 500, settings = {}) {
    const s = createStreet();
    let n = 0;
    s.useRandom(() => (n = (n * 16807 + 11) % 2147483647) / 2147483647);
    s.configure({ traffic: 2, people: true, ...settings });
    s.resize(width, 24);
    return s;
  }

  it.each([60, 120, 480, 1920])("fits houses side by side in a street %i wide", (width) => {
    const s = street(width);
    expect(s.houses.length).toBeGreaterThan(0);
    s.houses.forEach((b, i) => {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(width);
      if (i) expect(b.x).toBeGreaterThan(s.houses[i - 1].x + s.houses[i - 1].w);
      if (b.floors.length) expect(s.floorTop(b, b.floors.length - 1)).toBeGreaterThan(4);
    });
  });

  it("gives back the same street after resizing there and back", () => {
    const s = street(500);
    const before = JSON.stringify(s.houses);
    s.resize(900, 24);
    s.resize(500, 24);
    expect(JSON.stringify(s.houses)).toBe(before);
  });

  it("lifts lower floors before upper ones on a beat, then puts them down", () => {
    const s = street();
    const m = { ...still(), playing: true, beats: 1, sinceBeat: 0.03, power: 1, energy: 0.6 };
    s.step(DT, m);
    const tall = s.houses.find((b) => b.floors.length >= 3);
    expect(tall.floors[0].lift).toBeGreaterThan(0);
    expect(tall.floors[2].lift).toBe(0);
    m.sinceBeat = 0.8;
    s.step(DT, m);
    expect(tall.floors.every((f) => f.lift === 0)).toBe(true);
  });

  it("makes cars hop on their own springs and settle again", () => {
    const s = street(500, { traffic: 5 });
    const m = still();
    for (let i = 0; i < 60 * 6 && !s.cars.length; i++) s.step(DT, m);
    expect(s.cars.length).toBeGreaterThan(0);
    Object.assign(m, { playing: true, beats: 1, power: 1, sinceBeat: 0 });
    const c = s.cars[0];
    let front = 0;
    let rear = 0;
    for (let i = 0; i < 90; i++) {
      s.step(DT, m);
      front = Math.max(front, c.front.y);
      rear = Math.max(rear, c.rear.y);
    }
    expect(front).toBeGreaterThan(0.6);
    expect(rear).toBeLessThan(0.1);
    expect(Math.abs(c.front.y)).toBeLessThan(0.1);
  });

  it("keeps living in silence: traffic passes, someone skates, a house stretches", () => {
    const s = street();
    const m = still();
    const skater = s.people.find((p) => p.kind === "skater");
    const from = skater.x;
    let cars = 0;
    let stretched = false;
    let most = 0;
    for (let i = 0; i < 60 * 60; i++) {
      s.step(DT, m);
      cars += s.cars.length ? 1 : 0;
      most = Math.max(most, s.cars.length);
      stretched ||= s.houses.some((b) => b.floors.some((f) => f.lift > 0.3));
      expect(skater.x).toBeGreaterThan(0);
      expect(skater.x).toBeLessThan(500);
    }
    expect(cars).toBeGreaterThan(60);
    expect(most).toBeLessThanOrEqual(3);
    expect(stretched).toBe(true);
    expect(skater.x).not.toBe(from);
  });

  it("empties the road and the pavement when asked, and raises the sun with the music", () => {
    const s = street();
    for (let i = 0; i < 600; i++) s.step(DT, still());
    const low = s.sun;
    s.configure({ traffic: 0, people: false });
    expect([s.cars.length, s.people.length]).toEqual([0, 0]);
    for (let i = 0; i < 600; i++) s.step(DT, { ...still(), playing: true, energy: 1 });
    expect(s.cars.length).toBe(0);
    expect(s.sun).toBeGreaterThan(low + 0.4);
  });
});
