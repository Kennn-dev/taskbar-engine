// Người chơi golf nhìn từ trên xuống: mũ, vai, hai tay, hai chân và cây gậy cử động riêng.
// Bước tới cạnh bóng, xoay theo hướng ngắm, vung gậy, ăn mừng hay ôm đầu.
(function () {
  "use strict";

  const SIZE = 1.3; // phóng cả người
  const REACH = 7.4 * SIZE; // đứng cách bóng chừng này
  const PACE = 95; // đơn vị mỗi giây; chỗ xa thì chạy nhanh hơn
  const TAU = Math.PI * 2;
  const MOODS = { cheer: 2.4, groan: 1.3, practice: 1.5, look: 2.2, stretch: 1.8 };

  const turn = (from, to) => ((((to - from) % TAU) + TAU * 1.5) % TAU) - Math.PI;
  const ease = (from, to, dt, rate) => from + (to - from) * (1 - Math.exp(-dt * rate));

  function createGolfer(random = Math.random) {
    const g = {
      x: -10, y: 16, face: 0, walk: 0, speed: 0,
      swing: 0, // góc gậy: dương là kéo ra sau, âm là đà theo bóng
      mood: null, moodAt: 0,
    };
    let goal = { x: -10, y: 16, face: 0 };
    let pulled = 0;
    let hitting = 0; // giây kể từ lúc thả tay, 0 là không đánh
    let top = 0;
    let struck = false;
    let bored = 4;

    return {
      ...{ REACH },
      get pose() { return g; },
      /** Đang bận: cần vẽ dày khung hình. */
      get busy() { return hitting > 0 || pulled > 0 || !!g.mood || g.speed > 1 || Math.abs(g.swing) > 0.02; },
      get there() { return Math.hypot(goal.x - g.x, goal.y - g.y) < 1.5; },
      /** Đứng cạnh bóng để đánh theo hướng `angle`; chọn bên rộng hơn. */
      address(ball, angle, snap) {
        const [nx, ny] = [-Math.sin(angle), Math.cos(angle)];
        const room = (k) => -Math.abs(ball.y + ny * k * REACH - 16) + (goal.side === k ? 3 : 0);
        const side = room(1) >= room(-1) ? 1 : -1;
        goal = { x: ball.x + nx * side * REACH, y: ball.y + ny * side * REACH, face: Math.atan2(-ny * side, -nx * side), side };
        g.back = [-Math.cos(angle), -Math.sin(angle)];
        if (snap) Object.assign(g, { x: goal.x, y: goal.y, face: goal.face, speed: 0 });
      },
      /** Tránh sang một bên cho khỏi che lỗ. */
      waitAt(x, y, lookAt) {
        goal = { x, y, face: Math.atan2(lookAt[1] - y, lookAt[0] - x) };
      },
      pull(power) {
        pulled = power;
        if (power > 0) g.mood = null;
      },
      release() {
        top = Math.max(0.35, g.swing);
        pulled = 0;
        hitting = 0.0001;
        struck = false;
      },
      feel(mood) {
        g.mood = mood;
        g.moodAt = 0;
      },
      /** Trả về `true` đúng lúc mặt gậy chạm bóng. */
      step(dt) {
        let hit = false;
        const dx = goal.x - g.x;
        const dy = goal.y - g.y;
        const d = Math.hypot(dx, dy);
        const move = Math.min(d, Math.max(PACE, d * 2.6) * dt);
        g.speed = d > 0.3 ? PACE : 0;
        if (d > 0.01) {
          g.x += (dx / d) * move;
          g.y += (dy / d) * move;
        }
        g.walk = d > 0.3 ? g.walk + dt * 15 : 0;
        const face = d > 3 ? Math.atan2(dy, dx) : goal.face;
        g.face += turn(g.face, face) * (1 - Math.exp(-dt * 16));

        if (hitting > 0) {
          hitting += dt;
          // Xuống gậy nhanh, đà theo rồi thu gậy về.
          if (hitting < 0.1) g.swing = top * Math.cos((hitting / 0.1) * (Math.PI / 2));
          else {
            if (!struck) hit = struck = true;
            const k = (hitting - 0.1) / 0.16;
            g.swing = k < 1 ? -top * 1.05 * Math.sin((k * Math.PI) / 2) : ease(g.swing, 0, dt, 5);
            if (hitting > 0.9) hitting = g.swing = 0;
          }
        } else if (g.mood === "practice") g.swing = Math.sin((g.moodAt / MOODS.practice) * TAU) * 0.8;
        else g.swing = ease(g.swing, pulled * 1.9, dt, 18);

        if (g.mood) {
          g.moodAt += dt;
          if (g.moodAt > MOODS[g.mood]) g.mood = null;
        } else if (!pulled && !hitting && d < 0.3 && (bored -= dt) < 0) {
          bored = 5 + random() * 9;
          this.feel(["practice", "look", "stretch"][Math.floor(random() * 3)]);
        }
        return hit;
      },
    };
  }

  /** Vẽ người ở toạ độ đơn vị bản vẽ. `ink` là nét, `paper` là nền, `accent` là màu mũ. */
  function drawGolfer(ctx, g, { ink, paper, accent }) {
    const m = g.moodAt;
    const cheer = g.mood === "cheer";
    const groan = g.mood === "groan";
    const looking = g.mood === "look" ? Math.sin((m / MOODS.look) * TAU) * 0.9 : groan ? Math.sin(m * 16) * 0.35 : 0;
    const hop = cheer ? Math.abs(Math.sin(m * 7)) * (1 - m / MOODS.cheer) : 0;
    const face = g.face + (cheer ? Math.sin(m * 3.5) * 0.7 : 0);
    const f = [Math.cos(face), Math.sin(face)];
    const r = [-f[1], f[0]];
    // Điểm cách tâm `a` theo hướng nhìn và `b` sang phải.
    const at = (a, b) => [g.x + f[0] * a + r[0] * b, g.y + f[1] * a + r[1] * b];
    const size = 1 + hop * 0.22;
    const line = (pts, w, color) => {
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    const oval = (p, a, b, angle, fill, w = 0.8) => {
      ctx.beginPath();
      ctx.ellipse(p[0], p[1], a, b, angle, 0, TAU);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = w;
      ctx.strokeStyle = ink;
      ctx.stroke();
    };
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.scale(SIZE, SIZE);
    ctx.translate(-g.x, -g.y);
    ctx.lineCap = ctx.lineJoin = "round";

    const stride = g.speed > 1 ? Math.sin(g.walk) * 2.3 : 0;
    const tap = g.mood === "look" ? Math.max(0, Math.sin(m * 14)) * 0.8 : 0;
    oval(at(0.4 + stride, 1.6), 1.7, 0.9, face, paper);
    oval(at(0.4 - stride + tap, -1.6), 1.7, 0.9, face, paper);

    // Hướng gậy: chỉ vào bóng, ngả về phía sau cú đánh khi kéo.
    const back = g.back ?? [-r[0], -r[1]];
    const club = [f[0] * Math.cos(g.swing) + back[0] * Math.sin(g.swing), f[1] * Math.cos(g.swing) + back[1] * Math.sin(g.swing)];
    const lean = g.swing * 0.45 * Math.sign(back[0] * r[0] + back[1] * r[1] || 1);
    const s = [Math.cos(face + lean), Math.sin(face + lean)];
    const sr = [-s[1], s[0]];
    const shoulder = (k) => [g.x + sr[0] * k, g.y + sr[1] * k];

    let hands;
    if (cheer) {
      const up = 3.4 + Math.sin(m * 14) * 1.2;
      hands = [at(up, 4.6), at(up - 1.6, -4.6)];
      line([hands[0], at(up + 4.5, 7.2)], 1, ink); // giơ gậy
    } else if (groan) hands = [at(0.6, 1.9), at(0.6, -1.9)];
    else if (g.mood === "stretch") {
      const k = Math.sin((m / MOODS.stretch) * Math.PI);
      hands = [at(1, 3.4 + k * 2.6), at(1, -3.4 - k * 2.6)];
      line([hands[0], hands[1]], 1, ink); // gậy nằm ngang trong hai tay
    } else if (g.speed > 1) {
      hands = [at(-stride * 0.8, 3.8), at(stride * 0.8, -3.8)];
      line([at(-stride * 0.8 + 2.4, 3.6), at(-stride * 0.8 - 4.5, 4.4)], 1, ink); // xách gậy
    } else {
      const grip = [g.x + club[0] * 3.4, g.y + club[1] * 3.4];
      hands = [grip, grip];
      const head = [g.x + club[0] * 7, g.y + club[1] * 7];
      line([grip, head], 0.9, ink);
      const face2 = [-club[1], club[0]];
      line([[head[0] - face2[0] * 1.2, head[1] - face2[1] * 1.2], [head[0] + face2[0] * 1.2, head[1] + face2[1] * 1.2]], 1.6, ink);
    }
    oval([g.x, g.y], 1.9 * size, 3.7 * size, face + lean, paper, 0.9);
    line([shoulder(3.2), hands[0]], 1.5, ink);
    line([shoulder(-3.2), hands[1]], 1.5, ink);

    // Mũ: tung lên khi ăn mừng.
    const h = face + looking;
    const toss = cheer && m < 1.2 ? Math.sin((m / 1.2) * Math.PI) : 0;
    if (toss > 0) oval([g.x, g.y], 1.8, 1.8, 0, ink);
    const cap = [g.x + f[0] * 0.2, g.y - toss * 5];
    ctx.beginPath();
    ctx.ellipse(cap[0] + Math.cos(h) * 1.7, cap[1] + Math.sin(h) * 1.7, 1.5, 1.7, h, 0, TAU);
    ctx.fillStyle = accent;
    ctx.fill();
    oval(cap, 2.1 + toss * 0.7, 2.1 + toss * 0.7, 0, accent, 0.6);
    ctx.restore();
  }

  globalThis.Golfer = { createGolfer, drawGolfer };
})();
