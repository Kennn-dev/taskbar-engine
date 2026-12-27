// Vẽ bể cá kiểu giấy cắt nhiều lớp: mỗi mảnh có bóng đổ và mép giấy sáng.
// Cảnh đứng yên được dựng sẵn thành ảnh; cá, rong và mồi vẽ lại từng khung theo khớp.
(function () {
  "use strict";

  const TAU = Math.PI * 2;
  const lerp = (a, b, t) => a + (b - a) * t;

  /** Từ lớp xa tới lớp gần. `sheets`: nước, đồi xa, đồi giữa, cát. */
  const THEMES = {
    day: {
      water: ["#c9efe6", "#8fd6d2"], shaft: "rgba(255,255,255,0.32)", sheets: ["#6cc3c6", "#3f9fb0", "#f2d9a6"],
      wave: ["#eafaf4", "#5cb8c4"], plants: ["#3d8f86", "#2f7a5f", "#7fae4a"], coral: ["#e8697a", "#f5a65b", "#a86bb0"],
      rock: "#7a6f8f", frame: "#fbf3e3", tint: null,
    },
    dusk: {
      water: ["#ffd9a8", "#f39b86"], shaft: "rgba(255,240,200,0.34)", sheets: ["#d9728a", "#93508f", "#5f3b78"],
      wave: ["#fff0d2", "#e8806f"], plants: ["#74427f", "#4c2f6b", "#b2577f"], coral: ["#ff9b6a", "#ffd07a", "#d95a86"],
      rock: "#46305f", frame: "#fff1dc", tint: "rgba(120,40,80,0.10)",
    },
    night: {
      water: ["#35508f", "#22386f"], shaft: "rgba(190,215,255,0.13)", sheets: ["#1d3167", "#172552", "#2c2a56"],
      wave: ["#8fa8dc", "#2a4384"], plants: ["#1f4a68", "#1a3c50", "#365f66"], coral: ["#8a4a86", "#b07a62", "#5a4a94"],
      rock: "#1c1b40", frame: "#cfd3ea", tint: "rgba(20,24,80,0.26)",
    },
  };

  const FISH = {
    gold: {
      top: [0.4, 2.3, 3.3, 3.5, 3, 2.1, 1.2, 0.7], bottom: [0.5, 2, 3.3, 3.7, 3.2, 2, 1.1, 0.7],
      body: "#f26a2e", back: "#d94e22", belly: "#ffc27a", fin: "#ff9d4d", tail: 6.2, fork: 4.8, dorsal: [0.25, 0.75, 2.6], anal: [0.62, 0.85, 1.8],
    },
    clown: {
      top: [0.7, 2, 2.6, 2.7, 2.4, 1.8, 1.2, 0.9], bottom: [0.7, 1.9, 2.5, 2.7, 2.4, 1.8, 1.2, 0.9],
      body: "#ff7a1f", back: "#e85f12", belly: "#ff9d4a", fin: "#ff8f33", tail: 3, fork: 2.3, dorsal: [0.25, 0.85, 1.5], anal: [0.6, 0.85, 1.3], bands: [[0.2, 0.31], [0.5, 0.63], [0.86, 0.95]], band: "#fffaf0", edge: "#33283f",
    },
    angel: {
      top: [0.4, 2.2, 4, 4.7, 4.2, 2.8, 1.4, 0.8], bottom: [0.4, 2.1, 3.9, 4.7, 4.2, 2.8, 1.4, 0.8],
      body: "#f6e7b4", back: "#e9cf83", belly: "#fff7dd", fin: "#e6c66f", tail: 3.6, fork: 2.8, sweep: 5, bands: [[0.12, 0.2], [0.4, 0.52], [0.8, 0.9]], band: "#3f3a5c",
    },
    cat: {
      top: [0.7, 1.9, 2.4, 2.3, 1.9, 1.4, 1, 0.7], bottom: [0.8, 1.4, 1.5, 1.4, 1.2, 1, 0.8, 0.6],
      body: "#8b6a7d", back: "#6e5068", belly: "#d9bfae", fin: "#a5808d", tail: 4, fork: 2.4, dorsal: [0.28, 0.5, 2.6], dots: true, whiskers: true,
    },
    puffer: {
      top: [0.8, 2.2, 2.9, 2.9, 2.3, 1.5, 0.9, 0.6], bottom: [0.8, 2, 2.9, 3, 2.4, 1.5, 0.9, 0.6],
      body: "#f2c531", back: "#c99720", belly: "#fff6d8", fin: "#e0a92a", tail: 2.6, fork: 1.6, dorsal: [0.66, 0.84, 1.4], anal: [0.68, 0.84, 1.2], dots: true, spines: true,
    },
    neon: {
      top: [0.3, 0.9, 1.15, 1.1, 0.9, 0.7, 0.5, 0.4], bottom: [0.3, 0.9, 1.15, 1.1, 0.9, 0.7, 0.5, 0.4],
      body: "#e9f3f2", back: "#1fa3c9", belly: "#e9473f", fin: "#bfe0e6", tail: 1.9, fork: 1.5, small: true,
    },
  };

  const BAITS = ["#e8503a", "#ffd24a", "#fff4dc"];

  function seeded(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Giờ nào dùng giấy màu nào. */
  function themeAt(hour) {
    if (hour >= 6 && hour < 16.5) return "day";
    return (hour >= 16.5 && hour < 19) || (hour >= 5 && hour < 6) ? "dusk" : "night";
  }

  function createPainter(newCanvas) {
    let still = null; // { key, back, wave: [ảnh, ảnh], front }

    // ---- Phần đứng yên -----------------------------------------------------------

    function layer(w, h, k) {
      const c = newCanvas();
      c.width = Math.max(1, Math.ceil(w * k));
      c.height = Math.max(1, Math.ceil(h * k));
      const g = c.getContext("2d");
      g.scale(k, k);
      return [c, g];
    }

    /** Dán một mảnh giấy: bóng mềm phía dưới, rồi viền sáng ở mép cắt. */
    function stick(g, k, color, trace, depth = 1) {
      g.save();
      g.shadowColor = "rgba(10,20,50,0.45)";
      g.shadowBlur = 1.8 * depth * k;
      g.shadowOffsetY = 0.7 * depth * k;
      g.fillStyle = color;
      g.beginPath();
      trace(g);
      g.fill();
      g.restore();
      g.save();
      g.beginPath();
      trace(g);
      g.clip();
      g.strokeStyle = "rgba(255,255,255,0.42)";
      g.lineWidth = 0.7;
      g.beginPath();
      trace(g);
      g.stroke();
      g.restore();
    }

    /** Mép cắt lượn sóng từ trái qua phải rồi khép xuống đáy (hoặc lên trên). */
    const ridge = (W, base, amp, wave, seed, close) => (g) => {
      const at = (x) => base + Math.sin(x / wave + seed) * amp + Math.sin(x / (wave * 0.43) + seed * 2.7) * amp * 0.45;
      g.moveTo(-4, close);
      for (let x = -4; x <= W + 4; x += 2) g.lineTo(x, at(x));
      g.lineTo(W + 4, close);
      g.closePath();
    };

    function grain(g, W, H, k, rnd) {
      // Thớ giấy: các sợi ngắn rất nhạt, đủ thấy khi nhìn gần.
      g.lineWidth = Math.max(0.25, 0.8 / k);
      for (let i = 0; i < (W * H) / 9; i++) {
        const [x, y, a] = [rnd() * W, rnd() * H, rnd() * TAU];
        g.strokeStyle = rnd() < 0.5 ? "rgba(255,255,255,0.13)" : "rgba(30,20,60,0.09)";
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * 1.8, y + Math.sin(a) * 0.8);
        g.stroke();
      }
    }

    const arch = (x, s) => (g) => {
      // Cổng đá có lỗ chui qua.
      g.moveTo(x - 9 * s, 30);
      g.quadraticCurveTo(x - 10 * s, 18 - 3 * s, x - 3 * s, 16 - 2 * s);
      g.quadraticCurveTo(x + 7 * s, 13 - 2 * s, x + 9 * s, 21);
      g.lineTo(x + 11 * s, 30);
      g.closePath();
      g.moveTo(x + 5 * s, 30);
      g.quadraticCurveTo(x + 5.4 * s, 20, x, 20);
      g.quadraticCurveTo(x - 5 * s, 20.6, x - 4.6 * s, 30);
      g.closePath();
    };

    /** San hô: cành tròn đầu mọc từ một gốc. */
    const coral = (x, y, s, rnd) => {
      const arms = [];
      for (let i = -2; i <= 2; i++) arms.push([i * 0.42 + (rnd() - 0.5) * 0.2, (4.2 + rnd() * 3 - Math.abs(i) * 0.7) * s]);
      return (g) => {
        for (const [a, l] of arms) {
          const [ex, ey] = [x + Math.sin(a) * l, y - Math.cos(a) * l];
          const [nx, ny] = [Math.cos(a) * 0.75 * s, Math.sin(a) * 0.75 * s];
          g.moveTo(x - nx, y - ny);
          g.lineTo(ex - nx, ey - ny);
          g.arc(ex, ey, 0.75 * s, a + Math.PI, a + TAU);
          g.lineTo(x + nx, y + ny);
          g.closePath();
        }
      };
    };

    const fan = (x, y, r) => (g) => {
      const n = 7;
      g.moveTo(x - 0.7, y);
      for (let i = 0; i <= n; i++) {
        const a = lerp(-2.75, -0.4, i / n);
        const b = lerp(-2.75, -0.4, (i + 0.5) / n);
        g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        if (i < n) g.lineTo(x + Math.cos(b) * r * 0.86, y + Math.sin(b) * r * 0.86);
      }
      g.lineTo(x + 0.7, y);
      g.closePath();
    };

    function build(W, H, k, name, homes) {
      const T = THEMES[name];
      const rnd = seeded(77);
      const [back, g] = layer(W, H, k);
      const fill = g.createLinearGradient(0, 0, 0, H);
      fill.addColorStop(0, T.water[0]);
      fill.addColorStop(1, T.water[1]);
      g.fillStyle = fill;
      g.fillRect(0, 0, W, H);
      g.fillStyle = T.shaft;
      for (let x = 12; x < W + 20; x += 30 + rnd() * 30) {
        const w = 4 + rnd() * 8;
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x + w, 0);
        g.lineTo(x + w * 1.5 - 13, H);
        g.lineTo(x - 15, H);
        g.fill();
      }
      stick(g, k, T.sheets[0], ridge(W, 20.5, 2.6, 17, 1.3, H + 4), 1);
      for (let x = W * 0.55; x < W; x += 170) stick(g, k, T.rock, arch(x, 0.95), 1);
      stick(g, k, T.sheets[1], ridge(W, 25, 1.9, 11, 4.2, H + 4), 1.1);
      grain(g, W, H, k, rnd);

      // Lớp trước: cát, san hô, đá. Cá bơi giữa hai lớp.
      const [front, f] = layer(W, H, k);
      for (let x = 20 + rnd() * 20; x < W - 6; x += 38 + rnd() * 34) {
        if (homes.some((h) => Math.abs(h - x) < 12)) continue;
        const color = T.coral[Math.floor(rnd() * 3)];
        if (rnd() < 0.5) stick(f, k, color, coral(x, 30, 0.72 + rnd() * 0.25, rnd), 0.8);
        else stick(f, k, color, fan(x, 30.5, 5.5 + rnd() * 2.5), 0.8);
      }
      const sand = ridge(W, 29.3, 0.8, 9, 0.6, H + 4);
      stick(f, k, T.sheets[2], sand, 1);
      f.save();
      f.beginPath();
      sand(f);
      f.clip();
      grain(f, W, H, k, rnd);
      f.restore();

      // Hai dải sóng lặp theo chu kỳ, mỗi khung chỉ việc dán lệch đi.
      const wave = [[4.6, 7, 1.25, T.wave[1]], [2.6, 9.5, 1.15, T.wave[0]]].map(([base, period, amp, color]) => {
        const [c, w] = layer(W + period * 2, 9, k);
        stick(w, k, color, (p) => {
          p.moveTo(-4, -4);
          for (let x = -4; x <= W + period * 2 + 4; x += period) {
            // Vảy sóng: cung tròn nối nhau, mũi nhọn hướng xuống như mép giấy cắt răng.
            p.lineTo(x, base - amp);
            p.quadraticCurveTo(x + period / 2, base + amp * 1.7, x + period, base - amp);
          }
          p.lineTo(W + period * 2 + 4, -4);
          p.closePath();
        }, 0.9);
        return { img: c, period };
      });
      return { back, front, wave };
    }

    // ---- Rong và hải quỳ ---------------------------------------------------------

    let plants = [];
    let plantKey = "";

    function sow(W, homes) {
      const key = `${W}|${homes}`;
      if (key === plantKey) return;
      plantKey = key;
      const rnd = seeded(5);
      plants = [];
      for (let x = 6; x < W - 4; x += 9 + rnd() * 17) {
        if (homes.some((h) => Math.abs(h - x) < 10)) continue;
        plants.push({ x, tall: 9 + rnd() * 10, tone: Math.floor(rnd() * 3), phase: rnd() * 6, leafy: rnd() < 0.6, front: rnd() < 0.3 });
      }
    }

    /** Rong lá: mỗi đốt cong thêm một chút, lá so le hai bên và vẫy riêng. */
    function weed(g, p, t, T, slow) {
      const n = Math.max(3, Math.round(p.tall / 2.6));
      const seg = p.tall / n;
      let [x, y, a] = [p.x, 30, Math.sin(t * 0.7 * slow + p.phase) * 0.12];
      const spine = [[x, y, a]];
      for (let i = 1; i <= n; i++) {
        a += Math.sin(t * 1.15 * slow + p.phase - i * 0.75) * 0.13;
        x += Math.sin(a) * seg;
        y -= Math.cos(a) * seg;
        spine.push([x, y, a]);
      }
      const paint = (ox, oy) => {
        g.beginPath();
        if (p.leafy) {
          for (let i = 1; i <= n; i++) {
            const [sx, sy, sa] = spine[i];
            const size = 3.6 * (1 - i / (n + 4));
            for (const side of i === n ? [0] : [-1, 1]) {
              const b = sa + side * (0.95 + Math.sin(t * 1.6 * slow + p.phase + i + side) * 0.14);
              const [lx, ly] = [sx + Math.sin(b) * size, sy - Math.cos(b) * size];
              const [nx, ny] = [Math.cos(b) * size * 0.3, Math.sin(b) * size * 0.3];
              const [mx, my] = [(sx + lx) / 2, (sy + ly) / 2];
              g.moveTo(sx + ox, sy + oy);
              g.quadraticCurveTo(mx - nx * 1.6 + ox, my - ny * 1.6 + oy, lx + ox, ly + oy);
              g.quadraticCurveTo(mx + nx * 1.6 + ox, my + ny * 1.6 + oy, sx + ox, sy + oy);
            }
          }
          g.moveTo(spine[0][0] - 0.35 + ox, 30);
          for (const [sx, sy] of spine) g.lineTo(sx - 0.3 + ox, sy + oy);
          for (let i = n; i >= 0; i--) g.lineTo(spine[i][0] + 0.3 + ox, spine[i][1] + oy);
        } else {
          // Rong dải: thon dần, mép lượn.
          const w = (i) => 1.5 * (1 - i / (n + 0.4)) + 0.2;
          g.moveTo(spine[0][0] - w(0) + ox, 30);
          for (let i = 1; i <= n; i++) g.lineTo(spine[i][0] - w(i) * (i % 2 ? 1.35 : 0.7) + ox, spine[i][1] + oy);
          for (let i = n; i >= 0; i--) g.lineTo(spine[i][0] + w(i) * (i % 2 ? 0.7 : 1.35) + ox, spine[i][1] + oy);
        }
        g.fill();
      };
      g.fillStyle = "rgba(10,20,50,0.28)";
      paint(0.6, 0.6);
      g.fillStyle = T.plants[p.tone];
      paint(0, 0);
    }

    /** Hải quỳ: nhà của cá hề, xúc tu đung đưa lệch pha. */
    function anemone(g, x, t, T, slow) {
      g.lineCap = "round";
      for (const pass of [0, 1]) {
        for (let i = -4; i <= 4; i++) {
          const a = i * 0.2 + Math.sin(t * 1.4 * slow + i * 0.9) * 0.2;
          const b = a + Math.sin(t * 1.4 * slow + i * 0.9 - 0.9) * 0.4;
          const l = 4.4 - Math.abs(i) * 0.22;
          const [mx, my] = [x + i * 0.75 + Math.sin(a) * l * 0.6, 28 - Math.cos(a) * l * 0.6];
          const [ex, ey] = [mx + Math.sin(b) * l * 0.6, my - Math.cos(b) * l * 0.6];
          const o = pass ? 0 : 0.55;
          g.strokeStyle = pass ? (i % 2 ? T.coral[0] : T.coral[2]) : "rgba(10,20,50,0.28)";
          g.lineWidth = 1.15;
          g.beginPath();
          g.moveTo(x + i * 0.75 + o, 29 + o);
          g.quadraticCurveTo(mx + o, my + o, ex + o, ey + o);
          g.stroke();
          if (pass) {
            g.fillStyle = "#ffe3d0";
            g.beginPath();
            g.arc(ex, ey, 0.55, 0, TAU);
            g.fill();
          }
        }
      }
    }

    // ---- Cá ----------------------------------------------------------------------

    /** Xương sống lúc này: điểm, pháp tuyến và độ "nghiêng về phía người xem". */
    function bones(f, tank) {
      const S = FISH[f.kind];
      const n = tank.NODES;
      const seg = (f.k.len * f.size) / (n - 1);
      const vigor = Math.min(1, 0.4 + Math.abs(f.v) / (f.k.cruise * 1.6));
      const pts = [];
      let [x, y] = [0, 0];
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        // Quẫy: sóng chạy từ đầu về đuôi, càng về đuôi càng mạnh.
        const sway = Math.sin(f.phase - i * 0.62) * u * u * vigor;
        const yaw = f.yaw[i] + sway * 0.75;
        const c = Math.cos(yaw);
        if (i) {
          x -= c * seg;
          y += (-Math.sin(f.pitch) * (1 - u * 0.35) + sway * 0.16) * seg;
        }
        pts.push({ x, y, c, deep: Math.sin(yaw) });
      }
      const p = pts[tank.PIVOT];
      const [ox, oy] = [f.x - p.x, f.y - p.y];
      for (const q of pts) {
        q.x += ox;
        q.y += oy;
      }
      const at = (list, u) => {
        const i = Math.min(n - 1.001, Math.max(0, u * (n - 1)));
        const j = Math.floor(i);
        return lerp(list[j], list[j + 1], i - j);
      };
      const puff = f.puff;
      const breathe = f.kind === "puffer" ? 1 + 0.04 * Math.sin(f.phase * 0.5) : 1;
      const half = (list, u) => {
        const w = at(list, u) * f.size * breathe;
        return puff ? lerp(w, 5.4 * Math.sqrt(Math.max(0.02, 1 - ((u - 0.4) / 0.52) ** 2)), u < 0.93 ? puff : 0) : w;
      };
      const xs = pts.map((q) => q.x);
      const ys = pts.map((q) => q.y);
      const cs = pts.map((q) => q.c);
      /** Điểm trên thân: u từ mõm (0) tới gốc đuôi (1), s từ lưng (−1) tới bụng (1). */
      const pt = (u, s) => {
        const w = s < 0 ? half(S.top, u) : half(S.bottom, u);
        const dir = Math.sign(at(cs, u)) || 1;
        return [at(xs, u) + Math.sin(f.pitch) * -w * s * 0.55 * dir, at(ys, u) + w * s];
      };
      return { S, pts, pt, half, at, xs, ys, cs, vigor };
    }

    function band(g, pt, a, b, s0 = -1, s1 = 1) {
      const n = 4;
      for (let i = 0; i <= n; i++) {
        const s = lerp(s0, s1, i / n);
        const [x, y] = pt(a - (1 - s * s) * 0.025, s);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      for (let i = n; i >= 0; i--) {
        const s = lerp(s0, s1, i / n);
        g.lineTo(...pt(b - (1 - s * s) * 0.025, s));
      }
      g.closePath();
    }

    function outline(g, pt, dx = 0, dy = 0) {
      const n = 10;
      let prev = null;
      const go = (x, y) => {
        if (!prev) g.moveTo(x + dx, y + dy);
        else g.quadraticCurveTo(prev[0] + dx, prev[1] + dy, (prev[0] + x) / 2 + dx, (prev[1] + y) / 2 + dy);
        prev = [x, y];
      };
      for (let i = 0; i <= n; i++) go(...pt(i / n, -1));
      for (let i = n; i >= 0; i--) go(...pt(i / n, 1));
      go(...pt(0, -1));
      g.closePath();
    }

    function drawFish(g, f, tank, t) {
      const B = bones(f, tank);
      const { S, pt, pts, half } = B;
      const end = pts[pts.length - 1];
      const head = Math.cos(f.yaw[0]);
      const deep = Math.sin(f.yaw[1]); // 1: đang nhìn thẳng ra ngoài
      const z = f.size;

      // Đuôi: hai thùy, mỗi thùy trễ nhịp một chút nên xòe khép như giấy mỏng.
      const tail = (ox, oy) => {
        const flick = Math.sin(f.phase - 5.2) * B.vigor;
        const dir = Math.cos(f.yaw[f.yaw.length - 1] + flick * 0.95);
        const [bx, by] = [end.x, end.y];
        const L = S.tail * z;
        const droop = f.kind === "gold" ? 1.1 : 0;
        for (const s of [-1, 1]) {
          const lobe = Math.sin(f.phase - 6 - s * 0.35) * B.vigor;
          const tipX = bx - dir * L * (1 - 0.12 * lobe);
          const tipY = by + s * S.fork * z * (0.9 + 0.12 * lobe) + droop + flick * 0.7;
          g.moveTo(bx + dir * 0.6 + ox, by + s * -0.35 + oy);
          g.quadraticCurveTo(bx - dir * L * 0.35 + ox, by + s * S.fork * 0.95 * z + oy, tipX + ox, tipY + oy);
          g.quadraticCurveTo(bx - dir * L * 0.72 + ox, by + s * S.fork * 0.35 * z + droop * 0.6 + oy, bx - dir * L * 0.55 + ox, by + droop * 0.5 + flick * 0.4 + oy);
          g.closePath();
        }
      };

      // Vây lưng, vây bụng: gốc bám thân, ngọn ngả về sau và gợn.
      const fin = (spec, side, ox, oy) => {
        if (!spec) return;
        const [a, b, h] = spec;
        const root = [pt(a, side * 0.85), pt(b, side * 0.85)];
        const slant = Math.sin(f.phase * 0.6 + a * 4) * 0.35;
        const dir = Math.sign(B.at(B.cs, b)) * Math.min(1, Math.abs(B.at(B.cs, b)) + 0.15);
        const rise = h * z * (1 - f.puff * 0.7);
        g.moveTo(root[0][0] + ox, root[0][1] + oy);
        g.quadraticCurveTo(lerp(root[0][0], root[1][0], 0.3) + ox, root[0][1] + side * rise * 1.2 + oy, lerp(root[0][0], root[1][0], 0.85) - dir * (0.9 + slant) + ox, root[1][1] + side * rise + oy);
        g.lineTo(root[1][0] + ox, root[1][1] + oy);
        g.closePath();
      };

      // Cá thần tiên: hai vây dài như dải lụa, trễ theo thân.
      const sweep = (side, ox, oy) => {
        const [x0, y0] = pt(0.3, side * 0.9);
        const [x1, y1] = pt(0.78, side * 0.8);
        const dir = B.at(B.cs, 0.7);
        const lag = Math.sin(f.phase * 0.55 + side) * 0.8;
        const L = S.sweep * z;
        g.moveTo(x0 + ox, y0 + oy);
        g.quadraticCurveTo(x0 - dir * 2 + ox, y0 + side * L * 0.7 + oy, x1 - dir * (3.2 + lag + f.v * 0.08) + ox, y1 + side * L * 0.95 + oy);
        g.quadraticCurveTo(x1 - dir * 1.2 + ox, y1 + side * L * 0.4 + oy, x1 + ox, y1 + oy);
        g.closePath();
      };

      const behind = (ox, oy) => {
        g.beginPath();
        tail(ox, oy);
        fin(S.dorsal, -1, ox, oy);
        fin(S.anal, 1, ox, oy);
        if (S.sweep) {
          sweep(-1, ox, oy);
          sweep(1, ox, oy);
        }
        g.fill();
      };
      // Lúc quay mặt ra, thân nhìn từ trước là một hình bầu dục.
      const mid = pt(0.3, 0);
      const front = half(S.top, 0.3);
      const wide = Math.abs(deep) * front * (0.62 + f.puff * 0.35);

      const spikes = (ox, oy) => {
        if (!S.spines || f.puff < 0.15) return;
        g.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU;
          const r = 5.2 * f.puff + (1 - f.puff) * 2.5;
          const [cx, cy] = [Math.cos(a), Math.sin(a)];
          g.moveTo(mid[0] + cx * r * 0.9 - cy * 0.5 + ox, mid[1] + cy * r * 0.9 + cx * 0.5 + oy);
          g.lineTo(mid[0] + cx * (r + 1.5 * f.puff) + ox, mid[1] + cy * (r + 1.5 * f.puff) + oy);
          g.lineTo(mid[0] + cx * r * 0.9 + cy * 0.5 + ox, mid[1] + cy * r * 0.9 - cx * 0.5 + oy);
        }
        g.fill();
      };

      const body = (ox, oy) => {
        g.beginPath();
        outline(g, pt, ox, oy);
        g.fill();
        if (wide > 0.3) {
          g.beginPath();
          g.ellipse(mid[0] + ox, mid[1] + oy, wide, front, 0, 0, TAU);
          g.fill();
        }
      };

      const drop = S.small ? 0.4 : 0.75;
      g.fillStyle = "rgba(10,20,50,0.26)";
      behind(drop, drop * 1.1);
      spikes(drop, drop);
      body(drop, drop * 1.1);

      g.fillStyle = S.fin;
      behind(0, 0);
      g.fillStyle = S.back;
      spikes(0, 0);
      g.fillStyle = S.body;
      body(0, 0);

      // Các mảnh giấy dán chồng lên thân.
      if (S.small) {
        g.fillStyle = S.back;
        g.beginPath();
        band(g, pt, 0.08, 0.72, -0.95, -0.05);
        g.fill();
        g.fillStyle = S.belly;
        g.beginPath();
        band(g, pt, 0.45, 1, 0.05, 0.95);
        g.fill();
      } else {
        g.fillStyle = S.belly;
        g.beginPath();
        band(g, pt, 0.1, 0.86, 0.35, 1);
        g.fill();
        g.fillStyle = S.back;
        g.beginPath();
        band(g, pt, 0.18, 0.95, -1, -0.62);
        g.fill();
      }
      for (const [a, b] of S.bands ?? []) {
        if (S.edge) {
          g.fillStyle = S.edge;
          g.beginPath();
          band(g, pt, a - 0.025, b + 0.025);
          g.fill();
        }
        g.fillStyle = S.band;
        g.beginPath();
        band(g, pt, a, b);
        g.fill();
      }
      if (S.dots) {
        g.fillStyle = S.back;
        g.beginPath();
        for (const [u, s] of [[0.3, -0.35], [0.45, -0.05], [0.58, -0.4], [0.72, -0.05]]) {
          const [x, y] = pt(u, s);
          g.moveTo(x + 0.55, y);
          g.arc(x, y, 0.55, 0, TAU);
        }
        g.fill();
      }
      if (f.kind === "gold") {
        // Vảy: vài cung giấy khắc.
        g.strokeStyle = "rgba(255,225,170,0.75)";
        g.lineWidth = 0.35;
        g.beginPath();
        for (const [u, s] of [[0.42, -0.25], [0.42, 0.2], [0.55, -0.02], [0.66, -0.25], [0.66, 0.2]]) {
          const [x, y] = pt(u, s);
          const d = Math.sign(head) || 1;
          g.moveTo(x, y - 0.8);
          g.quadraticCurveTo(x - d * 1.1 * Math.abs(head), y, x, y + 0.8);
        }
        g.stroke();
      }
      if (S.whiskers) {
        const [x, y] = pt(0, 0.4);
        g.strokeStyle = S.back;
        g.lineWidth = 0.45;
        g.beginPath();
        for (const i of [0, 1]) {
          const w = Math.sin(t * 2.4 + i * 1.7 + f.phase * 0.3);
          g.moveTo(x, y);
          g.quadraticCurveTo(x + head * 1.7, y - 0.5 + i * 0.6, x + head * (1.9 - i * 1.1), y + 1.5 + w * 0.35 + i * 0.3);
        }
        g.stroke();
      }

      if (!S.small) {
        // Vây ngực: mảnh trên cùng, quạt nhanh hơn khi đứng tại chỗ.
        const [x, y] = pt(0.42, 0.25);
        const flap = Math.sin(t * (Math.abs(f.v) < 2 ? 9 : 5) + f.orbit) * (tank.asleep ? 0.3 : 1);
        const d = B.at(B.cs, 0.42);
        const L = (f.kind === "puffer" ? 2 : 2.7) * z;
        const trace = (ox, oy) => {
          g.beginPath();
          g.moveTo(x + ox, y - 0.5 + oy);
          g.quadraticCurveTo(x - d * L * 0.7 + ox, y - 0.7 + flap * 0.5 + oy, x - d * L + ox, y + 0.9 + flap * 0.9 + oy);
          g.quadraticCurveTo(x - d * L * 0.3 + ox, y + 1.5 + flap * 0.3 + oy, x + ox, y + 0.6 + oy);
          g.fill();
        };
        g.fillStyle = "rgba(10,20,50,0.25)";
        trace(0.3, 0.45);
        g.fillStyle = S.fin;
        trace(0, 0);
      }

      eyes(g, f, tank, S, pt, head, wide);
    }

    function eyes(g, f, tank, S, pt, head, wide) {
      const r = S.small ? 0.42 : f.kind === "puffer" ? 1.2 + f.puff * 0.3 : 0.95;
      const shut = f.blink < 0.13 || (tank.asleep && f.mode === "swim" && f.eaten < 0.5);
      const [ex, ey] = pt(0.17, -0.22);
      const [cx, cy] = pt(0.3, -0.15);
      const spots = [];
      // Nhìn ngang thì một mắt; quay mặt ra thì hai mắt tách đều hai bên.
      const facing = Math.min(1, wide > 0.3 ? 1 - Math.abs(head) : 0);
      if (facing > 0.35) for (const s of [-1, 1]) spots.push([cx + head * wide * 0.5 + s * wide * 0.62, cy]);
      else spots.push([ex, ey]);
      for (const [x, y] of spots) {
        if (shut) {
          g.strokeStyle = "#2b2440";
          g.lineWidth = S.small ? 0.3 : 0.45;
          g.beginPath();
          g.arc(x, y - 0.2, r * 0.8, 0.3, Math.PI - 0.3);
          g.stroke();
          continue;
        }
        if (!S.small) {
          g.fillStyle = "#fffdf5";
          g.beginPath();
          g.arc(x, y, r, 0, TAU);
          g.fill();
        }
        g.fillStyle = "#231c38";
        g.beginPath();
        g.arc(x + Math.sign(head) * (S.small ? 0 : r * 0.22), y + (f.mode === "food" && f.prey ? Math.sign(f.prey.y - f.y) * 0.2 : 0), S.small ? r : r * 0.62, 0, TAU);
        g.fill();
      }
      if (S.small) return;
      // Miệng: há khi sắp đớp, nhai sau khi ăn.
      const [mx, my] = pt(0, 0.1);
      const open = f.chew > 0 ? Math.abs(Math.sin(f.chew * 14)) * 0.7 : f.mode === "food" && f.prey && Math.hypot(f.prey.x - mx, f.prey.y - my) < 5 ? 0.95 : f.puff > 0.5 ? 0.6 : 0.25;
      g.fillStyle = "#5a2334";
      g.beginPath();
      g.ellipse(mx - head * 0.35, my + 0.2, 0.55, open, 0, 0, TAU);
      g.fill();
    }

    // ---- Mồi, bong bóng, thuyền ---------------------------------------------------

    function drawFood(g, tank) {
      for (const p of tank.food) {
        const a = p.rest ? 0.2 : Math.sin(p.age * 2.6 + p.turn) * 0.9;
        const flat = p.rest ? 0.35 : 0.35 + Math.abs(Math.cos(p.age * 3.4 + p.turn)) * 0.65;
        const fade = Math.min(1, (25_000 - p.rest) / 3000);
        g.save();
        g.globalAlpha = Math.max(0, fade);
        g.translate(p.x, p.y);
        g.rotate(a);
        g.fillStyle = "rgba(10,20,50,0.28)";
        g.fillRect(-0.9, -0.8 * flat + 0.6, 2.5, 2.1 * flat);
        g.fillStyle = BAITS[p.tone];
        g.fillRect(-1.25, -1.05 * flat, 2.5, 2.1 * flat);
        g.restore();
      }
    }

    function drawBubbles(g, tank) {
      g.lineWidth = 0.4;
      for (const b of tank.bubbles) {
        if (b.wait > 0) continue;
        g.fillStyle = "rgba(255,255,255,0.38)";
        g.strokeStyle = "rgba(255,255,255,0.9)";
        g.beginPath();
        g.arc(b.x, b.y, b.r, 0, TAU);
        g.fill();
        g.stroke();
      }
    }

    /** Thuyền giấy gấp: hai mảnh thân và cánh buồm, mỗi mặt gấp một sắc. */
    function drawBoat(g, tank, t, night) {
      const b = tank.boat;
      const rock = Math.sin(t * 1.3) * 0.09 + Math.sin(b.shake * 26) * b.shake * 0.35;
      g.save();
      g.translate(b.x, 6.3 + Math.sin(t * 1.7) * 0.35);
      g.rotate(rock);
      g.scale(b.dir * 0.9, 0.9);
      const poly = (color, ...p) => {
        g.fillStyle = color;
        g.beginPath();
        for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
        g.fill();
      };
      poly("rgba(10,20,50,0.3)", -6.4, -0.9, 7.6, -0.9, 4.6, 3.3, -3.4, 3.3);
      poly("#e9e2d2", -3.4, -1, 0.2, -4.9, 0.2, -1);
      poly("#fffdf6", 0.2, -4.9, 3.6, -1, 0.2, -1);
      poly("#fffaf0", -7, -1.7, 0.2, -0.9, 7, -1.7, 3.9, 2.6, -3.9, 2.6);
      poly("#dcd2bd", -7, -1.7, 0.2, -0.9, -3.9, 2.6);
      poly("#e5533d", 1.6, -0.55, 5.9, -1.05, 5.2, -0.05, 1.8, 0.45);
      if (night) {
        g.fillStyle = "rgba(255,214,120,0.35)";
        g.beginPath();
        g.arc(-5.6, -1.6, 2.6, 0, TAU);
        g.fill();
        g.fillStyle = "#ffd978";
        g.beginPath();
        g.arc(-5.6, -1.6, 0.95, 0, TAU);
        g.fill();
      }
      g.restore();
    }

    /** Khung giấy ngoài cùng: bo góc và có mép cắt. */
    function drawFrame(g, W, H, T) {
      g.globalCompositeOperation = "destination-in";
      g.fillStyle = "#000";
      g.beginPath();
      g.roundRect(0, 0, W, H, 4);
      g.fill();
      g.globalCompositeOperation = "source-over";
      g.lineWidth = 0.9;
      g.strokeStyle = "rgba(10,20,50,0.35)";
      g.beginPath();
      g.roundRect(1.5, 1.6, W - 3, H - 3, 3.2);
      g.stroke();
      g.lineWidth = 1.3;
      g.strokeStyle = T.frame;
      g.beginPath();
      g.roundRect(0.65, 0.65, W - 1.3, H - 1.3, 3.6);
      g.stroke();
    }

    /** `k`: pixel màn hình cho mỗi ô. */
    function paint(ctx, tank, k, name) {
      const T = THEMES[name];
      const [W, H, t] = [tank.width, tank.H, tank.time];
      const homes = tank.fish.filter((f) => f.kind === "clown").map((f) => tank.homeOf(f.nth));
      const key = `${W}|${k}|${name}|${homes}`;
      if (still?.key !== key) still = { key, ...build(W, H, k, name, homes) };
      sow(W, homes);
      const slow = tank.asleep ? 0.6 : 1;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(still.back, 0, 0);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      for (const p of plants) if (!p.front) weed(ctx, p, t, T, slow);
      drawBubbles(ctx, tank);
      // Cá nhỏ ở sau, cá lớn ở trước.
      for (const f of tank.fish) if (f.kind === "neon") drawFish(ctx, f, tank, t);
      drawFood(ctx, tank);
      for (const f of tank.fish) if (f.kind !== "neon" && f.kind !== "clown") drawFish(ctx, f, tank, t);
      for (const x of homes) anemone(ctx, x, t, T, slow);
      for (const f of tank.fish) if (f.kind === "clown") drawFish(ctx, f, tank, t);
      for (const p of plants) if (p.front) weed(ctx, p, t, T, slow);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(still.front, 0, 0);
      if (T.tint) {
        ctx.fillStyle = T.tint;
        ctx.fillRect(0, 0, Math.ceil(W * k), Math.ceil(H * k));
      }
      const [far, near] = still.wave;
      ctx.drawImage(far.img, -((t * 1.6 * slow) % far.period) * k, 0);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      drawBoat(ctx, tank, t, name === "night");
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(near.img, (((t * 2.3 * slow) % near.period) - near.period) * k, -1.2 * k);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      drawFrame(ctx, W, H, T);
    }

    return { paint };
  }

  globalThis.PaperArt = { createPainter, themeAt, THEMES };
})();
