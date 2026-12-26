// Tiếng đàn và dây đàn (không host, không canvas).
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import manifest from "../external/bauhaus-strings/manifest.json";

let Sound, Board;
beforeAll(async () => {
  await import("../external/bauhaus-strings/sound.js");
  await import("../external/bauhaus-strings/strings.js");
  Sound = globalThis.StringSound;
  Board = globalThis.StringBoard;
});

/** Cao độ đo được (Hz), dò quanh cao độ mong đợi bằng tự tương quan. */
function pitch(s, expected) {
  const at = 8000;
  const n = 8000;
  const score = (lag) => {
    let sum = 0;
    for (let i = at; i < at + n; i++) sum += s[i] * s[i + lag];
    return sum;
  };
  const p = Sound.RATE / expected;
  // Đo qua nhiều chu kỳ để có sai số nhỏ hơn một mẫu.
  const cycles = Math.max(1, Math.round(1200 / p));
  let best = Math.round(p * cycles);
  for (let lag = Math.floor(p * cycles * 0.985); lag <= p * cycles * 1.015; lag++) if (score(lag) > score(best)) best = lag;
  return (Sound.RATE * cycles) / best;
}

describe("sound", () => {
  it("knows every tuning offered in the settings, and falls back for an unknown one", () => {
    const offered = manifest.settings.find((s) => s.key === "tuning").options.map((o) => o.value);
    expect(offered.sort()).toEqual(Object.keys(Sound.TUNINGS).sort());
    expect(Sound.midiOf("toString", 0, 0)).toBe(Sound.midiOf("major5", 0, 0));
  });

  it("climbs from string to string, an octave per full scale", () => {
    for (const name of Object.keys(Sound.TUNINGS)) {
      const notes = Array.from({ length: 20 }, (_, i) => Sound.midiOf(name, i, 0));
      expect(notes.every((n, i) => i === 0 || n > notes[i - 1])).toBe(true);
      const size = Sound.TUNINGS[name].steps.length;
      expect(notes[size] - notes[0]).toBe(12);
    }
    expect(Sound.midiOf("major", 3, -12)).toBe(Sound.midiOf("major", 3, 0) - 12);
  });

  it.each(["nylon", "steel"])("%s strings are in tune (within 10 cents)", (timbre) => {
    for (const midi of [43, 60, 72, 84]) {
      const want = Sound.hz(midi);
      const cents = 1200 * Math.log2(pitch(Sound.synth(want, timbre), want) / want);
      expect(Math.abs(cents)).toBeLessThan(10);
    }
  });

  it.each(["nylon", "steel", "box"])("%s stays inside what the host accepts, across the whole range", (timbre) => {
    for (const midi of [31, 60, 108]) {
      const s = Sound.synth(Sound.hz(midi), timbre);
      expect(s).toBeInstanceOf(Float32Array);
      expect(s.length / Sound.RATE).toBeLessThanOrEqual(10);
      let peak = 0;
      for (const v of s) peak = Math.max(peak, Math.abs(v));
      expect(peak).toBeGreaterThan(0.5);
      expect(peak).toBeLessThanOrEqual(0.81);
      expect(Math.abs(s[0]) + Math.abs(s.at(-1))).toBeLessThan(0.001);
    }
  });
});

describe("strings", () => {
  let plucks, board;
  const Y = 16;
  const x = (i) => board.xAt(board.list[i], Y);
  beforeEach(() => {
    plucks = [];
    board = Board.createStrings((i, loud) => plucks.push([i, loud]));
    board.layout(0, 340, 32, 14);
  });

  it("drops strings instead of squeezing them when the room is narrow", () => {
    expect(board.list.length).toBe(14);
    board.layout(0, 100, 32, 14);
    expect(board.list.length).toBeLessThan(14);
    expect(board.gap).toBeGreaterThanOrEqual(Board.MIN_GAP);
    board.layout(0, 5, 32, 14);
    expect(board.list.length).toBe(1);
  });

  it("sounds on release, louder the further it was pulled", () => {
    board.down(x(4), Y);
    board.move(x(4) + 4, Y, true, false);
    expect(plucks).toEqual([]);
    expect(board.offset(board.list[4], 0.5)).toBeCloseTo(4);
    board.up();
    board.down(x(4), Y);
    board.move(x(4) + 11, Y, true, false);
    board.up();
    expect(plucks.map((p) => p[0])).toEqual([4, 4]);
    expect(plucks[1][1]).toBeGreaterThan(plucks[0][1]);
  });

  it("starts vibrating from the shape it was pulled into, then settles", () => {
    board.down(x(4), Y);
    board.move(x(4) + 9, Y, true, false);
    const held = board.offset(board.list[4], 0.5);
    board.up();
    expect(Math.abs(board.offset(board.list[4], 0.5) - held)).toBeLessThan(1.2);
    for (let t = 0; t < 5; t += 0.03) board.step(0.03);
    expect(board.busy).toBe(false);
    expect(board.offset(board.list[4], 0.5)).toBe(0);
  });

  it("strums every string in the order the cursor meets them, even in one big jump", () => {
    board.down(x(2), Y);
    board.move(x(2) + 14, Y, true, false);
    board.move(x(7) + 1, Y, true, false);
    board.up();
    expect(plucks.map((p) => p[0])).toEqual([2, 3, 4, 5, 6, 7]);
    plucks.length = 0;
    board.down(x(7), Y);
    board.move(x(7) - 14, Y, true, false);
    board.move(x(5) - 1, Y, true, false);
    expect(plucks.map((p) => p[0])).toEqual([7, 6, 5]);
  });

  it("only quivers when the cursor passes over, unless asked to sound", () => {
    board.move(x(2) - 5, Y, false, false);
    board.move(x(2) + 5, Y, false, false);
    expect(plucks).toEqual([]);
    expect(board.busy).toBe(true);
    board.move(x(2) - 5, Y, false, true);
    expect(plucks.map((p) => p[0])).toEqual([2]);
  });

  it("does not pluck across the gap when the cursor leaves and comes back elsewhere", () => {
    board.move(5, Y, false, true);
    board.leave();
    board.move(300, Y, false, true);
    expect(plucks).toEqual([]);
  });

  it("the dancer's phrase stays on the strings and ends on the home note", () => {
    for (const [count, per] of [[1, 5], [3, 5], [5, 7], [14, 5], [20, 7]]) {
      for (let k = 0; k < 40; k++) {
        const p = Board.phrase(count, per);
        expect(p.every((n) => Number.isInteger(n.i) && n.i >= 0 && n.i < count)).toBe(true);
        expect(p.at(-1).i % per).toBe(0);
        expect(p.at(-1).at).toBeLessThan(5);
      }
    }
  });
});
