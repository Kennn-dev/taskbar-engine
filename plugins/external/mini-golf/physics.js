// Bóng lăn trên sân: ma sát, dội vách, vật cản chuyển động, cát, dốc, nước, ống, lỗ.
// Không biết gì về hình hay host. Thời gian tính bằng giây, dài bằng đơn vị bản vẽ.
(function () {
  "use strict";
  const { H, RIM, gateY, rotorAngle } = globalThis.GolfCourse;

  const R = 2.2; // bán kính bóng
  const CUP_R = 3.4;
  const PIPE_R = 4;
  const TOP_SPEED = 340;
  const ROLL = 85; // giảm tốc trên cỏ
  const SAND = 480;
  const CATCH = 165; // nhanh hơn chừng này thì bóng lướt qua lỗ
  const BOUNCE = 0.8;
  const STEP = 1 / 400;

  const newBall = ([x, y]) => ({ x, y, vx: 0, vy: 0, moving: false, hidden: 0, pipe: null });

  function strike(ball, angle, power) {
    const v = TOP_SPEED * Math.min(1, Math.max(0, power));
    ball.vx = Math.cos(angle) * v;
    ball.vy = Math.sin(angle) * v;
    ball.moving = v > 0;
  }

  const inBox = (b, x, y) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h;
  const inBlob = (b, x, y) => ((x - b.x) / b.rx) ** 2 + ((y - b.y) / b.ry) ** 2 < 1;

  /** Đẩy bóng ra theo pháp tuyến (nx, ny) một đoạn `depth`, dội lại so với vật đang chạy (wx, wy). */
  function bounce(ball, nx, ny, depth, wx, wy, keep) {
    ball.x += nx * depth;
    ball.y += ny * depth;
    const along = (ball.vx - wx) * nx + (ball.vy - wy) * ny;
    if (along >= 0) return 0;
    ball.vx -= (1 + keep) * along * nx;
    ball.vy -= (1 + keep) * along * ny;
    return -along;
  }

  /** Chạm đoạn thẳng dày `thick`; `velocity` cho vận tốc của vách tại điểm chạm. */
  function hitSegment(ball, ax, ay, bx, by, thick, velocity) {
    const dx = bx - ax;
    const dy = by - ay;
    const k = Math.min(1, Math.max(0, ((ball.x - ax) * dx + (ball.y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const px = ax + dx * k;
    const py = ay + dy * k;
    const d = Math.hypot(ball.x - px, ball.y - py);
    const reach = R + thick;
    if (d >= reach || d === 0) return 0;
    const [wx, wy] = velocity ? velocity(px, py) : [0, 0];
    return bounce(ball, (ball.x - px) / d, (ball.y - py) / d, reach - d, wx, wy, BOUNCE);
  }

  function hitGate(ball, g, t) {
    const y = gateY(g, t);
    const px = Math.min(g.x + g.w, Math.max(g.x, ball.x));
    const py = Math.min(y + g.h, Math.max(y, ball.y));
    const dx = ball.x - px;
    const dy = ball.y - py;
    const d = Math.hypot(dx, dy);
    if (d >= R) return 0;
    const wy = Math.cos(t * g.speed + g.phase) * g.amp * g.speed;
    // Kẹt giữa cửa và vách thì trượt ra hai bên, không bị ép vào vách.
    const gap = ball.y < y + g.h / 2 ? y - RIM : H - RIM - y - g.h;
    if (d === 0 || (dy !== 0 && gap < 2 * R)) {
      const side = ball.x < g.x + g.w / 2 ? -1 : 1;
      const edge = side < 0 ? g.x - R : g.x + g.w + R;
      return bounce(ball, side, 0, Math.abs(edge - ball.x), 0, 0, BOUNCE) + Math.abs(wy);
    }
    return bounce(ball, dx / d, dy / d, R - d, 0, wy, BOUNCE);
  }

  /** Một bước nhỏ. Trả về tên sự việc: "wall", "bumper", "pipe", "splash", "cup" hoặc `null`. */
  function step(c, ball, t, dt = STEP) {
    if (ball.pipe) {
      ball.hidden -= dt;
      if (ball.hidden > 0) return null;
      const { out, dir } = ball.pipe;
      const v = Math.min(200, Math.max(70, ball.speed * 0.8));
      Object.assign(ball, { x: out[0], y: out[1], vx: Math.cos(dir) * v, vy: Math.sin(dir) * v, pipe: null, hidden: 0 });
      return "pipe";
    }
    let what = null;
    if (ball.moving) {
      let speed = Math.hypot(ball.vx, ball.vy);
      let ax = 0;
      let ay = 0;
      for (const s of c.slopes) if (inBox(s, ball.x, ball.y)) ((ax += s.ax), (ay += s.ay));
      const drag = c.sand.some((b) => inBlob(b, ball.x, ball.y)) ? SAND : ROLL;
      if (speed > 0) {
        const lose = Math.min(speed, drag * dt) / speed;
        ball.vx -= ball.vx * lose;
        ball.vy -= ball.vy * lose;
      }
      ball.vx += ax * dt;
      ball.vy += ay * dt;
      speed = Math.hypot(ball.vx, ball.vy);
      if (speed < 2.5) {
        ball.vx = ball.vy = 0;
        ball.moving = false;
      }
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      const cup = Math.hypot(ball.x - c.cup[0], ball.y - c.cup[1]);
      if (cup < CUP_R && speed < CATCH) {
        Object.assign(ball, { vx: 0, vy: 0, moving: false });
        return "cup";
      }
      if (c.water.some((w) => inBox(w, ball.x, ball.y))) {
        Object.assign(ball, { vx: 0, vy: 0, moving: false });
        return "splash";
      }
      for (const p of c.pipes) {
        if (Math.hypot(ball.x - p.x, ball.y - p.y) > PIPE_R) continue;
        Object.assign(ball, { pipe: p, hidden: 0.45, speed });
        return "pipe";
      }
    }
    let hit = 0;
    // Hai lượt để góc nhọn giữa hai vách không đẩy bóng xuyên qua vách kia.
    for (let pass = 0; pass < 2; pass++) {
      for (const p of c.walls) {
        for (let i = 0; i < p.length; i++) {
          const [ax, ay] = p[i];
          const [bx, by] = p[(i + 1) % p.length];
          hit = Math.max(hit, hitSegment(ball, ax, ay, bx, by, 0));
        }
      }
      for (const r of c.rotors) {
        const a = rotorAngle(r, t);
        for (let i = 0; i < r.arms; i++) {
          const k = a + (i * 2 * Math.PI) / r.arms;
          hit = Math.max(hit, hitSegment(ball, r.x, r.y, r.x + Math.cos(k) * r.r, r.y + Math.sin(k) * r.r, 0.6,
            (px, py) => [-(py - r.y) * r.spin, (px - r.x) * r.spin]));
        }
      }
      for (const g of c.gates) hit = Math.max(hit, hitGate(ball, g, t));
      for (const b of c.bumpers) {
        const d = Math.hypot(ball.x - b.x, ball.y - b.y);
        if (d >= b.r + R || d === 0) continue;
        const nx = (ball.x - b.x) / d;
        const ny = (ball.y - b.y) / d;
        if (bounce(ball, nx, ny, b.r + R - d, 0, 0, 1) > 0) {
          ball.vx += nx * 35;
          ball.vy += ny * 35;
          b.lit = t;
          what = "bumper";
        }
      }
      const [lo, hi] = [RIM + R, H - RIM - R];
      if (ball.y < lo) hit = Math.max(hit, bounce(ball, 0, 1, lo - ball.y, 0, 0, BOUNCE));
      if (ball.y > hi) hit = Math.max(hit, bounce(ball, 0, -1, ball.y - hi, 0, 0, BOUNCE));
      if (ball.x < lo) hit = Math.max(hit, bounce(ball, 1, 0, lo - ball.x, 0, 0, BOUNCE));
      if (ball.x > c.L - lo) hit = Math.max(hit, bounce(ball, -1, 0, ball.x - (c.L - lo), 0, 0, BOUNCE));
    }
    // Bóng đứng yên mà bị cánh quạt hay cửa trượt gạt thì lăn tiếp, không tính gậy.
    if (!ball.moving && Math.hypot(ball.vx, ball.vy) > 2.5) ball.moving = true;
    return what ?? (hit > 12 ? "wall" : null);
  }

  /** Đánh thử, không đụng tới bóng thật. Dùng cho đường ngắm, chế độ tự chơi và test. */
  function rehearse(c, from, angle, power, t0, { seconds = 9, length = Infinity, path = false } = {}) {
    const ball = newBall([from.x, from.y]);
    strike(ball, angle, power);
    const points = path ? [[ball.x, ball.y]] : null;
    let went = 0;
    let near = Infinity;
    let end = "rest";
    for (let i = 1; i * STEP < seconds; i++) {
      const [px, py] = [ball.x, ball.y];
      const piped = !!ball.pipe;
      const what = step(c, ball, t0 + i * STEP);
      if (what === "cup" || what === "splash") {
        end = what;
        near = what === "cup" ? 0 : near;
        break;
      }
      if (path && what === "pipe") break;
      if (!piped && !ball.pipe) went += Math.hypot(ball.x - px, ball.y - py);
      if (path && (what || i % 8 === 0)) points.push([ball.x, ball.y]);
      if (!ball.moving && !ball.pipe) break;
      if (went >= length) break;
    }
    return { end, ball, points, near: end === "cup" ? 0 : Math.hypot(ball.x - c.cup[0], ball.y - c.cup[1]) };
  }

  globalThis.GolfPhysics = { R, CUP_R, PIPE_R, STEP, TOP_SPEED, newBall, strike, step, rehearse };
})();
