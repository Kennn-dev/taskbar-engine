// Hình trên các đèn hình: nét lân tinh một màu, bản đồ đường bay, bệ phóng, cảnh tới đích.
// Toạ độ trong màn hình: gốc ở góc trên trái, cao 27 đơn vị (1 đơn vị = 1/32 chiều cao taskbar).
(function () {
  "use strict";
  const SH = 27;
  const TAU = Math.PI * 2;
  const { sin, cos, abs, min, max, hypot, atan2 } = Math;
  const FONT = '"Barlow Launch", "Arial Narrow", sans-serif';
  const clamp = (x, a, b) => max(a, min(b, x));
  const ease = (x) => ((x = clamp(x, 0, 1)), x * x * (3 - 2 * x));
  const mix = (a, b, k) => a + (b - a) * k;

  // ---- Bút vẽ: mỗi nét hai lượt, lượt rộng và mờ làm quầng sáng ----------------------

  function createPen(g, kit) {
    function stroke(w, a) {
      g.strokeStyle = kit.beam;
      g.lineJoin = g.lineCap = "round";
      g.globalAlpha = a * 0.24;
      g.lineWidth = w * 3.6;
      g.stroke();
      g.globalAlpha = a;
      g.lineWidth = w;
      g.stroke();
      g.globalAlpha = 1;
    }
    return {
      g,
      line(pts, w = 0.9, a = 1) {
        g.beginPath();
        for (let i = 0; i < pts.length; i += 2) g[i ? "lineTo" : "moveTo"](pts[i], pts[i + 1]);
        stroke(w, a);
      },
      arc(x, y, r, a0 = 0, a1 = TAU, w = 0.9, a = 1) {
        g.beginPath();
        g.arc(x, y, max(0.01, r), a0, a1);
        stroke(w, a);
      },
      oval(x, y, rx, ry, w = 0.9, a = 1) {
        g.beginPath();
        g.ellipse(x, y, max(0.01, rx), max(0.01, ry), 0, 0, TAU);
        stroke(w, a);
      },
      dot(x, y, r, a = 1) {
        g.fillStyle = kit.beam;
        g.globalAlpha = a * 0.25;
        g.beginPath();
        g.arc(x, y, r * 2.4, 0, TAU);
        g.fill();
        g.globalAlpha = a;
        g.beginPath();
        g.arc(x, y, r, 0, TAU);
        g.fill();
        g.globalAlpha = 1;
      },
      fill(pts, a) {
        g.fillStyle = kit.beam;
        g.globalAlpha = a;
        g.beginPath();
        for (let i = 0; i < pts.length; i += 2) g[i ? "lineTo" : "moveTo"](pts[i], pts[i + 1]);
        g.fill();
        g.globalAlpha = 1;
      },
      /** Tô đen phía trong để che nét phía sau. */
      mask(pts) {
        g.fillStyle = kit.tube;
        g.beginPath();
        for (let i = 0; i < pts.length; i += 2) g[i ? "lineTo" : "moveTo"](pts[i], pts[i + 1]);
        g.fill();
      },
      text(s, x, y, size, a = 1, align = "left", room) {
        g.font = `600 ${size}px ${FONT}`;
        g.textAlign = align;
        g.textBaseline = "alphabetic";
        g.strokeStyle = g.fillStyle = kit.beam;
        g.lineWidth = 2.2;
        g.globalAlpha = a * 0.16;
        g.strokeText(s, x, y, room);
        g.globalAlpha = a;
        g.fillText(s, x, y, room);
        g.globalAlpha = 1;
      },
      at(x, y, a, fn, s = 1) {
        g.save();
        g.translate(x, y);
        g.rotate(a);
        g.scale(s, s);
        fn();
        g.restore();
      },
    };
  }

  // Số nét thẳng trong ô 6 x 10, như máy vẽ véc-tơ.
  const DIGITS = {
    0: [[1, 0, 5, 0, 6, 1, 6, 9, 5, 10, 1, 10, 0, 9, 0, 1, 1, 0]],
    1: [[1, 2, 3, 0, 3, 10], [1, 10, 5, 10]],
    2: [[0, 1, 1, 0, 5, 0, 6, 1, 6, 4, 0, 10, 6, 10]],
    3: [[0, 0, 6, 0, 3, 4, 5, 4, 6, 5, 6, 9, 5, 10, 1, 10, 0, 9]],
    4: [[4.6, 10, 4.6, 0, 0, 7, 6, 7]],
    5: [[6, 0, 0, 0, 0, 4, 5, 4, 6, 5, 6, 9, 5, 10, 0, 10]],
    6: [[5.4, 0, 2, 0, 0, 3, 0, 9, 1, 10, 5, 10, 6, 9, 6, 5.6, 5, 4.6, 0, 4.6]],
    7: [[0, 0, 6, 0, 2, 10]],
    8: [[1, 0, 5, 0, 6, 1, 6, 4, 5, 4.8, 6, 5.6, 6, 9, 5, 10, 1, 10, 0, 9, 0, 5.6, 1, 4.8, 0, 4, 0, 1, 1, 0], [1, 4.8, 5, 4.8]],
    9: [[6, 5.4, 1, 5.4, 0, 4.4, 0, 1, 1, 0, 5, 0, 6, 1, 6, 7, 4, 10, 0.6, 10]],
    "-": [[1, 5, 5, 5]],
    "+": [[1, 5, 5, 5], [3, 3, 3, 7]],
    T: [[0, 0, 6, 0], [3, 0, 3, 10]],
  };
  function digits(pen, s, x, y, h, w = 1, a = 1) {
    const k = h / 10;
    for (const ch of s) {
      for (const l of DIGITS[ch] ?? []) pen.line(l.map((v, i) => (i % 2 ? y : x) + v * k), w, a);
      x += 8.4 * k;
    }
    return x;
  }

  // ---- Đường bay ---------------------------------------------------------------------

  const MOON = (w) => [w - 25, 13.4, 7.4];
  const GROUND = 24;
  /** Điểm mốc của từng chuyến; đường bay là đường cong trơn đi qua chúng. */
  const ROUTES = {
    orbit(w) {
      return Array.from({ length: 41 }, (_, i) => [mix(8, w - 22, i / 40), 13.4 - 8.6 * sin((i / 40) * TAU * 1.75)]);
    },
    flyby(w) {
      const [mx, my, r] = MOON(w);
      const R = r + 3;
      const loop = [-1.57, -0.94, -0.31, 0.31, 0.94, 1.57].map((a) => [mx + cos(a) * R, my + sin(a) * R]);
      return [[25, 11], [w * 0.28, 5], [w * 0.55, 5], [mx - 12, my - R - 0.3], ...loop, [mx - 12, my + R - 0.3], [w * 0.55, 20.5], [w * 0.4, 21.6], [40, 18]];
    },
    station: (w) => [[25, 11], [w * 0.2, 4], [w * 0.36, 9], [w * 0.52, 18], [w * 0.68, 15], [w * 0.8, 11.6], [w - 36, 11.5]],
    comet: (w) => [[25, 11], [w * 0.22, 5], [w * 0.42, 9], [w * 0.6, 19], [w * 0.74, 16], [w * 0.82, 11]],
    splash: (w) => [[20, 21], [w * 0.14, 11], [w * 0.28, 4], [w * 0.45, 2.6], [w * 0.62, 5.5], [w * 0.74, 12], [w * 0.78, 19.6]],
    landing: (w) => [[25, 11], [w * 0.2, 4.6], [w * 0.4, 6], [w * 0.55, 12], [w * 0.66, 9], [w * 0.75, 5], [w * 0.8, 10], [w * 0.81, 18.6]],
  };
  const SLOW_END = { landing: 1, splash: 1, station: 1 };

  const cache = new Map();
  function route(id, w) {
    const key = `${id}:${w}`;
    if (cache.has(key)) return cache.get(key);
    const c = ROUTES[id](w);
    const pts = [];
    for (let i = 0; i < c.length - 1; i++) {
      const [p0, p1, p2, p3] = [c[max(0, i - 1)], c[i], c[i + 1], c[min(c.length - 1, i + 2)]];
      for (let k = 0; k < 16; k++) {
        const t = k / 16;
        pts.push([0, 1].map((d) => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t ** 3)));
      }
    }
    pts.push(c.at(-1));
    const at = [0];
    for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    if (cache.size > 24) cache.clear();
    const r = { pts, at, length: at.at(-1) };
    cache.set(key, r);
    return r;
  }

  /** Chỗ của tàu khi đã đi `u` (0–1) thời gian bay, trên màn hình rộng `w`. */
  function place(id, u, w) {
    const { pts, at, length } = route(id, w);
    u = clamp(u, 0, 1);
    const s = length * (SLOW_END[id] ? 1 - (1 - u) ** 1.5 : u);
    let lo = 0;
    let hi = at.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (at[m] <= s) lo = m;
      else hi = m;
    }
    const k = (s - at[lo]) / (at[hi] - at[lo] || 1);
    const [ax, ay] = pts[lo];
    const [bx, by] = pts[hi];
    return { x: mix(ax, bx, k), y: clamp(mix(ay, by, k), 1.5, 25.5), a: atan2(by - ay, bx - ax) };
  }
  /** Như trên, cộng phần lệch do bấm sớm hay trễ. */
  function flown(o, t, w) {
    const p = place(o.mission.id, t / o.mission.fly, w);
    return { ...p, y: clamp(p.y + o.drift(t), 1.5, 25.5) };
  }

  // ---- Đồ vật -------------------------------------------------------------------------

  function earth(pen, t) {
    const [x, y, r] = [12, 27, 18];
    pen.arc(x, y, r, 0, TAU, 0.9);
    for (let i = 0; i < 4; i++) {
      const k = cos(((i + (t * 0.12) % 1) / 4) * Math.PI);
      pen.oval(x, y, abs(k) * r, r, 0.5, 0.45);
    }
    for (const d of [0.35, 0.72]) {
      const half = Math.sqrt(1 - d * d) * r;
      pen.line([x - half, y - d * r, x + half, y - d * r], 0.5, 0.45);
    }
  }

  function moon(pen, w, t, seen) {
    const [x, y, r] = MOON(w);
    pen.arc(x, y, r);
    if (seen <= 0) {
      pen.oval(x - 3, y - 3, 2, 1.5, 0.6, 0.6);
      pen.oval(x + 3, y + 1, 1.6, 1.3, 0.6, 0.6);
      pen.oval(x - 1.6, y + 4.4, 1.3, 0.8, 0.6, 0.6);
      return;
    }
    // Phía khuất có Thỏ Ngọc giã thuốc
    const hit = abs(sin(t * 4)) * 2.6;
    pen.oval(x - 2.2, y + 2, 2.2, 2.9, 0.7, seen);
    pen.arc(x - 1.4, y - 2, 1.7, 0, TAU, 0.7, seen);
    pen.line([x - 2.2, y - 3.4, x - 3.4, y - 6.4], 0.9, seen);
    pen.line([x - 1.2, y - 3.6, x - 1.4, y - 6.8], 0.9, seen);
    pen.line([x - 0.6, y + 0.6, x + 2.6, y - hit], 0.8, seen);
    pen.line([x + 2.6, y - 2.4 - hit, x + 2.6, y + 2.6 - hit], 1, seen);
    pen.line([x + 0.8, y + 2.4, x + 1.4, y + 4.8, x + 3.8, y + 4.8, x + 4.4, y + 2.4], 0.8, seen);
  }

  // Bờ biển vẽ thô trên bản đồ kinh vĩ, chỉ để nhận ra các châu lục.
  const COASTS = [
    [-165, 65, -140, 70, -95, 70, -62, 58, -55, 50, -72, 42, -80, 27, -97, 27, -96, 18, -82, 9, -106, 22, -124, 42, -132, 56, -165, 65],
    [-78, 8, -60, 9, -36, -6, -40, -22, -56, -36, -68, -52, -74, -44, -71, -20, -80, -4, -78, 8],
    [-16, 14, -8, 34, 10, 37, 32, 31, 43, 11, 51, 11, 40, -5, 38, -20, 27, -34, 18, -33, 11, -12, 9, 4, -7, 5, -16, 14],
    [-9, 38, 0, 48, 8, 56, 12, 66, 28, 71, 70, 72, 110, 75, 170, 68, 160, 60, 140, 54, 128, 38, 121, 30, 109, 20, 109, 11, 104, 9, 100, 14, 92, 22, 80, 9, 72, 20, 58, 25, 44, 13, 36, 30, 27, 38, 14, 40, 3, 42, -9, 38],
    [114, -22, 131, -12, 142, -11, 153, -26, 147, -38, 130, -32, 115, -34, 114, -22],
    [-52, 60, -42, 60, -22, 70, -30, 82, -56, 80, -52, 60],
    [96, 5, 106, -6, 118, -8, 118, 5, 110, 2, 96, 5],
  ];
  function worldMap(pen, w) {
    for (const c of COASTS) {
      const pts = c.map((v, i) => (i % 2 ? 0.5 + ((78 - v) / 126) * 26 : ((v + 180) / 360) * w));
      pen.fill(pts, 0.17);
      pen.line(pts, 0.5, 0.35);
    }
    for (const x of [0.25, 0.5, 0.75]) pen.line([w * x, 0, w * x, SH], 0.3, 0.22);
    pen.line([0, 15.2, w, 15.2], 0.3, 0.22);
  }

  function stars(pen, w, t) {
    let s = 11;
    for (let i = 0; i < w / 14; i++) {
      s = (s * 16807) % 2147483647;
      pen.dot(34 + (s % 997) / 997 * (w - 40), 1.5 + (s % 89) / 89 * 23, 0.35, 0.35 + 0.3 * sin(t * 1.3 + i * 2));
    }
  }

  function station(pen, x, y, t, docked) {
    pen.oval(x + 9, y, 2.6, 7.6);
    const turn = t * 0.7;
    for (let i = 0; i < 4; i++) {
      const a = turn + (i * Math.PI) / 2;
      pen.line([x + 9, y, x + 9 + cos(a) * 2.6, y + sin(a) * 7.6], 0.6, 0.8);
    }
    pen.line([x, y - 1.7, x + 7, y - 1.7], 0.8);
    pen.line([x, y + 1.7, x + 7, y + 1.7], 0.8);
    pen.line([x, y - 2.4, x, y + 2.4], 1.1);
    pen.line([x + 12, y, x + 18, y], 0.8);
    const tilt = 1.2 * sin(t * 0.5);
    for (const s of [-1, 1]) pen.line([x + 14, y + s * 1, x + 13 + tilt, y + s * 9, x + 19 + tilt, y + s * 9, x + 18, y + s * 1, x + 14, y + s], 0.7, 0.85);
    pen.dot(x + 9, y - 9.6, 0.9, sin(t * (docked ? 14 : 4)) > 0 ? 1 : 0.2);
  }

  function comet(pen, x, y, t, caught) {
    const r = caught ? 2.2 : 3;
    pen.arc(x, y, r + sin(t * 9) * 0.25);
    pen.line([x - 1, y - 0.6, x + 0.4, y + 0.8], 0.6, 0.7);
    for (let i = 0; i < 7; i++) {
      const spread = (i - 3) * 1.5;
      const n = 6;
      const pts = [];
      for (let k = 0; k <= n; k++) pts.push(x + 3 + k * (4.6 + (i % 2)), y - 0.9 * k + (spread * k) / n * 1.3 + sin(t * 7 + k * 1.2 + i * 2) * 0.5 * (k / n) * 2);
      pen.line(pts, 0.6, 0.7 - abs(i - 3) * 0.13);
    }
  }

  function sea(pen, w, t) {
    for (let r = 0; r < 2; r++) {
      const pts = [];
      for (let x = w * 0.56; x <= w; x += 3) pts.push(x, 22.6 + r * 2.4 + sin(x * 0.5 + t * (2 + r) + r * 2) * 0.7);
      pen.line(pts, 0.8, r ? 0.45 : 0.9);
    }
    const land = [0, GROUND, w * 0.06, GROUND, w * 0.2, GROUND - 1.4, w * 0.36, GROUND - 0.6, w * 0.5, GROUND, w * 0.56, GROUND + 1];
    pen.line(land, 0.8, 0.8);
    for (const x of [0.16, 0.3, 0.44]) {
      const p = [w * x, GROUND - 1];
      pen.line([p[0], p[1], p[0] + 0.6, p[1] - 5], 0.7, 0.7);
      for (const a of [-2.7, -2.1, -1, -0.4]) pen.line([p[0] + 0.6, p[1] - 5, p[0] + 0.6 + cos(a) * 3, p[1] - 4.4 + sin(a) * 1.8], 0.6, 0.7);
    }
  }

  const surface = (w) => [w * 0.62, SH, w * 0.67, 24.2, w * 0.71, 22.6, w * 0.74, 23.4, w * 0.775, 22.8, w * 0.85, 22.8, w * 0.88, 21.2, w * 0.905, 23, w * 0.94, 22.4, w, 21.4];
  /** Bề mặt Mặt Trăng với cây đa; `meet` 0–1 là chú Cuội ló ra. */
  function moonland(pen, w, t, meet) {
    pen.line(surface(w), 0.9);
    for (const x of [0.69, 0.8, 0.93]) pen.oval(w * x, 25, 4, 0.9, 0.5, 0.5);
    const x = w - 15;
    const sway = sin(t * 0.9) * 0.5;
    pen.line([x - 1, 22, x - 0.6, 14, x - 3 + sway, 11], 1);
    pen.line([x + 1.4, 22, x + 1, 14, x + 4 + sway, 11.5], 1);
    for (const [cx, cy, r] of [[-5, 9, 3.6], [0, 6, 4.4], [5.4, 8.6, 3.8]]) pen.arc(x + cx + sway, cy, r, 2.7, 6.7, 0.8);
    pen.line([x - 4 + sway, 12, x - 4 + sway, 16], 0.5, 0.6);
    pen.line([x + 6 + sway, 12, x + 6 + sway, 17], 0.5, 0.6);
    if (meet <= 0) return;
    const hx = x - 7 + (1 - meet) * 5;
    pen.arc(hx, 15.4, 1.5, 0, TAU, 0.8, meet);
    pen.line([hx, 17, hx, 20, hx - 1.5, 22.4], 0.8, meet);
    pen.line([hx, 20, hx + 1.4, 22.4], 0.8, meet);
    pen.line([hx, 18, hx - 2.4, 15.6 + sin(t * 9) * 1.4], 0.8, meet);
    pen.line([hx, 18, hx + 2, 19.6], 0.8, meet);
  }

  /** Người tí hon trên màn hình. */
  function tiny(pen, x, y, arm, a = 1) {
    pen.arc(x, y - 6.2, 1.5, 0, TAU, 0.8, a);
    pen.line([x, y - 4.6, x, y - 2.2, x - 1.2, y], 0.8, a);
    pen.line([x, y - 2.2, x + 1.2, y], 0.8, a);
    pen.line([x - 1.8, y - 2.4, x, y - 4, x + 1.9, y - 4 - arm], 0.8, a);
  }

  /** Tàu, mũi hướng +x. `stage` còn tầng đẩy, `fire` 0–1. */
  function craft(pen, { stage, fire, legs = 0, t }) {
    pen.mask([-3, -2, 1, -2, 5, 0, 1, 2, -3, 2]);
    pen.line([1.4, -2, 5, -0.5, 5, 0.5, 1.4, 2, 1.4, -2], 0.8);
    pen.line([1.4, -1.8, -2.6, -1.8, -2.6, 1.8, 1.4, 1.8], 0.8);
    const back = stage ? -9.4 : -2.6;
    if (stage) booster(pen, -3);
    else pen.line([-2.6, -1, -4, -1.8, -4, 1.8, -2.6, 1], 0.7);
    if (legs > 0) for (const s of [-1, 1]) pen.line([-1.6, s * 1.8, -4 - legs, s * (1.8 + legs * 2.4), -4 - legs, s * (3.4 + legs * 2)], 0.7, legs);
    if (fire > 0) {
      const l = fire * (3.4 + abs(sin(t * 41)) * 2.6);
      pen.line([back - 1, -1.2, back - 1.6 - l, 0, back - 1, 1.2], 0.9, 0.9);
    }
  }
  function booster(pen, x) {
    pen.line([x, -1.9, x - 6, -1.9, x - 6, 1.9, x, 1.9, x, -1.9], 0.8);
    pen.line([x - 6, -1.9, x - 7.6, -3.2, x - 4, -1.9], 0.7);
    pen.line([x - 6, 1.9, x - 7.6, 3.2, x - 4, 1.9], 0.7);
  }

  // ---- Cảnh bệ phóng --------------------------------------------------------------------

  /** `s` = { power, vent, fuel, steer, swing (cần tháp lùi), rise (đơn vị), fire, t } */
  function pad(pen, x, s) {
    const { t } = s;
    pen.line([x - 20, 25, x + 22, 25], 0.9);
    // Tháp giàn với hai cần nối
    const back = s.swing * 3;
    const tx = x - 12 - back * 0.4;
    pen.line([tx - 2, 25, tx - 1.4, 4], 0.7, 0.8);
    pen.line([tx + 2, 25, tx + 1.4, 4], 0.7, 0.8);
    for (let k = 0; k < 6; k++) pen.line([tx - 1.8, 24.6 - k * 3.4, tx + 1.7, 21.4 - k * 3.4], 0.5, 0.6);
    pen.dot(tx, 2.6, 0.7, sin(t * 3) > 0 ? 1 : 0.15);
    for (const y of [9, 16]) {
      const a = s.swing * 1.1;
      pen.line([tx + 1.6, y, tx + 1.6 + cos(a) * 6.8, y - sin(a) * 6.8], 0.8);
    }
    const y = 24 - s.rise;
    const shake = s.fire > 0 && s.rise < 6 ? sin(t * 70) * 0.35 : 0;
    if (y > -8) {
      pen.at(x + shake, y, 0, () => {
        pen.mask([-2.6, 0, -2.6, -14, 0, -20, 2.6, -14, 2.6, 0]);
        pen.line([-2.6, -1, -2.6, -9.4, -1.9, -10.4, -1.9, -14, 0, -18, 1.9, -14, 1.9, -10.4, 2.6, -9.4, 2.6, -1, -2.6, -1], 0.9);
        pen.line([-2.6, -9.4, 2.6, -9.4], 0.6, 0.8);
        pen.line([-1.9, -14, 1.9, -14], 0.6, 0.8);
        pen.line([0, -18, 0, -21], 0.7);
        pen.line([-2.6, -5, -5, -0.4, -2.6, -1.4], 0.8);
        pen.line([2.6, -5, 5, -0.4, 2.6, -1.4], 0.8);
        for (let k = 0; k < s.fuel * 7; k++) pen.line([-1.7, -1.9 - k, 1.7, -1.9 - k], 0.55, 0.75);
        const n = s.steer * sin(t * 2.6) * 0.5;
        pen.at(0, -1, n, () => pen.line([-1.1, 0, -1.6, 1.8, 1.6, 1.8, 1.1, 0], 0.7));
        if (s.fire > 0) {
          for (let i = -1; i <= 1; i++) {
            const l = s.fire * (5 + abs(sin(t * 37 + i * 2)) * 5) * (i ? 0.6 : 1);
            pen.line([i * 1.2 - 0.6, 1.4, i * 1.7, 1.4 + l, i * 1.2 + 0.6, 1.4], 0.9);
          }
        }
      });
    }
    // Hơi oxy bay ngang thân, rồi khói lúc đánh lửa
    if (s.vent > 0 && s.fire <= 0) {
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.55 + i / 3) % 1;
        pen.arc(x + 4 + k * 11, 12 - k * 2 + i, 0.6 + k * 2.2, 2.6, 6.4, 0.6, s.vent * (1 - k) * 0.8);
      }
    }
    if (s.fire > 0) {
      for (let i = 0; i < 10; i++) {
        const k = (t * 0.8 + i * 0.37) % 1;
        const side = i % 2 ? 1 : -1;
        pen.arc(x + side * (3 + k * (16 + i)), 24.4 - k * 3 - (i % 3), 1 + k * 3.6, side > 0 ? 3.4 : 2.6, side > 0 ? 7 : 6.2, 0.8, (1 - k) * min(1, s.fire));
      }
    }
  }

  // ---- Cảnh bay và cảnh tới đích --------------------------------------------------------

  function backdrop(pen, o, w, t, k) {
    const { id } = o.mission;
    const u = o.phase === "fly" ? o.t / o.mission.fly : 1;
    if (id === "orbit") return worldMap(pen, w);
    if (id === "splash") return sea(pen, w, t);
    stars(pen, w, t);
    earth(pen, t);
    if (id === "flyby") moon(pen, w, t, clamp((u - 0.4) * 9, 0, 1) * clamp((0.78 - u) * 9, 0, 1));
    if (id === "station") station(pen, w - 29.6, 11.5, t, k > 0);
    if (id === "landing") moonland(pen, w, t, ease((k - 3) / 1.2));
    if (id === "comet") {
      const end = place("comet", 1, w);
      comet(pen, end.x + 5 + (1 - u) ** 1.3 * w * 0.3, end.y - (1 - u) * 9, t, k > 1);
    }
  }

  /** Chuyện xảy ra ở đích, `k` giây sau khi tới. */
  function finale(pen, o, w, t, k) {
    const p = flown(o, o.mission.fly, w);
    const { x, y } = p;
    switch (o.mission.id) {
      case "orbit": {
        const open = ease((k - 0.6) / 1.2);
        pen.arc(x, y, 2.2);
        pen.line([x, y - 2.2, x, y - 4.6], 0.7);
        for (const s of [-1, 1]) {
          pen.line([x + s * 2.2, y, x + s * 3.4, y], 0.8);
          for (let i = 0; i < 3; i++) if (open * 3 > i) pen.line([x + s * (3.4 + i * 3.6 * open), y - 2, x + s * (3.4 + (i + 1) * 3.6 * open), y - 2, x + s * (3.4 + (i + 1) * 3.6 * open), y + 2, x + s * (3.4 + i * 3.6 * open), y + 2, x + s * (3.4 + i * 3.6 * open), y - 2], 0.7);
        }
        for (let i = 0; i < 3 && k > 1.8; i++) {
          const r = ((k * 0.7 + i / 3) % 1) * 14;
          pen.arc(x, y - 4.6, r, -2.4, -0.7, 0.8, 1 - r / 14);
        }
        break;
      }
      case "flyby": {
        // Khoang tàu bung dù rơi về Trái Đất
        const d = ease(k / 5);
        const cx = mix(x, 33, d);
        const cy = mix(y, 21, d);
        const open = ease(k / 0.8);
        chute(pen, cx + sin(k * 2) * 1.2, cy, open);
        break;
      }
      case "station": {
        pen.at(x, y, 0, () => craft(pen, { stage: false, fire: 0, t }));
        const m = ease((k - 1) / 1);
        for (let i = 0; i < 3; i++) pen.arc(x + 5.5, y, 3 + ((k + i / 3) % 1) * 9, 0, TAU, 0.6, (1 - ((k + i / 3) % 1)) * (k < 2.5 ? 0.8 : 0));
        if (m > 0) {
          const shake = sin(t * 10) * 0.8;
          tiny(pen, x - 13, 25.4, 0.4 + shake, m);
          pen.at(x - 9, 0, 0, () => pen.g.scale(-1, 1) || tiny(pen, 0, 25.4, 0.4 + shake, m));
        }
        break;
      }
      case "comet": {
        const swing = ease(k / 1);
        pen.at(x, y, p.a * (1 - swing), () => craft(pen, { stage: false, fire: 0, t }));
        pen.line([x + 4, y - 1, x + 7, y - 5 * swing, x + 9.5, y - 3.6, x + 9, y + 3.6, x + 7, y + 5 * swing, x + 4, y + 1], 0.7);
        for (let i = 0; i < 8; i++) {
          const a = (i * TAU) / 8 + 0.3;
          const r = 5 + (k * 6 + i) % 9;
          pen.dot(x + 6 + cos(a) * r, y + sin(a) * r * 0.8, 0.6, max(0, 1 - r / 14));
        }
        break;
      }
      case "splash": {
        const bob = sin(t * 2) * 0.7;
        const fall = ease((k - 0.4) / 1.6);
        if (fall < 1) for (const s of [-1, 0, 1]) pen.arc(x + s * 5 * (1 + fall), mix(8 + abs(s), 21, fall), 3.4, Math.PI, TAU, 0.8, 1 - fall * 0.6);
        pen.at(x, 20.6 + bob, sin(t * 1.6) * 0.16, () => {
          pen.mask([-3.4, 2.4, -1.4, -2.6, 1.4, -2.6, 3.4, 2.4]);
          pen.line([-3.4, 2.4, -1.4, -2.6, 1.4, -2.6, 3.4, 2.4, -3.4, 2.4]);
          pen.arc(0, 0, 0.8, 0, TAU, 0.6);
        });
        if (k < 1) for (const a of [-2.6, -2, -1.1, -0.5]) pen.line([x + cos(a) * 4, 21 + sin(a) * 3, x + cos(a) * (6 + k * 6), 21 + sin(a) * (5 + k * 6)], 0.8, 1 - k);
        // Thuyền thúng ra đón
        const bx = mix(w + 12, x + 15, ease((k - 0.8) / 4));
        const by = 22 + sin(t * 2.3 + 1) * 0.6;
        pen.line([bx - 6, by - 1.6, bx - 4.4, by + 2, bx + 4.4, by + 2, bx + 6, by - 1.6, bx - 6, by - 1.6]);
        tiny(pen, bx, by - 1, 0.6 + sin(t * 7) * 1.4);
        const row = sin(t * 4);
        pen.line([bx + 1.6, by - 5, bx + 6 + row * 2, by + 3.4], 0.7);
        break;
      }
      default: {
        pen.at(x, y, -Math.PI / 2, () => craft(pen, { stage: false, fire: 0, legs: 1, t }));
        // Người bước ra, nhảy lò cò rồi cắm cờ
        const walk = ease((k - 1) / 2);
        if (k > 1) {
          const ax = x - 3 - walk * 11;
          const hop = walk < 1 ? abs(sin((k - 1) * 5)) * 3 : 0;
          tiny(pen, ax, 23 - hop, k > 4.5 ? 1.6 + sin(t * 8) : 0.6);
          if (k > 3) {
            const up = ease((k - 3) / 0.6);
            pen.line([ax - 4, 23, ax - 4, 23 - 9 * up], 0.8);
            pen.line([ax - 4, 23 - 9 * up, ax - 10, 23 - 9 * up + sin(t * 3) * 0.3, ax - 10, 23 - 5 * up, ax - 4, 23 - 5 * up], 0.7);
          }
        }
      }
    }
  }

  function chute(pen, x, y, open) {
    pen.line([x - 1.8, y + 1.6, x - 0.8, y - 1.6, x + 0.8, y - 1.6, x + 1.8, y + 1.6, x - 1.8, y + 1.6], 0.8);
    const r = 1 + open * 4;
    pen.arc(x, y - 6, r, Math.PI, TAU, 0.9, open);
    for (const s of [-1, 0, 1]) pen.line([x + s * r, y - 6, x, y - 1.8], 0.5, open * 0.8);
  }

  function flight(pen, o, w, t) {
    const m = o.mission;
    const k = o.phase === "arrive" ? o.t : o.phase === "log" ? 9 + o.t : -1;
    backdrop(pen, o, w, t, k);
    // Đường dự kiến chấm chấm, vết đã bay sáng dần về phía tàu
    for (let i = 0; i <= 60; i++) {
      const p = place(m.id, i / 60, w);
      pen.dot(p.x, p.y, 0.32, 0.4);
    }
    const now = k < 0 ? o.t : m.fly;
    const steps = max(2, Math.ceil((now / m.fly) * 96));
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const p = flown(o, (now * i) / steps, w);
      pts.push(p.x, p.y);
    }
    const parts = 4;
    const each = Math.ceil((steps + 1) / parts);
    for (let i = 0; i < parts; i++) pen.line(pts.slice(i * each * 2, (i + 1) * each * 2 + 2), 1.2, 0.5 + (0.5 * (i + 1)) / parts);
    if (k >= 0) return finale(pen, o, w, t, k);

    const p = flown(o, now, w);
    const q = flown(o, now + 0.2, w);
    const down = m.id === "landing" ? ease((now - m.fly + 9) / 2) : 0; // quay đuôi xuống trước khi đáp
    const a = mix(atan2(q.y - p.y, q.x - p.x), -Math.PI / 2, down);
    const since = o.burnedAt.length ? now - o.burnedAt.at(-1) : 99;
    const fire = o.errors.length === 0 ? 1 : since < 1.6 ? 1 - since / 1.6 : m.id === "landing" && down > 0 ? 0.6 : 0;
    // Tầng đẩy rời ra, quay lộn rồi tắt
    if (o.errors.length && now - o.burnedAt[0] < 3.5) {
      const s = now - o.burnedAt[0];
      const b = flown(o, o.burnedAt[0], w);
      pen.g.globalAlpha = 1;
      pen.at(b.x - s * 2, b.y + s * s * 1.1, b.a + s * 2.4, () => booster(pen, 3), max(0.05, 1 - s / 3.6));
    }
    if (m.id === "splash" && o.errors.length > 1) chute(pen, p.x, p.y, ease(since / 0.7));
    else pen.at(p.x, p.y, a, () => craft(pen, { stage: o.errors.length === 0, fire, legs: down, t }));

    if (o.cue && o.mine) {
      const r = 6 + max(0, o.cue.in) * 5;
      pen.arc(p.x, p.y, 6, 0, TAU, 0.6, 0.8);
      pen.arc(p.x, p.y, r, 0, TAU, 1.1, 0.95);
    }
  }

  globalThis.LaunchCharts = { SH, FONT, createPen, digits, place, pad, flight, ease, mix, clamp, tiny };
})();
