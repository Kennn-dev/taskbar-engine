// Vẽ tờ bản vẽ kỹ thuật: giấy kẻ ô, nét vách gạch chéo, nét khuất, vật cản, bóng, dấu mộc, khung tên.
// Mọi toạ độ là đơn vị bản vẽ (taskbar cao 32 đơn vị); main.js lo phóng theo màn hình.
(function () {
  "use strict";
  const { H, RIM, gateY, rotorAngle } = globalThis.GolfCourse;
  const { R, CUP_R, PIPE_R } = globalThis.GolfPhysics;
  const TAU = Math.PI * 2;

  const PAPERS = {
    blue: { paper: "#17457f", deep: "#0f3363", grid: "rgba(176,208,255,0.13)", grid2: "rgba(176,208,255,0.26)", ink: "#f1f7ff", soft: "rgba(214,230,255,0.62)", tint: "rgba(150,200,255,0.26)", accent: "#ff8a66", ball: "#ffffff" },
    white: { paper: "#f3f1e8", deep: "#dfe0e2", grid: "rgba(52,70,150,0.11)", grid2: "rgba(52,70,150,0.24)", ink: "#26348c", soft: "rgba(38,52,140,0.6)", tint: "rgba(70,110,220,0.2)", accent: "#d8412f", ball: "#26348c" },
    black: { paper: "#16181c", deep: "#0b0c0e", grid: "rgba(255,255,255,0.07)", grid2: "rgba(255,255,255,0.15)", ink: "#f2efe6", soft: "rgba(242,239,230,0.55)", tint: "rgba(120,190,220,0.22)", accent: "#ffc145", ball: "#ffffff" },
  };

  const FONT = '"Saira Golf", Bahnschrift, "Segoe UI", sans-serif';

  const circle = (x, y, r, from = 0, to = TAU) => {
    const n = Math.max(8, Math.ceil(r * 5));
    return Array.from({ length: n + 1 }, (_, i) => {
      const a = from + ((to - from) * i) / n;
      return [x + Math.cos(a) * r, y + Math.sin(a) * r];
    });
  };
  const oval = (b) => Array.from({ length: 41 }, (_, i) => [b.x + Math.cos((i / 40) * TAU) * b.rx, b.y + Math.sin((i / 40) * TAU) * b.ry]);
  const boxPts = (b) => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h], [b.x, b.y]];
  const lengthOf = (pts) => pts.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

  /** Danh sách nét theo thứ tự người vẽ đặt bút. `inside` là phần tô, hiện khi nét viền xong. */
  function strokesOf(c, k) {
    const out = [];
    const add = (pts, w = 0.8, more = {}) => out.push({ pts, w, color: k.ink, len: lengthOf(pts), ...more });
    const L = c.L;
    // Khung sân: nét đậm, vượt góc một chút như vẽ tay bằng thước.
    add([[0, RIM], [L, RIM]], 1.1);
    add([[L - RIM, 0], [L - RIM, H]], 1.1);
    add([[L, H - RIM], [0, H - RIM]], 1.1);
    add([[RIM, H], [RIM, 0]], 1.1);
    for (const s of c.slopes) {
      add(boxPts(s), 0.6, { color: k.soft, dash: [3, 2] });
      const len = Math.hypot(s.ax, s.ay);
      const [dx, dy] = [s.ax / len, s.ay / len];
      const [cols, rows] = [Math.max(1, Math.round(s.w / 14)), dy ? 2 : 3];
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const x = s.x + ((i + 0.5) * s.w) / cols;
          const y = s.y + ((j + 0.5) * s.h) / rows;
          add([[x - dx * 2 - dy * 2.4, y - dy * 2 - dx * 2.4], [x + dx * 1.4, y + dy * 1.4], [x - dx * 2 + dy * 2.4, y - dy * 2 + dx * 2.4]], 0.9, { color: k.soft });
        }
      }
    }
    for (const w of c.water) {
      add(boxPts(w), 0.8, { inside: (ctx) => ((ctx.fillStyle = k.tint), ctx.fillRect(w.x, w.y, w.w, w.h)) });
    }
    for (const s of c.sand) {
      add(oval(s), 0.8, {
        dash: [2.4, 1.6],
        inside(ctx) {
          ctx.fillStyle = k.soft;
          // Chấm cát rải đều theo góc vàng, không cần số ngẫu nhiên.
          const n = Math.round((s.rx * s.ry) / 5);
          for (let i = 1; i < n; i++) {
            const a = i * 2.39996;
            const d = Math.sqrt(i / n) * 0.93;
            ctx.beginPath();
            ctx.arc(s.x + Math.cos(a) * d * s.rx, s.y + Math.sin(a) * d * s.ry, 0.5, 0, TAU);
            ctx.fill();
          }
        },
      });
    }
    for (const p of c.walls) add([...p, p[0]], 0.9, { inside: (ctx) => hatch(ctx, p, k) });
    for (const g of c.gates) {
      const [top, bottom] = [g.mid - g.h / 2 - g.amp, g.mid + g.h / 2 + g.amp];
      add([[g.x - 1.6, top], [g.x - 1.6, bottom]], 0.5, { color: k.soft, dash: [1.5, 1.5] });
      add([[g.x + g.w + 1.6, bottom], [g.x + g.w + 1.6, top]], 0.5, { color: k.soft, dash: [1.5, 1.5] });
    }
    for (const r of c.rotors) {
      add(circle(r.x, r.y, r.r + 0.6), 0.5, { color: k.soft, dash: [2, 1.6] });
      add([[r.x - r.r - 3, r.y], [r.x + r.r + 3, r.y]], 0.4, { color: k.soft, dash: [4, 1, 1, 1] });
    }
    for (const b of c.bumpers) {
      add(circle(b.x, b.y, b.r), 1);
      add(circle(b.x, b.y, b.r - 1.6), 0.6);
      add([[b.x - b.r - 1.6, b.y], [b.x + b.r + 1.6, b.y]], 0.4, { color: k.soft });
      add([[b.x, b.y - b.r - 1.6], [b.x, b.y + b.r + 1.6]], 0.4, { color: k.soft });
    }
    for (const p of c.pipes) {
      // Ống ngầm: nét khuất.
      const [ox, oy] = p.out;
      const go = Math.abs(ox - p.x) < 80 && ox > p.x ? [[p.x, p.y], [ox, oy]] : [[p.x, p.y], [p.x - 10, 16], [ox + 14, 16], [ox, oy]];
      add(go, 0.6, { color: k.soft, dash: [2.4, 1.8] });
      add(circle(p.x, p.y, PIPE_R), 1, { inside: (ctx) => disc(ctx, p.x, p.y, PIPE_R - 1.2, k.deep) });
      add(circle(p.x, p.y, PIPE_R - 1.4), 0.6);
      add([[ox - 1, oy - 3], [ox - 1, oy + 3]], 1.2);
      add([[ox + 1, oy - 2], [ox + 3, oy], [ox + 1, oy + 2]], 0.8);
    }
    const [sx, sy] = c.start;
    dimension(add, c, k);
    add([[sx - 5, sy - 3], [sx - 5, sy + 3]], 0.9);
    const [cx, cy] = c.cup;
    add([[cx - 7, cy], [cx + 7, cy]], 0.5, { color: k.soft });
    add([[cx, cy - 7], [cx, cy + 7]], 0.5, { color: k.soft });
    add(circle(cx, cy, CUP_R), 1.2, { inside: (ctx) => disc(ctx, cx, cy, CUP_R, k.deep) });
    return out;
  }

  /** Đường kích thước từ chỗ phát bóng tới vật đầu tiên, nằm ở nửa sân trống. */
  function dimension(add, c, k) {
    const things = [...c.slopes, ...c.water, ...c.gates, ...c.pipes].map((b) => b.x);
    const round = [...c.sand.map((b) => b.x - b.rx), ...c.rotors.map((b) => b.x - b.r), ...c.bumpers.map((b) => b.x - b.r)];
    const x1 = Math.min(...things, ...round, ...c.walls.flat().map((p) => p[0])) - 5;
    const x0 = c.start[0];
    const y = c.start[1] > 16 ? 7 : 26;
    if (x1 - x0 < 34) return;
    const soft = { color: k.soft };
    const middle = (x0 + x1) / 2;
    add([[x0, y - 2.5], [x0, y + 2.5]], 0.5, soft);
    add([[x0, y], [middle - 9, y]], 0.5, { ...soft, inside(ctx) {
      setFont(ctx, 8);
      ctx.fillStyle = k.soft;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(Math.round(x1 - x0) * 10), middle, y + 0.5);
    } });
    add([[middle + 9, y], [x1, y]], 0.5, soft);
    add([[x1, y - 2.5], [x1, y + 2.5]], 0.5, soft);
    for (const [x, d] of [[x0, 1], [x1, -1]]) add([[x + 3 * d, y - 1.3], [x, y], [x + 3 * d, y + 1.3]], 0.5, soft);
  }

  function disc(ctx, x, y, r, color) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  }

  /** Mặt cắt: gạch chéo 45° trong đa giác. */
  function hatch(ctx, pts, k) {
    ctx.save();
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.closePath();
    ctx.fillStyle = k.deep;
    ctx.fill();
    ctx.clip();
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    ctx.beginPath();
    for (let x = x0 - (y1 - y0); x < x1; x += 2.2) {
      ctx.moveTo(x, y1);
      ctx.lineTo(x + (y1 - y0), y0);
    }
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = k.ink;
    ctx.stroke();
    ctx.restore();
  }

  function trace(ctx, s, upTo) {
    ctx.beginPath();
    let went = 0;
    let tip = s.pts[0];
    ctx.moveTo(...tip);
    for (let i = 1; i < s.pts.length; i++) {
      const [a, b] = [s.pts[i - 1], s.pts[i]];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const f = d === 0 ? 1 : Math.min(1, (upTo - went) / d);
      tip = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      ctx.lineTo(...tip);
      went += d;
      if (went >= upTo) break;
    }
    ctx.lineWidth = s.w;
    ctx.strokeStyle = s.color;
    ctx.setLineDash(s.dash ?? []);
    ctx.stroke();
    return tip;
  }

  function drawPaper(ctx, width, k) {
    ctx.fillStyle = k.paper;
    ctx.fillRect(0, 0, width, H);
    for (const [gap, color] of [[4, k.grid], [16, k.grid2]]) {
      ctx.beginPath();
      for (let x = gap; x < width; x += gap) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
      }
      for (let y = gap; y < H; y += gap) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.lineWidth = 0.35;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }

  /** Vẽ các nét tới phần `progress` (0–1). Trả về chỗ đầu bút, hoặc `null` khi đã xong. */
  function drawStrokes(ctx, strokes, progress) {
    const total = strokes.reduce((n, s) => n + s.len + 6, 0);
    let rest = total * progress;
    let tip = null;
    ctx.lineCap = ctx.lineJoin = "round";
    for (const s of strokes) {
      if (rest <= 0) break;
      if (s.inside && rest >= s.len) s.inside(ctx);
      tip = trace(ctx, s, rest);
      rest -= s.len + 6;
    }
    ctx.setLineDash([]);
    return progress < 1 ? tip : null;
  }

  function drawPencil(ctx, [x, y], k) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.95 + Math.sin(x * 0.4 + y) * 0.06);
    ctx.fillStyle = k.ink;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(3.6, -1.5);
    ctx.lineTo(3.6, 1.5);
    ctx.fill();
    ctx.fillStyle = k.accent;
    ctx.fillRect(3.6, -1.5, 15, 3);
    ctx.fillStyle = k.ink;
    ctx.fillRect(18.6, -1.5, 2, 3);
    ctx.restore();
  }

  /** Phần động của sân: sóng nước, cánh quạt, cửa trượt, trụ đang sáng, lá cờ. */
  function drawMovers(ctx, c, t, k) {
    ctx.lineCap = "round";
    ctx.strokeStyle = k.soft;
    ctx.lineWidth = 0.7;
    for (const w of c.water) {
      ctx.beginPath();
      for (let y = w.y + 2.2; y < w.y + w.h - 0.8; y += 2.6) {
        const slide = Math.sin(t * 0.9 + y) * 3;
        for (let x = w.x + 1.5; x <= w.x + w.w - 1.5; x += 1.5) {
          const v = y + Math.sin((x + slide) * 0.95) * 0.7;
          if (x === w.x + 1.5) ctx.moveTo(x, v);
          else ctx.lineTo(x, v);
        }
      }
      ctx.stroke();
    }
    for (const g of c.gates) {
      const y = gateY(g, t);
      const p = [[g.x, y], [g.x + g.w, y], [g.x + g.w, y + g.h], [g.x, y + g.h]];
      hatch(ctx, p, k);
      ctx.lineWidth = 1;
      ctx.strokeStyle = k.ink;
      ctx.strokeRect(g.x, y, g.w, g.h);
    }
    for (const r of c.rotors) {
      const a = rotorAngle(r, t);
      for (let i = 0; i < r.arms; i++) {
        const b = a + (i * TAU) / r.arms;
        const [x, y] = [r.x + Math.cos(b) * r.r, r.y + Math.sin(b) * r.r];
        for (const [w, color] of [[2.4, k.ink], [1, k.accent]]) {
          ctx.beginPath();
          ctx.moveTo(r.x, r.y);
          ctx.lineTo(x, y);
          ctx.lineWidth = w;
          ctx.strokeStyle = color;
          ctx.stroke();
        }
      }
      disc(ctx, r.x, r.y, 1.6, k.ink);
    }
    for (const b of c.bumpers) {
      const lit = b.lit === undefined ? 0 : 1 - (t - b.lit) / 0.35;
      if (lit > 0 && lit <= 1) disc(ctx, b.x, b.y, b.r + lit * 1.4, k.accent);
    }
    // Lá cờ phất trên cán ngắn cạnh lỗ.
    const [x, y] = [c.cup[0], c.cup[1]];
    const down = y < 14 ? -1 : 1; // cờ quay vào trong sân
    const tip = [x + 3.4, y - 8.4 * down];
    const wave = Math.sin(t * 4) * 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(...tip);
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = k.ink;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(...tip);
    ctx.quadraticCurveTo(tip[0] + 3, tip[1] + wave, tip[0] + 6.5, tip[1] + (1.6 + wave) * down);
    ctx.lineTo(tip[0] - 1.6, tip[1] + 4 * down);
    ctx.closePath();
    ctx.fillStyle = k.accent;
    ctx.fill();
  }

  function drawTrails(ctx, trails, k) {
    ctx.strokeStyle = k.accent;
    ctx.lineWidth = 0.7;
    ctx.setLineDash([2, 1.8]);
    trails.forEach((pts, i) => {
      ctx.globalAlpha = i === trails.length - 1 ? 0.85 : 0.3;
      ctx.beginPath();
      let pen = false;
      for (const p of pts) {
        if (p && pen) ctx.lineTo(...p);
        else if (p) ctx.moveTo(...p);
        pen = !!p;
      }
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  /** Đường ngắm kiểu nét trục: gạch dài, chấm, gạch dài. */
  function drawAim(ctx, points, k) {
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.setLineDash([5, 1.6, 1, 1.6]);
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = k.ink;
    ctx.stroke();
    ctx.setLineDash([]);
    const [x, y] = points.at(-1);
    ctx.beginPath();
    ctx.arc(x, y, R, 0, TAU);
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }

  function drawBall(ctx, ball, sinking, cup, k) {
    let { x, y } = ball;
    let r = R;
    if (sinking > 0) {
      if (cup) {
        x += (cup[0] - x) * sinking;
        y += (cup[1] - y) * sinking;
      }
      r *= 1 - sinking * 0.8;
      if (sinking >= 1) return;
    }
    if (ball.pipe) return;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = k.ball;
    ctx.fill();
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = k.deep;
    ctx.stroke();
  }

  /** Vòng nước loang và dấu X bút đỏ ở chỗ bóng chìm. */
  function drawSplash(ctx, x, y, age, k) {
    ctx.strokeStyle = k.ink;
    ctx.lineWidth = 0.7;
    for (let i = 0; i < 3; i++) {
      const r = age * 12 - i * 2.4;
      if (r <= 0 || r > 10) continue;
      ctx.globalAlpha = 1 - r / 10;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = k.accent;
    ctx.lineWidth = 1.3;
    ctx.lineCap = "round";
    const a = Math.min(1, age * 6);
    const b = Math.min(1, Math.max(0, age * 6 - 1));
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 3);
    ctx.lineTo(x - 3 + 6 * a, y - 3 + 6 * a);
    if (b > 0) {
      ctx.moveTo(x + 3, y - 3);
      ctx.lineTo(x + 3 - 6 * b, y - 3 + 6 * b);
    }
    ctx.stroke();
  }

  const setFont = (ctx, size) => (ctx.font = `600 ${size}px ${FONT}`);

  /** Dấu mộc đỏ: nện xuống, nảy nhẹ, nghiêng. */
  function drawStamp(ctx, text, x, age, k) {
    if (age <= 0) return;
    const size = 1 + Math.max(0, 1 - age / 0.13) * 0.9;
    setFont(ctx, 14);
    const w = ctx.measureText(text).width + 14;
    ctx.save();
    ctx.translate(x, H / 2);
    ctx.rotate(-0.07);
    ctx.scale(size, size);
    ctx.globalAlpha = Math.min(1, age / 0.1);
    ctx.fillStyle = k.paper;
    ctx.fillRect(-w / 2, -10, w, 20);
    ctx.strokeStyle = ctx.fillStyle = k.accent;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-w / 2, -10, w, 20);
    ctx.lineWidth = 0.6;
    ctx.strokeRect(-w / 2 + 2, -8, w - 4, 16);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 0, 0.8);
    ctx.restore();
  }

  function fit(ctx, text, size, max) {
    setFont(ctx, size);
    const w = ctx.measureText(text).width;
    if (w > max) setFont(ctx, (size * max) / w);
  }

  /** Khung tên ở mép phải: nút lùi, hai dòng chữ, nút tới, nút đánh lại. `hover` là nút đang rê. */
  function drawBlock(ctx, plan, lines, hover, k) {
    const { x, w, buttons, text } = plan;
    ctx.fillStyle = k.paper;
    ctx.fillRect(x, 0, w, H);
    for (const b of buttons) {
      if (hover === b.act) {
        ctx.fillStyle = k.tint;
        ctx.fillRect(b.x, 1, b.w, H - 2);
      }
      const [cx, cy] = [b.x + b.w / 2, H / 2];
      ctx.strokeStyle = k.ink;
      ctx.lineWidth = 1.7;
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.beginPath();
      if (b.act === "redo") {
        ctx.arc(cx, cy, 5.2, -0.35, 4.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 3.4, cy - 7.8);
        ctx.lineTo(cx - 0.6, cy - 5.1);
        ctx.lineTo(cx - 3.2, cy - 2);
      } else {
        const d = b.act === "prev" ? 1 : -1;
        ctx.moveTo(cx + 2 * d, cy - 5);
        ctx.lineTo(cx - 2.4 * d, cy);
        ctx.lineTo(cx + 2 * d, cy + 5);
      }
      ctx.stroke();
    }
    ctx.beginPath();
    for (const b of [...buttons, text]) {
      ctx.moveTo(b.x, 0);
      ctx.lineTo(b.x, H);
    }
    ctx.moveTo(text.x, H / 2);
    ctx.lineTo(text.x + text.w, H / 2);
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = k.soft;
    ctx.stroke();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = k.ink;
    ctx.strokeRect(x + 0.7, 0.7, w - 1.4, H - 1.4);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    lines.forEach((cells, row) => {
      const y = row ? 27.2 : 13; // chữ hoa có hai tầng dấu cần nhiều chỗ ở trên
      const each = text.w / cells.length;
      cells.forEach((cell, i) => {
        const hot = typeof cell === "object";
        const label = hot ? cell.hot : cell;
        ctx.fillStyle = hot ? k.accent : k.ink;
        fit(ctx, label, 10.8, each - 6);
        ctx.fillText(label, text.x + i * each + 4, y);
      });
    });
  }

  globalThis.GolfSheet = { PAPERS, FONT, setFont, strokesOf, drawPaper, drawStrokes, drawPencil, drawMovers, drawTrails, drawAim, drawBall, drawSplash, drawStamp, drawBlock };
})();
