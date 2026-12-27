// Vẽ cây kiểu thủy mặc trên tranh cuộn: thân là nét bút một hơi, tán là vệt loang, điểm màu theo mùa.
// Giấy, núi xa và khung tranh dựng sẵn thành ảnh; cành, lá, chim và kéo vẽ lại từng khung theo khớp.
(function () {
  "use strict";
  const Grow = globalThis.BonsaiGrow;

  const TAU = Math.PI * 2;
  const H = 32;
  const PAPER = "#f2e9d8";
  const INK = "#201d20";
  const RED = "#b9302a";
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  /** Số "ngẫu nhiên" cố định theo số hiệu, để lá không đổi chỗ giữa hai khung. */
  const hash = (a, b = 0) => {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  /**
   * shapes: các con dấu của tán, xếp từ dưới lên. each: số vệt mỗi đốt ngọn; keep: phần đốt có lá;
   * size: cỡ (ô); flat: độ dẹt; fall: bao lâu rụng một cánh (giây).
   */
  const SEASONS = {
    spring: { each: 3, keep: 0.9, size: [2.3, 3.6], spread: 2.3, flat: 1, fall: 2.6, tones: [["blossom", "#ee9aa6", "#a62b45"], ["blossom", "#f7c9cb", "#c04a5c"], ["leaf", "#7d8c58", "#4c5a38"]] },
    summer: { each: 4, keep: 1, size: [3.8, 6], spread: 2.6, flat: 0.58, fall: 14, tones: [["dab", "#8b9a78", "#56664c"], ["dab", "#5e7053", "#34432f"], ["dab", "#45563f", "#232e21"]] },
    autumn: { each: 3, keep: 0.95, size: [2.4, 3.7], spread: 2.4, flat: 0.95, fall: 1.7, tones: [["maple", "#cf4a2b", "#7e2016"], ["maple", "#df8433", "#a04a1c"], ["maple", "#a8332a", "#5f1512"]] },
    winter: { each: 1, keep: 0.62, size: [1.9, 2.7], spread: 1.1, flat: 1, fall: 9, tones: [["blossom", "#c92f35", "#f4d27a"], ["bud", "#b3262f", "#7a1420"], ["blossom", "#d8524f", "#f4d27a"]] },
  };

  /** Tháng nào mùa nấy (Bắc bán cầu; Tết rơi vào xuân). */
  const seasonOf = (month) => (month === 11 || month === 0 ? "winter" : month <= 3 ? "spring" : month <= 7 ? "summer" : "autumn");

  function createPainter(newCanvas) {
    let still = null;
    let stamps = null;
    let shape = null; // hình cây tính sẵn mỗi khi cây đổi

    function layer(w, h, k) {
      const c = newCanvas();
      c.width = Math.max(1, Math.ceil(w * k));
      c.height = Math.max(1, Math.ceil(h * k));
      const g = c.getContext("2d");
      g.scale(k, k);
      return [c, g];
    }

    // ---- Con dấu của tán: mỗi loại vài bản khác nhau ---------------------------------

    /** Vệt loang: rìa đậm hơn lòng, như mực khô dần từ ngoài vào. */
    function blot(g, r, seed, fill, edge) {
      const n = 11;
      const trace = (f) => {
        g.beginPath();
        for (let i = 0; i <= n; i++) {
          const a = (i % n / n) * TAU;
          const q = r * f * (0.76 + hash(seed, i % n) * 0.3);
          const p = r * f * (0.8 + hash(seed + 7, i % n) * 0.28);
          if (!i) g.moveTo(Math.cos(a) * q, Math.sin(a) * q);
          else g.quadraticCurveTo(Math.cos(a - TAU / n / 2) * p, Math.sin(a - TAU / n / 2) * p, Math.cos(a) * q, Math.sin(a) * q);
        }
        g.closePath();
      };
      g.globalAlpha = 0.6;
      g.fillStyle = fill;
      trace(0.95);
      g.fill();
      g.globalAlpha = 0.34;
      g.fillStyle = edge;
      g.translate(r * 0.08, r * 0.2);
      trace(0.62);
      g.fill();
      g.translate(-r * 0.08, -r * 0.2);
      g.globalAlpha = 0.5;
      g.strokeStyle = edge;
      g.lineWidth = r * 0.09;
      trace(0.93);
      g.stroke();
      g.globalAlpha = 1;
    }

    const petals = (g, r, n, narrow, fill) => {
      g.fillStyle = fill;
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU - Math.PI / 2;
        g.moveTo(0, 0);
        g.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.46, r * narrow, a, 0, TAU);
      }
      g.fill();
    };

    function stamp(kind, fill, edge, variant, k) {
      const [c, g] = layer(2.4, 2.4, k * 4);
      g.translate(1.2, 1.2);
      g.rotate(variant * 1.3);
      if (kind === "dab") blot(g, 1, variant * 3 + 1, fill, edge);
      else if (kind === "blossom") {
        g.globalAlpha = 0.9;
        petals(g, 1, 5, 0.36, fill);
        g.globalAlpha = 1;
        g.fillStyle = edge;
        g.beginPath();
        g.arc(0, 0, 0.2, 0, TAU);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + 0.3;
          g.moveTo(Math.cos(a) * 0.45 + 0.07, Math.sin(a) * 0.45);
          g.arc(Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0.07, 0, TAU);
        }
        g.fill();
      } else if (kind === "bud") {
        g.fillStyle = fill;
        g.beginPath();
        g.arc(0, 0, 0.5, 0, TAU);
        g.fill();
        g.fillStyle = edge;
        g.beginPath();
        g.arc(-0.12, 0.18, 0.24, 0, TAU);
        g.fill();
      } else if (kind === "maple") {
        g.fillStyle = fill;
        g.globalAlpha = 0.92;
        g.beginPath();
        for (let i = 0; i <= 10; i++) {
          const a = -Math.PI / 2 + ((i - 5) / 10) * 5;
          const r = i % 2 ? 1 - Math.abs(i - 5) * 0.06 : 0.42;
          g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        g.closePath();
        g.fill();
        g.globalAlpha = 0.7;
        g.strokeStyle = edge;
        g.lineWidth = 0.1;
        g.beginPath();
        g.moveTo(0, 0.75);
        g.lineTo(0, -0.7);
        g.moveTo(0, 0.1);
        g.lineTo(-0.5, -0.35);
        g.moveTo(0, 0.1);
        g.lineTo(0.5, -0.35);
        g.stroke();
      } else {
        g.fillStyle = fill;
        g.beginPath();
        g.moveTo(-0.9, 0);
        g.quadraticCurveTo(0, -0.62, 0.95, 0);
        g.quadraticCurveTo(0, 0.5, -0.9, 0);
        g.fill();
        g.strokeStyle = edge;
        g.lineWidth = 0.1;
        g.beginPath();
        g.moveTo(-0.9, 0);
        g.lineTo(0.7, 0);
        g.stroke();
      }
      return c;
    }

    // ---- Giấy, núi xa, khung tranh ----------------------------------------------------

    /** Dãy núi loang: đậm ở đỉnh rồi tan vào sương. */
    function hills(g, W, base, tall, wave, seed, alpha) {
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W + 3; x += 1.5) {
        const y = base - tall * (0.5 + 0.5 * Math.sin(x / wave + seed)) * (0.55 + 0.45 * Math.sin(x / (wave * 2.7) + seed * 3)) - Math.sin(x / (wave * 0.23) + seed) * tall * 0.07;
        g.lineTo(x, y);
      }
      g.lineTo(W + 3, H);
      g.closePath();
      const fog = g.createLinearGradient(0, base - tall, 0, base + 5);
      fog.addColorStop(0, `rgba(52,60,74,${alpha})`);
      fog.addColorStop(0.55, `rgba(70,80,94,${alpha * 0.45})`);
      fog.addColorStop(1, "rgba(80,90,100,0)");
      g.fillStyle = fog;
      g.fill();
    }

    function buildPaper(W, k) {
      const [c, g] = layer(W, H, k);
      g.fillStyle = PAPER;
      g.fillRect(0, 0, W, H);
      // Ố nhẹ ở hai mép và thớ giấy dó.
      const age = g.createLinearGradient(0, 0, 0, H);
      age.addColorStop(0, "rgba(160,120,70,0.20)");
      age.addColorStop(0.3, "rgba(160,120,70,0)");
      age.addColorStop(0.75, "rgba(160,120,70,0)");
      age.addColorStop(1, "rgba(150,110,60,0.22)");
      g.fillStyle = age;
      g.fillRect(0, 0, W, H);
      g.lineWidth = 0.22;
      for (let i = 0; i < W * 1.6; i++) {
        const [x, y] = [hash(i, 1) * W, hash(i, 2) * H];
        const a = hash(i, 3) * TAU;
        const l = 1 + hash(i, 4) * 3;
        g.strokeStyle = hash(i, 5) < 0.6 ? "rgba(255,255,250,0.5)" : "rgba(120,90,50,0.17)";
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 0.4, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
        g.stroke();
      }
      hills(g, W, 23, 13, 15, 2.1, 0.17);
      hills(g, W, 26, 9, 9, 5.2, 0.24);
      // Mặt hồ: vài nét ngang bút khô.
      g.strokeStyle = "rgba(60,66,78,0.28)";
      for (let i = 0; i < W / 11; i++) {
        const x = 42 + hash(i, 11) * W;
        const y = 26.4 + hash(i, 12) * 2.6;
        g.lineWidth = 0.25 + hash(i, 13) * 0.3;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 4 + hash(i, 14) * 12, y + 0.15);
        g.stroke();
      }
      // Gấm bo trên dưới.
      for (const [y, line] of [[0, 1.95], [H - 1.7, H - 1.95]]) {
        g.fillStyle = "#2c3a4a";
        g.fillRect(0, y, W, 1.7);
        g.fillStyle = "#c9a45c";
        g.fillRect(0, line - 0.14, W, 0.28);
        for (let x = 2; x < W; x += 3.2) g.fillRect(x, y + 0.6, 0.9, 0.45);
      }
      return c;
    }

    function buildMist() {
      const [c, g] = layer(64, 64, 1);
      const fog = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      fog.addColorStop(0, "rgba(250,245,234,0.5)");
      fog.addColorStop(1, "rgba(250,245,234,0)");
      g.fillStyle = fog;
      g.fillRect(0, 0, 64, 64);
      return c;
    }

    function drawPot(g) {
      // Khay đất nung men tro, rêu phủ mặt.
      g.fillStyle = "rgba(40,36,40,0.22)";
      g.beginPath();
      g.ellipse(26, 30, 12.5, 0.9, 0, 0, TAU);
      g.fill();
      g.fillStyle = "#5e6b48";
      g.beginPath();
      g.moveTo(15.5, 26.3);
      g.quadraticCurveTo(19, 24.4, 23, 24.9);
      g.quadraticCurveTo(27, 23.9, 30, 25);
      g.quadraticCurveTo(34, 24.9, 35.5, 26.3);
      g.fill();
      g.fillStyle = "#3f4c33";
      for (let i = 0; i < 9; i++) g.fillRect(17 + i * 2 + hash(i, 40), 25.1 + hash(i, 41) * 0.8, 0.5, 0.5);
      g.fillStyle = "#4a5a66";
      g.beginPath();
      g.moveTo(14, 25.9);
      g.lineTo(37, 25.9);
      g.lineTo(36.6, 27);
      g.lineTo(35.4, 27.1);
      g.quadraticCurveTo(34.6, 29.6, 33, 29.7);
      g.lineTo(18, 29.7);
      g.quadraticCurveTo(16.4, 29.6, 15.6, 27.1);
      g.lineTo(14.4, 27);
      g.fill();
      g.fillStyle = "#33404b";
      g.fillRect(18.5, 29.4, 2.6, 0.9);
      g.fillRect(30, 29.4, 2.6, 0.9);
      g.strokeStyle = "rgba(232,238,240,0.55)";
      g.lineWidth = 0.35;
      g.beginPath();
      g.moveTo(15.2, 26.35);
      g.lineTo(31, 26.35);
      g.moveTo(17.2, 27.6);
      g.quadraticCurveTo(17.8, 28.9, 19, 29.1);
      g.stroke();
    }

    /** Trục cuộn gỗ sơn, hai đầu có núm. */
    function drawRod(g, x) {
      const wood = g.createLinearGradient(x - 2.2, 0, x + 2.2, 0);
      wood.addColorStop(0, "#4b1d18");
      wood.addColorStop(0.4, "#a3483a");
      wood.addColorStop(1, "#38130f");
      g.fillStyle = "rgba(20,14,10,0.28)";
      g.fillRect(x - 2.6, 1, 5.9, H - 1.6);
      g.fillStyle = wood;
      g.fillRect(x - 2, 1.6, 4, H - 3.2);
      g.fillStyle = "#d3ad62";
      g.fillRect(x - 2, 2.5, 4, 0.6);
      g.fillRect(x - 2, H - 3.1, 4, 0.6);
      g.beginPath();
      g.roundRect(x - 1.4, 0, 2.8, 1.8, 0.7);
      g.roundRect(x - 1.4, H - 1.8, 2.8, 1.8, 0.7);
      g.fill();
    }

    // ---- Cây --------------------------------------------------------------------------

    /** Tính những thứ chỉ đổi khi cây đổi: con cái, độ to, lá. */
    function study(tree, season) {
      if (shape?.tree === tree && shape.season === season) return shape;
      const S = SEASONS[season];
      const index = new Map(tree.nodes.map((n, i) => [n.i, i]));
      const parent = tree.nodes.map((n) => index.get(n.p) ?? -1);
      const load = tree.nodes.map(() => 1);
      for (let i = tree.nodes.length - 1; i >= 0; i--) if (parent[i] >= 0) load[parent[i]] += load[i];
      const heavy = Grow.loads(tree);
      const girth = tree.nodes.map((n) => 0.2 + 0.145 * heavy.get(n.i) ** 0.52);
      const leaves = [];
      tree.nodes.forEach((n, i) => {
        if (load[i] > 3 || (n.o === 0 && load[i] > 1) || hash(n.i, 20) > S.keep) return;
        for (let j = 0; j < S.each; j++) {
          const a = hash(n.i, 30 + j) * TAU;
          const d = Math.sqrt(hash(n.i, 40 + j)) * S.spread;
          leaves.push({
            at: i, id: n.i * 8 + j, dx: Math.cos(a) * d, dy: Math.sin(a) * d * 0.6 - 0.4,
            size: lerp(S.size[0], S.size[1], hash(n.i, 50 + j)), turn: (hash(n.i, 60 + j) - 0.5) * (S.flat < 0.8 ? 0.5 : 5),
            tone: Math.floor(hash(n.i, 70 + j) * 2.999), form: Math.floor(hash(n.i, 80 + j) * 2.999), beat: 1 + hash(n.i, 90 + j) * 1.6,
          });
        }
      });
      // Vệt nhạt nằm dưới, vệt đậm nằm trên.
      leaves.sort((a, b) => (S.flat < 0.8 ? a.tone - b.tone : 0));
      shape = { tree, season, parent, girth, leaves };
      return shape;
    }

    /** Chỗ của từng đốt lúc này. Gió bẻ cong từng khớp, cành càng nhỏ càng dẻo, ngọn trễ hơn gốc. */
    function pose(tree, sh, t, wind) {
      const pts = [];
      tree.nodes.forEach((n, i) => {
        const p = sh.parent[i];
        const from = p < 0 ? { x: Grow.ROOT.x, y: Grow.ROOT.y, rx: Grow.ROOT.x, ry: Grow.ROOT.y, bend: 0 } : pts[p];
        const thick = sh.girth[i];
        let bend = 0;
        if (n.o > 0) {
          const gust = Math.sin(t * 1.3 - n.x * 0.045 + n.o) + 0.55 * Math.sin(t * 2.9 - n.x * 0.09 + n.i);
          bend = from.bend + (wind * 0.05 * (gust + 0.5)) / (0.6 + thick * 1.6);
        }
        const m = Grow.ripe(tree, n);
        const [vx, vy] = [(n.x - from.rx) * m, (n.y - from.ry) * m];
        const [c, s] = [Math.cos(bend), Math.sin(bend)];
        pts.push({ x: from.x + vx * c - vy * s, y: from.y + vx * s + vy * c, rx: n.x, ry: n.y, bend, r: thick * (0.35 + 0.65 * m), m, fx: from.x, fy: from.y, fr: p < 0 ? thick * 1.55 : from.r });
      });
      return pts;
    }

    /** Tô các đốt trong `pick` bằng một nét liền: khớp tròn, mép run nhẹ như bút lông. */
    function strokeLimbs(g, tree, pts, pick, color) {
      g.fillStyle = color;
      g.beginPath();
      tree.nodes.forEach((n, i) => {
        if (pick && !pick(n)) return;
        const q = pts[i];
        const [dx, dy] = [q.x - q.fx, q.y - q.fy];
        const d = Math.hypot(dx, dy) || 1;
        const [nx, ny] = [-dy / d, dx / d];
        const near = Math.min(q.fr, q.r * 1.5) * (0.9 + hash(n.i, 1) * 0.25);
        const far = q.r * (0.85 + hash(n.i, 2) * 0.3);
        const belly = (near + far) / 2 * (0.8 + hash(n.i, 3) * 0.45);
        const [mx, my] = [(q.x + q.fx) / 2, (q.y + q.fy) / 2];
        g.moveTo(q.fx + nx * near, q.fy + ny * near);
        g.quadraticCurveTo(mx + nx * belly, my + ny * belly, q.x + nx * far, q.y + ny * far);
        g.arc(q.x, q.y, far, Math.atan2(ny, nx), Math.atan2(-ny, -nx), true);
        g.quadraticCurveTo(mx - nx * belly * 0.9, my - ny * belly * 0.9, q.fx - nx * near, q.fy - ny * near);
        g.closePath();
      });
      g.fill();
    }

    /** Phi bạch: vệt giấy trắng lọt giữa nét bút khô trên thân lớn, và mắt gỗ. */
    function dryBrush(g, tree, pts, pick) {
      g.strokeStyle = "rgba(242,233,216,0.5)";
      g.lineCap = "round";
      // Hai lượt: vệt mảnh dài và vệt đậm ngắn, bỏ quãng ngẫu nhiên để không thành đường chỉ.
      for (const pass of [0, 1]) {
        g.lineWidth = pass ? 0.34 : 0.16;
        g.beginPath();
        tree.nodes.forEach((n, i) => {
          const q = pts[i];
          if (q.r < 0.62 || (pick && !pick(n))) return;
          const [dx, dy] = [q.x - q.fx, q.y - q.fy];
          const d = Math.hypot(dx, dy) || 1;
          for (let j = 0; j < 3; j++) {
            const h = hash(n.i, 100 + j + pass * 10);
            if (h > (pass ? 0.16 : 0.42)) continue;
            const o1 = q.r * (hash(n.i, 110 + j) * 1.3 - 0.85);
            const o2 = o1 + (hash(n.i, 120 + j) - 0.5) * q.r * 0.5;
            const from = hash(n.i, 130 + j) * 0.5 - 0.1;
            const to = from + 0.25 + hash(n.i, 140 + j) * (pass ? 0.3 : 0.8);
            g.moveTo(q.fx + dx * from - (dy / d) * o1, q.fy + dy * from + (dx / d) * o1);
            g.lineTo(q.fx + dx * to - (dy / d) * o2, q.fy + dy * to + (dx / d) * o2);
          }
        });
        g.stroke();
      }
    }

    function scars(g, tree, pts) {
      tree.nodes.forEach((n, i) => {
        if (n.cut === undefined || tree.age - n.cut > 6) return;
        const q = pts[i];
        g.fillStyle = "#e9c99a";
        g.beginPath();
        g.ellipse(q.x, q.y, q.r * 0.75 + 0.25, q.r * 0.6 + 0.2, 0, 0, TAU);
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 0.22;
        g.stroke();
      });
    }

    /** `m`: phép biến đổi chung của tranh; đặt thẳng thay vì save/restore vì có tới vài trăm lá. */
    function drawLeaf(g, l, x, y, size, turn, flat, m) {
      const c = Math.cos(turn) * m.a;
      const s = Math.sin(turn) * m.a;
      const w = size * 1.2;
      g.setTransform(c, s, -s * flat, c * flat, x * m.a + m.e, y * m.a + m.f);
      g.drawImage(stamps.list[l.tone][l.form], -w / 2, -w / 2, w, w);
    }

    function drawLeaves(g, sh, pts, t, wind, pick, S, m) {
      for (const l of sh.leaves) {
        const n = sh.tree.nodes[l.at];
        if (pick && !pick(n)) continue;
        const q = pts[l.at];
        const grown = clamp((q.m - 0.35) / 0.65, 0, 1);
        if (grown <= 0) continue;
        const stir = wind * Math.sin(t * l.beat * 2.2 + l.id);
        drawLeaf(g, l, q.x + l.dx + stir * 0.35, q.y + l.dy + stir * 0.15, l.size * (0.4 + 0.6 * grown), l.turn + q.bend + stir * 0.28, S.flat, m);
      }
      g.setTransform(m.a, 0, 0, m.a, m.e, m.f);
    }

    // ---- Chim, kéo, chữ ------------------------------------------------------------------

    function drawBird(g, b) {
      if (b.mode === "away") return;
      const air = 1 - b.fold;
      g.save();
      g.translate(b.x, b.y - lerp(2.6, 0, air));
      g.scale(b.dir * 1.12, 1.12);
      const peck = Math.sin(Math.min(1, b.peck / 0.9) * Math.PI * 3) ** 2 * (b.peck > 0 ? 1 : 0);
      g.strokeStyle = INK;
      g.lineCap = "round";
      if (b.fold > 0.3) {
        g.lineWidth = 0.32;
        g.beginPath();
        g.moveTo(-0.2, 1);
        g.lineTo(0, 2.4);
        g.moveTo(0.6, 1);
        g.lineTo(0.8, 2.4);
        g.stroke();
      }
      g.rotate(lerp(-0.35, -0.08, air) + peck * 0.55);
      // Đuôi hai lông.
      g.lineWidth = 0.75;
      const lift = -b.tail * 0.7;
      g.beginPath();
      g.moveTo(-1.8, 0.2);
      g.lineTo(-4.7, 0.5 + lift);
      g.moveTo(-1.8, 0.2);
      g.lineTo(-4.4, 1.1 + lift);
      g.stroke();
      const wing = (near) => {
        // Hai khớp: cánh tay rồi tới lông cánh, lông trễ hơn nên vẫy có đà.
        const flap = Math.sin(b.wing + (near ? 0 : 0.35));
        const tip = Math.sin(b.wing - 0.9);
        const [ex, ey] = [lerp(-1.1, -0.4, air), lerp(0.1, -0.2 - flap * 2.4, air)];
        const [hx, hy] = [lerp(-3.3, -1.9, air), lerp(0.5, ey - tip * 2.5, air)];
        g.fillStyle = near ? "#3a3338" : "#6a6064";
        g.beginPath();
        g.moveTo(1, -0.5);
        g.quadraticCurveTo(ex + 0.5, ey - 0.9, hx, hy);
        g.quadraticCurveTo(ex - 1.2, ey + 1.1, -0.9, 0.7);
        g.closePath();
        g.fill();
      };
      if (air > 0.2) wing(false);
      g.fillStyle = "#8a6a50";
      g.beginPath();
      g.moveTo(2.2, -0.9);
      g.quadraticCurveTo(0.3, -2, -2.2, 0);
      g.quadraticCurveTo(-0.6, 1.9, 1.3, 1.2);
      g.quadraticCurveTo(2.7, 0.5, 2.2, -0.9);
      g.fill();
      g.fillStyle = "#efe4d0";
      g.beginPath();
      g.moveTo(2.2, 0);
      g.quadraticCurveTo(1.6, 1.7, -0.9, 1);
      g.quadraticCurveTo(0.8, 0.8, 2.2, 0);
      g.fill();
      wing(true);
      // Đầu xoay riêng trên cổ.
      g.translate(2, -1.1);
      g.rotate(b.head * 0.7 + peck * 0.5);
      const look = Math.cos(b.head * 1.8);
      g.fillStyle = INK;
      g.beginPath();
      g.moveTo(1, -0.35);
      g.lineTo(1.1 + look * 1.1, 0.1);
      g.lineTo(0.95, 0.4);
      g.fill();
      g.fillStyle = "#7c3f2c";
      g.beginPath();
      g.arc(0.1, -0.15, 1.28, 0, TAU);
      g.fill();
      g.fillStyle = "#f3eadb";
      g.beginPath();
      g.ellipse(0.25 * look, 0.25, 0.72, 0.5, 0, 0, TAU);
      g.fill();
      g.fillStyle = INK;
      g.beginPath();
      g.arc(0.5 * look, -0.28, 0.27, 0, TAU);
      g.fill();
      g.restore();
    }

    /** Kéo tỉa: hai lưỡi quay quanh chốt. `open` 0–1. */
    function drawScissors(g, x, y, open) {
      g.save();
      g.translate(x, y);
      g.rotate(-2.3);
      g.lineCap = "round";
      for (const [pass, w] of [["rgba(242,233,216,0.9)", 0.9], [INK, 0]]) {
        for (const s of [-1, 1]) {
          g.save();
          g.translate(-3.4, 0);
          g.rotate(s * (0.07 + open * 0.42));
          g.fillStyle = pass;
          g.strokeStyle = pass;
          g.lineWidth = w || 0.1;
          g.beginPath();
          g.moveTo(3.9, 0);
          g.quadraticCurveTo(1.8, s * 1.15, -0.5, s * 0.55);
          g.lineTo(-0.5, -s * 0.3);
          g.closePath();
          g.fill();
          g.stroke();
          g.lineWidth = 0.75 + w;
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(-1.6, -s * 0.5);
          g.ellipse(-3, -s * 0.95, 1.5, 1, s * 0.3, 0, TAU);
          g.stroke();
          g.restore();
        }
      }
      g.fillStyle = "#c9a45c";
      g.beginPath();
      g.arc(-3.4, 0, 0.5, 0, TAU);
      g.fill();
      g.restore();
    }

    /** Ấn son: số ngày tuổi của cây. */
    function drawSeal(g, x, text) {
      g.save();
      g.translate(x, 19.4);
      g.rotate(-0.03);
      g.fillStyle = RED;
      g.beginPath();
      g.moveTo(0.3, 0.1);
      g.lineTo(9.6, 0);
      g.lineTo(9.9, 9.1);
      g.lineTo(5, 9.5);
      g.lineTo(0, 9.2);
      g.closePath();
      g.fill();
      g.strokeStyle = PAPER;
      g.lineWidth = 0.35;
      g.strokeRect(0.95, 0.9, 8, 7.6);
      g.fillStyle = PAPER;
      const size = text.length > 3 ? 3.6 : text.length > 2 ? 4.6 : 6.4;
      g.font = `700 ${size}px Georgia, "Times New Roman", serif`;
      g.textAlign = "center";
      g.textBaseline = "alphabetic";
      g.fillText(text, 4.95, 4.75 + size * 0.35);
      g.restore();
    }

    /** Mẩu giấy ghi chú; `size` là cỡ chữ theo ô. */
    function drawNote(g, text, right, size) {
      g.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
      const w = g.measureText(text).width + size * 1.1;
      const h = size * 1.65;
      const x = Math.max(4, right - w);
      g.fillStyle = "rgba(40,30,20,0.3)";
      g.fillRect(x + 0.6, 3.6, w, h);
      g.fillStyle = "#fffaf0";
      g.fillRect(x, 3, w, h);
      g.fillStyle = RED;
      g.fillRect(x, 3, 0.9, h);
      g.fillStyle = INK;
      g.textAlign = "left";
      g.textBaseline = "middle";
      g.fillText(text, x + size * 0.65, 3 + h * 0.53);
    }

    // ---- Cả bức -----------------------------------------------------------------------------

    /**
     * v: { tree, k, width (bề ngang tranh), open (0–1 đã mở cuộn), season, hour, t, wind, hot (Set nút đang rê),
     *      falling, petals, bird, scissors, note, noteSize, seal }
     */
    function paint(ctx, v) {
      const { k, t, season } = v;
      const S = SEASONS[season];
      const W = v.width;
      const key = `${Math.ceil(W / 8)}|${k}`;
      if (still?.key !== key) still = { key, paper: buildPaper(Math.ceil(W / 8) * 8, k), mist: buildMist() };
      if (stamps?.key !== `${season}|${k}`) {
        stamps = { key: `${season}|${k}`, list: S.tones.map(([kind, fill, edge]) => [0, 1, 2].map((i) => stamp(kind, fill, edge, i, k))) };
      }
      const right = lerp(8, W - 2.4, v.open);
      const view = { a: k, e: 0, f: 0 };
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(2, 0.7, right - 2, H - 1.4);
      ctx.clip();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(still.paper, 0, 0);
      ctx.setTransform(k, 0, 0, k, 0, 0);

      // Mặt trời son đi ngang tranh theo giờ; đêm là trăng chừa giấy.
      const night = v.hour < 6 || v.hour >= 18;
      const way = night ? ((v.hour + 6) % 24) / 12 : (v.hour - 6) / 12;
      const [sx, sy] = [lerp(40, W - 20, way), 11.5 - Math.sin(way * Math.PI) * 3.5];
      ctx.fillStyle = night ? "rgba(255,252,240,0.95)" : "rgba(196,60,44,0.62)";
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, TAU);
      ctx.fill();
      if (night) {
        ctx.strokeStyle = "rgba(60,66,84,0.35)";
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }

      let pts = [];
      if (v.tree) {
        const sh = study(v.tree, season);
        pts = pose(v.tree, sh, t, v.wind);
        const cool = v.hot ? (n) => !v.hot.has(n.i) : null;
        // Bóng loang của cây trên giấy: chính nét đó, nhạt và lệch xuống.
        ctx.save();
        ctx.translate(0.7, 0.9);
        strokeLimbs(ctx, v.tree, pts, null, "rgba(60,60,72,0.16)");
        ctx.restore();
        const under = S.flat < 0.8;
        if (!under) drawLeaves(ctx, sh, pts, t, v.wind, (n) => n.i % 3 === 0 && (!cool || cool(n)), S, view);
        strokeLimbs(ctx, v.tree, pts, cool, INK);
        dryBrush(ctx, v.tree, pts, cool);
        scars(ctx, v.tree, pts);
        drawLeaves(ctx, sh, pts, t, v.wind, (n) => (under || n.i % 3 !== 0) && (!cool || cool(n)), S, view);
        if (v.hot) {
          const hot = (n) => v.hot.has(n.i);
          strokeLimbs(ctx, v.tree, pts, hot, "#d13a2c");
          ctx.globalAlpha = 0.6;
          drawLeaves(ctx, sh, pts, t, v.wind, hot, S, view);
          ctx.globalAlpha = 1;
        }
      }
      drawPot(ctx);
      for (const f of v.falling) {
        ctx.save();
        ctx.globalAlpha = clamp(1.4 - f.t * 0.9, 0, 1);
        ctx.translate(f.x + f.vx * f.t, f.y + 26 * f.t * f.t);
        ctx.rotate(f.spin * f.t);
        ctx.translate(-f.x, -f.y);
        strokeLimbs(ctx, f.tree, f.pts, null, INK);
        ctx.restore();
      }
      for (const p of v.petals) {
        ctx.globalAlpha = clamp(p.left, 0, 1);
        drawLeaf(ctx, p, p.x, p.y, p.size, p.turn, 0.45 + 0.55 * Math.abs(Math.cos(p.spin)), view);
      }
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.globalAlpha = 1;
      drawBird(ctx, v.bird);
      // Sương trôi vắt ngang chân núi.
      for (let i = 0; i < 2; i++) {
        const x = ((t * (1.1 + i * 0.5) + i * 83) % (W + 90)) - 45;
        const y = 21.5 + i * 2.5;
        ctx.drawImage(still.mist, x - 34, y - 2.6, 68, 5.2);
      }
      if (night) {
        ctx.fillStyle = "rgba(34,44,86,0.17)";
        ctx.fillRect(0, 0, W, H);
      }
      if (v.seal) drawSeal(ctx, W - 16, v.seal);
      if (v.note) drawNote(ctx, v.note, W - 18, v.noteSize);
      ctx.restore();
      drawRod(ctx, 2.6);
      drawRod(ctx, right);
      if (v.scissors) drawScissors(ctx, v.scissors.x, v.scissors.y, v.scissors.open);
      return pts;
    }

    return {
      paint,
      /** Bề ngang mẩu giấy ghi chú, theo ô. */
      noteWidth(ctx, text, size) {
        ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
        return ctx.measureText(text).width + size * 1.1;
      },
      /** Lá trên các đốt `ids`, kèm chỗ đang đứng: để thả bay khi cắt. */
      leavesOn(tree, season, pts, ids) {
        const sh = study(tree, season);
        return sh.leaves.filter((l) => ids.has(tree.nodes[l.at].i)).map((l) => ({ ...l, x: pts[l.at].x + l.dx, y: pts[l.at].y + l.dy }));
      },
    };
  }

  globalThis.BonsaiInk = { createPainter, seasonOf, SEASONS, H };
})();
