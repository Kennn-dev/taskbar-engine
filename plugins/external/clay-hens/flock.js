// Đàn gà: tính tình, việc đang làm, và dáng từng khớp ở mỗi nhịp. Gốc toạ độ của gà là mặt đất dưới bụng.
(function () {
  "use strict";
  const { shade, COATS, ORANGE } = globalThis.HenClay;
  const TAU = Math.PI * 2;

  const WALK = 11; // u mỗi giây
  const RUN = 44;
  const STEP = 7.5; // quãng đường của một vòng hai bước
  const EDGE = 11;
  const LAY_AT = 2.8; // quả trứng ló ra ở giây này
  const HEAD = { x: 8, y: -21.3 };

  // Nâu siêng bới đất, trắng nhát hay ngó nghiêng, đen lười và hay ngủ gật.
  const NATURES = [
    { walk: 3, peck: 4, scratch: 4, look: 1, preen: 1, doze: 0.12, brave: 0.35 },
    { walk: 4, peck: 2, scratch: 1, look: 4, preen: 1.5, doze: 0.15, brave: 0 },
    { walk: 1.5, peck: 2, scratch: 1, look: 1, preen: 3, doze: 1.2, brave: 0.8 },
  ];
  const LENGTH = { peck: [1.6, 3.6], scratch: [2, 3.2], look: [1.6, 3.4], preen: [2, 3.4], doze: [7, 16], lay: [4.4, 4.4], cluck: [1.1, 1.1] };

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);

  function createFlock({ rnd }) {
    let width = 300;
    let left = 30; // gà không đi vào chỗ để giỏ
    let hens = [];
    let night = false;
    const waiting = []; // trứng chờ gà tới đẻ: { id, x }
    let crumbs = [];
    let laid = [];

    const span = () => [left + EDGE, Math.max(left + EDGE + 1, width - EDGE)];
    const within = (x) => clamp(x, ...span());

    function begin(h, act, extra) {
      const [a, b] = LENGTH[act] || [0, 0];
      Object.assign(h, { act, t: 0, dur: a + rnd() * (b - a), to: h.x, egg: null, fast: false }, extra);
    }

    function wander(h) {
      const [a, b] = span();
      let to = h.x;
      // Chọn chỗ còn trống, thử vài lần rồi thôi.
      for (let i = 0; i < 8; i++) {
        to = a + rnd() * (b - a);
        if (Math.abs(to - h.x) > 12 && hens.every((o) => o === h || Math.abs((o.act === "walk" ? o.to : o.x) - to) > 19)) break;
      }
      begin(h, "walk", { to });
    }

    function next(h) {
      const n = NATURES[h.coat];
      if (h.act === "walk" && rnd() < 0.75) return begin(h, rnd() < n.scratch / (n.scratch + n.peck) ? "scratch" : "peck");
      // Đứng sát con khác thì tản ra trước.
      if (hens.some((o) => o !== h && Math.abs(o.x - h.x) < 14)) return wander(h);
      const pool = ["walk", "peck", "scratch", "look", "preen", "doze"].map((k) => [k, n[k] * (night ? (k === "doze" ? 14 : 0.6) : 1)]);
      let at = rnd() * pool.reduce((s, [, w]) => s + w, 0);
      const [act] = pool.find(([, w]) => (at -= w) < 0) || pool[0];
      if (act === "walk") wander(h);
      else begin(h, act);
    }

    const busy = (h) => h.act === "lay" || !!h.egg;

    function assign() {
      while (waiting.length) {
        const free = hens.filter((h) => !busy(h));
        if (!free.length) return;
        const egg = waiting.shift();
        const h = free.reduce((a, b) => (Math.abs(b.x - egg.x) < Math.abs(a.x - egg.x) ? b : a));
        // Trứng rơi phía sau mông, nên gà đứng lệch lên trước một chút.
        const dir = egg.x + 7 > span()[1] ? -1 : egg.x - 7 < span()[0] ? 1 : h.x < egg.x ? 1 : -1;
        begin(h, "walk", { to: within(egg.x + dir * 6), egg: { ...egg, dir } });
      }
    }

    function advance(h, sec) {
      h.t += sec;
      if (h.act === "walk") {
        const speed = h.fast ? RUN : WALK;
        const d = h.to - h.x;
        if (Math.abs(d) > 0.4) h.dir = Math.sign(d);
        const go = Math.min(Math.abs(d), speed * sec);
        h.x += Math.sign(d) * go;
        h.gait += go / (h.fast ? STEP * 1.6 : STEP);
        if (Math.abs(h.to - h.x) > 0.05) return;
        if (h.egg) {
          h.dir = h.egg.dir;
          const { egg } = h;
          begin(h, "lay", { egg });
        } else if (h.fast) begin(h, "look");
        else next(h);
        return;
      }
      if (h.act === "lay" && h.egg && h.t >= LAY_AT) {
        laid.push(h.egg.id);
        h.egg = null;
      }
      if (h.act === "scratch" && Math.floor(h.t / 0.42) !== Math.floor((h.t - sec) / 0.42) && h.t < h.dur * 0.75) {
        for (let i = 0; i < 2; i++) crumbs.push({ x: h.x - h.dir * 3, y: -1, vx: -h.dir * (10 + rnd() * 14), vy: -16 - rnd() * 14, size: 0.6 + rnd() * 0.5 });
      }
      if (h.t >= h.dur) next(h);
    }

    return {
      configure(o) {
        width = o.width ?? width;
        left = o.left ?? left;
        night = o.night ?? night;
        const n = o.hens ?? hens.length;
        while (hens.length > n) {
          const gone = hens.pop();
          if (gone.egg) waiting.push(gone.egg);
        }
        while (hens.length < n) {
          const [a, b] = span();
          const i = hens.length;
          const h = { coat: i, x: a + ((i + 0.5) / 3) * (b - a), dir: i % 2 ? -1 : 1, gait: rnd(), blink: 0, boil: i };
          begin(h, "look");
          hens.push(h);
        }
        for (const h of hens) {
          h.x = within(h.x);
          h.to = within(h.to);
        }
      },
      /** Có quả trứng mới: một con gà sẽ tới đó đẻ. Trứng chưa hiện cho tới khi `step` báo. */
      lay(egg) {
        waiting.push(egg);
      },
      /** Bỏ mọi quả đang chờ đẻ (đã bị nhặt ở nơi khác, hay plugin vừa chạy lại). */
      forget(ids) {
        const gone = (e) => e && ids.includes(e.id);
        for (let i = waiting.length - 1; i >= 0; i--) if (gone(waiting[i])) waiting.splice(i, 1);
        for (const h of hens) if (gone(h.egg)) begin(h, "look");
      },
      poke(i) {
        const h = hens[i];
        if (h && !busy(h)) begin(h, "cluck");
      },
      /** Chuột vụt qua ở `x`: gà nhát bỏ chạy, gà lì thì mặc kệ. */
      startle(x) {
        for (const h of hens) {
          if (busy(h) || h.fast || Math.abs(h.x - x) > 24 || rnd() < NATURES[h.coat].brave) continue;
          const away = Math.sign(h.x - x) || h.dir;
          const to = within(h.x + away * (26 + rnd() * 22));
          // Bị dồn vào góc thì vụt qua phía bên kia.
          begin(h, "walk", { to: Math.abs(to - h.x) > 10 ? to : within(h.x - away * 46), fast: true });
        }
      },
      step(dt) {
        const sec = dt / 1000;
        laid = [];
        assign();
        for (const h of hens) {
          advance(h, sec);
          h.blink = h.blink > 0 ? h.blink - sec : rnd() < sec / 3.5 ? 0.16 : 0;
        }
        for (const c of crumbs) {
          c.x += c.vx * sec;
          c.y += c.vy * sec;
          c.vy += 90 * sec;
        }
        crumbs = crumbs.filter((c) => c.y < 1.5);
        return { hens: hens.map((h) => ({ x: h.x, dir: h.dir, coat: h.coat, act: h.act, pose: pose(h) })), crumbs, laid };
      },
    };
  }

  /** Dáng của gà quay phải: chỗ của đầu, thân, hai bàn chân, cánh, mỏ, mắt. */
  function pose(h) {
    const p = { y: 0, low: 0, tilt: 0, hx: HEAD.x, hy: HEAD.y, turn: 0, back: false, wing: 0, tail: 0, beak: 0, shut: h.blink > 0, feet: [[1.8, 0], [-1.6, 0]] };
    const t = h.t;
    const look = (x, y, turn = 0) => Object.assign(p, { hx: x, hy: y, turn });
    if (h.act === "walk") {
      p.feet = [0, 0.5].map((o) => {
        const c = (h.gait + o) % 1;
        const reach = h.fast ? 4.4 : 3.2;
        return c < 0.6 ? [mix(reach, -reach, c / 0.6), 0] : [mix(-reach, reach, (c - 0.6) / 0.4), -Math.sin(((c - 0.6) / 0.4) * Math.PI) * (h.fast ? 3.6 : 2.6)];
      });
      p.low = -Math.abs(Math.sin(h.gait * TAU)) * 0.7;
      if (h.fast) {
        look(10.5, -19.5, 0.1);
        p.tilt = 0.12;
        p.wing = 0.7 + Math.sin(t * 30) * 0.75;
        p.beak = 1;
      } else {
        // Đầu gà đứng yên trong lúc thân tiến lên, rồi vụt tới trước.
        const c = (h.gait * 2) % 1;
        p.hx += c < 0.7 ? mix(1.7, -1.7, c / 0.7) : mix(-1.7, 1.7, (c - 0.7) / 0.3);
        p.hy += Math.sin(c * Math.PI) * 0.4;
      }
    } else if (h.act === "peck") {
      const c = (t % 0.85) / 0.85;
      const down = c < 0.2 ? c / 0.2 : c < 0.62 ? 1 - 0.28 * Math.abs(Math.sin(((c - 0.2) / 0.42) * TAU)) : c < 0.8 ? 1 - (c - 0.62) / 0.18 : 0;
      p.tilt = 0.42 * ease(down);
      look(mix(HEAD.x, 12.2, down), mix(HEAD.y, -5, ease(down)), 0.85 * down);
      p.tail = 0.25 * down;
      // Ngẩng lên thì nhai.
      p.beak = down === 0 ? Math.abs(Math.sin(t * 26)) : 0.4 * (down > 0.9);
    } else if (h.act === "scratch") {
      if (t < h.dur * 0.75) {
        const c = (t % 0.84) / 0.84;
        const leg = c < 0.5 ? 0 : 1;
        const k = (c % 0.5) / 0.5;
        const kick = k < 0.35 ? [mix(0, 4.4, k / 0.35), -2.6 * Math.sin((k / 0.35) * 1.6)] : [mix(4.4, -5.4, clamp((k - 0.35) / 0.35)), k > 0.7 ? -1.6 * (1 - (k - 0.7) / 0.3) : 0];
        p.feet[leg] = kick;
        p.tilt = 0.16;
        p.low = Math.sin(c * TAU * 2) * 0.4;
        look(10.6, -15.5, 0.55);
        p.wing = 0.12;
      } else {
        look(11.5, -7.5, 1);
        p.tilt = 0.38;
        p.feet = [[3, 0], [-0.4, 0]];
      }
    } else if (h.act === "look") {
      // Gà đổi hướng nhìn từng nhịp giật, không lia từ từ.
      const [x, y, turn] = [[8, -21.6, -0.12], [9.4, -20.6, 0.3], [6.4, -21.8, -0.4], [8.6, -21.9, 0.12]][Math.floor(t / 0.55) % 4];
      look(x, y, turn);
    } else if (h.act === "preen") {
      const k = ease(clamp(t / 0.3)) * ease(clamp((h.dur - t) / 0.3));
      p.back = k > 0.5;
      look(mix(HEAD.x, -1.4 + Math.sin(t * 13) * 0.8, k), mix(HEAD.y, -18.6 + Math.sin(t * 13) * 0.7, k), 0.5 * k);
      p.wing = 0.45 * k;
      p.shut = k > 0.7;
    } else if (h.act === "doze") {
      const k = ease(clamp(t / 0.9)) * ease(clamp((h.dur - t) / 0.6));
      p.low = 5.4 * k + Math.sin(t * 1.9) * 0.25 * k;
      look(mix(HEAD.x, 6.6, k), mix(HEAD.y, -13.4, k) + Math.sin(t * 1.9) * 0.5 * k, 0.22 * k);
      p.shut = k > 0.6;
      p.sat = k > 0.8;
    } else if (h.act === "lay") {
      if (t < 2.7) {
        const k = ease(clamp(t / 0.6));
        const strain = clamp((t - 0.7) / 1.8);
        const shiver = strain * (Math.floor(t * 12) % 2 ? 0.45 : -0.45);
        p.low = 5 * k;
        p.shiver = shiver;
        p.tail = 0.5 * strain;
        look(mix(HEAD.x, 7, k) + shiver, mix(HEAD.y, -14.6 - strain * 2, k), -0.25 * strain);
        p.shut = strain > 0.1;
        p.beak = strain > 0.75 ? 0.9 : 0;
        p.wing = 0.25 * strain;
      } else {
        const k = ease(clamp((t - 2.7) / 0.35));
        p.low = mix(5, -0.6, k);
        p.tilt = -0.12 * k;
        p.wing = t < 3.9 ? 0.75 + Math.sin(t * 27) * 0.75 : 0.1;
        look(8, -21.8, -0.3 * k);
        p.beak = Math.abs(Math.sin(t * 9));
      }
    } else if (h.act === "cluck") {
      const air = clamp((t - 0.12) / 0.5);
      p.y = -Math.sin(air * Math.PI) * 3.2;
      p.low = t < 0.12 ? 1.6 : 0;
      p.wing = t < 0.75 ? 0.8 + Math.sin(t * 32) * 0.8 : 0;
      p.feet = air > 0 && air < 1 ? [[2.6, 0.6], [-2.4, 0.8]] : p.feet;
      p.beak = Math.abs(Math.sin(t * 12));
      look(8.4, -21, -0.15);
    }
    return p;
  }

  function leg(ctx, hip, foot, far) {
    const color = far ? shade(ORANGE, 0.72) : ORANGE;
    const [hx, hy] = hip;
    const [fx, fy] = foot;
    // Khớp gập về phía sau.
    const [kx, ky] = [(hx + fx) / 2 - 1.3, (hy + fy) / 2];
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(kx, ky);
      ctx.lineTo(fx, fy - 0.8);
      ctx.moveTo(fx - 1.5, fy - 0.5);
      ctx.lineTo(fx + 2.6, fy - 0.5);
    };
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    path();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = shade(ORANGE, 0.42);
    ctx.stroke();
    path();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  /** Vẽ một con gà. `v` là bản nặn đang dùng (đất rung nhẹ theo nhịp). */
  function paintHen(ctx, store, h, v) {
    const p = h.pose;
    const c = h.coat;
    const coat = COATS[c];
    ctx.save();
    ctx.translate(h.x, p.y);
    ctx.scale(h.dir, 1);
    const cy = -12 + p.low;
    const [sin, cos] = [Math.sin(p.tilt), Math.cos(p.tilt)];
    /** Điểm trên thân, xoay theo độ nghiêng quanh hông. */
    const at = (x, y) => [(p.shiver || 0) + x * cos - y * sin, cy + 3 + x * sin + y * cos];
    if (!p.sat) {
      leg(ctx, [-1.2, cy + 5], p.feet[1], true);
      leg(ctx, [1.4, cy + 5], p.feet[0], false);
    }
    const put = (name, x, y, turn) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      store.part(ctx, name, c, v);
      ctx.restore();
    };
    put("tail", ...at(-7, -5.6), p.tilt + p.tail);
    const [nx, ny] = at(5.2, -5.6);
    const neck = (w, color, dx = 0, dy = 0) => {
      ctx.beginPath();
      ctx.moveTo(nx + dx, ny + dy);
      ctx.quadraticCurveTo(p.back ? nx + 1 : nx + 2 + dx, (ny + p.hy) / 2 - (p.back ? 4 : 0) + dy, p.hx - 0.4 + dx, p.hy + 0.8 + dy);
      ctx.lineCap = "round";
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    neck(7.4, shade(coat.neck, 0.48));
    put("body", ...at(0, -3), p.tilt);
    neck(6.4, coat.neck);
    neck(1.7, "rgba(255, 255, 255, 0.28)", -1.4, -0.3);
    neck(1.8, "rgba(40, 15, 30, 0.08)", 1.9, 0.4);
    if (!p.back) put("wing", ...at(2.6, -5.2), p.tilt + p.wing);

    ctx.save();
    ctx.translate(p.hx, p.hy);
    if (p.back) ctx.scale(-1, 1);
    ctx.rotate(p.turn);
    const beak = (name, turn) => {
      ctx.save();
      ctx.translate(3, 0.5);
      ctx.rotate(turn);
      store.part(ctx, name, c, v);
      ctx.restore();
    };
    ctx.save();
    ctx.translate(2.4, 2.2);
    ctx.rotate(-p.turn);
    store.part(ctx, "wattle", c, v);
    ctx.restore();
    beak("beakLow", 0.55 * p.beak);
    beak("beakTop", -0.3 * p.beak);
    store.part(ctx, "head", c, v);
    if (p.shut) {
      ctx.beginPath();
      ctx.arc(1.3, -0.6, 1.15, 0.2, Math.PI - 0.2);
      ctx.lineCap = "round";
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = c === 2 ? "#12151c" : "#3a2018";
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(1.3, -0.6, 1.5, 0, TAU);
      ctx.fillStyle = "#fffaf0";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(1.6, -0.5, 1, 0, TAU);
      ctx.fillStyle = "#1d1820";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(1.3, -0.95, 0.35, 0, TAU);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }
    ctx.restore();
    if (p.back) put("wing", ...at(2.6, -5.2), p.tilt + p.wing);
    ctx.restore();
  }

  globalThis.HenFlock = { createFlock, paintHen, pose };
})();
