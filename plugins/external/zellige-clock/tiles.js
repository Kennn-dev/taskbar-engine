// Hình học của gạch: ba kiểu lát zellige và cách chia mảng tường. Đơn vị: tường luôn cao 32.
// Mỗi viên là { pts, x, y, role, i, j }: đa giác, tâm, vai trong hoa văn và số thứ tự ô lặp.
(function () {
  "use strict";
  const H = 32;
  const EDGE = 1.4; // viền vữa quanh tường
  const STRIP = 3.4; // dải đếm giây dưới chân số

  /** Số giả ngẫu nhiên cố định theo hạt giống. */
  const noise = (n) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  /** Cắt đa giác theo khung chữ nhật (Sutherland–Hodgman). */
  function clip(pts, box) {
    const sides = [
      [0, box.x, 1], [0, box.x + box.w, -1], [1, box.y, 1], [1, box.y + box.h, -1],
    ];
    let out = pts;
    for (const [axis, at, sign] of sides) {
      const from = out;
      out = [];
      from.forEach((b, k) => {
        const a = from[(k + from.length - 1) % from.length];
        const da = (a[axis] - at) * sign;
        const db = (b[axis] - at) * sign;
        if (da * db < 0) {
          const t = da / (da - db);
          out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
        if (db >= 0) out.push(b);
      });
    }
    return out;
  }

  function area(pts) {
    let s = 0;
    pts.forEach(([x, y], k) => {
      const [u, v] = pts[(k + 1) % pts.length];
      s += x * v - u * y;
    });
    return Math.abs(s / 2);
  }

  function collect(box) {
    const list = [];
    return {
      list,
      add(pts, role, i, j) {
        const p = clip(pts, box);
        // Mảnh vụn sát mép thì bỏ, vữa lấp vào.
        if (p.length < 3 || area(p) < 0.5) return;
        const x = p.reduce((a, q) => a + q[0], 0) / p.length;
        const y = p.reduce((a, q) => a + q[1], 0) / p.length;
        list.push({ pts: p, x, y, role, i, j });
      },
    };
  }

  const polar = (cx, cy, r, a) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];

  /** Sao tám cánh và chữ thập: tâm sao 0, cánh sao 1–8, tâm chữ thập 9, nhánh 10–13. */
  function stars(box) {
    const out = collect(box);
    const p = box.h / 2;
    const R = p / 2;
    const inner = R * 0.7654;
    const cols = Math.ceil(box.w / p / 2) + 1;
    const mid = box.x + box.w / 2;
    for (let i = -cols; i <= cols; i++) {
      for (let j = 0; j <= 2; j++) {
        const cx = mid + i * p;
        const cy = box.y + p / 2 + j * p;
        const eighth = Math.PI / 4;
        const hub = (k) => polar(cx, cy, R * 0.44, (k + 0.5) * eighth);
        const dent = (k) => polar(cx, cy, inner, (k + 0.5) * eighth);
        if (j < 2) {
          out.add(Array.from({ length: 8 }, (_, k) => hub(k)), 0, i, j);
          for (let k = 0; k < 8; k++) out.add([hub(k - 1), dent(k - 1), polar(cx, cy, R, k * eighth), dent(k), hub(k)], 1 + k, i, j);
        }
        // Chữ thập ở góc trên bên trái của ô.
        const x = cx - p / 2;
        const y = cy - p / 2;
        const d = R * (1 - Math.SQRT1_2); // góc trong của chữ thập
        const [ax, ay] = [R - inner * Math.cos(eighth / 2), R - inner * Math.sin(eighth / 2)];
        out.add([[x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d]], 9, i, j);
        for (let k = 0; k < 4; k++) {
          const turn = ([u, v]) => (k === 0 ? [x + u, y + v] : k === 1 ? [x - v, y + u] : k === 2 ? [x - u, y - v] : [x + v, y - u]);
          out.add([[d, -d], [ay, -ax], [R, 0], [ay, ax], [d, d]].map(turn), 10 + k, i, j);
        }
      }
    }
    return out.list;
  }

  /** Lục giác xẻ sáu và tam giác chen giữa: 0–5 múi lục giác, 6–7 tam giác. */
  function hexes(box) {
    const out = collect(box);
    const s = box.h / (3 * Math.sqrt(3)); // ba hàng lục giác vừa chiều cao
    const row = s * Math.sqrt(3);
    const mid = box.x + box.w / 2;
    const cols = Math.ceil(box.w / s / 4) + 2;
    for (let j = -1; j <= 3; j++) {
      for (let i = -cols; i <= cols; i++) {
        const cx = mid + i * 2 * s + (j & 1 ? s : 0);
        const cy = box.y + row / 2 + j * row;
        const v = (k) => polar(cx, cy, s, (k * Math.PI) / 3);
        for (let k = 0; k < 6; k++) out.add([[cx, cy], v(k), v(k + 1)], k, i, j);
        out.add([v(1), v(2), [cx, cy + row]], 6, i, j);
        out.add([v(4), v(5), [cx, cy - row]], 7, i, j);
      }
    }
    return out.list;
  }

  /** Vuông xoay chéo, xẻ bốn: 0–3 là bốn múi. */
  function diamonds(box) {
    const out = collect(box);
    const r = box.h / 6;
    const mid = box.x + box.w / 2;
    const cols = Math.ceil(box.w / r / 2) + 1;
    for (let j = 0; j <= 6; j++) {
      for (let i = -cols; i <= cols; i++) {
        if ((i + j) & 1) continue;
        const cx = mid + i * r;
        const cy = box.y + j * r;
        const v = [[cx + r, cy], [cx, cy + r], [cx - r, cy], [cx, cy - r]];
        for (let k = 0; k < 4; k++) out.add([[cx, cy], v[k], v[(k + 1) % 4]], k, i, j);
      }
    }
    return out.list;
  }

  /** Nền của mảng số: viên thoi nhỏ, `r` là nửa đường chéo. */
  function lozenges(box, r = 2.5) {
    const out = collect(box);
    const rows = Math.ceil(box.h / r) + 1;
    const cols = Math.ceil(box.w / r) + 1;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        if ((i + j) & 1) continue;
        const x = box.x + i * r;
        const y = box.y + j * r;
        out.add([[x + r, y], [x, y + r], [x - r, y], [x, y - r]], 0, i, j);
      }
    }
    return out.list;
  }

  /** Sáu mươi viên tam giác, xếp cặp úp ngửa từ trái sang phải. */
  function ticks(box) {
    const w = box.w / 30;
    return Array.from({ length: 60 }, (_, n) => {
      const x = box.x + Math.floor(n / 2) * w;
      const [t, b] = [box.y, box.y + box.h];
      const pts = n % 2 ? [[x + w, t], [x + w, b], [x, b]] : [[x, t], [x + w, t], [x, b]];
      return { pts, x: x + (n % 2 ? 0.67 : 0.33) * w, y: t + (n % 2 ? 0.67 : 0.33) * box.h, role: 0, i: n, j: 0 };
    });
  }

  // ---- Chia tường -------------------------------------------------------------------

  const TIME_W = 84;
  const DATE_W = 62;
  const SIDE_MIN = 17;

  /**
   * Hoa văn | giờ | (thứ ngày) | hoa văn. Hẹp quá thì bỏ dần thứ ngày rồi tới hoa văn; hẹp hơn cả
   * mảng số thì `fit` < 1: thu nhỏ cả tường.
   */
  function arrange(width, { date, seconds }) {
    const fit = Math.min(1, width / (TIME_W + EDGE * 2));
    const w = Math.max(width, TIME_W + EDGE * 2);
    const withDate = date && w >= TIME_W + DATE_W + EDGE * 3;
    const core = TIME_W + (withDate ? DATE_W + EDGE : 0);
    let side = (w - core - EDGE * 2) / 2 - EDGE;
    if (side < SIDE_MIN) side = 0;
    const y = EDGE;
    const h = H - EDGE * 2;
    const zones = [];
    let x = EDGE;
    if (side) {
      zones.push({ kind: "field", x, y, w: side, h });
      x += side + EDGE;
    }
    const face = seconds ? h - STRIP - 0.8 : h;
    zones.push({ kind: "time", x, y, w: TIME_W, h: face });
    if (seconds) zones.push({ kind: "ticks", x, y: y + face + 0.8, w: TIME_W, h: STRIP });
    x += TIME_W + EDGE;
    if (withDate) {
      zones.push({ kind: "date", x, y, w: DATE_W, h });
      x += DATE_W + EDGE;
    }
    if (side) {
      zones.push({ kind: "field", x, y, w: side, h });
      x += side + EDGE;
    }
    return { w: x, fit, zones };
  }

  globalThis.ZelligeTiles = { H, noise, arrange, area, lattices: { stars, hexes, diamonds }, lozenges, ticks };
})();
