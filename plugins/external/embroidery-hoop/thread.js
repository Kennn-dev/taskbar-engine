// Hình bằng chỉ: mũi thêu, vải lanh, khung gỗ, kim, ống chỉ, kéo con cò, giỏ khăn.
(function () {
  "use strict";
  const TAU = Math.PI * 2;

  const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const toned = new Map();
  /** Sáng (t > 0) hay tối (t < 0) màu đi. */
  function tone(hex, t) {
    const key = hex + t;
    if (!toned.has(key)) toned.set(key, `rgb(${parse(hex).map((v) => Math.round(t > 0 ? v + (255 - v) * t : v * (1 + t))).join(",")})`);
    return toned.get(key);
  }

  /** Một mũi chỉ: bóng đổ, thân sợi, ánh sáng trên lưng sợi. */
  function stitch(ctx, x1, y1, x2, y2, color, wide = 1.05, seed = 0) {
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1 + 0.25, y1 + 0.4);
    ctx.lineTo(x2 + 0.25, y2 + 0.4);
    ctx.lineWidth = wide;
    ctx.strokeStyle = "rgba(60,38,20,0.3)";
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    // Sợi nào cũng lệch màu một chút như chỉ nhuộm tay.
    ctx.strokeStyle = tone(color, [0, -0.1, 0.07, -0.05][seed % 4]);
    ctx.stroke();
    const [dx, dy] = [x2 - x1, y2 - y1];
    ctx.beginPath();
    ctx.moveTo(x1 + dx * 0.22 - 0.12, y1 + dy * 0.22 - 0.2);
    ctx.lineTo(x1 + dx * 0.72 - 0.12, y1 + dy * 0.72 - 0.2);
    ctx.lineWidth = wide * 0.32;
    ctx.strokeStyle = tone(color, 0.42);
    ctx.stroke();
  }

  function knot(ctx, x, y, color) {
    ctx.beginPath();
    ctx.arc(x + 0.25, y + 0.35, 1, 0, TAU);
    ctx.fillStyle = "rgba(60,38,20,0.35)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 0.95, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - 0.25, y - 0.3, 0.35, 0, TAU);
    ctx.fillStyle = tone(color, 0.5);
    ctx.fill();
  }

  /** Mảng thêu đầy từ các dải ngang [y, x1, x2]; dùng cho đồ vật vẽ bằng chỉ. */
  function satin(ctx, rows, color, wide = 1.05) {
    rows.forEach(([y, a, b], i) => stitch(ctx, a, y, b, y, color, wide, i));
  }

  /** Bầu dục thêu đầy. */
  function oval(ctx, x, y, rx, ry, color, turn = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    const n = Math.max(2, Math.round((ry * 2) / 0.95));
    satin(ctx, Array.from({ length: n }, (_, i) => {
      const v = -ry + ((i + 0.5) / n) * ry * 2;
      const h = rx * Math.sqrt(Math.max(0, 1 - (v / ry) ** 2));
      return [v, -h, h];
    }), color);
    ctx.restore();
  }

  const rounded = (ctx, x, y, w, h, r) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  };

  /** Dải vải lanh dệt, hai đầu tưa sợi, viền mũi chỉ đỏ. */
  function linen(ctx, W, H) {
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    ctx.lineCap = "round";
    ctx.lineWidth = 0.6;
    for (let y = 1; y < H - 0.5; y += 1.05) {
      ctx.strokeStyle = rnd() > 0.5 ? "#d9c9a8" : "#e8dcc2";
      ctx.beginPath();
      ctx.moveTo(4, y);
      ctx.lineTo(0.6 + rnd() * 1.6, y + (rnd() - 0.5) * 1.6);
      ctx.moveTo(W - 4, y);
      ctx.lineTo(W - 0.6 - rnd() * 1.6, y + (rnd() - 0.5) * 1.6);
      ctx.stroke();
    }
    ctx.fillStyle = "#e6d9bd";
    ctx.fillRect(3, 0.4, W - 6, H - 0.8);
    weave(ctx, 3, 0.4, W - 6, H - 0.8, "#cdbb95", "#f3ead6");
    for (const y of [2.2, H - 2.2]) for (let x = 6; x < W - 7; x += 4.6) stitch(ctx, x, y, x + 2.6, y, "#b8322a", 0.75, Math.round(x));
  }

  function weave(ctx, x, y, w, h, dark, light) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.lineWidth = 0.35;
    for (const [color, off] of [[dark, 0], [light, 0.75]]) {
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = color;
      ctx.beginPath();
      for (let i = x + off; i < x + w; i += 1.5) ctx.moveTo(i, y), ctx.lineTo(i, y + h);
      for (let j = y + off; j < y + h; j += 1.5) ctx.moveTo(x, j), ctx.lineTo(x + w, j);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Vải trắng trong khung và vòng gỗ hai lớp có ốc đồng. */
  function hoopCloth(ctx, x, y, w, h, color = "#faf5e9") {
    rounded(ctx, x + 1.6, y + 1.6, w - 3.2, h - 3.2, (h - 3.2) / 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.save();
    ctx.clip();
    weave(ctx, x, y, w, h, tone(color, -0.1), tone(color, 0.7));
    ctx.restore();
  }
  function hoopRing(ctx, x, y, w, h) {
    const r = h / 2;
    const ring = (inset, wide, color) => {
      rounded(ctx, x + inset, y + inset, w - inset * 2, h - inset * 2, r - inset);
      ctx.lineWidth = wide;
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    ring(1.9, 1.4, "rgba(70,40,16,0.35)");
    ring(1.15, 2.1, "#b27a42");
    ring(0.75, 0.7, "#dcae72");
    ring(1.7, 0.4, "#6e4420");
    // Ốc siết.
    ctx.fillStyle = "#d8a53c";
    ctx.strokeStyle = "#7a5312";
    ctx.lineWidth = 0.5;
    for (const [dx, ww] of [[-3.4, 2], [1.4, 2], [-1.4, 2.8]]) {
      rounded(ctx, x + w / 2 + dx, y - 0.4, ww, 2.8, 0.6);
      ctx.fill();
      ctx.stroke();
    }
  }

  /** Nét phấn xanh in sẵn trên vải. */
  function sketch(ctx, pts) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineWidth = 0.55;
    ctx.strokeStyle = "rgba(86,128,176,0.55)";
    ctx.stroke();
  }

  const NEEDLE = 12;
  /** Kim thép, mũi ở (0,0), thân hướng lên trên bên phải theo góc `a`. `hide` u tính từ mũi, `tail` u tính từ đuôi đang ở dưới vải. */
  function needle(ctx, x, y, a, hide = 0, tail = 0) {
    if (hide + tail >= NEEDLE) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.lineCap = "round";
    const from = hide;
    for (const [off, wide, color] of [[0.7, 1, "rgba(50,30,15,0.28)"], [0, 1.15, "#7f8a92"], [-0.15, 0.6, "#eef3f6"]]) {
      ctx.beginPath();
      ctx.moveTo(from, off);
      ctx.lineTo(NEEDLE - tail, off);
      ctx.lineWidth = wide;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    if (!hide) {
      ctx.beginPath();
      ctx.moveTo(-1.6, 0);
      ctx.lineTo(0.4, -0.5);
      ctx.lineTo(0.4, 0.5);
      ctx.fillStyle = "#7f8a92";
      ctx.fill();
    }
    if (tail < 0.4) {
      ctx.beginPath();
      ctx.ellipse(NEEDLE - 1.4, 0, 1, 0.32, 0, 0, TAU);
      ctx.fillStyle = "#3b3f44";
      ctx.fill();
    }
    ctx.restore();
  }
  const eye = (x, y, a) => [x + Math.cos(a) * (NEEDLE - 1.4), y + Math.sin(a) * (NEEDLE - 1.4)];

  /** Sợi chỉ thả lỏng giữa hai điểm, võng `sag`. */
  function strand(ctx, x1, y1, x2, y2, sag, color, sway = 0) {
    for (const [off, wide, c] of [[0.5, 0.85, "rgba(60,38,20,0.25)"], [0, 0.85, tone(color, -0.08)], [-0.12, 0.28, tone(color, 0.45)]]) {
      ctx.beginPath();
      ctx.moveTo(x1, y1 + off);
      ctx.bezierCurveTo(x1 + (x2 - x1) * 0.2 + sway, y1 + sag + off, x1 + (x2 - x1) * 0.7 - sway, y2 + sag + off, x2, y2 + off);
      ctx.lineWidth = wide;
      ctx.lineCap = "round";
      ctx.strokeStyle = c;
      ctx.stroke();
    }
  }

  /** Ống chỉ: hai nắp gỗ, thân quấn chỉ. `turn` làm các vòng chỉ chạy, `lift` nhấc lên khi trỏ vào. */
  function spool(ctx, x, y, color, turn, lift) {
    ctx.save();
    ctx.translate(x, y - lift);
    satin(ctx, [[-7.4, -3.7, 3.7], [-6.4, -3.7, 3.7], [6.4, -3.7, 3.7], [7.4, -3.7, 3.7]], "#b98550");
    const n = 12;
    for (let i = 0; i < n; i++) {
      const y0 = -5.3 + (i / (n - 1)) * 10.6;
      const tilt = Math.sin(turn + i * 0.4) * 0.35;
      stitch(ctx, -3, y0 - tilt, 3, y0 + tilt, color, 1.1, i + Math.floor(turn * 2));
    }
    ctx.restore();
  }

  const GOLD = "#d9a333";
  /**
   * Kéo con cò thêu chỉ vàng: mỏ là hai lưỡi kéo. `open` độ há mỏ, `nod` gật đầu, `wing` vỗ cánh,
   * `leg` co một chân khi ngủ, `hop` nhảy lên.
   */
  function stork(ctx, x, y, { open = 0, nod = 0, wing = 0, leg = 0, hop = 0, asleep = false }) {
    ctx.save();
    ctx.translate(x, y - hop);
    // Chân là hai quai kéo.
    for (const [s, up] of [[-1, 0], [1, leg]]) {
      const foot = 12 - up * 6;
      stitch(ctx, 3 + s * 1.2, 3.4, 3 + s * 1.8, foot - 4.6, "#c0502e", 0.9, 1);
      ctx.beginPath();
      ctx.ellipse(3 + s * 2.4, foot - 1.6, 1.9, 2.6, 0, 0, TAU);
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = tone(GOLD, -0.3);
      ctx.stroke();
      ctx.lineWidth = 0.5;
      ctx.strokeStyle = tone(GOLD, 0.35);
      ctx.stroke();
    }
    oval(ctx, 3.4, 0.6, 5.6, 3.7, GOLD, -0.35);
    // Cổ và đầu quay quanh vai.
    ctx.save();
    ctx.translate(-0.4, -1);
    ctx.rotate(nod);
    for (const [a, b, c, d] of [[0, 0, -1, -3.4], [0.9, -0.4, 0, -3.8], [-1, -3, -0.4, -7], [0, -3.4, 0.6, -7.2]]) stitch(ctx, a, b, c, d, GOLD, 1.2, 0);
    oval(ctx, 0, -8.4, 2.2, 1.9, "#e6b54a", 0);
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(-1, -8);
      ctx.rotate(-0.42 + (s * open) / 2);
      stitch(ctx, 0, s * 0.45, -9.4, s * 0.3, s > 0 ? "#aab4ba" : "#c9d1d6", 1, 0);
      ctx.restore();
    }
    if (asleep) stitch(ctx, -0.9, -8.6, 0.5, -8.4, "#3a2a18", 0.6, 0);
    else {
      ctx.beginPath();
      ctx.arc(-0.2, -8.8, 0.62, 0, TAU);
      ctx.fillStyle = "#2a1d12";
      ctx.fill();
    }
    ctx.restore();
    // Cánh.
    ctx.save();
    ctx.translate(1, -0.8);
    ctx.rotate(-wing);
    for (let i = 0; i < 4; i++) stitch(ctx, i * 0.7, i * 1.05 - 0.6, 7.4 - i * 0.9, i * 1.15 + 1.2, i === 3 ? "#8a5a1c" : "#f0c661", 1.15, i);
    ctx.restore();
    ctx.restore();
  }

  /** Giỏ mây đựng khăn đã thêu xong; càng nhiều khăn càng đầy. */
  function basket(ctx, x, y, colors, lift) {
    colors.slice(-5).forEach((c, i) => {
      const dx = [-6.4, 5.6, -2.4, 2.4, -0.2][i];
      const dy = [-2.6, -2.8, -4.4, -4.8, -7][i] - lift;
      oval(ctx, x + dx, y + dy, 4.2, 2.5, "#f4ead6", 0.1 * (i - 2));
      stitch(ctx, x + dx - 2, y + dy, x + dx + 2, y + dy, c, 1, i);
    });
    for (let r = 0; r < 5; r++) {
      const half = 10.4 - r * 0.9;
      for (let i = 0; i < 6; i++) {
        const w = (half * 2) / 6;
        const x0 = x - half + i * w;
        stitch(ctx, x0 + 0.4, y + r * 2 + ((i + r) % 2 ? 0.3 : -0.3), x0 + w - 0.4, y + r * 2 + ((i + r) % 2 ? -0.3 : 0.3), (i + r) % 2 ? "#a8703a" : "#c98f52", 1.7, i);
      }
    }
    stitch(ctx, x - 10.8, y - 1.2, x + 10.8, y - 1.2, "#8a5a2c", 1.5, 0);
  }

  /** Nhãn dệt: dải ruy băng có viền mũi chỉ, để đặt chữ lên. */
  function ribbon(ctx, x, y, w, h) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - 2.4, y + h / 2);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x + 2.4, y + h / 2);
    ctx.closePath();
    ctx.fillStyle = "#3f7350";
    ctx.fill();
    for (const yy of [y + 1.2, y + h - 1.2]) for (let i = x + 2.6; i < x + w - 4; i += 3.4) stitch(ctx, i, yy, i + 1.9, yy, "#e9d9a8", 0.6, 0);
  }

  globalThis.HoopThread = { stitch, knot, satin, oval, linen, hoopCloth, hoopRing, sketch, needle, eye, strand, spool, stork, basket, ribbon };
})();
