// Mười hai cổ vật: đường viền (dùng chung cho phần đào và phần vẽ), tên, niên đại, và đàn hình vẽ
// sẽ sống dậy khi ghép xong. Tọa độ theo ô, tâm ở (0, 0), cao tối đa 24 ô. Không vẽ gì ở đây.
(function () {
  "use strict";

  const TAU = Math.PI * 2;

  /** Bầu dục, `wave` làm viền gợn. */
  function oval(rx, ry, n = 40, wave = () => 0) {
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU;
      const k = 1 + wave(a);
      return [Math.cos(a) * rx * k, Math.sin(a) * ry * k];
    });
  }

  /** Nối mềm qua các điểm (Catmull-Rom khép kín). */
  function smooth(pts, steps = 5) {
    const out = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]];
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const f = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
        out.push([f(0), f(1)]);
      }
    }
    return out;
  }

  const mirror = (half) => [...half, ...half.slice().reverse().map(([x, y]) => [-x, y])];

  /** `cast`: ai sống dậy (xem figures.js). `parts`: số mảnh. */
  const FINDS = [
    { id: "pot", parts: 5, cast: "dance", name: { vi: "Nồi gốm văn thừng", en: "Cord-marked pot" }, age: { vi: "4.000 năm", en: "4,000 years" },
      outline: smooth(mirror([[8.5, -11], [7, -8], [11.5, -2.5], [12, 3], [8, 9], [2.5, 11.2]]), 4) },
    { id: "axe", parts: 3, cast: "hunt", name: { vi: "Rìu tay đá lửa", en: "Flint hand axe" }, age: { vi: "300.000 năm", en: "300,000 years" },
      outline: smooth([[0.5, -11.5], [4, -6.5], [7.5, 0], [8, 6], [4, 10.5], [-1.5, 11.3], [-6.5, 8.5], [-8.2, 2.5], [-5.5, -4], [-2.5, -9]], 4) },
    { id: "drum", parts: 6, cast: "birds", name: { vi: "Mặt trống đồng", en: "Bronze drum face" }, age: { vi: "2.500 năm", en: "2,500 years" },
      outline: oval(11.6, 11.6, 48) },
    { id: "mask", parts: 4, cast: "mask", name: { vi: "Mặt nạ đất nung", en: "Clay mask" }, age: { vi: "7.000 năm", en: "7,000 years" },
      outline: smooth(mirror([[3, -9.5], [8, -11.5], [9.5, -5], [9.4, 1.5], [6.5, 8], [2, 11.3]]), 4) },
    { id: "horse", parts: 5, cast: "herd", name: { vi: "Ngựa bằng ngà", en: "Ivory horse" }, age: { vi: "35.000 năm", en: "35,000 years" },
      outline: smooth([[-15, -3], [-13, -7.5], [-9, -10.5], [-6.5, -11], [-5, -8], [-2, -5], [4, -4.6], [10, -5.5], [13.5, -2.5], [15.5, 4], [14, 5], [12.7, 1.8], [12, 5], [12, 10.5], [9, 10.5], [8.3, 4.6], [2, 5.4], [-3.4, 4.6], [-4, 10.5], [-7, 10.5], [-7.4, 3], [-9, -2], [-12, -1.6]], 3) },
    { id: "flute", parts: 4, cast: "music", name: { vi: "Sáo xương chim", en: "Bird-bone flute" }, age: { vi: "40.000 năm", en: "40,000 years" },
      outline: smooth([[-21, -3.6], [-17, -2.7], [0, -2.1], [17, -2.5], [21, -3.7], [22.3, 0], [21, 3.7], [17, 2.5], [0, 2.5], [-17, 2.9], [-21, 3.4], [-22, 0]], 4) },
    { id: "dagger", parts: 4, cast: "hunt", name: { vi: "Dao găm đồng", en: "Bronze dagger" }, age: { vi: "2.300 năm", en: "2,300 years" },
      outline: [[-20.5, -3.4], [-18.6, -4], [-17.4, -1.5], [-9.5, -1.7], [-9, -6.5], [-6.4, -6.8], [-5.6, -4.2], [6, -3.7], [15, -2.3], [21.5, 0], [15, 2.3], [6, 3.7], [-5.6, 4.2], [-6.4, 6.8], [-9, 6.5], [-9.5, 1.7], [-17.4, 1.5], [-18.6, 4], [-20.5, 3.4]] },
    { id: "ammonite", parts: 5, cast: "ammonites", name: { vi: "Cúc đá", en: "Ammonite" }, age: { vi: "150 triệu năm", en: "150 million years" },
      outline: smooth([...Array.from({ length: 22 }, (_, i) => { const a = 0.3 + (i / 22) * 5.7; const r = 8.6 + (i / 22) * 3; return [Math.cos(a) * r, Math.sin(a) * r]; }), [14.6, -1.2], [14.4, 3.6]], 2) },
    { id: "trilobite", parts: 5, cast: "trilobites", name: { vi: "Bọ ba thùy", en: "Trilobite" }, age: { vi: "450 triệu năm", en: "450 million years" },
      outline: smooth([[-15.5, 0], [-13.5, -6], [-9, -9], [-7, -11], [-3, -9.6], [-3, -8.2], [6, -6.6], [13, -4], [16.5, 0], [13, 4], [6, 6.6], [-3, 8.2], [-3, 9.6], [-7, 11], [-9, 9], [-13.5, 6]], 3) },
    { id: "fish", parts: 5, cast: "shoal", name: { vi: "Cá hóa thạch", en: "Fossil fish" }, age: { vi: "50 triệu năm", en: "50 million years" },
      outline: smooth([[-19, 0.5], [-14, -5], [-6, -8], [-2, -10.8], [4, -8], [11, -3], [15, -3.5], [19.5, -9], [18.5, 0], [20, 9], [15, 4], [11, 3.4], [5, 6.4], [2.5, 10], [-3, 8], [-10, 6.6], [-16, 4]], 3) },
    { id: "mammoth", parts: 6, cast: "mammoths", name: { vi: "Sọ voi ma mút", en: "Mammoth skull" }, age: { vi: "20.000 năm", en: "20,000 years" },
      outline: smooth([[3, -11.6], [9, -10.5], [13, -5], [12.6, 1.5], [9, 6], [4.5, 6.6], [2.5, 4.4], [0, 6], [-3.4, 9.6], [-10, 11.4], [-17, 9], [-20.5, 2], [-20, -4], [-18.2, -4], [-17.6, 1.5], [-14.5, 6], [-9.5, 7.4], [-6, 4.4], [-4.6, 0], [-3, -7]], 3) },
    { id: "sabre", parts: 6, cast: "sabre", name: { vi: "Sọ hổ răng kiếm", en: "Sabre-tooth skull" }, age: { vi: "12.000 năm", en: "12,000 years" },
      outline: smooth([[-14.5, -3.5], [-9, -7.8], [-1, -10.8], [7, -9.6], [14, -5.4], [15, -1.5], [11.5, 1.5], [10.5, 6.2], [4, 9.8], [-5, 10.6], [-7.6, 8.4], [-6.5, 5.6], [-9, 4.8], [-10, 11.4], [-11.6, 11.2], [-12.6, 3.4], [-15.4, 1.4]], 3) },
  ];

  function inside(outline, x, y) {
    let hit = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [xi, yi] = outline[i];
      const [xj, yj] = outline[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  }

  function random(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const byId = Object.fromEntries(FINDS.map((f) => [f.id, f]));

  /** Cổ vật luôn vỡ y như nhau: tâm của từng mảnh, rải xa nhau nhất có thể. */
  function shatter(find) {
    const r = random(FINDS.indexOf(find) * 977 + 5);
    const pts = [];
    for (let y = -12; y <= 12; y += 1) for (let x = -23; x <= 23; x += 1) if (inside(find.outline, x, y)) pts.push([x, y]);
    let seeds = [pts[Math.floor(r() * pts.length)]];
    while (seeds.length < find.parts) {
      const far = pts.map((p) => Math.min(...seeds.map((s) => Math.hypot(p[0] - s[0], p[1] - s[1]))) * (0.8 + r() * 0.4));
      seeds.push(pts[far.indexOf(Math.max(...far))]);
    }
    // Vài vòng Lloyd cho các mảnh to gần bằng nhau.
    for (let k = 0; k < 4; k++) {
      const sum = seeds.map(() => [0, 0, 0]);
      for (const p of pts) {
        const s = sum[pieceAt(seeds, p[0], p[1])];
        s[0] += p[0];
        s[1] += p[1];
        s[2]++;
      }
      seeds = sum.map((s, i) => (s[2] ? [s[0] / s[2], s[1] / s[2]] : seeds[i]));
    }
    return seeds;
  }

  /** Mảnh nào chứa điểm này; đường vỡ răng cưa. */
  function pieceAt(seeds, x, y) {
    const jag = Math.sin(x * 1.7 + y * 0.9) * 0.7 + Math.sin(y * 2.3 - x * 0.6) * 0.6;
    let best = 0;
    let near = Infinity;
    seeds.forEach(([sx, sy], i) => {
      const d = Math.hypot(x - sx, y - sy) + (i % 2 ? jag : -jag) * 0.5;
      if (d < near) {
        near = d;
        best = i;
      }
    });
    return best;
  }

  const cache = {};
  /** Các mảnh của cổ vật: tâm, khung bao, và các điểm mẫu (tính từ tâm) để biết đã lộ ra chưa. */
  function pieces(id) {
    if (cache[id]) return cache[id];
    const find = byId[id];
    const seeds = shatter(find);
    const out = seeds.map(() => ({ pts: [] }));
    for (let y = -12; y <= 12; y += 1) for (let x = -23; x <= 23; x += 1) if (inside(find.outline, x, y)) out[pieceAt(seeds, x, y)].pts.push([x, y]);
    for (const p of out) {
      const xs = p.pts.map((q) => q[0]);
      const ys = p.pts.map((q) => q[1]);
      const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      p.cx = (box[0] + box[2]) / 2;
      p.cy = (box[1] + box[3]) / 2;
      p.hw = (box[2] - box[0]) / 2 + 0.7;
      p.hh = (box[3] - box[1]) / 2 + 0.7;
      p.pts = p.pts.map(([x, y]) => [x - p.cx, y - p.cy]);
    }
    return (cache[id] = Object.assign(out, { seeds }));
  }

  globalThis.CaveFinds = { FINDS, byId, inside, random, pieces, pieceAt };
})();
