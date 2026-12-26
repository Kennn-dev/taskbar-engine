// Luật của một ván golf: đang ở hố nào, mấy gậy, bóng đang làm gì, điểm từng hố.
// Không vẽ, không biết host. Người chơi và chế độ tự chơi mỗi bên có một ván riêng.
(function () {
  "use strict";
  const { COUNT, build, moving } = globalThis.GolfCourse;
  const { STEP, newBall, strike, step } = globalThis.GolfPhysics;

  const DRAFT = 1.5; // giây vẽ xong một tờ bản vẽ
  const WET = 1.3;
  const SUNK = 2.8;
  const SINK = 0.35;

  const holeNumber = (n) => (Number.isInteger(n) && n >= 0 && n < COUNT ? n : 0);
  const count = (n) => (Number.isInteger(n) && n >= 0 && n < 1000 ? n : 0);

  /** `saved` là bản lưu bất kỳ, kể cả hỏng: phần nào không dùng được thì lấy mặc định. */
  function createGame(saved, length) {
    const s = saved && typeof saved === "object" ? saved : {};
    let hole = holeNumber(s.hole);
    let rev = count(s.rev);
    let strokes = count(s.strokes);
    let scores = Array.from({ length: COUNT }, (_, i) => (Array.isArray(s.scores) && count(s.scores[i])) || null);
    let course = build(hole, length, rev % 2 === 1);
    let ball = newBall(course.start);
    if (Array.isArray(s.ball) && s.ball.length === 2 && s.ball.every((n) => Number.isFinite(n) && n > 0 && n < 1)) {
      Object.assign(ball, { x: s.ball[0] * course.L, y: s.ball[1] * 32 });
    }
    let last = { x: ball.x, y: ball.y };
    let phase = "draft";
    let left = DRAFT;
    let t = 0;
    let spare = 0;
    let trails = [];

    function load(next) {
      hole = next;
      strokes = 0;
      course = build(hole, length, rev % 2 === 1);
      ball = newBall(course.start);
      last = { x: ball.x, y: ball.y };
      phase = "draft";
      left = DRAFT;
      trails = [];
    }

    function sunk(events) {
      phase = "sunk";
      left = SUNK;
      scores[hole] = strokes;
      const e = { type: "cup", hole, strokes, par: course.par };
      if (scores.every(Boolean)) {
        e.round = scores.reduce((a, b) => a + b, 0);
        scores = scores.map(() => null);
      }
      events.push(e);
    }

    function physics(dt, events) {
      if (!ball.moving && !ball.pipe && !moving(course)) return void (t += dt);
      spare += dt;
      const trail = trails.at(-1);
      for (let i = 0; spare >= STEP; i++) {
        spare -= STEP;
        t += STEP;
        const what = step(course, ball, t);
        if (what === "cup") return sunk(events);
        if (what === "splash") {
          strokes++;
          phase = "wet";
          left = WET;
          events.push({ type: "splash", x: ball.x, y: ball.y });
          return;
        }
        if (what) events.push({ type: what, x: ball.x, y: ball.y });
        if (trail && phase === "roll" && (what || i % 12 === 0)) trail.push(ball.pipe || what === "pipe" ? null : [ball.x, ball.y]);
      }
      const rolling = ball.moving || !!ball.pipe;
      if (rolling && phase === "ready") phase = "roll";
      else if (!rolling && phase === "roll") {
        phase = "ready";
        events.push({ type: "rest" });
      }
    }

    return {
      get hole() { return hole; },
      get rev() { return rev; },
      get strokes() { return strokes; },
      get course() { return course; },
      get ball() { return ball; },
      get phase() { return phase; },
      get t() { return t; },
      get trails() { return trails; },
      /** 0 → 1 khi tờ bản vẽ đang được vẽ. */
      get drafted() { return phase === "draft" ? 1 - left / DRAFT : 1; },
      /** 0 → 1 khi bóng đang chìm xuống lỗ hoặc nước. */
      get sinking() {
        const [all, now] = phase === "sunk" ? [SUNK, left] : phase === "wet" ? [WET, left] : [0, 0];
        return Math.min(1, (all - now) / SINK);
      },
      get done() { return phase === "sunk" ? SUNK - left : 0; },

      strike(angle, power) {
        if (phase !== "ready") return false;
        last = { x: ball.x, y: ball.y };
        strokes++;
        phase = "roll";
        trails = [...trails.slice(-2), [[ball.x, ball.y]]];
        strike(ball, angle, power);
        return true;
      },
      /** Bỏ qua phần vẽ hay chúc mừng đang chiếu. */
      skip() {
        if (phase === "draft") left = 0;
        if (phase === "sunk" && left < SUNK - 0.8) left = 0;
      },
      go(next) { load((next + COUNT) % COUNT); },
      restart() { load(hole); },
      resize(n) {
        length = n;
        const [fx, lx] = [ball.x / course.L, last.x / course.L];
        course = build(hole, length, rev % 2 === 1);
        ball.x = fx * course.L;
        last.x = lx * course.L;
        ball.pipe = null;
        trails = [];
      },
      step(dt) {
        const events = [];
        if (phase === "ready" || phase === "roll") physics(dt, events);
        else {
          t += dt;
          left -= dt;
          if (left <= 0) {
            if (phase === "draft") phase = "ready";
            else if (phase === "wet") {
              ball = newBall([last.x, last.y]);
              phase = "ready";
              events.push({ type: "rest" });
            } else {
              if (hole === COUNT - 1) rev++;
              load((hole + 1) % COUNT);
              events.push({ type: "hole" });
            }
          }
        }
        return events;
      },
      /** Phần cần lưu. Bóng đang lăn thì lưu chỗ vừa đánh, bóng đã vào lỗ thì lưu hố sau. */
      snapshot() {
        const next = phase === "sunk";
        const at = phase === "roll" || phase === "wet" ? last : ball;
        const isLast = hole === COUNT - 1;
        return {
          schemaVersion: 1,
          hole: next ? (hole + 1) % COUNT : hole,
          rev: next && isLast ? rev + 1 : rev,
          strokes: next ? 0 : strokes,
          scores: [...scores],
          ball: next ? null : [at.x / course.L, at.y / 32],
        };
      },
    };
  }

  /** Kỷ lục: gộp hai bản, giữ số nhỏ hơn. Bản hỏng coi như chưa có. */
  function mergeBest(a, b) {
    const pick = (x, y) => {
      const ok = [x, y].filter((n) => Number.isInteger(n) && n > 0);
      return ok.length ? Math.min(...ok) : null;
    };
    return {
      schemaVersion: 1,
      holes: Array.from({ length: COUNT }, (_, i) => pick(a?.holes?.[i], b?.holes?.[i])),
      round: pick(a?.round, b?.round),
    };
  }

  globalThis.GolfGame = { createGame, mergeBest };
})();
