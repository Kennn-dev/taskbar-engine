// Đất sét: mọi hình đều là cục đất có sáng tối, vết ngón tay và mép hơi méo. Đơn vị là "u": taskbar cao 32 u.
// Mỗi bộ phận nặn sẵn ba bản hơi khác nhau; đổi bản theo nhịp thì đất "sống" như phim hoạt hình đất sét.
(function () {
  "use strict";
  const TAU = Math.PI * 2;
  const VARIANTS = 3;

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

  /** Đường viền trơn qua các điểm, mép xê dịch chút ít cho giống nặn tay. */
  function smooth(ctx, points, rnd, wobble = 0.22) {
    const p = points.map(([x, y]) => [x + (rnd() - 0.5) * 2 * wobble, y + (rnd() - 0.5) * 2 * wobble]);
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    ctx.beginPath();
    ctx.moveTo(...mid(p.at(-1), p[0]));
    p.forEach((q, i) => ctx.quadraticCurveTo(...q, ...mid(q, p[(i + 1) % p.length])));
    ctx.closePath();
  }

  const oval = (x, y, rx, ry, n = 10, turn = 0) =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU;
      const [ox, oy] = [Math.cos(a) * rx * 1.05, Math.sin(a) * ry * 1.05];
      return [x + ox * Math.cos(turn) - oy * Math.sin(turn), y + ox * Math.sin(turn) + oy * Math.cos(turn)];
    });

  /**
   * Tô đất cho đường viền đang mở. `b` là khung {x, y, rx, ry} để đặt sáng tối;
   * `decor` vẽ hoa văn lên mặt đất, trước lớp sáng tối.
   */
  function fill(ctx, color, b, rnd, decor) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.fill();
    // Viền sẫm cùng màu, để hình tách khỏi cả nền sáng lẫn nền tối.
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = shade(color, 0.48);
    ctx.stroke();
    ctx.clip();
    decor?.(ctx);
    const dark = ctx.createRadialGradient(b.x - b.rx * 0.3, b.y - b.ry * 0.45, Math.min(b.rx, b.ry) * 0.4, b.x - b.rx * 0.1, b.y - b.ry * 0.2, Math.max(b.rx, b.ry) * 1.35);
    dark.addColorStop(0, "rgba(40, 15, 30, 0)");
    dark.addColorStop(0.6, "rgba(40, 15, 30, 0.1)");
    dark.addColorStop(1, "rgba(40, 15, 30, 0.5)");
    ctx.fillStyle = dark;
    ctx.fillRect(b.x - b.rx * 2, b.y - b.ry * 2, b.rx * 4, b.ry * 4);
    const light = ctx.createRadialGradient(b.x - b.rx * 0.35, b.y - b.ry * 0.55, 0, b.x - b.rx * 0.35, b.y - b.ry * 0.55, Math.max(b.rx, b.ry) * 0.75);
    light.addColorStop(0, "rgba(255, 255, 255, 0.5)");
    light.addColorStop(0.35, "rgba(255, 255, 255, 0.2)");
    light.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = light;
    ctx.fillRect(b.x - b.rx * 2, b.y - b.ry * 2, b.rx * 4, b.ry * 4);
    // Vết ngón tay: vài cung mờ lõm vào.
    if (b.rx > 3) {
      ctx.lineWidth = 0.45;
      for (let i = 0; i < 3; i++) {
        const [x, y, r] = [b.x + (rnd() - 0.3) * b.rx, b.y + (rnd() - 0.2) * b.ry, 1 + rnd() * 1.6];
        const a = rnd() * TAU;
        ctx.beginPath();
        ctx.arc(x, y, r, a, a + 1.7);
        ctx.strokeStyle = "rgba(40, 15, 30, 0.16)";
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + 0.35, y + 0.4, r, a, a + 1.7);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function lump(ctx, x, y, rx, ry, color, rnd, { turn = 0, decor, wobble } = {}) {
    smooth(ctx, oval(x, y, rx, ry, 10, turn), rnd, wobble);
    fill(ctx, color, { x, y, rx, ry }, rnd, decor);
  }

  // ---- Gà: từng bộ phận, quay phải, gốc toạ độ là khớp của bộ phận đó ------------------

  const COATS = [
    { body: "#c9713a", wing: "#a9562a", tail: "#7d3f2a", neck: "#dd8a48", lid: "#e9a566" },
    { body: "#f4ead8", wing: "#e2d2b8", tail: "#d6c3a6", neck: "#fbf4e6", lid: "#f3dcc4" },
    { body: "#4b5568", wing: "#39414f", tail: "#2c3340", neck: "#5d6980", lid: "#8a94a8", fleck: "#dfe6f0" },
  ];
  const RED = "#e0413a";
  const ORANGE = "#f2a03a";

  const flecks = (color, rnd, n, rx, ry) =>
    color &&
    ((ctx) => {
      ctx.fillStyle = color;
      for (let i = 0; i < n; i++) {
        ctx.beginPath();
        ctx.ellipse((rnd() * 2 - 1) * rx, (rnd() * 2 - 1) * ry, 0.75, 0.55, rnd() * 3, 0, TAU);
        ctx.fill();
      }
    });

  const PARTS = {
    // Gốc ở giữa thân.
    body: { box: [-11, -9, 22, 18], draw(ctx, c, rnd) {
      const shape = [[-9.4, -3.4], [-6.6, -5.6], [-1, -5.8], [4.6, -6.4], [8.6, -3.4], [8.8, 1.6], [5.4, 5.6], [-0.6, 6.6], [-6, 4.6], [-9.2, 0.6]];
      smooth(ctx, shape, rnd);
      fill(ctx, c.body, { x: 0, y: 0, rx: 9, ry: 6.4 }, rnd, flecks(c.fleck, dice(5), 16, 8, 6));
    } },
    // Gốc ở chỗ cắm vào thân, ba sợi lông xòe.
    tail: { box: [-10, -11, 13, 15], draw(ctx, c, rnd) {
      lump(ctx, -3.4, -0.6, 4.4, 1.9, shade6(c.tail, 0.9), rnd, { turn: 0.25 });
      lump(ctx, -3.6, -3, 4.8, 2, c.tail, rnd, { turn: 0.75 });
      lump(ctx, -1.8, -4.4, 4.6, 1.9, shade6(c.tail, 1.12), rnd, { turn: 1.25 });
    } },
    // Gốc ở vai.
    wing: { box: [-10, -4, 13, 11], draw(ctx, c, rnd) {
      smooth(ctx, [[1.4, -1.6], [1.2, 2], [-2, 4.2], [-5, 4.4], [-8.4, 2.6], [-6.4, 0.6], [-4, -1.4], [-1, -2.6]], rnd, 0.18);
      fill(ctx, c.wing, { x: -3, y: 0.8, rx: 5, ry: 3.4 }, rnd, flecks(c.fleck, dice(9), 7, 6, 4));
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = "rgba(40, 15, 30, 0.35)";
      for (const [x, y] of [[-3.4, 2.4], [-5.4, 2.2]]) {
        ctx.beginPath();
        ctx.arc(x + 1.4, y - 1, 1.7, 1, 2.6);
        ctx.stroke();
      }
    } },
    // Gốc ở giữa đầu. Mỏ vẽ riêng vì biết há.
    head: { box: [-6, -9, 13, 15], draw(ctx, c, rnd) {
      lump(ctx, -2.2, -3.6, 1.5, 1.5, RED, rnd, { wobble: 0.1 });
      lump(ctx, 0, -4.8, 1.7, 1.9, RED, rnd, { wobble: 0.1 });
      lump(ctx, 2, -3.7, 1.4, 1.4, RED, rnd, { wobble: 0.1 });
      lump(ctx, 0, 0, 3.9, 3.7, c.neck, rnd);
    } },
    wattle: { box: [-2, -1, 4, 5], draw(ctx, c, rnd) {
      lump(ctx, 0, 1.2, 1.05, 1.6, RED, rnd, { wobble: 0.08 });
    } },
    beakTop: { box: [-1, -2, 5, 4], draw(ctx, c, rnd) {
      smooth(ctx, [[-0.4, -1.3], [1.4, -1.1], [3.4, 0.2], [1.4, 0.5], [-0.4, 0.5]], rnd, 0.06);
      fill(ctx, ORANGE, { x: 1, y: -0.4, rx: 1.8, ry: 1 }, rnd);
    } },
    beakLow: { box: [-1, -1, 4, 3], draw(ctx, c, rnd) {
      smooth(ctx, [[-0.4, -0.3], [1.2, -0.3], [2.4, 0.2], [1, 0.8], [-0.4, 0.7]], rnd, 0.05);
      fill(ctx, shade6(ORANGE, 0.85), { x: 1, y: 0.2, rx: 1.4, ry: 0.7 }, rnd);
    } },
  };

  function shade6(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const c = (v) => Math.max(0, Math.min(255, Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k)));
    return `#${[n >> 16, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, "0")).join("")}`;
  }

  // ---- Trứng: gốc ở giữa đáy, cao 10, rộng 8 ------------------------------------------

  const EGG = [[0, -10.4], [2.3, -9.4], [3.7, -6.6], [4.3, -3.6], [3.4, -0.8], [1.4, 0.3], [-1.4, 0.3], [-3.4, -0.8], [-4.3, -3.6], [-3.7, -6.6], [-2.3, -9.4]];

  const dot = (ctx, x, y, r, color) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  };
  const band = (ctx, y, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(-6, y, 12, h);
  };
  const line = (ctx, points, w, color) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.lineJoin = "round";
    ctx.stroke();
  };
  const zig = (y, h = 1.1) => Array.from({ length: 9 }, (_, i) => [-6 + i * 1.5, y + (i % 2 ? h : -h)]);

  /** Màu nền và hoa văn của từng loại. */
  const SKINS = {
    white: ["#f7f2e8"],
    brown: ["#c98a5a"],
    butter: ["#f6d988"],
    sky: ["#8fc7e8"],
    mint: ["#9fdcb8"],
    pink: ["#f4a9bb"],
    slate: ["#8b93a5"],
    speckled: ["#efe2c6", (c) => [[-2, -7, 0.8], [1.6, -8, 0.6], [0.4, -5.4, 1], [2.8, -4.6, 0.8], [-3, -3.6, 1], [-0.6, -2, 0.8], [2, -1.6, 0.9], [-1.4, -9, 0.5]].forEach(([x, y, r]) => dot(c, x, y, r, "#7a5238"))],
    stripes: ["#fff1da", (c) => [[-8.6, "#ef6a5a"], [-5.6, "#3fa7c9"], [-2.6, "#ef6a5a"]].forEach(([y, k]) => band(c, y, 1.5, k))],
    dots: ["#6d5bd0", (c) => [[-1.6, -7.6], [1.8, -6.6], [-3, -4.4], [0.4, -4], [3.4, -3.2], [-1.6, -1.2], [1.8, -0.8]].forEach(([x, y]) => dot(c, x, y, 0.95, "#ffe27a"))],
    zigzag: ["#2fa39a", (c) => { line(c, zig(-6.4), 1.3, "#fff3cf"); line(c, zig(-3), 1.3, "#ffb03f"); }],
    choco: ["#f6dcc0", (c) => {
      c.beginPath();
      c.moveTo(-6, -12);
      c.lineTo(6, -12);
      c.lineTo(6, -5.6);
      c.quadraticCurveTo(3.4, -2.6, 2, -5.4);
      c.quadraticCurveTo(0.6, -7, -0.6, -4.4);
      c.quadraticCurveTo(-2, -1.8, -3, -5);
      c.lineTo(-6, -5);
      c.fillStyle = "#6b3a24";
      c.fill();
      [[-1.4, -8, "#ff8fa8"], [1.2, -8.8, "#8fe0c0"], [1.8, -6.8, "#ffe27a"]].forEach(([x, y, k]) => dot(c, x, y, 0.5, k));
    }],
    heart: ["#fff0ec", (c) => {
      c.beginPath();
      c.moveTo(0, -1.8);
      c.bezierCurveTo(-4.6, -4.6, -2.6, -8, 0, -5.8);
      c.bezierCurveTo(2.6, -8, 4.6, -4.6, 0, -1.8);
      c.fillStyle = "#e8384f";
      c.fill();
    }],
    flower: ["#a7d86b", (c) => {
      for (let i = 0; i < 5; i++) dot(c, Math.cos((i / 5) * TAU - 1.57) * 1.7, -4.5 + Math.sin((i / 5) * TAU - 1.57) * 1.7, 1.15, "#ffffff");
      dot(c, 0, -4.5, 1.05, "#ffb52e");
    }],
    checks: ["#fbf3e2", (c) => {
      c.fillStyle = "#33303c";
      for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) if ((i + j) % 2) c.fillRect(-4.8 + i * 1.7, -11 + j * 1.7, 1.7, 1.7);
    }],
    swirl: ["#fff4f6", (c) => {
      c.beginPath();
      for (let a = 0; a < 15; a += 0.3) c.lineTo(Math.cos(a) * a * 0.36, -4.6 + Math.sin(a) * a * 0.42);
      c.lineWidth = 1.15;
      c.strokeStyle = "#f0528a";
      c.stroke();
    }],
    gold: ["#f5b921", (c) => { line(c, [[-3, -3], [-2.6, -6.6], [-1.4, -8.6]], 0.9, "#fff6c4"); dot(c, 2, -3, 0.5, "#fff6c4"); }],
    melon: ["#3f9a48", (c) => {
      for (const x of [-3.2, -1.1, 1.1, 3.2]) line(c, [[x * 0.5, -11], [x + 0.35, -7.4], [x - 0.3, -4.4], [x * 0.9, 0]], 0.95, "#1d5a30");
    }],
    ladybug: ["#e23a30", (c) => {
      c.fillStyle = "#26222b";
      c.fillRect(-6, -12, 12, 3.9);
      c.fillRect(-0.35, -9, 0.7, 10);
      [[-2.2, -6], [2.2, -6], [-2.2, -2.6], [2.2, -2.6]].forEach(([x, y]) => dot(c, x, y, 1.05, "#26222b"));
      dot(c, -1.2, -9.3, 0.6, "#fff");
      dot(c, 1.2, -9.3, 0.6, "#fff");
    }],
    planet: ["#5a4bb8", (c) => {
      band(c, -8.2, 1.1, "#8f7be0");
      band(c, -2.6, 1.3, "#3e3390");
      line(c, [[-5.4, -3.2], [0, -5], [5.4, -6.8]], 1.7, "#ffcf6b");
      line(c, [[-5.4, -3.2], [0, -5], [5.4, -6.8]], 0.5, "#c98a2e");
    }],
    ball: ["#f8f6f0", (c) => {
      const five = (x, y, r) => {
        c.beginPath();
        for (let i = 0; i < 5; i++) c.lineTo(x + Math.cos((i / 5) * TAU - 1.57) * r, y + Math.sin((i / 5) * TAU - 1.57) * r);
        c.fillStyle = "#2b2833";
        c.fill();
      };
      five(0, -4.8, 1.75);
      [[-3.9, -7.2], [3.9, -7.2], [-3.4, -1], [3.4, -1], [0, -10.6]].forEach(([x, y]) => { five(x, y, 1.5); line(c, [[0, -4.8], [x, y]], 0.4, "#2b2833"); });
    }],
    rainbow: ["#f2584e", (c) => ["#f7943c", "#f9d648", "#5cc46a", "#3f9fe0", "#8a5fd0"].forEach((k, i) => band(c, -8.4 + i * 1.75, i === 4 ? 4 : 1.8, k))],
    moon: ["#26305e", (c) => {
      dot(c, -0.2, -4.6, 2.5, "#ffeaa3");
      dot(c, 1.1, -5.3, 2.1, "#26305e");
      [[-2.4, -8], [2.4, -7.8], [2.8, -2.2], [-2.8, -1.4]].forEach(([x, y]) => dot(c, x, y, 0.42, "#ffffff"));
    }],
    sunrise: ["#ff9f6e", (c) => {
      band(c, -12, 4, "#f7768a");
      band(c, -3, 4, "#3f7fb8");
      dot(c, 0, -3.2, 2.3, "#ffe36b");
      band(c, -3, 4, "#3f7fb8");
      line(c, [[-3, -1.6], [3, -1.6]], 0.5, "#ffe9b0");
    }],
  };

  function drawEgg(ctx, kind, rnd) {
    const [color, decor] = SKINS[kind];
    smooth(ctx, EGG, rnd, 0.12);
    fill(ctx, color, { x: 0, y: -4.8, rx: 4.2, ry: 5.2 }, rnd, decor);
  }

  /** Chỗ của quả chưa gặp: một vết lõm hình trứng. */
  function drawDent(ctx) {
    smooth(ctx, EGG, dice(3), 0);
    ctx.fillStyle = "rgba(45, 18, 12, 0.42)";
    ctx.fill();
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = "rgba(255, 225, 195, 0.35)";
    ctx.stroke();
  }

  /** Ba lớp của giỏ: sau, và trước (trứng nằm giữa). Gốc ở giữa đáy, rộng 20. */
  function drawBasket(ctx, front, rnd) {
    const straw = ["#d9a45a", "#c68d45", "#b67a38"];
    if (!front) {
      ctx.beginPath();
      ctx.moveTo(-8, -10);
      ctx.bezierCurveTo(-8, -29, 8, -29, 8, -10);
      ctx.lineCap = "round";
      ctx.lineWidth = 3;
      ctx.strokeStyle = shade(straw[2], 0.5);
      ctx.stroke();
      ctx.lineWidth = 1.9;
      ctx.strokeStyle = straw[1];
      ctx.stroke();
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = "rgba(255, 240, 210, 0.6)";
      ctx.stroke();
      lump(ctx, 0, -10, 9.4, 2.4, shade6(straw[2], 0.6), rnd);
      return;
    }
    [[-2, 7.2, 2], [-5.2, 8.4, 2.1], [-8.6, 9.6, 2.2]].forEach(([y, rx, ry], i) => lump(ctx, 0, y, rx, ry, straw[2 - i], rnd, {
      decor: (c) => {
        for (let x = -10; x < 11; x += 2.6) line(c, [[x + (i % 2) * 1.3, y - 2.4], [x + 1.2 + (i % 2) * 1.3, y + 2.4]], 0.55, "rgba(70, 35, 15, 0.4)");
      },
    }));
  }

  /** Nền cỏ: một dải đất thấp có vài nhúm cỏ và hoa. */
  function drawGround(ctx, width) {
    const rnd = dice(42);
    const points = [[0, 1.4]];
    for (let x = 8; x < width - 4; x += 11 + rnd() * 6) points.push([x, -0.4 + rnd() * 1.3]);
    points.push([width - 1, 1.4], [width - 1, 5], [0, 5]);
    smooth(ctx, points, rnd, 0);
    fill(ctx, "#6fae4a", { x: width / 2, y: 1.5, rx: width / 2, ry: 3 }, () => 0.5);
    for (let x = 14; x < width - 10; x += 17 + rnd() * 22) {
      for (const lean of [-1.3, 0.2, 1.5]) {
        ctx.beginPath();
        ctx.moveTo(x, 1.6);
        ctx.quadraticCurveTo(x + lean * 0.3, -1, x + lean * 1.2, -2.6 - rnd() * 1.2);
        ctx.lineCap = "round";
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#3d7a34";
        ctx.stroke();
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = "#8fd05a";
        ctx.stroke();
      }
      if (rnd() < 0.45) lump(ctx, x + 5, 0, 1.3, 1.2, ["#ffd34d", "#ff8fa8", "#ffffff"][Math.floor(rnd() * 3)], rnd, { wobble: 0.05 });
    }
  }

  /** Khay đất nung đựng bộ sưu tập. */
  function drawSlab(ctx, w, h) {
    ctx.beginPath();
    ctx.roundRect(0.6, 0.6, w - 1.2, h - 1.2, 5);
    fill(ctx, "#b4583a", { x: w * 0.4, y: h * 0.5, rx: w * 0.62, ry: h * 0.8 }, dice(8));
    ctx.beginPath();
    ctx.roundRect(1.6, 1.6, w - 3.2, h - 3.2, 4);
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = "rgba(255, 215, 180, 0.4)";
    ctx.stroke();
  }

  /** Kho hình đã nặn sẵn, theo cỡ `k` pixel mỗi u. */
  function createStore(k, makeCanvas) {
    const kept = new Map();
    const make = (key, [x, y, w, h], scale, draw) => {
      let s = kept.get(key);
      if (!s) {
        const c = makeCanvas();
        c.width = Math.ceil(w * k * scale) + 2;
        c.height = Math.ceil(h * k * scale) + 2;
        const ctx = c.getContext("2d");
        ctx.setTransform(k * scale, 0, 0, k * scale, -x * k * scale + 1, -y * k * scale + 1);
        draw(ctx);
        s = { c, x: x - 1 / (k * scale), y: y - 1 / (k * scale), w: c.width / (k * scale), h: c.height / (k * scale) };
        kept.set(key, s);
      }
      return s;
    };
    const put = (ctx, s) => ctx.drawImage(s.c, s.x, s.y, s.w, s.h);
    return {
      part: (ctx, name, coat, v) => put(ctx, make(`${name}${coat}/${v % VARIANTS}`, PARTS[name].box, 1, (c) => PARTS[name].draw(c, COATS[coat], dice(11 + (v % VARIANTS) * 97)))),
      /** Trứng cao `size` u, gốc ở giữa đáy. */
      egg(ctx, kind, size, v = 0) {
        const z = size / 10.6;
        ctx.save();
        ctx.scale(z, z);
        put(ctx, make(`egg${kind}/${size}/${v % 2}`, [-6, -12, 12, 14], z, (c) => (kind ? drawEgg(c, kind, dice(kind.length * 131 + kind.charCodeAt(0) * 7 + (v % 2) * 31)) : drawDent(c))));
        ctx.restore();
      },
      basket: (ctx, front, v = 0) => put(ctx, make(`basket${front}/${v % VARIANTS}`, [-12, -28, 24, 30], 1, (c) => drawBasket(c, front, dice(51 + (v % VARIANTS) * 7)))),
      ground: (ctx, width) => put(ctx, make(`ground${width}`, [-1, -6, width + 2, 12], 1, (c) => drawGround(c, width))),
      slab: (ctx, w, h) => put(ctx, make(`slab${w}/${h}`, [0, 0, w, h], 1, (c) => drawSlab(c, w, h))),
    };
  }

  globalThis.HenClay = { createStore, COATS, SKINS, RED, ORANGE, shade, shade6, dice, lump };
})();
