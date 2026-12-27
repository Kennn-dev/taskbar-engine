// Ô cửa kính màu: các mảnh kính, đường chì, và hoa kính. Đơn vị là "u": taskbar luôn cao 32 u.
(function () {
  "use strict";

  const H = 32;
  const TAU = Math.PI * 2;
  const LEAD = "#15121c";
  /** Tâm của các tia: chỗ ngọn lửa khi nến còn cao. */
  const EYE = 12;
  const RINGS = [0, 11, 20, 31, 45, 61, 79, 99, 121];
  const FLOWER_R = 6;
  const FLOWER_STEP = 14.5;
  /** Bông hoa gần nến nhất cách tâm chừng này. */
  const FIRST_FLOWER = 44;

  // Từ sát ngọn lửa ra tới mép; mỗi vòng xen kẽ vài màu.
  const GLASS = {
    dusk: { rings: [["#fff6cf", "#ffe9a0"], ["#ffc04a", "#ff9f3f", "#ffd15c"], ["#ff7a3c", "#f2503f", "#ffa04a"], ["#e33a55", "#c42a6b", "#f0683f"], ["#9b2f8f", "#c2347a", "#6d36a8"], ["#4b3fc0", "#7a3bb0", "#2f62d0"], ["#2a56c8", "#1e86c9", "#4a3fb4"], ["#1f6fc0", "#19a0b8", "#3247b4"]], flower: ["#ffd45a", "#ff6f91"] },
    forest: { rings: [["#fff3b0", "#ffe37a"], ["#e9e25a", "#c6dc52", "#ffd45c"], ["#8fce4e", "#5dbb55", "#d3d64e"], ["#2fa35a", "#5cb848", "#1b8f6a"], ["#168a72", "#2a9d58", "#12748a"], ["#136f86", "#1a8f78", "#225fa0"], ["#1f5fa0", "#15808c", "#3a4fa0"], ["#23559a", "#17788f", "#46469a"]], flower: ["#ffcf4a", "#ff8f5a"] },
    rose: { rings: [["#fff0d8", "#ffe0c0"], ["#ffc9b0", "#ffb0a0", "#ffdca0"], ["#ff8f9a", "#f8708f", "#ffb088"], ["#ea4a78", "#d43468", "#ff7f8c"], ["#b82a62", "#d64a86", "#8f2a6e"], ["#8a2f86", "#b03a7c", "#5f3a96"], ["#5a3f9c", "#84399a", "#3f56a8"], ["#46509f", "#6a3f98", "#2f6fa8"]], flower: ["#fff0b8", "#ffb347"] },
  };

  /** Ngẫu nhiên nhưng lần nào cũng như nhau: ô kính không đổi hình khi vẽ lại. */
  function dice(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const c = (v) => Math.max(0, Math.min(255, Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k)));
    return `rgb(${c(n >> 16)}, ${c((n >> 8) & 255)}, ${c(n & 255)})`;
  }

  /** Các mảnh kính xòe như tia sáng quanh tâm; mảnh nằm ngoài ô thì bỏ. */
  function panes(width, glass) {
    const rnd = dice(20261227);
    const cx = width / 2;
    const list = [];
    for (let r = 0; r + 1 < RINGS.length; r++) {
      const [inner, outer] = [RINGS[r], RINGS[r + 1]];
      if (inner > cx + 4) break;
      const n = Math.max(6, Math.round((TAU * (inner + outer)) / 2 / 13));
      const colors = glass.rings[r];
      const turn = (r % 2) * 0.5 + 0.25;
      const edges = Array.from({ length: n }, (_, i) => ((i + turn + (rnd() - 0.5) * 0.4) / n) * TAU);
      for (let i = 0; i < n; i++) {
        const a = edges[i];
        const b = i + 1 < n ? edges[i + 1] : edges[0] + TAU;
        const color = colors[Math.floor(rnd() * colors.length)];
        const light = 0.88 + rnd() * 0.3;
        const m = (a + b) / 2;
        const y = EYE + Math.sin(m) * ((inner + outer) / 2);
        if (y < -8 || y > H + 8) continue;
        list.push({ inner, outer, a, b, color, light, streak: rnd() });
      }
    }
    return list;
  }

  /** Chỗ các bông hoa, từ gần nến ra xa, luân phiên trái phải. */
  function flowerSpots(width) {
    const spots = [];
    for (let d = FIRST_FLOWER; d + FLOWER_R + 3 <= width / 2; d += FLOWER_STEP) {
      spots.push({ x: width / 2 - d, y: H / 2 }, { x: width / 2 + d, y: H / 2 });
    }
    return spots;
  }

  /** Khung vòm: hai góc trên cong như cửa nhà thờ. */
  function framePath(ctx, w, inset) {
    const [l, r, t, b] = [inset, w - inset, inset, H - inset];
    const k = Math.min(15, w / 4);
    ctx.beginPath();
    ctx.moveTo(l, b);
    ctx.lineTo(l, t + k);
    ctx.quadraticCurveTo(l + 1, t + 3, l + k + 3, t);
    ctx.lineTo(r - k - 3, t);
    ctx.quadraticCurveTo(r - 1, t + 3, r, t + k);
    ctx.lineTo(r, b);
    ctx.closePath();
  }

  function panePath(ctx, cx, p) {
    ctx.beginPath();
    if (p.inner === 0) ctx.moveTo(cx, EYE);
    else ctx.arc(cx, EYE, p.inner, p.a, p.b);
    ctx.arc(cx, EYE, p.outer, p.b, p.a, true);
    ctx.closePath();
  }

  /** Cả ô kính ở một độ sáng: `lit` là lúc có đèn phía sau, không thì tối và đục. */
  function paintPanes(ctx, width, list, lit) {
    const cx = width / 2;
    for (const p of list) {
      panePath(ctx, cx, p);
      const m = (p.a + p.b) / 2;
      const at = (r) => [cx + Math.cos(m) * r, EYE + Math.sin(m) * r];
      const g = ctx.createLinearGradient(...at(p.inner), ...at(p.outer));
      const k = lit ? p.light : p.light * 0.3;
      g.addColorStop(0, shade(p.color, k * 1.12));
      g.addColorStop(1, shade(p.color, k * 0.84));
      ctx.fillStyle = g;
      ctx.fill();
      // Vân kính: một vệt sáng mờ chạy dọc mảnh.
      ctx.save();
      ctx.clip();
      const [x, y] = at((p.inner + p.outer) / 2);
      ctx.translate(x, y);
      ctx.rotate(m + p.streak - 0.5);
      ctx.fillStyle = `rgba(255, 255, 255, ${lit ? 0.22 : 0.07})`;
      ctx.fillRect(-9, (p.streak - 0.5) * 7, 18, 1.3);
      ctx.restore();
    }
  }

  function paintLead(ctx, width, list, spots) {
    const cx = width / 2;
    ctx.strokeStyle = LEAD;
    ctx.lineJoin = "round";
    ctx.lineWidth = 1.15;
    for (const p of list) {
      panePath(ctx, cx, p);
      ctx.stroke();
    }
    for (const s of spots) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, FLOWER_R + 1.1, 0, TAU);
      ctx.fillStyle = LEAD;
      ctx.fill();
    }
  }

  function paintFrame(ctx, width) {
    framePath(ctx, width, 0.9);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = LEAD;
    ctx.stroke();
    framePath(ctx, width, 0.7);
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = "rgba(190, 180, 210, 0.45)";
    ctx.stroke();
  }

  /** Hoa kính năm cánh; `open` 0–1, từng cánh mở lần lượt. `glow` 0–1 là ánh nến chiếu tới. */
  function paintFlower(ctx, s, open, glow, colors, bonus) {
    const [petal, heart] = bonus ? [colors[1], colors[0]] : colors;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.beginPath();
    ctx.arc(0, 0, FLOWER_R, 0, TAU);
    ctx.fillStyle = shade("#2c4fae", 0.34 + 0.4 * open + 0.3 * glow);
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      const p = Math.min(1, Math.max(0, open * 2.2 - i * 0.3));
      const a = (i / 5) * TAU - Math.PI / 2 - (1 - p) * 0.9 * (open > 0 ? 1 : 0);
      const len = FLOWER_R * (0.62 + 0.3 * p);
      const fat = 1.1 + 1.25 * p;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0.6, 0);
      ctx.quadraticCurveTo(len * 0.55, -fat * 1.5, len, 0);
      ctx.quadraticCurveTo(len * 0.55, fat * 1.5, 0.6, 0);
      ctx.fillStyle = p > 0 ? shade(petal, 0.55 + 0.5 * p) : shade("#6f7fb8", 0.42 + 0.5 * glow);
      ctx.fill();
      ctx.lineWidth = 0.55;
      ctx.strokeStyle = LEAD;
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 1.5, 0, TAU);
    ctx.fillStyle = open > 0 ? shade(heart, 1.15) : shade("#6f7fb8", 0.55);
    ctx.fill();
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = LEAD;
    ctx.stroke();
    ctx.restore();
  }

  globalThis.CandleGlass = { H, EYE, LEAD, GLASS, FLOWER_R, panes, flowerSpots, framePath, paintPanes, paintLead, paintFrame, paintFlower, shade, dice };
})();
