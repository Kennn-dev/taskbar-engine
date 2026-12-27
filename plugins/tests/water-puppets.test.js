// Tích trò và lịch diễn của rối nước: con rối ra vào đúng chỗ, không nhảy cóc, diễn đúng giờ.
import { beforeAll, describe, expect, it } from "vitest";

let S;
let W;
let P;
beforeAll(async () => {
  for (const f of ["puppets", "scenes", "show", "stage"]) await import(`../external/water-puppets/${f}.js`);
  P = globalThis.Puppets;
  S = globalThis.PuppetScenes;
  W = globalThis.PuppetShow;
});

// Mỗi con cao chừng nào và thò ra trước chừng nào: lặn hay lùi quá mức đó mới là khuất.
const TALL = { person: 22, palm: 21, flag: 17, buffalo: 19, boat: 20, phoenix: 18 };
const LONG = { buffalo: 14, boat: 18, person: 9, plough: 12 };
const slack = (a, width) => Math.min(a.x + 8 + (LONG[a.kind] ?? 7), (TALL[a.kind] ?? 11) + 3 - a.y, width + 24 - a.x);
const hidden = (a, width) => slack(a, width) <= 0 || (a.kind === "drop" && a.y > 0);
const date = (h, m = 0, s = 0) => new Date(2027, 0, 2, h, m, s);
/** Giả ngữ cảnh canvas: đếm save/restore và chỉ nhận số hữu hạn. */
function paper() {
  let depth = 0;
  const bad = [];
  const ctx = new Proxy({}, {
    get: (t, k) => t[k] ?? ((...args) => {
      if (k === "save") depth++;
      if (k === "restore") depth--;
      if (args.some((n) => typeof n === "number" && !Number.isFinite(n))) bad.push(k);
      if (k === "ellipse" && (args[2] < 0 || args[3] < 0)) bad.push("ellipse<0");
      if (k === "arc" && args[2] < 0) bad.push("arc<0");
    }),
    set: (t, k, v) => ((t[k] = v), true),
  });
  return { ctx, bad, depth: () => depth };
}

describe("scenes", () => {
  for (const width of [150, 430, 620]) {
    it(`start and end with nobody on a stage ${width} units wide`, () => {
      for (const { name, seconds, play } of S.SCENES) {
        for (const t of [0, seconds]) {
          const left = play(t, width).filter((a) => !hidden(a, width)).map((a) => `${a.kind} ${a.x.toFixed()} ${a.y.toFixed()}`);
          expect([name.en.join(" "), t, left]).toEqual([name.en.join(" "), t, []]);
        }
      }
      for (const t of [0, S.INTRO]) expect(S.intro(t, width).every((a) => hidden(a, width))).toBe(true);
    });
  }

  it("move every puppet smoothly: no one appears, vanishes or jumps in plain sight", () => {
    const width = 430;
    const dt = 0.04;
    for (const { name, seconds, play } of S.SCENES) {
      let before = null;
      for (let t = 0; t < seconds; t += dt) {
        // Giọt nước, mạ và vòi rồng sinh ra giữa chừng là đúng; vịt trong miệng cáo tính theo cáo.
        const now = play(t, width).filter((a) => !["drop", "sprout"].includes(a.kind) && !hidden(a, width));
        if (before) {
          for (const a of now) {
            const near = Math.min(...before.filter((b) => b.kind === a.kind && b.dress === a.dress).map((b) => Math.hypot(b.x - a.x, b.y - a.y)), slack(a, width));
            const fromFox = a.kind === "duck" ? Math.min(...before.filter((b) => b.kind === "fox").map((b) => Math.hypot(b.x - a.x, b.y - a.y))) / 5 : Infinity;
            expect([name.en.join(" "), t.toFixed(2), a.kind, Math.min(near, fromFox) < 9]).toEqual([name.en.join(" "), t.toFixed(2), a.kind, true]);
          }
        }
        before = now;
      }
    }
  });

  it("can all be drawn, with every pose valid", () => {
    const { ctx, bad, depth } = paper();
    const drawn = new Set();
    const draw = (list) => list.forEach((a) => (drawn.add(a.kind), P.drawActor(ctx, a)));
    for (const { seconds, play } of S.SCENES) for (let t = 0; t < seconds; t += 0.23) draw(play(t, 300));
    for (let t = 0; t < 200; t += 0.37) draw(S.pond(t, 300));
    for (let t = 0; t < S.INTRO; t += 0.2) draw(S.intro(t, 300));
    expect(bad).toEqual([]);
    expect(depth()).toBe(0);
    expect(P.KINDS.filter((k) => !drawn.has(k))).toEqual([]);
  });
});

describe("programme", () => {
  /** Chạy tới `until` giây, trả về các tích đã diễn. */
  function run(show, from, seconds, step = 0.5) {
    const played = [];
    for (let t = 0; t < seconds; t += step) {
      const was = show.mode;
      show.step(step, new Date(from.getTime() + t * 1000));
      if (show.mode === "scene" && was !== "scene") played.push(show.scene);
    }
    return played;
  }

  it("plays a different scene each hour, on the hour", () => {
    const show = W.createShow({ every: 60 });
    expect(run(show, date(8, 58), 60)).toEqual([]);
    expect(run(show, date(8, 59), 3 * 3600)).toEqual([9 % 8, 10 % 8, 11 % 8]);
  });

  it("does not play a show it is late for, but plays one starting right now", () => {
    expect(run(W.createShow({ every: 60 }), date(9, 5), 300)).toEqual([]);
    expect(run(W.createShow({ every: 60 }), date(9, 0, 4), 60)).toEqual([1]);
    const show = W.createShow({ every: 60 });
    show.step(0.1, date(9, 30));
    expect(run(show, date(13, 20), 120)).toEqual([]); // máy ngủ qua mấy suất
  });

  it("follows the chosen interval and never plays by itself when off", () => {
    expect(run(W.createShow({ every: 15 }), date(9, 1), 3600)).toHaveLength(4);
    expect(run(W.createShow({ every: 0 }), date(8, 59), 7300)).toEqual([]);
    const show = W.createShow({ every: 60 });
    show.step(0.1, date(9, 16));
    show.every = 15;
    expect(run(show, date(9, 16), 60)).toEqual([]);
  });

  it("plays when called, and moves on to the next scene when called again", () => {
    const show = W.createShow({ every: 0 });
    show.call();
    expect(show.playing).toBe(true);
    const [first] = run(show, date(9, 5), 15);
    show.call();
    show.call(); // bấm hai lần liền chỉ tính một
    expect(run(show, date(9, 6), 15)).toEqual([(first + 1) % 8]);
    expect(run(show, date(9, 7), 60)).toEqual([]);
    expect(show.mode).toBe("pond");
  });

  it("tells the time of the next show", () => {
    expect(W.nextTime(date(9, 5), 60)).toBe("10:00");
    expect(W.nextTime(date(9, 5), 15)).toBe("9:15");
    expect(W.nextTime(date(23, 50), 30)).toBe("0:00");
  });
});
