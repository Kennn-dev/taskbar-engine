// Phong cảnh đứng yên: trời, núi, đồi, cầu vòm, nhà ga. Vẽ vào tấm nền, chỉ vẽ lại khi ánh sáng hay kích thước đổi.
// Đơn vị: khung luôn cao 32.
(function () {
  "use strict";
  const RAIL = 26.4;
  const CREAM = "#f6e7c6";
  const RED = "#c8432f";
  const WARM = "#ffd98a";
  const FACE = "'Segoe UI', 'Be Vietnam Pro', Arial, sans-serif";
  const TAU = Math.PI * 2;

  function seeded(seed) {
    let s = (seed * 2654435761) >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Chỗ của từng thứ theo bề ngang khung. */
  function plan(width) {
    const station = Math.max(width * 0.6, Math.min(width / 2, 60));
    const river = width > 230 ? { from: width * 0.17, to: width * 0.17 + Math.min(width * 0.2, 150) } : null;
    return {
      width,
      station,
      river,
      board: width > 215 ? station - 72 : null,
      signal: width > 260 ? station + 70 : null,
      crossing: width > 330 ? station + 100 : null,
      platform: { from: station - 48, to: station + 50 },
    };
  }

  function poly(g, color, points) {
    g.fillStyle = color;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.fill();
  }

  function sky(g, w, p, hour) {
    g.fillStyle = p.sky1;
    g.fillRect(0, 0, w, 32);
    // Trời là ba mảng màu phẳng, mép lượn như giấy cắt của máy in lụa.
    [[p.sky2, 7.5, 1.6], [p.sky3, 14, 1.3]].forEach(([color, y, swell], i) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, 32);
      for (let x = 0; x <= w + 8; x += 8) g.lineTo(x, y + Math.sin(x / 47 + i * 2 + 1) * swell);
      g.lineTo(w + 8, 32);
      g.fill();
    });
    const at = globalThis.TrainLight.lamp(hour);
    const x = at.x * w;
    const y = 21 - at.y * 13.5;
    const disc = (r, color) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    };
    if (at.sun) {
      g.globalAlpha = 0.3;
      disc(8, CREAM);
      g.globalAlpha = 1;
      disc(4.8, at.y > 0.5 ? "#fff3c4" : "#ffe08a");
    } else {
      g.globalAlpha = 0.14;
      disc(7, CREAM);
      g.globalAlpha = 1;
      // Trăng khuyết: hai cung tròn, không phải tô đè màu trời.
      g.fillStyle = CREAM;
      g.beginPath();
      g.arc(x, y, 4, Math.PI * 0.4, Math.PI * 1.6);
      g.arc(x + 2.6, y, 4.05, Math.PI * 1.39, Math.PI * 0.61, true);
      g.fill();
    }
  }

  function mountains(g, w, p) {
    const r = seeded(7);
    for (let x = -20; x < w + 30; ) {
      const half = 26 + r() * 20;
      const top = 5 + r() * 7;
      const cx = x + half;
      const base = 25;
      const lean = (r() - 0.5) * 8;
      const px = cx + lean;
      poly(g, p.farD, [[cx - half, base], [px, top], [cx + half, base]]);
      // Sườn hứng sáng, đường sống núi gãy khúc.
      poly(g, p.farL, [[cx - half, base], [px, top], [px + 3, top + 5], [px - 1, top + 8.5], [px + 4, top + 13], [px - 2, base]]);
      if (top < 9) {
        g.globalAlpha = 0.85;
        const s = 3.4 / (base - top);
        poly(g, globalThis.TrainLight.blend(p.farL, "#ffffff", 0.45), [[px, top], [px - (px - cx + half) * s, top + 3.4], [px - 1.6, top + 2.7], [px, top + 4.4], [px + 1.6, top + 3], [px + (cx + half - px) * s, top + 3.4]]);
        g.globalAlpha = 1;
      }
      x += half * (1.05 + r() * 0.5);
    }
  }

  function hills(g, w, light, dark, y, size, seed) {
    const r = seeded(seed);
    for (let x = -30; x < w + 30; ) {
      const half = size * (0.8 + r() * 0.6);
      const h = 4.5 + r() * 4;
      for (const [color, dx, k] of [[light, 0, 1], [dark, half * 0.3, 0.86]]) {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(x + dx, y + 8);
        g.bezierCurveTo(x + half * 0.5 + dx, y - h * 1.3 * k + 4, x + half * 1.3 + dx, y - h * 1.3 * k + 4, x + half * 2, y + 8);
        g.fill();
      }
      x += half * (1 + r() * 0.35);
    }
  }

  function tree(g, x, y, h, light, dark) {
    for (const [color, from, to] of [[dark, -1, 1], [light, -1, 0]]) {
      g.fillStyle = color;
      g.beginPath();
      for (let i = 0; i < 3; i++) {
        const top = y - h + i * h * 0.24;
        const wide = h * (0.16 + i * 0.07);
        g.moveTo(x, top);
        g.lineTo(x + to * wide, top + h * 0.45);
        g.lineTo(x + from * wide, top + h * 0.45);
      }
      g.fill();
    }
  }

  function woods(g, a, w, p) {
    const r = seeded(31);
    for (let x = 2; x < w; x += 4 + r() * 11) {
      if (a.river && x > a.river.from - 3 && x < a.river.to + 3) continue;
      if (x > a.station - 34 && x < a.station + 34) continue;
      tree(g, x, 27, 7 + r() * 6, p.nearL, p.nearD);
    }
  }

  /** Vài mái nhà trong thung lũng; tối đến lần lượt sáng đèn, khuya lần lượt tắt. */
  function village(g, a, w, p, hour) {
    const r = seeded(12);
    const spots = [0.075, 0.095, 0.125, 0.415, 0.44, 0.93, 0.955];
    for (const s of spots) {
      const x = s * w + r() * 4;
      const y = 22.6 + r() * 1.6;
      const roof = r() < 0.5 ? RED : "#8a4a36";
      g.fillStyle = p.lit(CREAM);
      g.fillRect(x, y, 6.4, 5);
      poly(g, p.lit(roof), [[x - 0.9, y + 0.2], [x + 2, y - 2.8], [x + 5, y - 2.8], [x + 7.3, y + 0.2]]);
      const off = 21.5 + r() * 3;
      const on = 17.4 + r() * 1.2;
      const awake = (hour > on && hour < off) || (off > 24 && hour < off - 24) || (hour > 4.8 + r() && hour < 6.2);
      g.fillStyle = awake ? WARM : p.lit("#5a6b74");
      g.fillRect(x + 1.2, y + 1.3, 1.4, 1.6);
      g.fillRect(x + 3.9, y + 1.3, 1.4, 1.6);
    }
  }

  function ground(g, a, w, p) {
    g.fillStyle = p.ground;
    g.fillRect(0, RAIL + 0.6, w, 6);
    g.fillStyle = p.nearD;
    g.fillRect(0, RAIL + 2.4, w, 4);
    if (!a.river) return;
    const { from, to } = a.river;
    g.fillStyle = p.water;
    g.fillRect(from, RAIL + 0.6, to - from, 6);
    g.fillStyle = globalThis.TrainLight.blend(p.water, CREAM, 0.35);
    const r = seeded(5);
    for (let i = 0; i < (to - from) / 6; i++) g.fillRect(from + r() * (to - from - 8), 27.4 + r() * 4, 3 + r() * 5, 0.5);
  }

  /** Cầu đá nhiều vòm. Vẽ ở lớp trước tàu một chút: lan can che chân bánh xe. */
  function viaduct(g, a, p) {
    if (!a.river) return;
    const { from, to } = a.river;
    const n = Math.max(3, Math.round((to - from) / 13));
    const span = (to - from) / n;
    g.fillStyle = p.stone;
    g.fillRect(from - 2, RAIL, to - from + 4, 1.5);
    g.beginPath();
    g.rect(from - 2, RAIL + 1.2, to - from + 4, 4.6);
    for (let i = 0; i < n; i++) {
      const x = from + i * span + 1;
      const wide = span - 2;
      g.moveTo(x, 32.4);
      g.lineTo(x, RAIL + 5);
      g.quadraticCurveTo(x, RAIL + 2, x + wide / 2, RAIL + 2);
      g.quadraticCurveTo(x + wide, RAIL + 2, x + wide, RAIL + 5);
      g.lineTo(x + wide, 32.4);
      g.closePath();
    }
    g.fill("evenodd");
    g.fillStyle = globalThis.TrainLight.blend(p.stone, p.ground, 0.45);
    for (let i = 0; i <= n; i++) g.fillRect(from + i * span + 0.2, RAIL + 1.5, 0.8, 5);
  }

  function station(g, a, p, name) {
    // Nhà ga có đèn riêng nên tối vẫn giữ được màu ấm.
    const light = p.closeUp;
    const x = a.station;
    const wall = light(CREAM);
    const shade = light("#d9b98c");
    const roof = light(RED);
    const deep = light("#8f2d25");
    const on = p.lamp > 0.5;
    const pane = on ? WARM : light("#4f8794");
    g.fillStyle = wall;
    g.fillRect(x - 27, 15.4, 54, 12);
    g.fillStyle = shade;
    g.fillRect(x + 6, 15.4, 21, 12);
    poly(g, roof, [[x - 30, 15.8], [x - 24, 10], [x + 24, 10], [x + 30, 15.8]]);
    poly(g, deep, [[x + 6, 15.8], [x + 6, 10], [x + 24, 10], [x + 30, 15.8]]);
    g.fillStyle = pane;
    for (const dx of [-24, -18.6, -13.2, 10, 15.4, 20.8]) g.fillRect(x + dx, 18, 3, 5);
    // Tháp đồng hồ; kim đồng hồ vẽ riêng theo giờ thật.
    g.fillStyle = wall;
    g.fillRect(x - 5, 4.4, 10, 23);
    g.fillStyle = shade;
    g.fillRect(x + 1.4, 4.4, 3.6, 23);
    poly(g, roof, [[x - 6.2, 4.6], [x, 0.8], [x + 6.2, 4.6]]);
    poly(g, deep, [[x + 0.6, 4.6], [x, 0.8], [x + 6.2, 4.6]]);
    g.fillStyle = on ? WARM : light("#2f4a52");
    g.beginPath();
    g.arc(x, 19.6, 2.4, Math.PI, 0);
    g.rect(x - 2.4, 19.6, 4.8, 8);
    g.fill();
    if (name) {
      g.font = `700 7px ${FACE}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      const wide = Math.min(52, g.measureText(name).width + 5);
      // Biển tên nằm trên mái, bên trái tháp nếu đủ chỗ, không thì ngay dưới tháp.
      const cx = wide < 26 ? x - 18.5 : x;
      const cy = wide < 26 ? 12.6 : 14.2;
      g.fillStyle = light("#1f3f4d");
      g.fillRect(cx - wide / 2, cy - 3.8, wide, 7.6);
      g.fillStyle = on ? "#fff0c9" : light("#fff7e2");
      g.fillText(name, cx, cy + 0.3, wide - 3);
      g.textAlign = "left";
    }
  }

  function platform(g, a, p) {
    const { from, to } = a.platform;
    g.fillStyle = p.lit("#cdb58c");
    g.fillRect(from, 28.6, to - from, 3.4);
    g.fillStyle = p.lit(CREAM);
    g.fillRect(from, 28.2, to - from, 0.9);
    if (p.lamp > 0.3) {
      // Vũng sáng dưới các cột đèn.
      g.fillStyle = WARM;
      g.globalAlpha = 0.28 * p.lamp;
      for (const x of lampPosts(a)) {
        g.beginPath();
        g.ellipse(x, 29.6, 9, 1.6, 0, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
    }
  }
  const lampPosts = (a) => [a.platform.from + 8, a.platform.to - 8];

  function lamps(g, a, p) {
    for (const x of lampPosts(a)) {
      g.fillStyle = p.lit("#23404a");
      g.fillRect(x - 0.4, 17, 0.8, 11.6);
      g.fillRect(x - 1.8, 16.6, 3.6, 0.8);
      g.fillStyle = p.lamp > 0.3 ? "#fff0b8" : p.lit(CREAM);
      g.beginPath();
      g.arc(x, 15.3, 1.6, 0, TAU);
      g.fill();
      if (p.lamp > 0.3) {
        g.globalAlpha = 0.22 * p.lamp;
        g.beginPath();
        g.arc(x, 15.3, 4, 0, TAU);
        g.fill();
        g.globalAlpha = 1;
      }
    }
  }

  /** Đồi có cửa hầm ở mép trái, che lên tàu để tàu chui ra từ trong núi. */
  function tunnel(g, w, p) {
    if (w < 230) return;
    g.fillStyle = p.midD;
    g.beginPath();
    g.moveTo(0, 32);
    g.lineTo(0, 11.5);
    g.bezierCurveTo(10, 10.5, 19, 14, 27, 28);
    g.lineTo(28, 32);
    g.fill();
    g.fillStyle = p.midL;
    g.beginPath();
    g.moveTo(0, 11.5);
    g.bezierCurveTo(10, 10.5, 19, 14, 27, 28);
    g.bezierCurveTo(18, 18, 10, 14.5, 0, 15.5);
    g.fill();
    g.fillStyle = p.stone;
    g.fillRect(16.6, 15, 2, 17);
    g.fillRect(15.6, 14, 4, 1.6);
  }

  function backdrop(g, a, p, hour, name) {
    sky(g, a.width, p, hour);
    mountains(g, a.width, p);
    hills(g, a.width, p.midL, p.midD, 21, 34, 3);
    village(g, a, a.width, p, hour);
    woods(g, a, a.width, p);
    ground(g, a, a.width, p);
    station(g, a, p, name);
    g.fillStyle = p.lit("#7d6a58");
    g.fillRect(0, RAIL, a.width, 0.7);
  }

  function foreground(g, a, p) {
    viaduct(g, a, p);
    platform(g, a, p);
    lamps(g, a, p);
    tunnel(g, a.width, p);
  }

  globalThis.TrainLand = { RAIL, CREAM, RED, WARM, FACE, seeded, plan, backdrop, foreground };
})();
