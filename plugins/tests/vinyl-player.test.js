// Cơ cấu của đĩa than (deck.js): cần kim, tay đổi đĩa, tốc độ mâm. Không cần canvas hay host.
import { beforeEach, describe, expect, it } from "vitest";
import "../external/vinyl-player/deck.js";

const { createDeck, needleAngle, tipRadius, ARM, meterTarget } = globalThis.VinylDeck;

const T0 = 1_700_000_000_000;
let deck;
let now;

const song = (over = {}) => ({
  supported: true, status: "playing", title: "A", artist: "X", album: null, cover: null,
  position: 0, duration: 200, updatedAt: now, canToggle: true, canNext: true, canPrevious: true, ...over,
});
function run(ms, watch) {
  for (let t = 0; t < ms; t += 33) {
    now += 33;
    deck.step(33, now);
    watch?.();
  }
}

beforeEach(() => {
  now = T0;
  deck = createDeck();
});

describe("without a song", () => {
  it("rests: arm on its post, platter still, nothing to animate", () => {
    run(3000);
    expect(deck.state).toMatchObject({ arm: 0, lift: 0, speed: 0, slide: 1, title: null });
    expect(deck.busy()).toBe(false);
  });

  it("turns the platter while there is sound when the host cannot read the song", () => {
    deck.setAudio({ level: 0.4, bands: [] });
    run(1500);
    expect(deck.state.speed).toBeGreaterThan(0.9);
    expect(deck.state.arm).toBeGreaterThan(0);
    deck.setAudio({ level: 0, bands: [] });
    run(12000);
    expect(deck.state).toMatchObject({ speed: 0, arm: 0 });
    expect(deck.busy()).toBe(false);
  });

  it("does not turn to sound when the host says nothing is loaded", () => {
    deck.setMedia(song({ status: "stopped", title: null, artist: null }));
    deck.setAudio({ level: 0.5, bands: [] });
    run(2000);
    expect(deck.state.speed).toBe(0);
  });

  it.each([null, 5, {}, { supported: true, status: "playing", title: 7, position: "x", duration: -1 }])(
    "survives a malformed signal %j",
    (bad) => {
      deck.setMedia(bad);
      deck.setAudio(bad);
      run(3000);
      expect(Number.isFinite(deck.state.arm) && Number.isFinite(deck.state.angle)).toBe(true);
    },
  );
});

describe("a song", () => {
  it("is put on: old record away, new one on, then the needle comes down", () => {
    deck.setMedia(song({ title: "Bài mới" }));
    let away = false;
    run(6000, () => {
      if (deck.state.slide === 0) away = true;
      if (deck.state.slide < 1) expect(deck.state.arm).toBe(0);
      if (deck.state.lift === 0 && deck.state.arm > 0) expect(deck.state.slide).toBe(1);
    });
    expect(away).toBe(true);
    expect(deck.state).toMatchObject({ title: "Bài mới", lift: 0, slide: 1 });
    expect(deck.state.speed).toBeCloseTo(1, 2);
  });

  it("moves the needle inward with the position, computed from updatedAt", () => {
    deck.setMedia(song({ position: 20 }));
    run(6000);
    const early = deck.state.arm;
    deck.setMedia(song({ position: 180 }));
    run(4000);
    expect(deck.state.arm).toBeGreaterThan(early);
    expect(deck.progress(now)).toBeCloseTo((180 + 4) / 200, 1);
    expect(tipRadius(needleAngle(1))).toBeLessThan(tipRadius(needleAngle(0)));
  });

  it("never drags the needle across the record: a seek lifts it first", () => {
    deck.setMedia(song({ position: 0 }));
    run(6000);
    deck.setMedia(song({ position: 150 }));
    let before = deck.state.arm;
    run(3000, () => {
      if (Math.abs(deck.state.arm - before) > 0.01) expect(deck.state.lift).toBeGreaterThan(0);
      before = deck.state.arm;
    });
    expect(deck.state.lift).toBe(0);
  });

  it("lifts the needle in place and winds down on pause, then sleeps", () => {
    deck.setMedia(song({ position: 100 }));
    run(6000);
    deck.setMedia(song({ status: "paused", position: 106 }));
    run(4000);
    expect(deck.state).toMatchObject({ lift: 1, speed: 0 });
    expect(deck.state.arm).toBeGreaterThan(0);
    expect(deck.busy()).toBe(false);
  });

  it("changes to the last of a burst of songs only", () => {
    deck.setMedia(song());
    run(6000);
    const seen = new Set();
    for (const t of ["B", "C", "D"]) {
      deck.setMedia(song({ title: t }));
      run(100, () => seen.add(deck.state.title));
    }
    run(6000, () => seen.add(deck.state.title));
    expect([...seen]).toEqual(["A", "D"]);
  });

  it("takes a cover that arrives later without changing the record again", () => {
    deck.setMedia(song());
    run(6000);
    deck.setMedia(song({ cover: "data:image/png;base64,AA" }));
    run(200, () => expect(deck.state.slide).toBe(1));
    expect(deck.state.cover).toBe("data:image/png;base64,AA");
  });

  it("keeps the needle on the record without a known duration", () => {
    deck.setMedia(song({ position: null, duration: null }));
    run(6000);
    expect(deck.progress(now + 3_600_000)).toBeLessThan(1);
    expect(deck.state.arm).toBeGreaterThan(0);
  });
});

describe("keys", () => {
  it("asks for what the player accepts and refuses the rest", () => {
    expect(deck.press("next")).toBeNull();
    expect(deck.state.refused).toBeGreaterThan(0);
    deck.setMedia(song({ canNext: false }));
    expect(deck.press("record")).toBe("toggle");
    expect(deck.press("play")).toBe("toggle");
    expect(deck.press("prev")).toBe("previous");
    expect(deck.press("next")).toBeNull();
  });

  it("spring back up", () => {
    deck.press("play");
    expect(deck.state.keys.play).toBe(1);
    run(1500);
    expect(deck.state.keys.play).toBe(0);
    expect(deck.state.refused).toBe(0);
  });
});

it("reads bass on the left meter and treble on the right, within the scale", () => {
  const bands = Array.from({ length: 32 }, (_, i) => (i < 16 ? 0.9 : 0.1));
  const [l, r] = meterTarget({ level: 0.6, bands });
  expect(l).toBeGreaterThan(r);
  for (const v of [...meterTarget({ level: 9, bands: [9] }), ...meterTarget(null)]) {
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThanOrEqual(1);
  }
  expect(ARM.rest).toBeLessThan(ARM.start);
});
