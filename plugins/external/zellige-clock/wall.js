// Bức tường đang chuyển động: viên nào đang lật, viên nào đang chao vì chuột lướt qua.
// Không vẽ hình mới: chỉ lấy từng mảnh của hình cũ và hình mới (mosaic.js) mà xoay quanh trục viên gạch.
(function () {
  "use strict";
  const { noise } = globalThis.ZelligeTiles;
  const { trace } = globalThis.ZelligeMosaic;

  const TURN = 0.42; // giây để một viên lật xong
  const REACH = 15; // chuột làm chao những viên cách chừng này
  const STIFF = 70;
  const DAMP = 6.5;
  const MAX_SWAY = 1.05;

  /** Trễ của từng viên (giây): lan từ một phía, mỗi viên lệch nhau một chút nên lật từng viên một. */
  function delayOf(t, reason, box) {
    const jitter = noise(t.x * 5.3 + t.y * 11.9);
    if (reason === "tick") return 0;
    if (reason === "digit") return ((t.x - box.x) / Math.max(1, box.w)) * 0.9 + jitter * 1.1;
    return (Math.abs(t.x - box.x - box.w / 2) / Math.max(1, box.w / 2)) * 2.6 + jitter * 1.4;
  }

  function createWall() {
    let tiles = [];
    const turning = new Map(); // viên → { t, done }
    const swaying = new Map(); // viên → { a, v }

    return {
      get tiles() {
        return tiles;
      },
      get busy() {
        return turning.size > 0 || swaying.size > 0;
      },
      get turning() {
        return turning.size;
      },
      /** Đặt gạch mới mà không diễn. */
      reset(next) {
        tiles = next;
        turning.clear();
        swaying.clear();
      },
      /** Gạch mới, viên nào khác mặt thì lật. Trả về số viên sẽ lật. */
      change(next) {
        const before = new Map(tiles.map((t) => [t.id, t]));
        const waiting = new Map([...turning].map(([t, s]) => [t.id, s]));
        turning.clear();
        const fresh = next.filter((t) => {
          const b = before.get(t.id);
          return waiting.has(t.id) || !b || b.key !== t.key || b.pts.length !== t.pts.length;
        });
        for (const zone of ["field", "time", "date", "ticks"]) {
          const group = fresh.filter((t) => t.zone === zone);
          if (!group.length) continue;
          const xs = group.map((t) => t.x);
          const box = { x: Math.min(...xs), w: Math.max(...xs) - Math.min(...xs) };
          const reason = zone === "field" ? "field" : zone === "ticks" && group.length < 4 ? "tick" : "digit";
          for (const t of group) {
            const old = waiting.get(t.id);
            // Viên đang lật hay đang chờ thì giữ nguyên lượt của nó, sang luôn mặt mới nhất.
            turning.set(t, old ?? { t: -delayOf(t, reason, box) / TURN });
          }
        }
        for (const [t] of [...swaying]) if (!next.includes(t)) swaying.delete(t);
        tiles = next;
        return fresh.length;
      },
      /** Chuột đi từ (x0, y0) tới (x, y): gạch dọc đường bị xô, càng nhanh càng chao. */
      push(x0, y0, x, y, speed) {
        const dx = x - x0;
        const dy = y - y0;
        const len2 = dx * dx + dy * dy || 1;
        const force = Math.min(1, speed / 500) * 9 + 1.5;
        for (const t of tiles) {
          if (t.x < Math.min(x0, x) - REACH || t.x > Math.max(x0, x) + REACH) continue;
          const k = Math.max(0, Math.min(1, ((t.x - x0) * dx + (t.y - y0) * dy) / len2));
          const d = Math.hypot(t.x - x0 - dx * k, t.y - y0 - dy * k);
          if (d > REACH) continue;
          const s = swaying.get(t) ?? { a: 0, v: 0 };
          const side = Math.sign(dx || t.x - x || 1);
          s.v += side * force * (1 - d / REACH) ** 1.5;
          s.v = Math.max(-11, Math.min(11, s.v));
          swaying.set(t, s);
        }
      },
      step(dt) {
        const finished = [];
        for (const [t, s] of turning) {
          s.t += dt / TURN;
          if (s.t >= 1) {
            turning.delete(t);
            finished.push(t);
          }
        }
        // Chia nhỏ bước để lò xo không vọt khi nhịp vẽ thưa.
        const n = Math.max(1, Math.ceil(dt / 0.02));
        for (const [t, s] of swaying) {
          for (let k = 0; k < n; k++) {
            s.v += (-STIFF * s.a - DAMP * s.v) * (dt / n);
            s.a = Math.max(-MAX_SWAY, Math.min(MAX_SWAY, s.a + s.v * (dt / n)));
          }
          if (Math.abs(s.a) < 0.03 && Math.abs(s.v) < 0.25) swaying.delete(t);
        }
        return finished;
      },
      /** Dán mặt mới của những viên vừa lật xong lên hình đang hiện. */
      settle(ctx, scale, target, finished) {
        for (const t of finished) piece(ctx, scale, target, t);
      },
      /** `shown`: hình đang hiện (mặt cũ), `target`: hình sẽ thành (mặt mới). */
      draw(ctx, scale, shown, target, grout) {
        for (const [t, s] of turning) {
          if (s.t <= 0) continue;
          const a = Math.min(1, s.t) * Math.PI;
          tilted(ctx, scale, a < Math.PI / 2 ? shown : target, t, a, noise(t.x + t.y * 3) * Math.PI, grout);
        }
        for (const [t, s] of swaying) {
          if (turning.get(t)?.t > 0) continue;
          tilted(ctx, scale, shown, t, s.a, Math.PI / 2, grout);
        }
      },
    };
  }

  /** Một mảnh hình đúng bằng viên gạch, dán đè lên. */
  function piece(ctx, scale, image, t) {
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    trace(ctx, t.pts);
    ctx.lineWidth = 0.42;
    ctx.clip();
    blit(ctx, scale, image, t);
    ctx.restore();
  }

  function blit(ctx, scale, image, t) {
    const xs = t.pts.map((p) => p[0]);
    const ys = t.pts.map((p) => p[1]);
    const x = Math.max(0, Math.floor(Math.min(...xs) * scale) - 1);
    const y = Math.max(0, Math.floor(Math.min(...ys) * scale) - 1);
    const w = Math.min(image.width - x, Math.ceil(Math.max(...xs) * scale) + 1 - x);
    const h = Math.min(image.height - y, Math.ceil(Math.max(...ys) * scale) + 1 - y);
    if (w > 0 && h > 0) ctx.drawImage(image, x, y, w, h, x / scale, y / scale, w / scale, h / scale);
  }

  /** Viên gạch nghiêng góc `a` quanh trục `axis`: hẹp lại, lộ hốc vữa, mặt men sáng tối theo góc. */
  function tilted(ctx, scale, image, t, a, axis, grout) {
    const squash = Math.max(0.04, Math.abs(Math.cos(a)));
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    trace(ctx, t.pts);
    ctx.fillStyle = grout;
    ctx.fill();
    ctx.translate(t.x, t.y);
    ctx.rotate(axis);
    ctx.scale(1, squash);
    ctx.rotate(-axis);
    ctx.translate(-t.x, -t.y);
    trace(ctx, t.pts);
    ctx.clip();
    blit(ctx, scale, image, t);
    const light = Math.sin(a * 2) * 0.3;
    ctx.fillStyle = light > 0 ? `rgba(255,255,255,${light})` : `rgba(0,0,20,${-light * 0.8})`;
    trace(ctx, t.pts);
    ctx.fill();
    ctx.restore();
  }

  globalThis.ZelligeWall = { createWall, TURN };
})();
