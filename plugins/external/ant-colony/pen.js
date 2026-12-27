// Nét bút bi: giấy vở, đất gạch chéo, hang và kiến. Mọi hình đều vẽ bằng nét, không có file ảnh.
// Đơn vị "ô" như trong colony.js.
(function () {
  "use strict";
  const { H } = globalThis.AntColony;
  const TAU = Math.PI * 2;

  /** Bút bốn màu: [mực trên giấy, mực trên taskbar tối]. */
  const INKS = {
    blue: ["#1c3fae", "#8fb0ff"],
    black: ["#23242b", "#e4e6ee"],
    red: ["#b8222f", "#ff9aa0"],
    green: ["#0f6e47", "#7fe0b0"],
  };
  const CYCLE = ["blue", "black", "red", "green"];
  const FOOD = "#ffd62e";

  function noise(seed) {
    let s = seed >>> 0;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  const inkName = (choice, page) => (INKS[choice] ? choice : CYCLE[(page - 1) % CYCLE.length]);

  /** Nền giấy: dòng kẻ, lề đỏ, mép xé. */
  function drawPaper(g, w, margin) {
    const rnd = noise(9);
    g.beginPath();
    g.moveTo(0.4, 0.6);
    for (let x = 6; x < w - 3; x += 9) g.lineTo(x, 0.5 + rnd() * 0.35);
    // Mép phải xé từ cuốn vở.
    for (let y = 0.6; y <= H; y += 1.7) g.lineTo(w - 0.6 - rnd() * 2.2, y);
    g.lineTo(0.4, H);
    g.closePath();
    const fill = g.createLinearGradient(0, 0, 0, H);
    fill.addColorStop(0, "#fdfbf2");
    fill.addColorStop(1, "#f1ecdc");
    g.fillStyle = fill;
    g.fill();
    g.save();
    g.clip();
    g.lineWidth = 0.5;
    g.strokeStyle = "rgba(84,140,205,0.42)";
    for (let y = 7.5; y < H; y += 8) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
    if (margin) {
      g.strokeStyle = "rgba(222,70,86,0.65)";
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(margin, 0);
      g.lineTo(margin, H);
      g.stroke();
    }
    g.restore();
  }

  function outline(g, A, B) {
    g.beginPath();
    A.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    for (let i = B.pts.length - 1; i >= 0; i--) g.lineTo(B.pts[i][0], B.pts[i][1]);
  }

  /** Nét run tay: đi theo đường nhưng lệch một chút, tô hai lượt như người ta đồ lại. */
  function wobble(g, pts, amount, shift) {
    g.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i];
      const dx = Math.sin(x * 0.9 + y * 1.7 + shift) * amount;
      const dy = Math.sin(x * 0.63 - y * 1.1 + shift * 2.1) * amount;
      if (i) g.lineTo(x + dx, y + dy);
      else g.moveTo(x + dx, y + dy);
    }
    g.stroke();
  }

  /** Đất: gạch chéo dày mỏng không đều, chừa chỗ hang ra. Vẽ lên một canvas riêng vì phải khoét. */
  function drawSoil(g, colony, ink, w) {
    const { A, B } = colony.curves();
    const { world } = colony;
    const from = world.margin ? world.margin + 2 : 1.5;
    const rnd = noise(world.seed);
    g.lineCap = "round";
    g.strokeStyle = ink;
    for (let x = from - 14; x < w; x += 2.15) {
      let y = TOP + 0.6;
      while (y < H) {
        const len = 6 + rnd() * 11;
        const end = Math.min(H + 1, y + len);
        const skew = 0.62;
        const x0 = x + (H - y) * skew + rnd() * 0.7;
        const x1 = x + (H - end) * skew + rnd() * 0.7;
        if (Math.min(x0, x1) > from && Math.max(x0, x1) < w - 3) {
          g.globalAlpha = 0.2 + rnd() * 0.26;
          g.lineWidth = 0.5 + rnd() * 0.35;
          g.beginPath();
          g.moveTo(x0, y);
          g.quadraticCurveTo((x0 + x1) / 2 + rnd() - 0.5, (y + end) / 2, x1, end);
          g.stroke();
        }
        y = end + 0.5 + rnd() * 1.6;
      }
    }
    // Vài hòn sỏi.
    g.globalAlpha = 0.6;
    g.lineWidth = 0.6;
    for (let i = 0; i < w / 60; i++) {
      const [px, py, r] = [from + 6 + rnd() * (w - from - 16), 5 + rnd() * 23, 1 + rnd() * 1.1];
      g.beginPath();
      g.ellipse(px, py, r * 1.3, r, rnd(), 0, TAU);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "destination-out";
    outline(g, A, B);
    g.fill();
    g.globalCompositeOperation = "source-over";
  }
  const TOP = 1.2;

  function drawWalls(g, colony, ink) {
    const { A, B } = colony.curves();
    g.strokeStyle = ink;
    g.lineCap = "round";
    g.lineJoin = "round";
    const skip = colony.world.margin;
    const a = A.pts.filter((p) => p[0] > skip);
    for (const [wide, alpha, amount, shift] of [[0.95, 0.9, 0.22, 0], [0.5, 0.55, 0.5, 4]]) {
      g.lineWidth = wide;
      g.globalAlpha = alpha;
      wobble(g, a, amount, shift);
      wobble(g, B.pts, amount, shift);
    }
    g.globalAlpha = 1;
  }

  function crumb(g, x, y, r, turn, ink) {
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.beginPath();
    g.moveTo(-r, -r * 0.5);
    g.lineTo(-r * 0.1, -r);
    g.lineTo(r, -r * 0.3);
    g.lineTo(r * 0.7, r * 0.8);
    g.lineTo(-r * 0.7, r * 0.7);
    g.closePath();
    g.fillStyle = FOOD;
    g.fill();
    g.strokeStyle = ink;
    g.lineWidth = 0.5;
    g.stroke();
    g.restore();
  }

  function soilGrain(g, x, y, r, ink) {
    g.strokeStyle = ink;
    g.lineWidth = 0.55;
    g.beginPath();
    for (let i = 0; i < 14; i++) {
      const a = i * 2.3;
      const d = r * (0.35 + 0.65 * ((i * 7) % 5) / 4);
      g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    g.stroke();
  }

  /** Kho bánh, trứng và đống đất: đứng yên nên nằm chung lớp với hang. */
  function drawStuff(g, colony, ink) {
    const { A, B } = colony.curves();
    const { world } = colony;
    const ground = (x) => A.point(A.find(x, (p) => p[1] > 14)).y;
    if (world.store < world.dug - 8) {
      // Xếp thành đống: hàng dưới nhiều, hàng trên ít.
      let left = Math.round(world.food);
      for (let row = 0, wide = 8; left > 0 && wide > 0; row++, wide -= 2) {
        const n = Math.min(left, wide);
        for (let i = 0; i < n; i++) {
          const x = world.store + 3 + (i - (n - 1) / 2) * 2.5;
          crumb(g, x, ground(x) - 1.3 - row * 2, 1.45, i * 1.9 + row, ink);
        }
        left -= n;
      }
    }
    if (world.queen < world.dug - 14) {
      for (let i = 0; i < 6; i++) {
        const x = world.queen - 21 + i * 2.6;
        const y = ground(x) - 1.1 - (i % 2) * 1.2;
        g.beginPath();
        g.ellipse(x, y, 1.5, 0.95, -0.5 + i * 0.3, 0, TAU);
        g.fillStyle = "#fffdf4";
        g.fill();
        g.strokeStyle = ink;
        g.lineWidth = 0.5;
        g.stroke();
      }
    }
    // Đống đất ngoài cửa hang.
    if (world.mound > 0) {
      const rnd = noise(5);
      g.globalAlpha = 0.8;
      for (let i = 0; i < Math.min(26, world.mound); i++) {
        const x = world.door + 22 + (rnd() + rnd() - 1) * 11;
        const p = B.point(B.find(x, (q) => q[1] <= 1.6));
        soilGrain(g, p.x, p.y + rnd() * Math.max(0, TOP - p.y), 0.8, ink);
      }
      g.globalAlpha = 1;
    }
  }

  /** Ba cặp chân: chỗ bám thân, chỗ đặt bàn chân so với thân, và lượt bước (kiểu ba chân một nhịp). */
  const LEGS = [
    { hip: 1, foot: 4.4, knee: 3, turn: 0 },
    { hip: 0.1, foot: 0.4, knee: 1, turn: 0.5 },
    { hip: -0.8, foot: -4.7, knee: -3.2, turn: 0 },
  ];
  const STANCE = 0.62;

  /**
   * Một con kiến. Thân đi theo hướng vách; từng bàn chân đặt trên vách và đứng yên trong lúc thân lướt qua.
   */
  function drawAnt(g, colony, ant, ink, paper, queen) {
    const p = colony.pose(ant);
    const face = ant.face;
    const asleep = ant.pose === "sleep";
    const k = ant.size * (queen ? 1.4 : 1);
    const line = colony.path(ant);
    const stride = colony.stride(ant);
    const moving = ant.speed > 1 && !ant.fall;
    const bob = moving ? Math.sin(ant.phase * TAU * 2) * 0.22 : 0;
    const digging = ant.pose === "dig";
    const nod = digging ? Math.sin(ant.wave * 3.2) * 0.8 : ant.pose === "greet" ? Math.sin(ant.wave * 2) * 0.25 : 0;
    const height = (asleep ? 1.6 : 3.3) + bob;
    const X = (x, y) => p.x + (p.fx * x * face + p.nx * y) * k;
    const Y = (x, y) => p.y + (p.fy * x * face + p.ny * y) * k;
    const flip = Math.sign(p.fx * p.ny - p.fy * p.nx) * -1;
    const tilt = Math.atan2(p.fy, p.fx);
    const blob = (x, y, rx, ry, a) => {
      g.beginPath();
      g.ellipse(X(x, y), Y(x, y), Math.max(0.3, rx * k * Math.max(0.35, Math.abs(face))), ry * k, tilt - a * flip * Math.sign(face || 1), 0, TAU);
    };

    const legs = (far) => {
      g.beginPath();
      for (let i = 0; i < 3; i++) {
        const L = LEGS[i];
        const cycle = (((ant.phase + L.turn + (far ? 0.5 : 0)) % 1) + 1) % 1;
        let reach = 0;
        let lift = 0;
        if (moving) {
          if (cycle < STANCE) reach = stride * (STANCE / 2 - cycle) / k;
          else {
            const t = (cycle - STANCE) / (1 - STANCE);
            reach = stride * STANCE * (t - 0.5) / k;
            lift = Math.sin(t * Math.PI) * 1.5;
          }
        }
        let fx = L.foot * (asleep ? 0.7 : 1) + reach + (far ? 0.8 : 0);
        let foot;
        if (ant.fall) {
          // Đang rơi: chân quơ trong không khí.
          const wave = Math.sin(ant.wave * 6 + i * 2 + (far ? 1 : 0));
          foot = [X(fx, 0.6 + wave), Y(fx, 0.6 + wave)];
        } else if (ant.pose === "groom" && i === 0) {
          foot = [X(4.6, height + 0.2 + Math.sin(ant.wave * 4 + (far ? 2 : 0)) * 0.8), Y(4.6, height + 0.2 + Math.sin(ant.wave * 4 + (far ? 2 : 0)) * 0.8)];
        } else if (digging && i === 0) {
          const s = Math.sin(ant.wave * 5 + (far ? 3 : 0));
          foot = [X(5 + s, 2.4 + s), Y(5 + s, 2.4 + s)];
        } else {
          const q = line.point(ant.d + fx * k * face);
          foot = [q.x + p.nx * lift * k, q.y + p.ny * lift * k];
        }
        const [hx, hy] = [X(L.hip, height - 0.2), Y(L.hip, height - 0.2)];
        const kneeX = L.knee + reach * 0.45 + (far ? 0.5 : 0);
        const kneeY = height + (asleep ? 0.3 : 1.7) + lift * 0.4;
        g.moveTo(hx, hy);
        g.lineTo(X(kneeX, kneeY), Y(kneeX, kneeY));
        g.lineTo(foot[0], foot[1]);
      }
      g.stroke();
    };

    g.lineCap = "round";
    g.lineJoin = "round";
    g.strokeStyle = ink;
    g.fillStyle = ink;
    g.lineWidth = 0.55 * k;
    g.globalAlpha = 0.62;
    legs(true);
    g.globalAlpha = 1;

    // Bụng: tô đặc, chừa một vệt sáng như khi tô bằng bút bi.
    const long = queen ? 4.6 : 2.6;
    const gx = queen ? -6.6 : -4.75;
    blob(gx, height + 0.5, long, queen ? 2.5 : 1.7, 0.22);
    g.fill();
    g.strokeStyle = paper;
    g.lineWidth = 0.45 * k;
    g.globalAlpha = 0.75;
    g.beginPath();
    for (const o of queen ? [-3, -1.2, 0.8, 2.4] : [-0.9, 0.7]) {
      g.moveTo(X(gx + o, height + 1.9), Y(gx + o, height + 1.9));
      g.lineTo(X(gx + o - 0.35, height + 0.7), Y(gx + o - 0.35, height + 0.7));
    }
    g.stroke();
    g.globalAlpha = 1;
    g.strokeStyle = ink;
    blob(-1.8, height + 0.05, 0.65, 0.45, 0);
    g.fill();
    blob(0.15, height + 0.1, 1.6, 0.8, 0.08);
    g.fill();
    const hx = 3.1 + (digging ? nod * 0.6 : 0);
    const hy = height + (asleep ? -0.3 : 0.55) + nod * 0.5;
    blob(hx, hy, 1.5, 1.2, -0.25);
    g.fill();
    g.beginPath();
    g.arc(X(hx + 0.35, hy + 0.35), Y(hx + 0.35, hy + 0.35), 0.4 * k, 0, TAU);
    g.fillStyle = paper;
    if (!asleep) g.fill();

    // Râu gấp khúc và hàm.
    g.lineWidth = 0.5 * k;
    g.beginPath();
    for (const o of [0, 1]) {
      const w = asleep ? -2.4 : Math.sin(ant.wave * (ant.pose === "sniff" || ant.pose === "greet" ? 2.4 : 1) + o * 1.4) * 0.9;
      g.moveTo(X(hx + 0.7, hy + 0.9), Y(hx + 0.7, hy + 0.9));
      g.lineTo(X(hx + 1.5 + o * 0.4, hy + 2.3 + w * 0.3), Y(hx + 1.5 + o * 0.4, hy + 2.3 + w * 0.3));
      g.lineTo(X(hx + 3.5 + o * 0.3, hy + 1.6 + w), Y(hx + 3.5 + o * 0.3, hy + 1.6 + w));
    }
    const bite = digging ? Math.abs(Math.sin(ant.wave * 6)) * 0.5 : ant.carry ? 0.5 : 0.15;
    g.moveTo(X(hx + 1.4, hy), Y(hx + 1.4, hy));
    g.lineTo(X(hx + 2.3, hy + bite), Y(hx + 2.3, hy + bite));
    g.moveTo(X(hx + 1.3, hy - 0.4), Y(hx + 1.3, hy - 0.4));
    g.lineTo(X(hx + 2.2, hy - 0.4 - bite), Y(hx + 2.2, hy - 0.4 - bite));
    g.stroke();

    if (ant.carry === "food") crumb(g, X(hx + 3, hy + 0.3), Y(hx + 3, hy + 0.3), 1.6, ant.phase * 0.2, ink);
    if (ant.carry === "soil") soilGrain(g, X(hx + 2.9, hy + 0.1), Y(hx + 2.9, hy + 0.1), 1.35, ink);

    g.strokeStyle = ink;
    g.lineWidth = 0.7 * k;
    legs(false);

    if (queen) {
      // Vương miện nguệch ngoạc.
      g.lineWidth = 0.6;
      g.beginPath();
      [[-1, 1.2], [-1.2, 2.9], [-0.3, 2], [0.3, 3.2], [0.9, 2], [1.6, 2.7], [1.3, 1.1]].forEach(([x, y], i) =>
        i ? g.lineTo(X(hx - 0.4 + x, hy + y), Y(hx - 0.4 + x, hy + y)) : g.moveTo(X(hx - 0.4 + x, hy + y), Y(hx - 0.4 + x, hy + y)),
      );
      g.closePath();
      g.fillStyle = FOOD;
      g.fill();
      g.stroke();
    }
    if (asleep) {
      // "z" bay lên, vẽ bằng nét chứ không dùng chữ.
      const t = (ant.wave * 0.12) % 1;
      const [zx, zy, s] = [X(5, 0) , p.y + (p.ny < 0 ? -6 : 7) - t * 2.5, 0.9 + t * 0.7];
      g.globalAlpha = Math.sin(t * Math.PI) * 0.9;
      g.lineWidth = 0.5;
      g.beginPath();
      g.moveTo(zx - s, zy - s);
      g.lineTo(zx + s, zy - s);
      g.lineTo(zx - s, zy + s);
      g.lineTo(zx + s, zy + s);
      g.stroke();
      g.globalAlpha = 1;
    }
    if (ant.speed > 34 && !ant.fall) {
      // Vạch tốc độ phía sau.
      g.globalAlpha = 0.5;
      g.lineWidth = 0.45;
      g.beginPath();
      for (const [y, l] of [[2.2, 3.5], [4, 2.2]]) {
        g.moveTo(X(-8.4, y), Y(-8.4, y));
        g.lineTo(X(-8.4 - l, y), Y(-8.4 - l, y));
      }
      g.stroke();
      g.globalAlpha = 1;
    }
  }

  function drawDust(g, colony, ink) {
    g.fillStyle = ink;
    for (const p of colony.dust) {
      g.globalAlpha = Math.max(0, p.life);
      g.beginPath();
      g.arc(p.x, p.y, 0.5, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  globalThis.AntPen = { INKS, inkName, drawPaper, drawSoil, drawWalls, drawStuff, drawAnt, drawDust, crumb };
})();
