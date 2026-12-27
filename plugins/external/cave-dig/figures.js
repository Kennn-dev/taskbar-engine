// Hình vẽ trên vách hang: người que đi săn, nai, bò rừng, ngựa, voi, hổ, cá, chim, bọ ba thùy, cúc đá.
// Mỗi con là một bộ khớp: chân gập ở gối, cổ, đầu, đuôi, sống lưng cử động riêng. Chỉ vẽ, không tự nghĩ.
(function () {
  "use strict";

  const { sin, cos, PI, hypot, atan2, max, min, acos } = Math;
  const TAU = PI * 2;

  const PAINT = { red: "#8c2f16", ochre: "#b5622a", yellow: "#c98a34", black: "#241712", brown: "#5d2f1b", white: "#f3e6c8" };

  /** Gối của chân hai đốt dài a, b nối từ (x0, y0) tới (x1, y1); `bend` ±1 là gập về trước hay sau. */
  function knee(x0, y0, x1, y1, a, b, bend) {
    const d = min(max(hypot(x1 - x0, y1 - y0), 0.01), (a + b) * 0.999);
    const base = atan2(y1 - y0, x1 - x0);
    const k = acos(min(1, max(-1, (a * a + d * d - b * b) / (2 * a * d))));
    return [x0 + cos(base - k * bend) * a, y0 + sin(base - k * bend) * a];
  }

  /** Nét thuôn qua các điểm, dày `w[i]` ở điểm i. */
  function limb(g, pts, w) {
    for (let i = 1; i < pts.length; i++) {
      const [[x0, y0], [x1, y1]] = [pts[i - 1], pts[i]];
      const a = atan2(y1 - y0, x1 - x0) + PI / 2;
      const [r0, r1] = [w[i - 1] / 2, w[i] / 2];
      g.beginPath();
      g.arc(x0, y0, r0, a, a + PI);
      g.arc(x1, y1, r1, a + PI, a + TAU);
      g.closePath();
      g.fill();
    }
  }

  function curve(g, pts, close = true) {
    const n = pts.length;
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    g.beginPath();
    if (close) {
      g.moveTo(...mid(pts[n - 1], pts[0]));
      for (let i = 0; i < n; i++) g.quadraticCurveTo(...pts[i], ...mid(pts[i], pts[(i + 1) % n]));
      g.closePath();
    } else {
      g.moveTo(...pts[0]);
      for (let i = 1; i < n - 1; i++) g.quadraticCurveTo(...pts[i], ...(i === n - 2 ? pts[n - 1] : mid(pts[i], pts[i + 1])));
    }
  }

  // ---- Bốn chân --------------------------------------------------------------------

  /** len: nửa thân; leg: chân; back/hump/belly: dáng lưng, vai, bụng; neck: [dài, góc]; head: cỡ. */
  const BEASTS = {
    deer: { len: 5.2, leg: 6.6, back: 3.6, hump: 4, belly: 0.9, neck: [5.2, -1], head: 2.5, coat: "ochre", line: "brown", tail: 1.6, stride: 2.9, w: 1.5 },
    bison: { len: 6.6, leg: 4.8, back: 4.6, hump: 8, belly: 1.8, neck: [3.6, 0.15], head: 3.4, coat: "red", line: "black", tail: 5, stride: 2.2, w: 2 },
    horse: { len: 5.8, leg: 5.8, back: 4, hump: 4.4, belly: 1.8, neck: [5, -0.72], head: 2.7, coat: "yellow", line: "black", tail: 5.6, stride: 3, w: 1.6 },
    mammoth: { len: 7, leg: 5.6, back: 6.2, hump: 10, belly: 2.6, neck: [4, -0.42], head: 4.3, coat: "brown", line: "black", tail: 3.4, stride: 1.9, w: 2.9 },
    sabre: { len: 6, leg: 4.7, back: 3.3, hump: 4, belly: 1, neck: [3.5, -0.42], head: 2.7, coat: "yellow", line: "black", tail: 3, stride: 3, w: 1.8 },
  };

  /** a: { kind, phase, speed (0 đứng, 1 đi, 2 phi), graze 0–1, look, t } */
  function beast(g, a, ink) {
    const b = BEASTS[a.kind];
    const go = min(1, a.speed);
    const run = max(0, a.speed - 1);
    const p = a.phase;
    const bob = go * sin(p * 2) * (0.35 + run * 0.9);
    const rock = run * sin(p) * 0.13; // lúc phi, thân chúc lên chúc xuống
    const hipY = -b.leg - bob * 0.6;
    const L = b.len;
    const at = (x, y) => [x * cos(rock) - y * sin(rock), hipY + x * sin(rock) + y * cos(rock)];
    const breath = sin(a.t * 1.7) * 0.14;

    // Bốn chân: hai chân bên kia tối hơn, vẽ trước.
    const walk = [[-L + 0.9, 0, 1, 1], [L - 1, 0.25, -1, 1], [-L + 1.7, 0.5, 1, 0], [L - 0.2, 0.75, -1, 0]];
    const lope = [0, 0.52, 0.12, 0.64];
    const legs = walk.map(([x, ph, bend, near], i) => {
      const q = p + TAU * (ph * (1 - run) + lope[i] * run);
      const s = b.stride * go * (1 + run * 0.7);
      const [hx, hy] = at(x, 0.2);
      const fx = x + cos(q) * s + (x > 0 ? 0.3 : -0.4);
      const fy = -max(0, -sin(q)) * (1.5 + run * 1.8) * go;
      const [kx, ky] = knee(hx, hy, fx, fy, b.leg * 0.56, b.leg * 0.56, bend);
      return { pts: [[hx, hy], [kx, ky], [fx, fy]], near };
    });
    const drawLegs = (near) => {
      g.fillStyle = ink(near ? b.coat : b.line);
      for (const l of legs) if (l.near === near) limb(g, l.pts, [b.w * 1.7, b.w * 0.85, b.w * 0.6]);
    };
    drawLegs(0);

    // Đuôi hai đốt, phất trễ hơn thân.
    const [tx, ty] = at(-L - 0.6, -b.back * 0.75);
    const wag = sin(a.t * 2.3) * 0.5 + go * sin(p - 1) * 0.35;
    const ta = PI - 0.35 - run * 0.25;
    const t1 = [tx + cos(ta + wag * 0.4) * b.tail * 0.5, ty + 0.9 - run * 1.2];
    const t2 = [t1[0] - b.tail * (0.12 + run * 0.45) + wag, t1[1] + b.tail * 0.62 * (1 - run * 0.7)];
    g.fillStyle = ink(b.line);
    limb(g, [[tx, ty], t1, t2], a.kind === "horse" ? [0.8, 1.7, 0.4] : [0.8, 0.6, 0.9]);

    // Thân: lưng gợn theo bước, bụng phập phồng.
    const flex = go * sin(p * 2 + 0.8) * 0.35 + run * sin(p + 1) * 0.7;
    const top = [at(-L - 1.4, -b.back * 0.35), at(-L, -b.back - 0.3), at(-L * 0.2, -b.back - flex + (b.hump - b.back) * 0.12), at(L * 0.55, -b.hump - 0.2 - flex * 0.3), at(L + 1, -b.hump * 0.62)];
    const under = [at(L + 1.6, -0.6), at(L * 0.6, 0.9), at(-L * 0.1, b.belly + breath - flex * 0.4), at(-L * 0.8, 0.7)];
    curve(g, [...top, ...under]);
    g.fillStyle = ink(b.coat);
    g.fill();
    drawLegs(1);

    // Cổ và đầu.
    const nod = go * sin(p * 2 - 0.9) * 0.09;
    const na = b.neck[1] + (a.graze || 0) * (0.95 - b.neck[1] * 0.35) + nod + rock - (a.look || 0) * 0.22;
    const [nx, ny] = at(L * 0.72, -b.hump * 0.58);
    const hx = nx + cos(na) * (b.neck[0] + 1.4);
    const hy = ny + sin(na) * (b.neck[0] + 1.4);
    g.fillStyle = ink(b.coat);
    limb(g, [[nx, ny], [hx, hy]], [b.hump * 0.78, b.head * 0.82]);
    const ha = (a.graze || 0) * 0.75 + 0.42 + nod * 1.6;
    g.save();
    g.translate(hx, hy);
    g.rotate(ha);
    head(g, a, b, ink);
    g.restore();

    // Nét than trên lưng, hơi rung như vẽ lại từng khung.
    g.strokeStyle = ink(b.line);
    g.lineWidth = 0.95;
    g.lineCap = "round";
    curve(g, [...top, [nx + cos(na - 1.1) * 1.6, ny + sin(na - 1.1) * b.head * 0.7], [hx - 0.4, hy - b.head * 0.42]], false);
    g.stroke();
    if (a.kind === "horse") {
      g.fillStyle = ink("black");
      for (let i = 0; i < 5; i++) {
        const u = i / 4;
        const mx = nx + (hx - nx) * u;
        const my = ny + (hy - ny) * u - b.head * 0.55 - (1 - u) * 0.7;
        limb(g, [[mx, my], [mx - 1.5 - run * 1.2, my - 0.9 + sin(p * 2 + i) * 0.5 * go]], [1.3, 0.5]);
      }
    }
    if (a.kind === "sabre") {
      g.fillStyle = ink("red");
      for (let i = 0; i < 4; i++) {
        const [sx, sy] = at(-L * 0.75 + i * L * 0.42, -b.back * 0.45 - (i % 2) * 0.9);
        limb(g, [[sx, sy], [sx + 0.5, sy + 1.1]], [0.9, 0.7]);
      }
    }
  }

  function head(g, a, b, ink) {
    const h = b.head;
    g.fillStyle = ink(b.coat);
    curve(g, [[-h * 0.5, -h * 0.55], [h * 0.35, -h * 0.55], [h * 1.25, -h * 0.12], [h * 1.3, h * 0.3], [h * 0.3, h * 0.5], [-h * 0.5, h * 0.45]]);
    g.fill();
    g.fillStyle = g.strokeStyle = ink(b.line);
    g.lineCap = "round";
    const line = (w, ...pts) => {
      g.lineWidth = w;
      curve(g, pts, false);
      g.stroke();
    };
    const twitch = sin(a.t * 3.1) > 0.93 ? 0.5 : 0;
    if (a.kind === "deer") {
      limb(g, [[-0.4, -1], [-1.9, -1.5 + twitch]], [0.9, 0.3]);
      line(0.6, [0, -1.2], [-1.6, -3.8], [-0.2, -6.4]);
      line(0.6, [0.3, -1.2], [1.6, -3.4], [3.6, -5]);
      line(0.5, [-1, -3.3], [-2.6, -4.4], [-2.9, -5.6]);
      line(0.5, [-0.9, -4.6], [0.4, -5], [0.9, -6]);
      line(0.5, [1.6, -3.2], [2, -4.6], [1.7, -5.6]);
    } else if (a.kind === "bison") {
      line(0.9, [-0.6, -1.7], [-0.4, -3.6], [1.4, -4.4]);
      line(0.8, [0.6, -1.7], [1.6, -3], [3, -3.2]);
      const sway = sin(a.phase * 2 - 1.5) * 0.5;
      limb(g, [[1, 1.2], [0.3 + sway, 4.2]], [2.4, 0.5]);
    } else if (a.kind === "horse") {
      limb(g, [[-0.5, -1.1], [-0.7 + twitch, -2.8]], [1, 0.3]);
      limb(g, [[2.7, 0.1], [3.2, 0.4]], [1.4, 1.2]);
    } else if (a.kind === "mammoth") {
      // Vòi bốn đốt cuộn riêng, ngà cong.
      const lift = a.trunk || 0;
      let [x, y, r] = [3.6, 0.6, 1.2 - lift * 1.5];
      const pts = [[x, y]];
      for (let i = 0; i < 4; i++) {
        r += -0.1 - lift * 0.35 + sin(a.t * 1.9 - i * 0.9) * 0.24;
        x += cos(r) * 2;
        y += sin(r) * 2;
        pts.push([x, y]);
      }
      g.fillStyle = ink(b.coat);
      limb(g, pts, [2.4, 1.9, 1.5, 1.2, 0.9]);
      g.strokeStyle = ink("white");
      line(1, [2.6, 1.6], [4.6, 4.6], [7.6, 3.4]);
      g.fillStyle = ink(b.line);
      limb(g, [[-1.2, -0.8], [-1.9, 1.6 + sin(a.t * 2.2) * 0.4]], [1.2, 2]);
    } else if (a.kind === "sabre") {
      limb(g, [[-0.6, -1.1], [-0.9, -2.2 + twitch]], [1.1, 0.5]);
      const gape = (a.gape || 0) * 0.6;
      g.fillStyle = ink(b.coat);
      limb(g, [[0.6, 1], [2.5, 1.5 + gape * 2.4]], [1.2, 0.8]);
      g.fillStyle = ink("white");
      limb(g, [[2.7, 0.7], [2.5, 3.6]], [0.9, 0.25]);
    }
    g.fillStyle = ink(b.coat === "yellow" ? "black" : "white");
    g.beginPath();
    g.arc(h * 0.35, -h * 0.12, 0.42, 0, TAU);
    g.fill();
  }

  // ---- Người -----------------------------------------------------------------------

  /** Tư thế: góc tay, chân, thân theo việc đang làm. a: { pose, phase, t, prop, hat, speed, paint } */
  function person(g, a, ink) {
    const p = a.phase;
    const t = a.t;
    let [lean, hip, lift] = [0.08, 7.2, 0];
    let feet;
    let hands; // tính từ vai
    const run = a.speed > 1;
    if (a.pose === "go" || a.pose === "carry") {
      const s = run ? 4.4 : 2.7;
      lean = run ? 0.42 : 0.12;
      lift = Math.abs(sin(p)) * (run ? 1.3 : 0.45);
      feet = [0, PI].map((o) => [cos(p + o) * s - lean * 1.5, -max(0, -sin(p + o)) * (run ? 3.4 : 1.5)]);
      hands = a.pose === "carry" ? [[1.6, -3.6], [-0.6, -3.8]] : [PI, 0].map((o) => [cos(p + o) * (run ? 3.4 : 2) + 0.6, 2.9 - max(0, cos(p + o)) * (run ? 2 : 0.8)]);
    } else if (a.pose === "dance") {
      const beat = sin(p);
      lift = Math.abs(beat) * 1.5;
      lean = sin(p * 0.5) * 0.22;
      feet = [[-1.6 + beat * 0.6, -max(0, beat) * 3.6], [1.6 + beat * 0.6, -max(0, -beat) * 3.6]];
      hands = [[-4 - beat * 0.6, -2.6 - sin(p + 0.7) * 2], [4 - beat * 0.6, -2.6 + sin(p + 0.7) * 2]];
    } else if (a.pose === "point") {
      lean = -0.12;
      lift = max(0, sin(t * 9)) * 0.9;
      feet = [[-1.5, 0], [1.7, 0]];
      hands = [[5.3, -1 + sin(t * 9) * 0.5], [-1.8, 2.6]];
    } else if (a.pose === "cheer") {
      lift = Math.abs(sin(t * 7)) * 2.4;
      feet = [[-1.8, -lift * 0.6], [1.8, -lift * 0.6]];
      hands = [[-3.4, -3.8 + sin(t * 14) * 0.6], [3.4, -3.8 - sin(t * 14) * 0.6]];
    } else if (a.pose === "scared") {
      lean = -0.5;
      hip = 5.6;
      feet = [[-2.4, 0], [2.2, 0]];
      hands = [[1.6 + sin(t * 40) * 0.25, -2.2], [2.2, -1 + sin(t * 37) * 0.25]];
    } else if (a.pose === "throw") {
      const u = min(1, a.act || 0);
      lean = -0.35 + u * 0.95;
      feet = [[-2.8, 0], [2.6, -max(0, 0.6 - u) * 2]];
      hands = [[-3 + u * 6.8, -2.6 + Math.abs(u - 0.5) * 2], [2.4 - u * 3, -0.4 + u * 2]];
    } else if (a.pose === "play") {
      lean = 0.1 + sin(t * 3) * 0.12;
      feet = [[-1.4, 0], [1.6, -max(0, sin(t * 6)) * 1.1]];
      hands = [[2.9, -1.1], [4.1, -0.3]];
    } else {
      // đứng: đổi chân trụ, thở, ngoái nhìn
      lean = 0.03 + sin(t * 0.9) * 0.05;
      feet = [[-1.3, 0], [1.3, 0]];
      hands = [[1.6, 3.2 + sin(t * 1.6) * 0.2], [-1.5, 3.3]];
    }
    const hx = 0;
    const hy = -hip - lift;
    const sx = hx + sin(lean) * 5.4;
    const sy = hy - cos(lean) * 5.4;
    const body = ink(a.paint || "black");
    const leg = (f) => limb(g, [[hx, hy], knee(hx, hy, f[0], f[1], 3.9, 3.9, 1), f], [1.9, 1.35, 0.8]);
    const arm = ([dx, dy]) => {
      const [ex, ey] = knee(sx, sy + 0.4, sx + dx, sy + dy, 2.75, 2.75, -1);
      limb(g, [[sx, sy + 0.4], [ex, ey], [sx + dx, sy + dy]], [1.1, 0.9, 0.6]);
      return [sx + dx, sy + dy];
    };
    g.fillStyle = body;
    leg(feet[1]);
    const far = arm(hands[1]);
    leg(feet[0]);
    // Thân thon ở eo như tranh vách.
    limb(g, [[sx, sy], [(sx + hx) / 2, (sy + hy) / 2], [hx, hy]], [2.9, 1.5, 1.9]);
    if (a.skirt) {
      const flare = cos(p) * 0.6;
      g.fillStyle = ink("red");
      curve(g, [[hx - 1, hy - 1.4], [hx + 1, hy - 1.4], [hx + 2.6 + flare, hy + 3], [hx, hy + 3.4], [hx - 2.6 + flare, hy + 3]]);
      g.fill();
      g.fillStyle = body;
    }
    const near = arm(hands[0]);
    const look = (a.look || 0) * 0.5;
    const nx = sx + sin(lean) * 2.5 + look;
    const ny = sy - 2.3;
    limb(g, [[sx, sy], [nx, ny]], [1, 1]);
    g.beginPath();
    g.ellipse(nx + 0.1, ny - 0.3, 1.5, 1.75, 0.15, 0, TAU);
    g.fill();
    g.strokeStyle = body;
    g.lineCap = "round";
    if (a.hat === "feathers") {
      for (let i = -1; i <= 1; i++) {
        const f = -PI / 2 + i * 0.5 - lean * 0.6 - cos(p) * 0.16;
        g.fillStyle = ink(i ? "red" : "white");
        limb(g, [[nx, ny - 1.4], [nx + cos(f) * 4.2, ny - 1 + sin(f) * 4.2]], [0.7, 1.1]);
      }
    } else if (a.hat === "mask") {
      g.fillStyle = ink("red");
      curve(g, [[nx - 2, ny - 3.4], [nx + 2, ny - 3.4], [nx + 2.3, ny], [nx, ny + 2.6], [nx - 2.3, ny]]);
      g.fill();
      g.fillStyle = ink("white");
      for (const s of [-0.9, 0.9]) {
        g.beginPath();
        g.arc(nx + s, ny - 0.8, 0.55, 0, TAU);
        g.fill();
      }
      g.fillStyle = body;
      limb(g, [[nx - 1.6, ny - 2.6], [nx - 3.4, ny - 5.6]], [0.9, 0.3]);
      limb(g, [[nx + 1.6, ny - 2.6], [nx + 3.4, ny - 5.6]], [0.9, 0.3]);
    } else if (a.hat === "bun") limb(g, [[nx - 1.1, ny - 1.2], [nx - 2.3 - (run ? 0.7 : 0), ny - 1.4]], [1.2, 1]);
    if (a.prop === "spear" && a.pose !== "carry" && !a.thrown) {
      const tilt = a.pose === "throw" ? -0.1 + (a.act || 0) * 0.3 : run ? -0.1 : a.pose === "go" ? -0.9 + sin(p * 2) * 0.05 : -1.45;
      spear(g, near[0], near[1], tilt, ink);
    } else if (a.prop === "flute" && a.pose === "play") {
      g.fillStyle = ink("white");
      limb(g, [[nx + 1.4, ny + 0.4], [far[0] + 1.4, far[1] + 0.4]], [0.7, 0.9]);
    }
  }

  function spear(g, x, y, a, ink) {
    const [c, s] = [cos(a), sin(a)];
    g.strokeStyle = ink("brown");
    g.lineWidth = 0.65;
    g.beginPath();
    g.moveTo(x - c * 5.5, y - s * 5.5);
    g.lineTo(x + c * 6, y + s * 6);
    g.stroke();
    g.fillStyle = ink("black");
    limb(g, [[x + c * 5.6, y + s * 5.6], [x + c * 7.8, y + s * 7.8]], [1.4, 0.2]);
  }

  // ---- Loài khác -------------------------------------------------------------------

  /** Cá vẽ kiểu X-quang: thấy cả xương sống, thân uốn từ đầu tới đuôi. */
  function fish(g, a, ink) {
    const n = 8;
    const s = a.size || 1;
    const pts = Array.from({ length: n + 1 }, (_, i) => {
      const u = i / n;
      return [5 * s - u * 11 * s, sin(a.phase - u * 4.2) * (0.25 + u * 1.7) * s * (0.5 + a.speed * 0.5)];
    });
    const wide = [0.5, 1.7, 2.4, 2.5, 2.1, 1.5, 0.9, 0.6, 0.5].map((w) => w * s);
    g.fillStyle = ink(a.paint || "red");
    curve(g, [...pts.map(([x, y], i) => [x, y - wide[i]]), ...pts.map(([x, y], i) => [x, y + wide[i]]).reverse()]);
    g.fill();
    const [ex, ey] = pts[n];
    const flap = sin(a.phase - 5) * 1.4 * s;
    limb(g, [[ex + 0.4, ey], [ex - 2.4 * s, ey - 2.6 * s + flap]], [1.2 * s, 0.5]);
    limb(g, [[ex + 0.4, ey], [ex - 2.4 * s, ey + 2.6 * s + flap]], [1.2 * s, 0.5]);
    g.strokeStyle = ink("white");
    g.lineWidth = 0.45;
    curve(g, pts.slice(1), false);
    g.stroke();
    g.beginPath();
    for (let i = 3; i < n - 1; i++) {
      g.moveTo(pts[i][0], pts[i][1]);
      g.lineTo(pts[i][0] - 0.7 * s, pts[i][1] - wide[i] * 0.65);
      g.moveTo(pts[i][0], pts[i][1]);
      g.lineTo(pts[i][0] - 0.7 * s, pts[i][1] + wide[i] * 0.65);
    }
    g.stroke();
    g.fillStyle = ink("black");
    g.beginPath();
    g.arc(pts[1][0], pts[1][1] - 0.5 * s, 0.55 * s, 0, TAU);
    g.fill();
  }

  /** Chim mỏ dài kiểu hình khắc trên trống đồng: cánh hai đốt, đuôi xòe. */
  function bird(g, a, ink) {
    const f = sin(a.phase);
    const y = -f * 0.8;
    g.fillStyle = ink(a.paint || "black");
    const wing = (near) => {
      const w1 = [-0.6 - near * 0.4, y - 3.4 * f];
      const w2 = [w1[0] - 3.4, w1[1] - 3 * sin(a.phase - 0.9)];
      limb(g, [[0.6, y], w1, w2], [2, 2.1, 0.4]);
    };
    wing(1);
    curve(g, [[-3.4, y + 0.3], [-1, y - 1.1], [2, y - 1], [3, y], [1, y + 1.2], [-1.6, y + 1]]);
    g.fill();
    for (let i = -1; i <= 1; i++) limb(g, [[-2.6, y + 0.2], [-6.4, y + i * 1.1 + f * 0.6]], [0.9, 0.7]);
    const nod = sin(a.phase - 0.6) * 0.5;
    limb(g, [[2.2, y - 0.3], [4.4, y - 1.4 + nod]], [1.3, 0.9]);
    limb(g, [[4.4, y - 1.4 + nod], [8.6, y - 0.5 + nod]], [1.5, 0.25]);
    limb(g, [[4.4, y - 1.8 + nod], [2.6, y - 3.2 + nod]], [0.8, 0.3]);
    g.fillStyle = ink("red");
    wing(0);
  }

  /** Bọ ba thùy nhìn từ trên: chín đốt lượn như sóng, chân hai bên bơi so le. */
  function trilobite(g, a, ink) {
    const n = 9;
    const s = a.size || 1;
    const seg = Array.from({ length: n }, (_, i) => [(3.4 - i * 1.15) * s, sin(a.phase * 0.5 - i * 0.55) * 0.5 * a.speed * s, (3 - Math.abs(i - 1.2) * 0.28) * s]);
    g.strokeStyle = ink("black");
    g.lineWidth = 0.5;
    g.beginPath();
    seg.forEach(([x, y, w], i) => {
      for (const d of [-1, 1]) {
        const k = sin(a.phase * 2 - i * 0.9 + (d > 0 ? PI : 0)) * 0.8 * a.speed;
        g.moveTo(x, y + d * w * 0.8);
        g.lineTo(x - 0.5 + k, y + d * (w + 1.5));
      }
    });
    for (const d of [-1, 1]) {
      g.moveTo(4.6 * s, d * 1.2 * s);
      g.quadraticCurveTo(7 * s, d * 1.6 * s, (8.6 + sin(a.t * 5 + d) * 0.5) * s, d * (3.4 + sin(a.t * 4) * 0.6) * s);
    }
    g.stroke();
    g.fillStyle = ink(a.paint || "ochre");
    curve(g, [[5 * s, 0], [4 * s, -3 * s], [2.4 * s, -3.6 * s], [2.4 * s, 3.6 * s], [4 * s, 3 * s]]);
    g.fill();
    seg.slice(1).forEach(([x, y, w]) => limb(g, [[x, y - w], [x, y + w]], [0.9 * s, 0.9 * s]));
    g.fillStyle = ink("red");
    limb(g, seg.slice(1).map(([x, y]) => [x, y]), seg.slice(1).map((_, i) => (1.7 - i * 0.14) * s));
    g.fillStyle = ink("white");
    for (const d of [-1, 1]) {
      g.beginPath();
      g.arc(3.4 * s, d * 1.5 * s, 0.6 * s, 0, TAU);
      g.fill();
    }
  }

  /** Cúc đá sống: vỏ xoắn, bơi giật lùi từng nhịp, xúc tu khép rồi xòe. */
  function ammonite(g, a, ink) {
    const s = a.size || 1;
    const push = max(0, sin(a.phase * 0.5)) ** 3;
    g.fillStyle = ink("yellow");
    for (let i = 0; i < 6; i++) {
      const spread = (i - 2.5) * 0.3 * (1 - push * 0.8);
      let [x, y, r] = [3.4 * s, 2.4 * s, 0.25 + spread];
      const pts = [[x, y]];
      for (let k = 0; k < 3; k++) {
        r += sin(a.t * 3 - k * 1.1 + i) * 0.28;
        x += cos(r) * (1.7 + push * 0.6) * s;
        y += sin(r) * (1.7 + push * 0.6) * s;
        pts.push([x, y]);
      }
      limb(g, pts, [0.9, 0.7, 0.5, 0.3]);
    }
    g.fillStyle = ink(a.paint || "ochre");
    g.beginPath();
    g.arc(0, 0, 4.4 * s, 0, TAU);
    g.fill();
    limb(g, [[0.5 * s, 3 * s], [4 * s, 2.5 * s]], [3 * s, 3 * s]);
    g.strokeStyle = ink("black");
    g.lineWidth = 0.75;
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      const q = 1.2 - u * TAU * 2.1;
      const r = 4.3 * s * (1 - u) ** 0.9;
      g.lineTo(cos(q) * r, sin(q) * r);
    }
    g.stroke();
    g.lineWidth = 0.4;
    g.beginPath();
    for (let i = 0; i < 11; i++) {
      const q = 1.6 + (i / 11) * TAU * 0.94;
      g.moveTo(cos(q) * 2.7 * s, sin(q) * 2.7 * s);
      g.lineTo(cos(q + 0.12) * 4.2 * s, sin(q + 0.12) * 4.2 * s);
    }
    g.stroke();
    g.fillStyle = ink("white");
    g.beginPath();
    g.arc(4.2 * s, 1.8 * s, 0.75 * s, 0, TAU);
    g.fill();
  }

  /** Bàn tay in trên vách. `neg`: phun màu quanh bàn tay. */
  function hand(g, ink, paint, s = 1, neg = false) {
    if (neg) {
      g.fillStyle = ink(paint);
      g.beginPath();
      g.ellipse(0, -0.4 * s, 5.4 * s, 6 * s, 0, 0, TAU);
      g.fill();
    }
    g.fillStyle = neg ? "#dcbb86" : ink(paint);
    g.beginPath();
    g.ellipse(0, 1.2 * s, 2 * s, 2.2 * s, 0, 0, TAU);
    g.fill();
    [[-1.6, -1.6, -3.2], [-0.55, -2, -4.3], [0.55, -2, -4.2], [1.5, -1.5, -3.2]].forEach(([x, y, e], i) => limb(g, [[x * 0.85 * s, 0], [x * s, y * s], [(x * 1.25 + (i - 1.5) * 0.12) * s, e * s]], [1 * s, 0.95 * s, 0.7 * s]));
    limb(g, [[-1.3 * s, 1.6 * s], [-3.4 * s, -0.3 * s]], [1.2 * s, 0.75 * s]);
  }

  const DRAW = { fish, bird, trilobite, ammonite, person };
  /** Vẽ một hình ở đúng chỗ; `a.shown` 0–1: hiện dần như được tô lên. */
  function draw(g, a, ink) {
    g.save();
    g.translate(a.x, a.y);
    g.scale((a.dir || 1) * (a.scale || 1), a.scale || 1);
    if (a.turn) g.rotate(a.turn);
    g.globalAlpha *= a.shown ?? 1;
    (DRAW[a.kind] || beast)(g, a, ink);
    g.restore();
  }

  globalThis.CaveFigures = { draw, spear, hand, limb, curve, PAINT, BEASTS };
})();
