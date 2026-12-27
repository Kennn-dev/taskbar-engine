// Các bộ phận của cỗ máy. Mỗi bộ phận nhận một viên bi ở mép trái, tự diễn phần cơ học của nó
// và đẩy một viên bi ra mép phải. Vì mép nào cũng như nhau nên xếp theo thứ tự nào cũng chạy.
(function () {
  "use strict";
  const P = globalThis.ChainPhysics;
  const { G, R, RAIL, BALL_Y, ball, fly, roll, push, bounce, track, ride, smooth, clamp, ease, mix } = P;

  /** Bi đã xong việc rơi khuất sau bệ máy. */
  function sink(b, dt) {
    if (!b || !b.on) return;
    b.vy = (b.vy || 0) + G * dt;
    b.y += b.vy * dt;
    if (b.y > 40) b.on = false;
  }

  /** Bi mới thả từ trên xuống, nảy rồi nằm yên ở `y`. */
  const fresh = (x, y = BALL_Y) => Object.assign(ball(x, -5), { seat: y });
  function settle(b, dt) {
    if (b.seat === undefined) return;
    fly(b, dt);
    if (b.y < b.seat) return;
    b.y = b.seat;
    b.vy = b.vy > 25 ? -b.vy * 0.35 : 0;
    if (b.vy === 0) delete b.seat;
  }

  // ---- Đầu máy: cần gạt và máng bi --------------------------------------------------

  const CHUTE = track(smooth([[24, 6.4], [28.5, 8], [32, 15], [37, 22.6], [44, BALL_Y], [52, BALL_Y]]));

  function start(env) {
    const p = { type: "start", w: 52, lever: 0, spin: 0, balls: [seat()], pulled: 0 };
    let going = false;
    function seat() {
      return Object.assign(ball(CHUTE.points[0][0], CHUTE.points[0][1]), { s: 0, v: 0 });
    }
    p.pull = () => {
      if (p.pulled) return;
      p.pulled = 1e-6;
      env.puff(9, 5, 3);
    };
    p.step = (dt) => {
      const b = p.balls[0];
      if (p.pulled) {
        p.pulled += dt;
        // Cần gạt xuống nhanh, tới cữ thì dội nhẹ.
        const t = p.pulled;
        p.lever = t < 0.16 ? ease(t / 0.16) : 1 - 0.12 * Math.exp(-(t - 0.16) * 9) * Math.sin((t - 0.16) * 34);
        if (t > 0.18 && !going) {
          going = true;
          b.v = 14;
          env.clank(24, 9);
        }
      }
      if (going && b.on) {
        ride(b, CHUTE, dt);
        if (b.s >= CHUTE.length) {
          b.on = false;
          env.out(b.v, b.rot);
        }
      } else if (b.seat !== undefined) settle(b, dt);
    };
    p.enter = () => {};
    p.rewind = (t) => {
      p.lever = 1 - ease(t);
      if (t > 0.5 && going) {
        going = false;
        p.balls[0] = Object.assign(fresh(CHUTE.points[0][0], CHUTE.points[0][1]), { s: 0, v: 0 });
      }
      if (t >= 1) p.pulled = 0;
    };
    return p;
  }

  // ---- Domino to dần ------------------------------------------------------------------

  const TILES = [
    [20, 9], [26.5, 11], [34, 13], [42.5, 15.2], [52, 17.6], [63, 20.4],
  ].map(([x, h]) => ({ x, h, t: 2.4 }));
  const TILE_BALL = 72.5;

  function domino(env) {
    const p = { type: "domino", w: 96, tiles: TILES.map(() => ({ a: 0, w: 0 })), balls: [null, ball(TILE_BALL)] };
    let from = null;
    p.enter = (v, rot) => (p.balls[0] = Object.assign(ball(0, BALL_Y, v), { rot }));
    p.step = (dt) => {
      const [b, o] = p.balls;
      const T = p.tiles;
      if (b && b.on) {
        roll(b, dt);
        const face = TILES[0].x - TILES[0].t;
        if (!b.hit && b.x + R >= face) {
          // Bi đập vào quân đầu, gần gốc nên phải đủ mạnh mới lật được.
          T[0].w = Math.max(2.6, (b.vx * 1.3) / TILES[0].h);
          b.hit = true;
          b.vx *= -0.12;
          env.clank(face, RAIL - 5);
        }
        if (b.hit) b.vx *= Math.exp(-4 * dt);
      }
      if (from) return;
      for (let i = 0; i < T.length; i++) {
        const d = T[i];
        const D = TILES[i];
        if (d.a === 0 && d.w === 0) continue;
        // Chưa qua điểm cân bằng thì trọng lực kéo về, qua rồi thì kéo đổ.
        const tip = Math.atan(D.t / D.h);
        d.w += ((1.5 * G) / D.h) * Math.sin(d.a - tip * 0.5) * dt;
        d.a += d.w * dt;
        if (d.a < 0) d.a = d.w = 0;
        if (d.a > 1.5) {
          d.a = 1.5;
          d.w = 0;
        }
        const n = T[i + 1];
        if (!n) continue;
        const N = TILES[i + 1];
        // Góc trên của quân này so với mặt trái của quân kế.
        const cx = D.x + D.h * Math.sin(d.a) - N.x;
        const cy = -D.h * Math.cos(d.a);
        const nx = Math.cos(n.a);
        const ny = Math.sin(n.a);
        const along = cx * ny - cy * nx;
        const deep = cx * nx + cy * ny + N.t;
        if (deep <= 0 || along < 0.5 || along > N.h) continue;
        const arm = D.h * Math.cos(d.a - n.a);
        const vrel = d.w * arm - n.w * along;
        if (vrel > 0) {
          const mi = (D.h * D.h * D.h) / 3;
          const mn = (N.h * N.h * N.h) / 3;
          const j = (1.15 * vrel) / ((arm * arm) / mi + (along * along) / mn);
          d.w -= (j * arm) / mi;
          n.w += (j * along) / mn;
          if (!n.hit) {
            n.hit = true;
            env.clank(N.x - N.t, RAIL - along, 0.6);
          }
        }
        d.a -= (deep / Math.max(4, arm)) * 0.5;
        n.a += (deep / Math.max(4, along)) * 0.5;
      }
      if (!o.on) return;
      settle(o, dt);
      if (!o.hit) {
        const last = T[T.length - 1];
        const D = TILES[TILES.length - 1];
        // Khoảng cách từ tâm bi tới mặt phải quân cuối.
        const far = (o.x - D.x) * Math.cos(last.a) + (o.y - RAIL) * Math.sin(last.a);
        if (last.a > 0.2 && far <= R) {
          o.hit = true;
          const speed = last.w * Math.hypot(o.x - D.x, o.y - RAIL);
          o.vx = clamp((speed * 1.5) / Math.max(0.5, Math.cos(last.a)), 48, 95);
          last.w *= 0.5;
          env.clank(o.x - R, o.y);
        }
      } else {
        roll(o, dt);
        if (o.x >= p.w) {
          o.on = false;
          env.out(o.vx, o.rot);
        }
      }
    };
    p.sweep = (dt) => sink(p.balls[0], dt);
    p.rewind = (t) => {
      from ??= p.tiles.map((d) => d.a);
      p.raising = t < 1;
      // Dựng lại từ quân cuối về quân đầu.
      p.tiles.forEach((d, i) => {
        d.a = from[i] * (1 - ease(t * 2 - ((p.tiles.length - 1 - i) / p.tiles.length) * 0.9));
        d.w = 0;
        d.hit = false;
      });
      if (t > 0.6 && !p.balls[1].on) p.balls[1] = fresh(TILE_BALL);
      if (t >= 1) from = null;
    };
    return p;
  }

  // ---- Máy ném đá -----------------------------------------------------------------------

  const SLING = { x: 42, y: 18, long: 13, short: 6.2, rest: 0.72, stop: -1.12, mass: 7.6 };
  const TRIP = { x: 17, y: 11, len: 13.5 };
  const CATCH = [[73, 15.5, 80, 18.5], [80, 18.5, 88, 23], [88, 23, 97, 26.4], [97, 26.4, 116, RAIL]];

  function sling(env) {
    const p = { type: "sling", w: 116, arm: SLING.rest, trip: 0, balls: [null, ball(0)], hoop: 0 };
    let w = 0;
    let tw = 0;
    let freed = false;
    let thrown = false;
    let loose = false; // bi mới đang rơi xuống muỗng
    const spoon = () => ({ x: SLING.x - SLING.long * Math.cos(p.arm), y: SLING.y + SLING.long * Math.sin(p.arm) - 1 });
    const hold = () => Object.assign(p.balls[1], spoon());
    hold();
    p.enter = (v, rot) => (p.balls[0] = Object.assign(ball(0, BALL_Y, v), { rot }));
    p.step = (dt) => {
      const [b, o] = p.balls;
      if (b && b.on) {
        roll(b, dt);
        if (!b.hit && b.x + R >= TRIP.x) {
          b.hit = true;
          tw = clamp(b.vx / 8, 5, 10);
          b.vx *= -0.1;
          env.clank(TRIP.x, 22);
        }
        if (b.hit) b.vx *= Math.exp(-4 * dt);
      }
      // Lẫy gạt: con lắc có lò xo kéo về.
      tw += (-70 * p.trip - 3 * tw) * dt;
      p.trip = clamp(p.trip + tw * dt, -0.3, 0.9);
      if (p.trip > 0.35) freed = true;
      p.hoop *= Math.exp(-3 * dt);

      if (freed && !thrown) {
        const { long, short, mass } = SLING;
        w -= ((G * (mass * short - long) * Math.cos(p.arm)) / (mass * short * short + long * long)) * dt;
        p.arm += w * dt;
        hold();
        if (p.arm <= SLING.stop) {
          thrown = true;
          const v = -w * long;
          o.vx = v * Math.sin(-p.arm);
          o.vy = -v * Math.cos(p.arm);
          w *= -0.18;
          env.clank(SLING.x, SLING.y);
          env.puff(SLING.x + 6, 25, 2);
        }
      } else if (thrown) {
        // Tay đòn dội vào cữ vài nhịp rồi đứng.
        w -= (40 * (p.arm - SLING.stop) + 5 * w) * dt * 6;
        p.arm += w * dt;
      }
      if (!o.on) return;
      if (loose) {
        settle(o, dt);
        loose = o.seat !== undefined;
      } else if (thrown) {
        fly(o, dt);
        if (!o.ring && o.x > 62) {
          o.ring = true;
          if (Math.abs(o.y - 7) < 7) p.hoop = 1;
        }
        for (const s of CATCH) if (bounce(o, s, 0.3, 0.02) > 30) env.clank(o.x, o.y + R, 0.7);
        if (bounce(o, [0, RAIL, 73, RAIL], 0.35) > 30) env.clank(o.x, RAIL, 0.7);
        if (o.x >= p.w) {
          o.on = false;
          env.out(clamp(o.vx, 45, 120), o.rot);
        }
      }
    };
    p.nudge = () => {
      if (thrown) p.balls[1].vx = 60;
      else freed = true;
    };
    p.sweep = (dt) => sink(p.balls[0], dt);
    p.rewind = (t) => {
      if (thrown) p.arm = mix(SLING.stop, SLING.rest, ease(t * 1.5));
      w = 0;
      if (t > 0.66 && thrown) {
        thrown = freed = false;
        p.arm = SLING.rest;
        const at = spoon();
        p.balls[1] = fresh(at.x, at.y);
        loose = true;
      }
    };
    return p;
  }

  // ---- Vòng nhào lộn bằng hơi nước ---------------------------------------------------------

  const LOOP = { x: 62, r: 10.2, shift: 4.6, breech: 27 };
  const LOOP_TRACK = (() => {
    const pts = [[LOOP.breech, BALL_Y], [LOOP.x - LOOP.shift / 2, BALL_Y]];
    for (let i = 1; i <= 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      pts.push([LOOP.x - LOOP.shift / 2 + (i / 60) * LOOP.shift + LOOP.r * Math.sin(a), BALL_Y - LOOP.r + LOOP.r * Math.cos(a)]);
    }
    pts.push([106, BALL_Y]);
    return track(pts);
  })();

  function loop(env) {
    const p = { type: "loop", w: 106, gauge: 0.08, piston: 0, balls: [null] };
    let wait = 0; // đang nén hơi
    let shot = 0;
    let duds = 0;
    p.enter = (v, rot) => (p.balls[0] = Object.assign(ball(0, BALL_Y, Math.min(v, 80)), { rot, s: 0, v: 0 }));
    p.step = (dt) => {
      const b = p.balls[0];
      shot = Math.max(0, shot - dt);
      p.piston = shot > 0.4 ? 1 : ease(shot / 0.4);
      if (!wait) p.gauge += (0.08 - p.gauge) * Math.min(1, dt * 5);
      if (!b || !b.on) return;
      if (wait) {
        wait += dt;
        p.gauge = clamp(0.08 + wait * 0.95 + Math.sin(wait * 60) * 0.015, 0, 0.98);
        b.x = LOOP.breech - Math.min(1, wait * 2) * 0.6;
        if (wait > 0.95) {
          wait = 0;
          shot = 0.5;
          // Thỉnh thoảng hơi yếu: bi leo nửa vòng rồi tụt xuống, máy nén lại lần nữa.
          const weak = duds === 0 && env.rnd() < 0.16;
          duds += weak ? 1 : 0;
          b.s = 0;
          b.v = weak ? 60 : mix(136, 156, env.rnd());
          b.riding = true;
          env.puff(LOOP.breech - 3, 22, weak ? 3 : 9, 40);
          env.clank(LOOP.breech, BALL_Y);
        }
      } else if (b.riding) {
        ride(b, LOOP_TRACK, dt);
        if (b.s <= 0 && b.v < 0) {
          b.riding = false;
          b.x = LOOP.breech;
          b.y = BALL_Y;
          wait = 1e-6;
        }
        if (b.s >= LOOP_TRACK.length) {
          b.on = false;
          env.out(b.v, b.rot);
        }
      } else {
        roll(b, dt);
        if (b.x >= LOOP.breech) {
          b.x = LOOP.breech;
          wait = 1e-6;
          env.clank(LOOP.breech, BALL_Y, 0.6);
        }
      }
    };
    p.rewind = () => (duds = 0);
    return p;
  }

  // ---- Trục vít và chùm chốt ----------------------------------------------------------------

  const SCREW = { x1: 25, y1: BALL_Y, x2: 68, y2: 7.5, pitch: 7.4 };
  const PEGS = [[78, 9.5], [87, 8.5], [96, 10], [82.5, 16], [92, 16], [101, 17.2]].map(([x, y]) => ({ x, y }));
  const SLOPE = [[71, 11.5, 71, 21], [71, 21, 104, 26.2], [104, 26.2, 122, RAIL], [108, 2, 108, 14], [70, 0, 108, 0]];

  function screw(env) {
    const p = { type: "screw", w: 122, turn: 0, pedal: 0, glow: PEGS.map(() => 0), balls: [null] };
    let speed = 0; // vòng/giây của trục vít
    let drive = 0; // còn chạy bao lâu
    let next = 0;
    const len = Math.hypot(SCREW.x2 - SCREW.x1, SCREW.y2 - SCREW.y1);
    p.enter = (v, rot) => (p.balls[0] = Object.assign(ball(0, BALL_Y, Math.min(v, 90)), { rot }));
    p.step = (dt) => {
      const b = p.balls[0];
      drive = Math.max(0, drive - dt);
      speed += ((drive > 0 ? 3.6 : 0) - speed) * Math.min(1, dt * (drive > 0 ? 3.5 : 1.6));
      if (speed < 0.01 && drive === 0) speed = 0;
      p.turn += speed * dt;
      if (speed > 1 && p.turn > next) {
        next = p.turn + 1.3;
        env.puff(5, 3, 1);
      }
      p.pedal = Math.max(0, p.pedal - dt * 3);
      for (let i = 0; i < PEGS.length; i++) p.glow[i] = Math.max(0, p.glow[i] - dt * 2.2);
      if (!b || !b.on) return;
      if (b.fall) {
        fly(b, dt);
        // Cửa lá một chiều ở miệng ống: qua rồi thì không văng ngược ra được.
        if (b.x > 73.8) b.inside = true;
        if (b.inside && bounce(b, [71, 0, 71, 21], 0.5) > 12) b.vx += 8;
        for (let i = 0; i < PEGS.length; i++) {
          if (push(b, PEGS[i].x, PEGS[i].y, 1.1, 0.62, 0.02) > 12) {
            p.glow[i] = 1;
            b.vx += (env.rnd() - 0.4) * 9; // không bao giờ đứng cân trên đầu chốt
          }
        }
        for (const s of SLOPE) if (bounce(b, s, 0.3, 0.01) > 40) env.clank(b.x, b.y + R, 0.5);
        if (b.x >= p.w) {
          b.on = false;
          env.out(clamp(b.vx, 45, 110), b.rot);
        }
      } else if (b.lift !== undefined) {
        // Mỗi vòng quay đẩy bi lên đúng một bước ren.
        b.lift += speed * SCREW.pitch * dt;
        const f = Math.min(1, b.lift / len);
        b.x = mix(SCREW.x1, SCREW.x2, f);
        b.y = mix(SCREW.y1, SCREW.y2, f);
        b.rot += speed * dt * 4;
        if (f >= 1) {
          b.fall = true;
          b.vx = 24 + env.rnd() * 22;
          b.vy = -18;
        }
      } else {
        roll(b, dt);
        if (!b.hit && b.x > 11) {
          b.hit = true;
          p.pedal = 1;
          drive = 3.4;
          env.puff(5, 3, 4);
          env.clank(12, RAIL, 0.6);
        }
        if (b.x >= SCREW.x1) b.lift = 0;
      }
    };
    p.nudge = () => {
      const b = p.balls[0];
      if (b.fall) b.vx = 60;
      else drive = 3;
    };
    p.rewind = () => {};
    return p;
  }

  // ---- Con lắc Newton ------------------------------------------------------------------------

  const CRADLE = { x: 33, y: 2.6, r: 3, gap: 6.06, n: 5 };
  CRADLE.len = RAIL - CRADLE.r - 0.2 - CRADLE.y;
  const CRADLE_BALL = CRADLE.x + CRADLE.gap * (CRADLE.n - 1) + CRADLE.r + R + 5;

  function cradle(env) {
    const p = { type: "cradle", w: 92, bobs: Array.from({ length: CRADLE.n }, () => ({ a: 0, w: 0 })), balls: [null, ball(CRADLE_BALL)] };
    let idle = true;
    const L = CRADLE.len;
    p.enter = (v, rot) => (p.balls[0] = Object.assign(ball(0, BALL_Y, clamp(v, 50, 84)), { rot }));
    p.step = (dt) => {
      const [b, o] = p.balls;
      if (b && b.on) {
        if (b.hit) sink(b, dt);
        else {
          roll(b, dt);
          if (b.x + R >= CRADLE.x - CRADLE.r) {
            b.hit = true;
            p.bobs[0].w = (b.vx * 0.97) / L;
            idle = false;
            env.clank(CRADLE.x - CRADLE.r, BALL_Y);
          }
        }
      }
      settle(o, dt);
      if (!idle) {
        let energy = 0;
        for (const q of p.bobs) {
          q.w -= ((G / L) * Math.sin(q.a) + 0.22 * q.w) * dt;
          q.a += q.w * dt;
          energy += q.w * q.w * L * L + G * L * q.a * q.a;
        }
        const x = (i) => i * CRADLE.gap + L * Math.sin(p.bobs[i].a);
        // Bi bằng nhau va đàn hồi thì đổi vận tốc cho nhau; quét hai chiều để cú va truyền hết hàng.
        for (let pass = 0; pass < 2; pass++) {
          for (let n = 0; n < CRADLE.n - 1; n++) {
            const i = pass ? CRADLE.n - 2 - n : n;
            const a = p.bobs[i];
            const c = p.bobs[i + 1];
            const over = 2 * CRADLE.r - (x(i + 1) - x(i));
            if (over <= 0) continue;
            if (a.w > c.w) {
              const mean = (a.w + c.w) / 2;
              const d = ((a.w - c.w) / 2) * 0.985;
              if (d * L > 22 && (i === 0 || i === CRADLE.n - 2)) env.clank(CRADLE.x + x(i) + CRADLE.r, BALL_Y, 0.5);
              a.w = mean - d;
              c.w = mean + d;
            }
            a.a -= over / 2 / L;
            c.a += over / 2 / L;
          }
        }
        const last = p.bobs[CRADLE.n - 1];
        if (o.on && !o.hit && o.seat === undefined && last.w > 0 && CRADLE.x + x(CRADLE.n - 1) + CRADLE.r >= o.x - R) {
          // Bi trên ray nhẹ bằng nửa quả lắc: nó văng đi, quả lắc còn dư đà để gõ tiếp.
          const v = last.w * L * Math.cos(last.a);
          o.hit = true;
          o.vx = clamp(v * 1.33, 48, 110);
          last.w *= 0.42;
          env.clank(o.x - R, BALL_Y);
        }
        if (energy < 2) {
          idle = true;
          for (const q of p.bobs) q.a = q.w = 0;
        }
      }
      if (o.on && o.hit) {
        roll(o, dt);
        if (o.x >= p.w) {
          o.on = false;
          env.out(o.vx, o.rot);
        }
      }
    };
    p.sweep = () => {};
    p.rewind = (t) => {
      for (const q of p.bobs) {
        q.w *= 0.98;
        q.a *= 0.995;
      }
      if (t > 0.7 && !p.balls[1].on) p.balls[1] = fresh(CRADLE_BALL);
    };
    return p;
  }

  // ---- Thang máy đối trọng và đường trượt ---------------------------------------------------------

  const LIFT = { x: 31, weightX: 15, top: 9.2, travel: BALL_Y - 9.2 };
  const SLIDE = track(smooth([[LIFT.x + 1, LIFT.top], [41, 10.6], [50, 19.5], [57, 21.5], [65, 14.6], [71, 12.2], [77, 13.4], [88, 22.4], [97, BALL_Y], [110, BALL_Y]]));

  function lift(env) {
    const p = { type: "lift", w: 110, up: 0, wheel: 0, latch: 0, balls: [null] };
    let v = 0;
    let freed = false;
    let from = null;
    p.enter = (vx, rot) => (p.balls[0] = Object.assign(ball(0, BALL_Y, Math.min(vx, 85)), { rot }));
    p.step = (dt) => {
      const b = p.balls[0];
      if (freed && from === null) {
        // Máy Atwood: đối trọng nặng hơn buồng thang cộng bi, ròng rọc cản bớt.
        v += (0.3 * G - 2.4 * v) * dt;
        p.up += (v * dt) / LIFT.travel;
        if (p.up >= 1) {
          p.up = 1;
          if (v > 20) {
            env.clank(LIFT.weightX, 25);
            env.puff(LIFT.weightX, 27, 3);
          }
          v = 0;
        }
      }
      p.wheel = (p.up * LIFT.travel) / 3.6;
      p.latch += ((freed ? 1 : 0) - p.latch) * Math.min(1, dt * 14);
      if (!b || !b.on) return;
      if (b.riding) {
        ride(b, SLIDE, dt);
        if (b.s >= SLIDE.length) {
          b.on = false;
          env.out(clamp(b.v, 45, 120), b.rot);
        }
      } else if (b.x >= LIFT.x) {
        b.x = LIFT.x;
        b.y = BALL_Y - p.up * LIFT.travel;
        if (!freed) {
          freed = true;
          env.clank(LIFT.x + R, BALL_Y);
        }
        if (p.up >= 1) Object.assign(b, { riding: true, s: 0, v: 16 });
      } else roll(b, dt);
    };
    p.rewind = (t) => {
      from ??= p.up;
      p.up = from * (1 - ease(t * 1.3));
      if (t >= 1) {
        freed = false;
        from = null;
      }
    };
    return p;
  }

  // ---- Ống hơi: đoạn nối dài chừa chỗ cho icon -------------------------------------------------------

  function tube(env, w) {
    const p = { type: "tube", w, balls: [null] };
    let puffed = 0;
    p.enter = (v, rot) => {
      p.balls[0] = Object.assign(ball(0, BALL_Y, v), { rot });
      puffed = 0;
      env.puff(3, 20, 4);
    };
    p.step = (dt) => {
      const b = p.balls[0];
      if (!b || !b.on) return;
      // Hơi nén đẩy bi nhanh dần rồi hãm lại trước cửa ra.
      const want = w - b.x < 70 ? 95 : 430;
      b.vx += (want - b.vx) * Math.min(1, dt * (want > b.vx ? 2.2 : 9));
      roll(b, dt);
      const joint = Math.floor(b.x / 90);
      if (joint > puffed) {
        puffed = joint;
        if (w - joint * 90 > 20) env.puff(joint * 90, 21, 2, 12);
      }
      if (b.x >= w) {
        b.on = false;
        env.out(b.vx, b.rot);
      }
    };
    p.rewind = () => {};
    return p;
  }

  // ---- Cuối máy: chuông, còi và bộ đếm ------------------------------------------------------------------

  const BELL = { x: 26, y: 5, len: 9 };

  function finish(env) {
    const p = { type: "finish", w: 68, bell: 0, clapper: 0, count: env.count, wheel: env.count, balls: [null], ring: 0 };
    let w = 0;
    let toot = 0;
    p.enter = (v, rot) => (p.balls[0] = Object.assign(ball(0, BALL_Y, clamp(v, 45, 110)), { rot }));
    p.step = (dt) => {
      const b = p.balls[0];
      if (b && b.on) {
        if (b.hit) {
          b.vx *= Math.exp(-3 * dt);
          b.x += b.vx * dt;
          sink(b, dt);
        } else {
          roll(b, dt);
          if (b.x + R >= BELL.x - 6.5) {
            b.hit = true;
            b.vx *= -0.2;
            b.vy = -50;
            w = 9;
            p.ring = 1;
            toot = 1.1;
            p.count++;
            env.clank(BELL.x - 6, 22, 1.4);
            env.done();
          }
        }
      }
      // Chuông lắc như con lắc, quả lắc bên trong chậm hơn một nhịp.
      w -= (90 * p.bell + 1.5 * w) * dt;
      p.bell += w * dt;
      p.clapper += (-p.bell * 1.5 - p.clapper) * Math.min(1, dt * 9);
      p.ring = Math.max(0, p.ring - dt * 0.5);
      p.wheel += (p.count - p.wheel) * Math.min(1, dt * 5);
      if (p.count - p.wheel < 0.003) p.wheel = p.count;
      if (toot > 0) {
        if (Math.floor(toot * 12) !== Math.floor((toot - dt) * 12)) env.puff(59, 6, 2, 26);
        toot -= dt;
      }
    };
    p.rewind = () => {};
    return p;
  }

  const KINDS = { domino, loop, cradle, sling, screw, lift };

  globalThis.ChainParts = {
    KINDS,
    KIND_LIST: Object.keys(KINDS),
    make: (type, env, w) => ({ start, finish, tube, ...KINDS })[type](env, w),
    CHUTE, TILES, SLING, TRIP, CATCH, LOOP, LOOP_TRACK, SCREW, PEGS, SLOPE, CRADLE, LIFT, SLIDE, BELL,
  };
})();
