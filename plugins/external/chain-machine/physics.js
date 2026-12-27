// Cơ học dùng chung cho các bộ phận: bi bay và nảy, bi lăn trên đường ray, thanh quay quanh chốt.
// Đơn vị: taskbar cao 32 u, thời gian tính bằng giây, trục y hướng xuống.
(function () {
  "use strict";
  const G = 260;
  const R = 2.6; // bán kính bi
  const RAIL = 27; // mặt trên của ray
  const BALL_Y = RAIL - R;
  /** Bi đặc lăn không trượt chỉ nhận 5/7 gia tốc. */
  const ROLL = 5 / 7;

  const ball = (x, y = BALL_Y, vx = 0, vy = 0) => ({ x, y, vx, vy, rot: 0, on: true });

  function fly(b, dt) {
    b.vy += G * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.rot += (b.vx / R) * dt;
  }

  /** Lăn đều trên ray phẳng. */
  function roll(b, dt) {
    b.x += b.vx * dt;
    b.rot += (b.vx / R) * dt;
  }

  /** Bi chạm một điểm cách tâm (dx, dy), phần chạm dày `pad`. Trả về lực va (0: không chạm). */
  function push(b, px, py, pad, e, grip) {
    const dx = b.x - px;
    const dy = b.y - py;
    const d = Math.hypot(dx, dy) || 1e-6;
    const gap = R + pad - d;
    if (gap <= 0) return 0;
    const nx = dx / d;
    const ny = dy / d;
    b.x += nx * gap;
    b.y += ny * gap;
    const vn = b.vx * nx + b.vy * ny;
    if (vn >= 0) return 0;
    // Chạm rất nhẹ thì thôi nảy, để bi lăn êm chứ không rung.
    const j = -(1 + (vn > -14 ? 0 : e)) * vn;
    b.vx += nx * j;
    b.vy += ny * j;
    const tx = -ny;
    const ty = nx;
    const vt = b.vx * tx + b.vy * ty;
    const lose = Math.min(Math.abs(vt), grip * j) * Math.sign(vt);
    b.vx -= tx * lose;
    b.vy -= ty * lose;
    return -vn;
  }

  /** Bi chạm đoạn thẳng [x1, y1, x2, y2]. */
  function bounce(b, s, e = 0.4, grip = 0.03) {
    const ex = s[2] - s[0];
    const ey = s[3] - s[1];
    const t = Math.min(1, Math.max(0, ((b.x - s[0]) * ex + (b.y - s[1]) * ey) / (ex * ex + ey * ey)));
    return push(b, s[0] + ex * t, s[1] + ey * t, 0, e, grip);
  }

  /** Đường ray cong cho tâm bi: tra vị trí và độ dốc theo độ dài cung. */
  function track(points) {
    const at = [0];
    for (let i = 1; i < points.length; i++) {
      at.push(at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    }
    const length = at[at.length - 1];
    function find(s) {
      let i = 1;
      while (i < at.length - 1 && at[i] < s) i++;
      const a = points[i - 1];
      const b = points[i];
      const d = at[i] - at[i - 1] || 1;
      const f = (s - at[i - 1]) / d;
      return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, tx: (b[0] - a[0]) / d, ty: (b[1] - a[1]) / d };
    }
    return { length, find, points };
  }

  /** Bi lăn dọc đường ray: `b.s` là chỗ đang đứng, `b.v` là tốc độ dọc ray. */
  function ride(b, tr, dt, drag = 0.06) {
    const p = tr.find(b.s);
    b.v += (ROLL * G * p.ty - drag * b.v) * dt;
    b.s += b.v * dt;
    const q = tr.find(b.s);
    b.x = q.x;
    b.y = q.y;
    b.vx = b.v * q.tx;
    b.vy = b.v * q.ty;
    b.rot += (b.v / R) * dt;
  }

  /** Đường cong trơn qua các mốc (Catmull-Rom). */
  function smooth(marks, steps = 14) {
    const out = [marks[0]];
    for (let i = 0; i < marks.length - 1; i++) {
      const p0 = marks[Math.max(0, i - 1)];
      const p1 = marks[i];
      const p2 = marks[i + 1];
      const p3 = marks[Math.min(marks.length - 1, i + 2)];
      for (let n = 1; n <= steps; n++) {
        const t = n / steps;
        const f = (a) =>
          0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t * t + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t * t * t);
        out.push([f(0), f(1)]);
      }
    }
    return out;
  }

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const mix = (a, b, t) => a + (b - a) * t;

  globalThis.ChainPhysics = { G, R, RAIL, BALL_Y, ROLL, ball, fly, roll, push, bounce, track, ride, smooth, clamp, ease, mix };
})();
