// 14 mẫu thêu và cách đổi chúng thành từng mũi kim. Đơn vị u quanh tâm khung, vùng thêu 118 × 22.
(function () {
  "use strict";

  /** Bảng chỉ màu; ống chỉ xoay vòng theo thứ tự này. */
  const THREADS = [
    "#b8322a", "#e0703a", "#e9b23c", "#7d9a3e", "#3f7350", "#3d8c8e",
    "#2f5d92", "#6a4a8c", "#c4608f", "#eda6a6", "#8a5a34", "#3a332f", "#f4ead6", "#9aa3a8",
  ];
  const [RED, ORANGE, GOLD, LIME, GREEN, TEAL, BLUE, PURPLE, PINK, BLUSH, BROWN, BLACK, CREAM, GREY] = THREADS.keys();

  /** Đường mềm qua các điểm "x,y x,y …", chia đều theo bước `step`. */
  function path(text, step) {
    const p = text.trim().split(/\s+/).map((t) => t.split(",").map(Number));
    const at = (i) => p[Math.min(p.length - 1, Math.max(0, i))];
    const fine = [];
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      for (let s = 0; s < 24; s++) {
        const t = s / 24;
        fine.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
      }
    }
    fine.push(at(p.length - 1));
    let total = 0;
    const run = fine.map((q, i) => (total += i ? Math.hypot(q[0] - fine[i - 1][0], q[1] - fine[i - 1][1]) : 0));
    const n = Math.max(1, Math.round(total / step));
    const out = [];
    let j = 0;
    for (let i = 0; i <= n; i++) {
      const want = (total * i) / n;
      while (j < run.length - 2 && run[j + 1] < want) j++;
      const f = run[j + 1] > run[j] ? (want - run[j]) / (run[j + 1] - run[j]) : 0;
      out.push([fine[j][0] + (fine[j + 1][0] - fine[j][0]) * f, fine[j][1] + (fine[j + 1][1] - fine[j][1]) * f]);
    }
    return out;
  }

  const DENSE = 0.92; // hai sợ chỉ liền nhau
  const LONG = 7.5; // mũi dài hơn thì tách đôi, như thêu thật

  /** Thêu đầy: chỉ nằm ngang qua sống `text`, bề rộng đi theo dãy `widths`. */
  function bar(text, widths, role) {
    const mid = path(text, DENSE);
    const stitches = [];
    mid.forEach(([x, y], i) => {
      const [a, b] = [mid[Math.max(0, i - 1)], mid[Math.min(mid.length - 1, i + 1)]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const f = (i / Math.max(1, mid.length - 1)) * (widths.length - 1);
      const w = widths[Math.floor(f)] + ((widths[Math.ceil(f)] - widths[Math.floor(f)]) * (f % 1));
      const h = Math.max(0.45, w / 2);
      const [nx, ny] = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
      const [p, q] = [[x + nx * h, y + ny * h], [x - nx * h, y - ny * h]];
      if (h * 2 > LONG) {
        // Chỗ nối so le để không thành một đường rãnh.
        const m = 0.5 + (i % 2 ? 0.09 : -0.09);
        const c = [p[0] + (q[0] - p[0]) * m, p[1] + (q[1] - p[1]) * m];
        stitches.push([...p, ...c], [...c, ...q]);
      } else stitches.push(i % 2 ? [...p, ...q] : [...q, ...p]);
    });
    return { role, stitches, sketch: outline(mid, widths) };
  }

  function outline(mid, widths) {
    const [l, r] = [[], []];
    mid.forEach(([x, y], i) => {
      if (i % 2 && i < mid.length - 1) return;
      const [a, b] = [mid[Math.max(0, i - 1)], mid[Math.min(mid.length - 1, i + 1)]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const f = (i / Math.max(1, mid.length - 1)) * (widths.length - 1);
      const h = (widths[Math.floor(f)] + (widths[Math.ceil(f)] - widths[Math.floor(f)]) * (f % 1)) / 2;
      l.push([x - ((b[1] - a[1]) / len) * h, y + ((b[0] - a[0]) / len) * h]);
      r.unshift([x + ((b[1] - a[1]) / len) * h, y - ((b[0] - a[0]) / len) * h]);
    });
    return [...l, ...r, l[0]];
  }

  /** Mũi thân cây: các mũi nối đuôi nhau theo đường. */
  function stem(text, role, size = 2.4) {
    const p = path(text, size);
    return { role, stitches: p.slice(1).map((q, i) => [...p[i], ...q]), sketch: p };
  }
  /** Mũi hạt: một nút tròn nhỏ. */
  const knots = (text, role) => ({
    role,
    stitches: text.trim().split(/\s+/).map((t) => t.split(",").map(Number)).map(([x, y]) => [x - 0.35, y, x + 0.35, y]),
    knot: true,
    sketch: null,
  });
  const flip = (text) => text.replace(/(-?[\d.]+),/g, (_, x) => `${-Number(x)},`);
  const shift = (text, dx, dy = 0) => text.trim().split(/\s+/).map((t) => t.split(",").map(Number)).map(([x, y]) => `${x + dx},${y + dy}`).join(" ");

  const flower = (x, y, r, petal, heart, turn = 0) => [
    ...Array.from({ length: 5 }, (_, i) => {
      const a = turn + (i * Math.PI * 2) / 5;
      return bar(`${x + Math.cos(a) * r * 0.25},${y + Math.sin(a) * r * 0.25} ${x + Math.cos(a) * r},${y + Math.sin(a) * r}`, [r * 0.3, r * 0.85, r * 0.8, r * 0.2], petal);
    }),
    knots(`${x - 0.5},${y - 0.4} ${x + 0.6},${y + 0.3}`, heart),
  ];

  // roles: bốn ống chỉ của mẫu, theo thứ tự màu mặc định trong `dyes`.
  const RAW = [
    { id: "lotus", cloth: "#e4efe9", vi: "Hồ sen", en: "Lotus pond", dyes: [PINK, BLUSH, GREEN, TEAL], parts: () => [
      stem("-32,9 -31,2", 2), stem("0,9.5 0,6", 2),
      bar("-46,7 -38,6.4 -24,7.4", [0.6, 3.6, 4, 3.4, 0.6], 2), bar("14,7.4 26,6.2 42,7.4", [0.6, 3.6, 4.4, 3.6, 0.6], 2), bar("-16,8 -9,7.4 -3,8.4", [0.6, 2.6, 0.6], 2),
      bar("-2,6 -9,4 -15,-1", [2.4, 4.6, 4, 0.5], 1), bar("2,6 9,4 15,-1", [2.4, 4.6, 4, 0.5], 1),
      bar("-1,6 -5.4,0 -7.6,-7.6", [2.4, 5, 5, 0.5], 0), bar("1,6 5.4,0 7.6,-7.6", [2.4, 5, 5, 0.5], 0),
      bar("0,6 0,-9.6", [2.4, 5.4, 6, 3.6, 0.5], 1),
      bar("-31,2.6 -31,-7", [1.4, 4.6, 3.6, 0.5], 0),
      bar("28,-1.4 34,-3.4 44,-6.4", [2.4, 1.8, 1.1, 1], 3), bar("31,-3 27,-9.6", [0.8, 2.6, 2.4, 0.6], 1), bar("33,-3.4 35,-10", [0.8, 2.6, 2.4, 0.6], 1), bar("32,-2 38,2.4", [0.8, 2.4, 2.2, 0.6], 1), knots("26.6,-1.6 27,-0.2", 0),
      stem("-54,3 -50,1.6 -46,3", 3), stem("46,2 50,0.6 54,2", 3)] },
    { id: "buffalo", cloth: "#cfe3d6", vi: "Trâu và cò", en: "Buffalo and egret", dyes: [BLACK, GREEN, CREAM, GOLD], parts: () => [
      ...[-54, -47, -40, 30, 37, 44, 51].flatMap((x, i) => [stem(`${x},10 ${x + 1},3 ${x + 4},${-2 - (i % 2) * 2}`, 1), knots(`${x + 4.6},${-1 - (i % 2) * 2} ${x + 5.6},${0.4 - (i % 2) * 2} ${x + 6},${2 - (i % 2) * 2}`, 3)]),
      bar("-9,3 -9.4,10", [4, 2.4, 2], 0), bar("7,3 7.6,10", [4, 2.4, 2], 0),
      bar("-14,-1 -6,-1.6 4,-1 11,0", [6, 10, 10.4, 9.6, 5.6], 0),
      bar("-5,4 -4.6,10", [3.4, 2.2, 2], 0), bar("11,2 12.4,10", [3.4, 2.2, 2], 0),
      bar("11,-1 16,0.6 20.6,4", [6, 5.6, 5, 3], 0), stem("14,-3 12,-7.4 16,-9.6", 3, 1.6), stem("17,-2 20,-6 24.6,-6", 3, 1.6), knots("16.6,-0.2", 2),
      stem("-14,-2 -17.6,0 -17.6,6", 0),
      bar("-7,-7.6 -1,-8 3,-9.4", [0.8, 3.2, 2.6, 0.8], 2), stem("2.6,-9 5.4,-9.6 7.4,-8.4", 3, 1.6), stem("-2,-6.6 -2,-5", 3, 1.6)] },
    { id: "carp", cloth: "#dcebee", vi: "Cá chép", en: "Carp", dyes: [ORANGE, RED, TEAL, CREAM], parts: () => [
      ...[-52, -20, 14, 44].map((x, i) => stem(shift("-6,0 -3,-2 0,0 3,-2 6,0", x, 8.4 - (i % 2)), 2)),
      ...[-40, 0, 34].map((x, i) => stem(shift("-6,0 -3,-2 0,0 3,-2 6,0", x, -8 + (i % 2) * 2), 2)),
      bar("-44,1 -50,-5", [1.4, 3.4, 3, 0.6], 1), bar("-44,1 -51,5", [1.4, 3.4, 3, 0.6], 1),
      bar("-45,1 -36,-1.4 -26,-1 -16,2", [1.6, 7, 9.4, 8.4, 3], 0), bar("-34,-5 -28,-8.6 -24,-5.4", [0.6, 2.4, 0.6], 1), bar("-28,4 -32,8.4", [1, 2.6, 0.6], 1), knots("-19,0.4", 3), stem("-24,-4 -22.4,0 -24,4", 3, 1.6),
      bar("44,-1 50,-6", [1.4, 3.4, 3, 0.6], 0), bar("44,-1 51,4", [1.4, 3.4, 3, 0.6], 0),
      bar("45,-1 36,1.4 26,1 16,-2", [1.6, 7, 9.4, 8.4, 3], 1), bar("34,5 28,8.6 24,5.4", [0.6, 2.4, 0.6], 0), bar("28,-4 32,-8.4", [1, 2.6, 0.6], 0), knots("19,-1.4", 3), stem("24,4 22.4,0 24,-4", 3, 1.6)] },
    { id: "bamboo", vi: "Bụi tre", en: "Bamboo", dyes: [GREEN, LIME, BROWN, RED], parts: () => [
      ...[[-44, 2.6], [-34, 3.4], [38, 3], [47, 2.4]].flatMap(([x, w]) => [[10.4, 4], [3, -3.4], [-4.4, -10.4]].map(([a, b]) => bar(`${x},${a} ${x + 0.4},${b}`, [w * 1.1, w * 0.85, w * 0.85, w * 1.1], 0))),
      stem("-33,-4 -20,-6 -4,-3 14,-4.6 37,-3.6", 0),
      ...[[-26, -5, -31, 1], [-21, -5.6, -19, 2], [-14, -5, -20, -10], [-9, -4, -5, 3.6], [22, -5, 18, 1.6], [26, -5, 30, 2.4], [30, -4.6, 25, -10], [-50, -8, -56, -3], [52, -7, 57, -2], [-48, 4, -55, 7], [51, 4, 56, 8]].map(([a, b, c, d]) => bar(`${a},${b} ${(a + c) / 2 + 0.6},${(b + d) / 2} ${c},${d}`, [0.6, 2.6, 2.4, 0.5], 1)),
      bar("-1,-5.4 4,-5.8 9.6,-8.4", [1.4, 5, 5, 3.6], 2), bar("-1,-5.2 -7,-3.4", [1.6, 1.4, 1.4], 2), stem("10.6,-8.6 12.8,-8", 3, 1.6), bar("4,-6 0,-9.6", [2, 2.8, 0.6], 3), knots("9.4,-9", 3)] },
    { id: "kites", cloth: "#d3e5f2", vi: "Thả diều", en: "Kites", dyes: [RED, GOLD, BLUE, GREY], parts: () => [
      bar("-54,-5 -46,-6 -38,-5", [1, 4, 5, 3.4, 1], 3), bar("14,6 22,4.8 32,6", [1, 4, 5, 3.4, 1], 3), bar("48,-6 54,-6.6 58,-6", [1, 3, 1], 3),
      bar("-20,-10 -20,-3", [0.6, 8.6, 9], 0), bar("-20,-2.2 -20,4.6", [9, 5.6, 0.6], 1), stem("-20,5 -23,7 -19,9 -24,10.4", 0), bar("-23,7 -26,5.8", [0.8, 2, 0.8], 2), bar("-19.4,9 -16,8.4", [0.8, 2, 0.8], 2),
      bar("36,-3 26,-8 17,-6", [1.6, 4.4, 4, 0.6], 2), bar("36,-3 44,1 45,8", [1.6, 4.4, 4, 0.6], 2), bar("31,2 36,-3 40,-8", [1.4, 3, 3.6, 2.4], 1), stem("31,2 26,3 22,0 14,3 2,9.6", 0, 2.6),
      bar("0,-5 0,1", [0.6, 5, 5.4, 0.6], 2), stem("0,1.4 -2,4 1,6 -1,8.6", 1)] },
    { id: "lanterns", vi: "Đèn lồng", en: "Lanterns", dyes: [RED, ORANGE, GOLD, TEAL], parts: () => [
      stem("-57,-7 -42,-9.4 -28,-7 -14,-9.6 0,-7 14,-9.6 28,-7 42,-9.4 57,-7", 3, 2.6),
      ...[[-43, 0], [-14, 1], [14, 3], [43, 1]].flatMap(([x, c], i) => {
        const y = i % 2 ? 0.6 : -0.4;
        return [bar(`${x - 2.4},${y - 6.6} ${x + 2.4},${y - 6.6}`, [1.6, 1.6], 2),
          ...(i % 2 ? [bar(`${x - 6.6},${y} ${x},${y} ${x + 6.6},${y}`, [2.6, 9, 11, 9, 2.6], c)] : [bar(`${x},${y - 5.4} ${x},${y + 5.4}`, [4, 9, 10.6, 9, 4], c)]),
          bar(`${x - 2.4},${y + 6.4} ${x + 2.4},${y + 6.4}`, [1.6, 1.6], 2), stem(`${x},${y + 7} ${x},${y + 10}`, 2, 1.5)];
      }),
      ...[-28, 0, 28].flatMap((x) => [stem(`${x},-7 ${x},-3`, 3, 2), ...flower(x, 0.4, 3.4, 1, 2, -Math.PI / 2)])] },
    { id: "boat", cloth: "#e3eef2", vi: "Thuyền buồm", en: "Sailing boat", dyes: [BROWN, RED, BLUE, GOLD], parts: () => [
      bar("40,-9.6 40,-1", [3, 8.6, 9.6, 8.6, 3], 3),
      bar("-14,3 -4,5.6 10,5.6 20,2", [0.8, 4, 4.6, 4, 0.8], 0), stem("1,3 1,-10.4", 0),
      bar("-0.6,2.4 -1,-4 -0.4,-9.6", [0.6, 1], 1), bar("-6,2 -5.6,-3 -2,-8", [7, 5.6, 0.8], 1), bar("8,1.6 7,-4 2.6,-9.6", [11, 9, 1], 1), stem("3,-3 12,-2.6", 0, 1.8), stem("2.6,-6.4 9,-6", 0, 1.8),
      ...[-52, -36, -20, -4, 12, 28, 44].map((x, i) => stem(shift("-7,0 -3.6,-2.4 0,0 3.6,-2.4 7,0", x + 4, 9.6 - (i % 2) * 1.2), 2)),
      ...[-48, -30, 34, 52].map((x, i) => stem(shift("-4,0 -2,-1.6 0,0 2,-1.6 4,0", x, 5 - (i % 2)), 2)),
      stem("-44,-6 -41,-8.4 -38.6,-6 -36,-8.4 -33,-6", 0, 1.8), stem("-28,-2 -26,-4 -24,-2 -22,-4 -20,-2", 0, 1.6)] },
    { id: "blossom", vi: "Hoa đào", en: "Peach blossom", dyes: [BLUSH, PINK, BROWN, GOLD], parts: () => [
      bar("-57,8 -36,4 -14,5 8,0 32,-3 54,-8.6", [3.4, 2.8, 2.4, 2, 1.4, 0.8], 2), bar("-24,4.6 -14,-2 -8,-8", [1.8, 1.4, 0.8], 2), bar("18,-1.6 28,4 38,7.4", [1.6, 1.2, 0.8], 2),
      ...flower(-40, -2, 5, 0, 3), ...flower(-6, -5.6, 4.4, 1, 3, 0.4), ...flower(6, 5.4, 4.6, 0, 3, 0.9), ...flower(24, -6.4, 4, 1, 3, 0.2), ...flower(42, 5.4, 4.4, 0, 3, 0.6),
      bar("-20,-1 -24,-6", [1, 3, 0.8], 1), bar("44,-6.4 46,-10", [1, 2.8, 0.8], 0), bar("52,-7.6 57,-6", [1, 2.8, 0.8], 1), bar("-52,5 -54,0", [1, 3, 0.8], 1), knots("-16,8.6 -30,8 16,9 54,2 -52,-6", 0)] },
    { id: "fox", cloth: "#e4ecd6", vi: "Cáo ngủ", en: "Sleeping fox", dyes: [ORANGE, CREAM, GREEN, RED], parts: () => [
      ...[-54, -48, -30, 26, 48, 55].map((x, i) => stem(`${x},10 ${x + (i % 2 ? 1.6 : -1.4)},4.6`, 2)),
      bar("-15,3 -9,-3.4 2,-5 12,-1 14,5", [5, 9, 10.4, 9.4, 5], 0), bar("16,3 12,8 0,8.4 -8,7.4", [4, 6, 5.4, 3.4], 0), bar("-8,7.4 -13,7.6", [3.6, 3, 0.8], 1),
      bar("-12,1 -18,3.6 -25,7.6", [8, 7, 1.6], 0), bar("-10,-2.4 -11.6,-8.4", [3.4, 2.4, 0.6], 0), bar("-15,-0.6 -18.6,-6", [3.4, 2.4, 0.6], 0), stem("-18,3 -16,4 -14,3", 3, 1.4), knots("-25,7.6", 3),
      bar("36,9.6 36,2.6", [3.4, 2.6, 2.4], 1), bar("29,1.4 32,-3 36,-4.4 40,-3 43,1.4", [1.4, 5, 6.6, 5, 1.4], 3), knots("33,-2.4 38.6,-1.4 36,-5", 1),
      bar("-41,9.6 -41,5.6", [2.4, 2], 1), bar("-46,5 -41,1.6 -36,5", [1.2, 4.6, 1.2], 3), knots("-42,2.4 -39.6,3.6", 1),
      stem("-6,-9.6 -2.6,-9.6 -6,-7.4", 2, 1.6)] },
    { id: "snail", vi: "Ốc sên", en: "Snail", dyes: [PURPLE, GOLD, LIME, PINK], parts: () => [
      bar("-56,6 -30,8.4 4,7.6 40,8.4 57,4", [0.6, 3.4, 4.4, 3.4, 0.6], 2), stem("-50,6.6 0,8 50,6.6", 1, 3),
      bar("-20,5.4 -4,5.4 12,4.6 18,0 19,-4", [0.8, 3.6, 4.4, 4.6, 3.6], 1), stem("18,-5 16.6,-9.6", 1, 1.6), stem("20,-5 22.6,-9", 1, 1.6), knots("16.4,-10 23,-9.6", 3), knots("20,-3", 0),
      bar("8,3 2,4 -6,1 -7,-6 0,-9.4 7,-6 7,0 1,1 -2,-3 2,-5", [1.6, 3.6, 4, 4, 4, 3.8, 3.4, 3, 2.4, 1], 0), stem("5,2 -3,1.4 -5,-4.6 0,-7.6 5,-4.6", 3, 1.8),
      stem("-38,7 -38,-1", 2), ...flower(-38, -4, 4.4, 3, 1, -Math.PI / 2), stem("40,7 42,0", 2), ...flower(42, -3, 4, 0, 1, -0.6), knots("-24,-6 -52,-2 30,-6 54,-6", 1)] },
    { id: "tea", cloth: "#f3e3cf", vi: "Ấm trà", en: "Teapot", dyes: [BLUE, CREAM, RED, GREY], parts: () => [
      bar("-46,9 0,9.6 46,9", [1, 1.8, 1], 2),
      bar("0,-6.4 0,7.6", [7, 15, 17.4, 15, 8], 0), bar("-4.4,-7.6 4.4,-7.6", [1.6, 2.4, 1.6], 0), knots("0,-9.8 0.6,-9.8", 2), bar("7.4,1 13,-1 15,-6", [4, 2.6, 1.6], 0), stem("-7.4,-3 -13,-4 -13,3 -7,4", 0, 1.8),
      ...flower(0, 0.4, 4, 1, 2, -Math.PI / 2), knots("-5.6,-1.4 5.8,-1.4 -4.8,4.4 5,4.4", 1),
      ...[-34, 32].flatMap((x) => [bar(`${x},1.4 ${x},8`, [9.6, 8.6, 5], 0), stem(`${x + 4.6},2.4 ${x + 8},3.4 ${x + 4},6`, 0, 1.6), bar(`${x - 3},4.4 ${x + 3},4.4`, [1.4, 1.4], 1), stem(`${x - 1.6},-1 ${x - 3},-4 ${x - 0.6},-6 ${x - 2},-9`, 3, 1.8), stem(`${x + 2},-1 ${x + 0.6},-3.6 ${x + 3},-5.6 ${x + 2},-8`, 3, 1.8)]),
      bar("-54,6 -48,2", [0.8, 3, 0.6], 2), bar("54,6 49,2", [0.8, 3, 0.6], 2)] },
    { id: "cranes", cloth: "#c6d8e8", vi: "Núi và hạc", en: "Cranes", dyes: [TEAL, CREAM, RED, BLACK], parts: () => [
      bar("0,-9.6 0,0.4", [4, 9.6, 11, 11], 2),
      bar("-57,9 -46,5 -36,-1.6 -26,4.4 -14,9", [1, 9, 17, 11, 1], 0), bar("16,9 28,5 40,0 50,5 58,9", [1, 9, 16, 10, 1], 0), bar("-38,-7 -34,-7", [2.6, 4, 2.6], 1), bar("-20,8.4 0,6 20,8.4", [1, 5, 1], 0),
      ...[[-14, -3], [19, -5]].flatMap(([x, y]) => [bar(`${x - 5},${y + 2} ${x + 3},${y}`, [1, 2.8, 1.4], 1), bar(`${x},${y + 0.4} ${x - 4},${y - 4.4}`, [1.6, 3.4, 0.8], 1), bar(`${x - 0.6},${y + 1.6} ${x + 1},${y + 6}`, [1.4, 2.8, 0.8], 1), stem(`${x + 3},${y} ${x + 8},${y - 2}`, 3, 1.7), knots(`${x + 8.4},${y - 2.2}`, 2), stem(`${x - 5},${y + 2} ${x - 9.4},${y + 3}`, 3, 2)])] },
    { id: "radish", vi: "Luống rau", en: "Vegetable patch", dyes: [ORANGE, PINK, GREEN, BROWN], parts: () => [
      ...[-44, 0, 44].flatMap((x) => [bar(`${x},-2.6 ${x},10`, [7, 6.4, 4, 0.6], 0), ...[[-5, -9], [0, -10.4], [5, -9]].map(([dx, y]) => bar(`${x},-3 ${x + dx},${y}`, [0.8, 2.4, 0.8], 2)), stem(`${x - 2.4},1 ${x + 0.6},1`, 3, 1.5), stem(`${x - 0.4},4 ${x + 1.8},4`, 3, 1.5)]),
      ...[-22, 22].flatMap((x) => [bar(`${x},-2 ${x},6.6`, [6, 9.6, 8, 1], 1), stem(`${x},6.6 ${x + 1},10`, 1, 1.6), ...[[-6, -8], [0, -9.6], [6, -8]].map(([dx, y]) => bar(`${x},-2.4 ${x + dx},${y}`, [0.8, 2.8, 2.6, 0.8], 2))]),
      ...[-33, -11, 11, 33].map((x) => stem(`${x - 3.4},9.4 ${x},8 ${x + 3.4},9.4`, 3)), stem("-57,9.4 -53,8.4 -50,9.4", 3), stem("50,9.4 54,8.4 57,9.4", 3)] },
    { id: "bicycle", vi: "Xe hoa", en: "Flower bicycle", dyes: [TEAL, RED, GOLD, GREEN], parts: () => [
      ...[-13, 13].flatMap((x) => [stem(Array.from({ length: 13 }, (_, i) => `${(x + Math.cos((i * Math.PI) / 6) * 6.6).toFixed(2)},${(3.4 + Math.sin((i * Math.PI) / 6) * 6.6).toFixed(2)}`).join(" "), 0, 1.9), ...[0, 1, 2].map((i) => { const a = (i * Math.PI) / 3 + 0.3; return stem(`${x - Math.cos(a) * 5},${3.4 - Math.sin(a) * 5} ${x + Math.cos(a) * 5},${3.4 + Math.sin(a) * 5}`, 2, 2.4); })]),
      stem("-13,3.4 -7,-3.4 7.6,-3.4 0,4 -13,3.4", 1, 2), stem("0,4 -8.4,-6", 1, 2), stem("13,3.4 7,-6.6 9.6,-8 12,-7.6", 1, 2), bar("-11.6,-6.6 -5.6,-6.6", [2, 2.4, 1.2], 1),
      bar("-20,-3.6 -12,-3.6", [4, 4.4, 4], 2), ...flower(-19, -7.4, 2.8, 1, 2), ...flower(-14, -7.8, 2.8, 0, 2, 0.5),
      stem("-57,10 -34,9.6 34,9.6 57,10", 3, 2.6),
      ...[-50, -42, -34, 34, 42, 50].flatMap((x, i) => { const y = i % 2 ? 0 : -3; return [stem(`${x},9 ${x},${y + 3}`, 3), bar(`${x},7 ${x + 4},4`, [0.6, 2, 0.6], 3), ...(i % 2 ? flower(x, y, 3.6, 1, 2, -Math.PI / 2) : [bar(`${x},${y + 3.4} ${x},${y - 3.4}`, [3.4, 5, 4.4, 2.6], i % 4 ? 1 : 2)])]; })] },
  ];

  /** Đổi mẫu thành dãy mũi kim theo đúng thứ tự thêu. */
  const MOTIFS = RAW.map(({ parts, ...m }) => {
    const list = parts();
    const stitches = list.flatMap((p, part) => p.stitches.map(([x1, y1, x2, y2]) => ({ x1, y1, x2, y2, role: p.role, knot: !!p.knot, part })));
    return { ...m, stitches, sketch: list.map((p) => p.sketch) };
  });
  const BY_ID = new Map(MOTIFS.map((m) => [m.id, m]));

  globalThis.HoopMotifs = { THREADS, MOTIFS, BY_ID };
})();
