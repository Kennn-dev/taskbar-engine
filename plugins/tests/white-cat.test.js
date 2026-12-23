import { beforeAll, describe, expect, it } from "vitest";

let brainApi;
let sprites;
beforeAll(async () => {
  // Script thường (không phải module), tự gắn vào globalThis như trong iframe.
  await import("../builtin/white-cat/sprites.js");
  await import("../builtin/white-cat/brain.js");
  brainApi = globalThis.MeoBrain;
  sprites = globalThis.MeoSprites;
});

/** Số ngẫu nhiên lặp lại được. */
function seeded(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function run(brain, ms, env, each) {
  let f;
  for (let t = 0; t < ms; t += 50) {
    f = brain.step(50, env);
    each?.(f);
  }
  return f;
}

const TALK = { active: true, level: 0.75 };
const HUSH = { active: true, level: 0.15 };

describe("voice", () => {
  it("opens the mouth while talking and ends the phrase after half a second of silence", () => {
    const v = brainApi.createVoice();
    v.step(50, HUSH);
    expect(v.step(50, TALK)).toMatchObject({ speaking: true });
    expect(v.step(50, TALK).mouth).not.toBe("shut");
    // Ngắt giữa câu: miệng khép nhưng vẫn cùng một câu.
    expect(v.step(300, HUSH)).toEqual({ speaking: true, mouth: "shut" });
    expect(v.step(150, HUSH).speaking).toBe(true);
    expect(v.step(100, HUSH).speaking).toBe(false);
  });

  it("does not react to an open but silent mic, or to steady background noise", () => {
    const v = brainApi.createVoice();
    let spoke = 0;
    for (let t = 0; t < 60_000; t += 50) if (v.step(50, { active: true, level: 0.3 }).speaking) spoke++;
    expect(spoke).toBe(0);
    // Quạt ồn: phản ứng lúc đầu, rồi quen dần.
    let last;
    for (let t = 0; t < 60_000; t += 50) last = v.step(50, { active: true, level: 0.45 });
    expect(last.speaking).toBe(false);
    expect(v.step(50, { active: true, level: 0.8 }).speaking).toBe(true);
  });

  it("stops at once when the mic is released, missing or broken", () => {
    const v = brainApi.createVoice();
    v.step(50, TALK);
    expect(v.step(50, { active: false, level: 0.9 }).speaking).toBe(false);
    expect(v.step(50, null).speaking).toBe(false);
    expect(v.step(50, { active: true, level: NaN }).speaking).toBe(false);
  });

  it("keeps moving the mouth when loudness is steady", () => {
    const v = brainApi.createVoice();
    const seen = new Set();
    for (let t = 0; t < 1000; t += 50) seen.add(v.step(50, TALK).mouth);
    expect(seen).toEqual(new Set(["open", "wide"]));
  });
});

describe("sleep hours", () => {
  it("wraps past midnight and turns off when equal", () => {
    const s = brainApi.inSleepHours;
    expect([22, 23, 0, 6, 7].map((h) => s(h, 23, 7))).toEqual([false, true, true, true, false]);
    expect([12, 13, 14].map((h) => s(h, 13, 14))).toEqual([false, true, false]);
    expect(s(3, 5, 5)).toBe(false);
    expect(s(null, 23, 7)).toBe(false);
  });
});

describe("states", () => {
  const make = (over = {}) => brainApi.createBrain({ width: 200, rand: seeded(7), ...over });

  it("click beats meow, meow beats looking at the cursor", () => {
    const b = make();
    const f = b.step(50, {});
    b.moveCursor(f.x + 13, 5);
    expect(b.step(50, {}).state).toBe("look");
    expect(b.step(50, { mic: TALK }).state).toBe("meow");
    b.clickCat();
    expect(b.step(50, { mic: TALK }).state).toBe("clicked");
    expect(run(b, 1300, { mic: TALK }).state).toBe("meow");
  });

  it("looks toward the cursor and ignores it when far, high above or parked", () => {
    const b = make();
    const { x } = b.step(50, {});
    b.moveCursor(x + 40, 5);
    expect(b.step(50, {}).look).toBe(1);
    b.moveCursor(x - 10, 5);
    expect(b.step(50, {}).look).toBe(-1);
    b.moveCursor(x + 13, -200);
    expect(b.step(50, {}).state).not.toBe("look");
    b.moveCursor(x + 150, 5);
    expect(b.step(50, {}).state).not.toBe("look");
    b.moveCursor(x + 13, 5);
    expect(run(b, 4100, {}).state).not.toBe("look");
  });

  it("sleeps in sleep hours, wakes for voice and then dozes off again", () => {
    const b = make();
    expect(b.step(50, { hour: 2 }).state).toBe("sleep");
    expect(b.step(50, { hour: 2, mic: TALK }).state).toBe("meow");
    expect(run(b, 2000, { hour: 2 }).state).not.toBe("sleep");
    expect(run(b, 21_000, { hour: 2 }).state).toBe("sleep");
  });

  it("sleeps when the cursor has not moved for minutes", () => {
    const b = make();
    run(b, 4 * 60_000, { hour: 12 }, (f) => expect(f.state).not.toBe("sleep"));
    expect(run(b, 61_000, { hour: 12 }).state).toBe("sleep");
    b.moveCursor(190, -500);
    expect(b.step(50, { hour: 12 }).state).not.toBe("sleep");
  });

  it("mic reaction can be turned off", () => {
    const b = make();
    b.configure({ micReaction: false });
    run(b, 1000, { mic: TALK }, (f) => expect(f.state).not.toBe("meow"));
  });

  it("walks, plays and spins on its own, always inside its region", () => {
    for (const width of [20, 40, 60, 200, 960]) {
      const b = make({ width });
      const seen = new Set();
      for (let i = 0; i < 40; i++) {
        b.moveCursor(0, -500); // còn người dùng máy, nhưng ở xa
        run(b, 10_000, { hour: 12 }, (f) => {
          seen.add(f.state);
          expect(f.x).toBeGreaterThanOrEqual(0);
          expect(f.x).toBeLessThanOrEqual(Math.max(0, width - 26));
          if (f.yarn) {
            expect(f.yarn.x).toBeGreaterThanOrEqual(0);
            expect(f.yarn.x).toBeLessThanOrEqual(width - 8);
          }
        });
      }
      const expected = width >= 48 ? ["play", "sit", "spin", "walk"] : ["sit", "spin", "walk"];
      expect([...seen].sort(), `width ${width}`).toEqual(expected);
    }
  });

  it("clicking the yarn starts a game that ends", () => {
    const b = make();
    const before = b.step(50, {}).yarn.x;
    b.clickYarn();
    expect(b.step(50, {}).state).toBe("play");
    let paws = 0;
    const f = run(b, 30_000, {}, (g) => (paws += g.paw > 0 ? 1 : 0));
    expect(paws).toBeGreaterThan(0);
    expect(f.yarn.x).not.toBe(before);
    b.moveCursor(0, -500);
    let ended = false;
    run(b, 60_000, {}, (g) => (ended ||= g.state !== "play"));
    expect(ended).toBe(true);
  });

  it("stays inside after the region shrinks", () => {
    const b = make({ width: 900 });
    run(b, 120_000, {});
    b.resize(60);
    const f = b.step(50, {});
    expect(f.x).toBeLessThanOrEqual(34);
    expect(f.yarn.x).toBeLessThanOrEqual(52);
  });
});

describe("dragging the yarn", () => {
  const make = () => {
    const b = brainApi.createBrain({ width: 200, rand: seeded(7) });
    b.resize(200, 20);
    b.step(50, {});
    return b;
  };

  it("follows the hand but never leaves the safe area", () => {
    const b = make();
    b.grabYarn();
    b.dragYarn(120, 9);
    expect(b.step(16, {}).yarn).toMatchObject({ x: 120, y: 9, held: true });
    b.dragYarn(9999, 9999);
    expect(b.step(16, {}).yarn).toMatchObject({ x: 192, y: 20 });
    b.dragYarn(-9999, -9999);
    expect(b.step(16, {}).yarn).toMatchObject({ x: 0, y: 0 });
    b.dragYarn(NaN, NaN);
    expect(b.step(16, {}).yarn).toMatchObject({ x: 0, y: 0 });
  });

  it("falls, rolls the way it was thrown and stays inside", () => {
    const b = make();
    b.grabYarn();
    for (let x = 60; x <= 100; x += 4) {
      b.dragYarn(x, 18);
      b.step(33, {});
    }
    b.dropYarn();
    let maxX = 0;
    let f;
    for (let t = 0; t < 3000; t += 50) {
      f = b.step(50, {});
      maxX = Math.max(maxX, f.yarn.x);
      expect(f.yarn.x).toBeGreaterThanOrEqual(0);
      expect(f.yarn.x).toBeLessThanOrEqual(192);
      expect(f.yarn.y).toBeGreaterThanOrEqual(0);
      expect(f.yarn.y).toBeLessThanOrEqual(20);
    }
    expect(f.yarn).toMatchObject({ y: 0, held: false });
    expect(maxX).toBeGreaterThan(101);
  });

  it("the cat comes along and plays, even with the cursor right there", () => {
    const b = make();
    b.grabYarn();
    b.dragYarn(150, 0);
    let paws = 0;
    let f;
    for (let t = 0; t < 12_000; t += 50) {
      b.moveCursor(154, 10);
      f = b.step(50, { hour: 2 });
      expect(f.state).toBe("play");
      paws += f.paw > 0 ? 1 : 0;
    }
    expect(paws).toBeGreaterThan(0);
    expect(Math.abs(f.x + 13 - 154)).toBeLessThan(22);
    b.dropYarn();
    b.moveCursor(154, 10);
    expect(b.step(50, {}).state).toBe("play");
  });

  it("clamps a held yarn when the ceiling drops", () => {
    const b = make();
    b.grabYarn();
    b.dragYarn(50, 20);
    b.resize(200, 8);
    expect(b.step(16, {}).yarn.y).toBe(8);
  });
});

describe("petting", () => {
  /** Rê chuột qua lại trên mèo, mỗi lượt `span` ô. */
  function stroke(b, times, { span = 8, y = 6, ms = 200 } = {}) {
    let f = b.step(0, {});
    for (let i = 0; i < times; i++) {
      const from = f.x + 13 + (i % 2 ? span / 2 : -span / 2);
      const to = f.x + 13 + (i % 2 ? -span / 2 : span / 2);
      for (let k = 0; k <= 4; k++) {
        b.moveCursor(from + ((to - from) * k) / 4, y);
        f = b.step(ms / 5, {});
      }
    }
    return f;
  }
  const make = () => brainApi.createBrain({ width: 200, rand: seeded(7) });

  it("closes its eyes when stroked back and forth, then opens them after the hand stops", () => {
    const b = make();
    expect(stroke(b, 1).state).toBe("look");
    const f = stroke(b, 3);
    expect(f).toMatchObject({ state: "pet", eyes: "shut" });
    expect(run(b, 2000, {}).state).not.toBe("pet");
  });

  it("keeps purring as long as the strokes go on, and does not wander off", () => {
    const b = make();
    const { x } = stroke(b, 4);
    const f = stroke(b, 30);
    expect(f).toMatchObject({ state: "pet", x });
  });

  it("is not fooled by jitter, a single pass, slow moves or a cursor above the cat", () => {
    expect(stroke(make(), 8, { span: 2 }).state).not.toBe("pet");
    expect(stroke(make(), 8, { y: -12 }).state).not.toBe("pet");
    expect(stroke(make(), 4, { ms: 2500 }).state).not.toBe("pet");
    const b = make();
    for (let x = 0; x < 200; x += 4) {
      b.moveCursor(x, 6);
      expect(b.step(20, {}).state).not.toBe("pet");
    }
  });

  it("gives way to a click and to someone talking", () => {
    const b = make();
    stroke(b, 4);
    expect(b.step(50, { mic: TALK }).state).toBe("meow");
    b.clickCat();
    expect(b.step(50, {}).state).toBe("clicked");
  });
});

describe("sprites", () => {
  it("every pose is a full grid that only uses known colors", () => {
    const base = { facing: 1, frame: 0, eyes: "open", mouth: "shut", look: 0, paw: 0 };
    const known = new Set([".", ...Object.keys(sprites.PALETTE)]);
    for (const pose of ["walk", "sit", "sleep", "back"]) {
      for (const facing of [1, -1]) {
        for (let frame = 0; frame < 4; frame++) {
          for (const mouth of ["shut", "open", "wide"]) {
            const g = sprites.cat({ ...base, pose, facing, frame, mouth, paw: 2 });
            expect(g).toHaveLength(16);
            for (const row of g) {
              expect(row).toHaveLength(26);
              for (const c of row) expect(known.has(c)).toBe(true);
            }
          }
        }
      }
    }
  });

  it("looks the same way on screen when flipped", () => {
    const eyes = (g) => g[5].flatMap((c, i) => (c === "E" ? [i] : []));
    const f = { pose: "sit", frame: 0, eyes: "open", mouth: "shut", paw: 0 };
    for (const facing of [1, -1]) {
      const left = eyes(sprites.cat({ ...f, facing, look: -1 }));
      const right = eyes(sprites.cat({ ...f, facing, look: 1 }));
      expect(right[0] - left[0]).toBe(2);
    }
  });

  it("derives yarn shades and survives a bad color", () => {
    expect(sprites.yarnPalette("#ff0000").c).toBe("rgb(255,0,0)");
    expect(sprites.yarnPalette(undefined).c).toBe("rgb(226,84,120)");
  });
});
