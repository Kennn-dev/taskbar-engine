// Khay gốm Bát Tràng: men trắng rạn, nét lam vẽ tay, miệng khay men nâu. Đơn vị: khay luôn cao 32.
(function () {
  "use strict";
  const { isQuan } = globalThis.QuanRules;

  const H = 32;
  const RIM = 2.7;
  const PANEL = 70; // chén đựng quân ăn được và điểm, mỗi đầu khay một bên
  const QUAN_W = 42;
  const CELL_MIN = 42;
  const CELL_MAX = 66;
  const MIN_W = PANEL * 2 + QUAN_W * 2 + CELL_MIN * 5;

  const COBALT = "#1c3f94";
  const DEEP = "#12295f";
  const BROWN = "#8a3f16";
  const FONT = '"Arima Quan", Georgia, serif';

  /** Số giả ngẫu nhiên cố định theo hạt giống: vẽ lại vẫn ra đúng nét cũ. */
  const noise = (n) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  function arrange(width) {
    const cw = Math.min(CELL_MAX, Math.max(CELL_MIN, (width - PANEL * 2 - QUAN_W * 2) / 5));
    const w = PANEL * 2 + QUAN_W * 2 + cw * 5;
    const left = PANEL + QUAN_W;
    const row = (H - RIM * 2) / 2;
    const cells = Array.from({ length: 12 }, (_, i) => {
      if (isQuan(i)) return { x: i === 11 ? PANEL : w - PANEL - QUAN_W, y: RIM, w: QUAN_W, h: row * 2 };
      const col = i < 5 ? i : 10 - i;
      return { x: left + col * cw, y: i < 5 ? RIM + row : RIM, w: cw, h: row };
    });
    // [bạn, máy]: bạn ngồi bên phải, máy bên trái.
    const bowls = [{ x: w - PANEL + 14, y: H / 2, r: 12.6 }, { x: PANEL - 14, y: H / 2, r: 12.6 }];
    const texts = [{ x: w - PANEL / 2 + 13.5, w: 37 }, { x: PANEL / 2 - 13.5, w: 37 }];
    return { w, cells, bowls, texts, mid: { x: left, w: cw * 5 } };
  }

  // ---- Chỗ nằm của từng viên -------------------------------------------------------

  const sorted = (list) => list.sort((a, b) => a[2] - b[2]).map(([x, y]) => [x, y]);
  const inCell = sorted(
    [-2, -1, 0, 1, 2].flatMap((c) => [-1, 0, 1].map((r) => [c * 5 + (r ? 2.5 : 0), r * 3.7, Math.abs(c * 5 + (r ? 2.5 : 0)) + Math.abs(r) * 3])),
  );
  // Vòng quanh quan, đầy dần từ phía ngoài vào: phía trong là chỗ ghi số.
  const ring = sorted(
    Array.from({ length: 24 }, (_, i) => {
      const lap = i < 14 ? 0 : 1;
      const a = lap ? (i - 14) * 0.628 : i * 0.449;
      return [Math.cos(a) * (lap ? 13.5 : 10.6), Math.sin(a) * (lap ? 6 : 9.6), lap * 20 - Math.cos(a) * 5];
    }),
  );
  const inBowl = sorted(
    Array.from({ length: 49 }, (_, i) => [(i % 7) - 3, Math.floor(i / 7) - 3])
      .map(([c, r]) => [(c + (r % 2 ? 0.5 : 0)) * 3.5, r * 3.1])
      .map(([x, y]) => [x, y, Math.hypot(x, y)])
      .filter((s) => s[2] < 9.8),
  );

  /** Viên thứ `n` nằm ở đâu trong ô `i`; đầy một lớp thì chồng lớp nữa lên, hơi lệch. */
  function spot(slots, cx, cy, n) {
    const [x, y] = slots[n % slots.length];
    const lap = Math.floor(n / slots.length);
    return { x: cx + x + (noise(n + cx) - 0.5) * 0.9 + lap * 1.3, y: cy + y + (noise(n * 3 + cx) - 0.5) * 0.7 - lap * 1.2 };
  }
  const heart = (plan, i) => {
    const c = plan.cells[i];
    return isQuan(i) ? { x: c.x + c.w / 2 + (i === 11 ? 1 : -1) * -4.5, y: H / 2 } : { x: c.x + (c.w - 13) / 2 + 0.5, y: c.y + c.h / 2 };
  };
  function cellSpot(plan, i, n) {
    const o = heart(plan, i);
    const p = spot(isQuan(i) ? ring : inCell, o.x, o.y, n);
    // Ô quan bên trái là hình soi gương của ô bên phải.
    return i === 11 ? { x: 2 * o.x - p.x, y: p.y } : p;
  }
  const bowlSpot = (plan, side, n) => spot(inBowl, plan.bowls[side].x, plan.bowls[side].y, n);

  // ---- Nét vẽ lam ------------------------------------------------------------------

  function path(ctx, i, c, inset) {
    const x = c.x + inset;
    const y = c.y + inset;
    const w = c.w - inset * 2;
    const h = c.h - inset * 2;
    ctx.beginPath();
    if (i === 11) ctx.roundRect(x, y, w, h, [h / 2, 3, 3, h / 2]);
    else if (i === 5) ctx.roundRect(x, y, w, h, [3, h / 2, h / 2, 3]);
    else ctx.roundRect(x, y, w, h, 3);
  }

  /** Một nét bút lông: đậm ở giữa, thon hai đầu, màu lam đọng thành vệt sẫm. */
  function brush(ctx, pts, thick, color = COBALT) {
    const [x0, y0, x1, y1, x2, y2] = pts;
    ctx.fillStyle = color;
    ctx.beginPath();
    const L = [];
    const R = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      const u = 1 - t;
      const x = u * u * x0 + 2 * u * t * x1 + t * t * x2;
      const y = u * u * y0 + 2 * u * t * y1 + t * t * y2;
      const dx = u * (x1 - x0) + t * (x2 - x1);
      const dy = u * (y1 - y0) + t * (y2 - y1);
      const n = Math.hypot(dx, dy) || 1;
      const half = (thick / 2) * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)) ** 0.7;
      L.push([x - (dy / n) * half, y + (dx / n) * half]);
      R.unshift([x + (dy / n) * half, y - (dx / n) * half]);
    }
    for (const [x, y] of [...L, ...R]) ctx.lineTo(x, y);
    ctx.fill();
  }

  /** Bông sen nhìn nghiêng, kèm hai lá. */
  function lotus(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    for (const [a, l] of [[-1.15, 5], [1.15, 5], [-0.62, 5.6], [0.62, 5.6], [0, 6]]) {
      const tx = Math.sin(a) * l;
      const ty = 2.4 - Math.cos(a) * l;
      ctx.beginPath();
      ctx.moveTo(0, 2.6);
      ctx.quadraticCurveTo(tx * 0.5 - Math.cos(a) * 1.9, (ty + 2.6) / 2 - Math.sin(a) * 1.9, tx, ty);
      ctx.quadraticCurveTo(tx * 0.5 + Math.cos(a) * 1.9, (ty + 2.6) / 2 + Math.sin(a) * 1.9, 0, 2.6);
      ctx.fillStyle = "rgba(90,130,205,.55)";
      ctx.fill();
      ctx.strokeStyle = COBALT;
      ctx.lineWidth = 0.5;
      ctx.stroke();
    }
    brush(ctx, [-1, 3.4, -5, 5.4, -10, 2], 1.7);
    brush(ctx, [1, 3.4, 5, 5.4, 10, 2], 1.7);
    ctx.restore();
  }

  /** Cành lá uốn cho các ô còn lại. */
  function sprig(ctx, x, y, flip) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flip, 1);
    brush(ctx, [-11, 2.5, -2, -4, 10, 1.5], 0.9);
    for (const [px, py, qx, qy] of [[-6, 0, -8, -4], [-1, -1.2, -1, -5], [4, -0.6, 7, -4], [-4, -0.4, -3, 4], [2, -1, 4, 3.6]]) {
      brush(ctx, [px, py, (px + qx) / 2 - 1.2, (py + qy) / 2, qx, qy], 2.1);
    }
    ctx.restore();
  }

  /** Sóng nước quanh ô quan. */
  function waves(ctx, c, i) {
    path(ctx, i, c, 1.2);
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "rgba(28,63,148,.42)";
    ctx.lineWidth = 0.55;
    for (let r = 0; r < 6; r++) {
      for (let k = -1; k < 7; k++) {
        const x = c.x + k * 7.4 + (r % 2 ? 3.7 : 0);
        const y = c.y + 4.4 + r * 4.9;
        for (const q of [3.5, 2.2, 0.9]) {
          ctx.beginPath();
          ctx.arc(x, y, q, Math.PI, 0);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  /** Men rạn: những đường nứt mảnh như tóc. */
  function crackle(ctx, w) {
    ctx.strokeStyle = "rgba(120,96,70,.2)";
    ctx.lineWidth = 0.3;
    for (let k = 0; k < w / 7; k++) {
      let x = noise(k) * w;
      let y = noise(k + 500) * H;
      let a = noise(k + 900) * 6.3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let j = 0; j < 4; j++) {
        a += (noise(k * 9 + j) - 0.5) * 1.7;
        x += Math.cos(a) * 4.5;
        y += Math.sin(a) * 4.5;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  function well(ctx, i, c) {
    path(ctx, i, c, 0.7);
    const g = ctx.createLinearGradient(0, c.y, 0, c.y + c.h);
    g.addColorStop(0, "#c9d6e4");
    g.addColorStop(0.28, "#eaf0f3");
    g.addColorStop(1, "#fbfcf8");
    ctx.fillStyle = g;
    ctx.fill();
  }

  /** Cả khay khi chưa có quân nào. Chỉ vẽ lại khi đổi cỡ. */
  function drawTray(ctx, plan) {
    const { w } = plan;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, H, 9);
    ctx.fillStyle = BROWN;
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0.9, 0.7, w - 1.8, H - 1.6, 8.2);
    ctx.clip();
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.5, "#f1f4f1");
    g.addColorStop(1, "#d3dde4");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, H);
    ctx.restore();

    plan.cells.forEach((c, i) => {
      well(ctx, i, c);
      if (isQuan(i)) waves(ctx, c, i);
      const o = heart(plan, i);
      if (!isQuan(i)) {
        const col = i < 5 ? i : 10 - i;
        ctx.globalAlpha = 0.62;
        if ((col + (i > 5 ? 1 : 0)) % 2) lotus(ctx, o.x, o.y - 0.6, 0.92);
        else sprig(ctx, o.x, o.y, i > 5 ? -1 : 1);
        ctx.globalAlpha = 1;
      }
      path(ctx, i, c, 0.7);
      ctx.strokeStyle = COBALT;
      ctx.lineWidth = 0.95;
      ctx.stroke();
    });

    for (const b of plan.bowls) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 0.6, 0, 7);
      ctx.fillStyle = COBALT;
      ctx.fill();
      const s = ctx.createRadialGradient(b.x, b.y + 4, 2, b.x, b.y, b.r);
      s.addColorStop(0, "#ffffff");
      s.addColorStop(0.75, "#e4ebf0");
      s.addColorStop(1, "#b9c9dc");
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r - 0.5, 0, 7);
      ctx.fillStyle = s;
      ctx.fill();
      ctx.save();
      ctx.globalAlpha = 0.5;
      lotus(ctx, b.x, b.y, 1);
      ctx.restore();
    }
    crackle(ctx, w);
    // Vệt men bóng chạy dọc mép trên.
    ctx.strokeStyle = "rgba(255,255,255,.9)";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(9, 1.5);
    ctx.lineTo(w - 9, 1.5);
    ctx.stroke();
  }

  // ---- Quân ------------------------------------------------------------------------

  const DAN = ["#234aa8", "#1a3680", "#3b6cc6", "#7a3a18", "#2a56b8"];

  function drawDan(ctx, x, y, kind, r = 2.5) {
    ctx.beginPath();
    ctx.ellipse(x + 0.4, y + 0.9, r, r * 0.9, 0, 0, 7);
    ctx.fillStyle = "rgba(18,30,60,.3)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fillStyle = DAN[kind % DAN.length];
    ctx.fill();
    ctx.lineWidth = 0.4;
    ctx.strokeStyle = "rgba(8,16,44,.75)";
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x - r * 0.3, y - r * 0.38, r * 0.36, r * 0.24, -0.6, 0, 7);
    ctx.fillStyle = "rgba(255,255,255,.88)";
    ctx.fill();
  }

  /** Quan: viên men nâu to, vẽ hoa cúc trắng. */
  function drawQuan(ctx, x, y, r) {
    ctx.beginPath();
    ctx.ellipse(x + 0.8, y + 1.5, r, r * 0.92, 0, 0, 7);
    ctx.fillStyle = "rgba(18,30,60,.32)";
    ctx.fill();
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, "#d98a4e");
    g.addColorStop(0.5, "#a34e1c");
    g.addColorStop(1, "#5e260b");
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.fillStyle = "#fbf4e6";
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42, r * 0.25, r * 0.12, a, 0, 7);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(x, y, r * 0.15, 0, 7);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x - r * 0.42, y - r * 0.55, r * 0.3, r * 0.15, -0.7, 0, 7);
    ctx.fillStyle = "rgba(255,255,255,.75)";
    ctx.fill();
  }

  // ---- Chữ và dấu ------------------------------------------------------------------

  /** Chữ có viền men trắng, đọc được cả khi nằm trên nét vẽ. */
  function write(ctx, text, x, y, size, { color = DEEP, max, align = "center", halo = true } = {}) {
    ctx.font = `700 ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    if (halo) {
      ctx.lineJoin = "round";
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = "rgba(251,252,248,.92)";
      ctx.strokeText(text, x, y, max);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, max);
  }

  function drawCount(ctx, plan, i, n) {
    const c = plan.cells[i];
    // Ô trống để lộ nét vẽ, không ghi số không.
    if (!n) return;
    if (isQuan(i)) write(ctx, n, i === 11 ? c.x + c.w - 6.5 : c.x + 6.5, c.y + c.h / 2 + 1.2, 12.5);
    else write(ctx, n, c.x + c.w - 7.6, c.y + c.h / 2 + 1.4, 12.5);
  }

  /** Viền nâu quanh ô bấm được; `strong` khi chuột đang ở đó. */
  function drawMark(ctx, plan, i, alpha, strong) {
    path(ctx, i, plan.cells[i], 0.7);
    if (strong) {
      ctx.fillStyle = "rgba(214,120,48,.2)";
      ctx.fill();
    }
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = "#c4601f";
    ctx.lineWidth = strong ? 1.5 : 1.1;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawArrow(ctx, plan, i, dir, t) {
    const c = plan.cells[i];
    const right = dir === 1;
    const x = (right ? c.x + c.w - 1 : c.x + 1) + (right ? 1 : -1) * Math.sin(t * 6) * 1.1;
    const y = c.y + c.h / 2;
    const s = right ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(x + s * 6.5, y);
    ctx.lineTo(x - s * 1.5, y - 5.4);
    ctx.lineTo(x, y);
    ctx.lineTo(x - s * 1.5, y + 5.4);
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#fff8ec";
    ctx.stroke();
    ctx.fillStyle = "#b4500f";
    ctx.fill();
  }

  /** Biển gốm men nâu ở giữa khay để nói một câu. */
  function drawPlaque(ctx, plan, text, alpha) {
    ctx.font = `700 13px ${FONT}`;
    const w = Math.min(plan.mid.w + 60, ctx.measureText(text).width + 28);
    const x = plan.w / 2;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, 5.5, w, 21, 10.5);
    ctx.fillStyle = "#5e260b";
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x - w / 2 + 1, 6.3, w - 2, 19, 9.5);
    const g = ctx.createLinearGradient(0, 6, 0, 26);
    g.addColorStop(0, "#a8531f");
    g.addColorStop(1, "#7a3512");
    ctx.fillStyle = g;
    ctx.fill();
    write(ctx, text, x, H / 2 + 1, 13, { color: "#fff6e4", max: w - 20, halo: false });
    ctx.globalAlpha = 1;
  }

  function drawPanel(ctx, plan, side, { label, value, active, t }) {
    const p = plan.texts[side];
    write(ctx, label, p.x, 7.9, 9.6, { color: side === 0 ? BROWN : COBALT, max: p.w - 5, halo: false });
    write(ctx, value, p.x, 22.9, 16, { max: p.w - 6, halo: false });
    if (!active) return;
    // Tới lượt ai thì một nét bút quét dưới tên người đó.
    const k = Math.min(1, t * 3);
    brush(ctx, [p.x - 13, 13.4, p.x, 12.5, p.x - 13 + 26 * k, 13.2], 1.7, side === 0 ? "#c4601f" : COBALT);
  }

  globalThis.QuanCeramic = { H, MIN_W, COBALT, DEEP, BROWN, noise, arrange, heart, cellSpot, bowlSpot, brush, drawTray, drawDan, drawQuan, drawCount, drawMark, drawArrow, drawPlaque, drawPanel };
})();
