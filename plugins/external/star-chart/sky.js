// Bầu trời thật: 20 chòm sao, mặt trăng, mặt trời và giờ sao. Thuần tính toán, không vẽ.
// Tọa độ sao (J2000) và độ sáng là số liệu thiên văn phổ thông, làm tròn.
(function () {
  "use strict";
  const RAD = Math.PI / 180;
  const DAY = 86_400_000;
  /** Bản đồ khắc cao 32u; hình chòm sao nằm lọt trong khung này. */
  const FIT_W = 50;
  const FIT_H = 19;
  const GAP = 15;
  const APART = 4.8;

  // stars: [xích kinh (giờ), xích vĩ (độ), độ sáng]; edges: cặp chỉ số sao phải nối.
  // extra: sao chỉ để ngắm, không nối.
  const RAW = [
    { id: "psc", latin: "Pisces", vi: "Song Ngư", en: "The Fishes",
      stars: [[1.324, 27.26, 4.7], [1.525, 15.35, 3.6], [2.034, 2.76, 3.8], [1.049, 7.89, 4.3], [23.988, 6.86, 4], [23.286, 3.28, 3.7]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]] },
    { id: "cas", latin: "Cassiopeia", vi: "Tiên Hậu", en: "The Queen",
      stars: [[0.153, 59.15, 2.3], [0.675, 56.54, 2.2], [0.945, 60.72, 2.4], [1.43, 60.24, 2.7], [1.906, 63.67, 3.4]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4]] },
    { id: "ari", latin: "Aries", vi: "Bạch Dương", en: "The Ram",
      stars: [[1.892, 19.29, 3.9], [1.911, 20.81, 2.6], [2.12, 23.46, 2], [2.833, 27.26, 3.6]],
      edges: [[0, 1], [1, 2], [2, 3]] },
    { id: "tau", latin: "Taurus", vi: "Kim Ngưu", en: "The Bull",
      stars: [[5.438, 28.61, 1.7], [4.477, 19.18, 3.5], [4.33, 15.63, 3.6], [4.599, 16.51, 0.9], [5.627, 21.14, 3], [4.011, 12.49, 3.4], [3.413, 9.03, 3.6]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [5, 6]], extra: [[3.791, 24.11, 2.9]] },
    { id: "ori", latin: "Orion", vi: "Lạp Hộ", en: "The Hunter",
      stars: [[5.585, 9.93, 3.4], [5.919, 7.41, 0.5], [5.419, 6.35, 1.6], [5.604, -1.2, 1.7], [5.796, -9.67, 2.1], [5.242, -8.2, 0.1]],
      edges: [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5]], extra: [[5.74, -2.6, 1.8], [5.465, 0.2, 2.2]] },
    { id: "cma", latin: "Canis Major", vi: "Đại Khuyển", en: "The Great Dog",
      stars: [[6.378, -17.96, 2], [6.752, -16.72, -1.4], [7.063, -15.63, 4.1], [7.14, -26.39, 1.8], [6.977, -28.97, 1.5], [7.402, -29.3, 2.4]],
      edges: [[0, 1], [1, 2], [1, 3], [3, 4], [3, 5]] },
    { id: "gem", latin: "Gemini", vi: "Song Tử", en: "The Twins",
      stars: [[7.577, 31.89, 1.6], [7.755, 28.03, 1.1], [6.732, 25.13, 3], [6.383, 22.51, 2.9], [7.335, 21.98, 3.5], [6.629, 16.4, 1.9]],
      edges: [[0, 1], [0, 2], [2, 3], [1, 4], [4, 5]] },
    { id: "cnc", latin: "Cancer", vi: "Cự Giải", en: "The Crab",
      stars: [[8.778, 28.76, 4], [8.721, 21.47, 4.7], [8.745, 18.15, 3.9], [8.975, 11.86, 4.2], [8.275, 9.19, 3.5]],
      edges: [[0, 1], [1, 2], [2, 3], [2, 4]] },
    { id: "leo", latin: "Leo", vi: "Sư Tử", en: "The Lion",
      stars: [[9.764, 23.77, 3], [10.278, 23.42, 3.4], [10.333, 19.84, 2], [10.14, 11.97, 1.4], [11.235, 20.52, 2.6], [11.818, 14.57, 2.1], [11.237, 15.43, 3.3]],
      edges: [[0, 1], [1, 2], [2, 3], [2, 4], [4, 5], [5, 6], [6, 3]] },
    { id: "uma", latin: "Ursa Major", vi: "Đại Hùng", en: "The Great Bear",
      stars: [[11.062, 61.75, 1.8], [11.031, 56.38, 2.4], [11.897, 53.69, 2.4], [12.257, 57.03, 3.3], [12.9, 55.96, 1.8], [13.399, 54.93, 2.2], [13.792, 49.31, 1.9]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]] },
    { id: "cru", latin: "Crux", vi: "Nam Thập Tự", en: "The Southern Cross",
      stars: [[12.443, -63.1, 0.8], [12.519, -57.11, 1.6], [12.795, -59.69, 1.3], [12.252, -58.75, 2.8]],
      edges: [[0, 1], [2, 3]] },
    { id: "boo", latin: "Boötes", vi: "Mục Phu", en: "The Herdsman",
      stars: [[14.261, 19.18, 0], [14.75, 27.07, 2.4], [15.258, 33.31, 3.5], [15.032, 40.39, 3.5], [14.535, 38.31, 3], [14.531, 30.37, 3.6]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]] },
    { id: "lib", latin: "Libra", vi: "Thiên Bình", en: "The Scales",
      stars: [[14.848, -16.04, 2.8], [15.283, -9.38, 2.6], [15.592, -14.79, 3.9], [15.068, -25.28, 3.3], [15.617, -28.14, 3.6]],
      edges: [[0, 1], [1, 2], [0, 3], [2, 4]] },
    { id: "sco", latin: "Scorpius", vi: "Thiên Yết", en: "The Scorpion",
      stars: [[16.091, -19.81, 2.6], [16.006, -22.62, 2.3], [15.981, -26.11, 2.9], [16.49, -26.43, 1], [16.836, -34.29, 2.3], [16.91, -42.36, 3.6], [17.622, -43, 1.9], [17.56, -37.1, 1.6]],
      edges: [[0, 1], [1, 2], [1, 3], [3, 4], [4, 5], [5, 6], [6, 7]] },
    { id: "sgr", latin: "Sagittarius", vi: "Nhân Mã", en: "The Archer",
      stars: [[18.097, -30.42, 3], [18.35, -29.83, 2.7], [18.403, -34.38, 1.8], [18.466, -25.42, 2.8], [18.761, -26.99, 3.2], [18.921, -26.3, 2], [19.044, -29.88, 2.6]],
      edges: [[0, 1], [0, 2], [1, 3], [3, 4], [4, 5], [5, 6], [6, 2]] },
    { id: "lyr", latin: "Lyra", vi: "Thiên Cầm", en: "The Lyre",
      stars: [[18.616, 38.78, 0], [18.746, 37.61, 4.3], [18.835, 33.36, 3.5], [18.982, 32.69, 3.2], [18.908, 36.9, 4.3]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 1]] },
    { id: "aql", latin: "Aquila", vi: "Thiên Ưng", en: "The Eagle",
      stars: [[19.846, 8.87, 0.8], [19.09, 13.86, 3], [19.425, 3.11, 3.4], [19.104, -4.88, 3.4], [20.188, -0.82, 3.2]],
      edges: [[0, 1], [0, 2], [2, 3], [0, 4]], extra: [[19.771, 10.61, 2.7], [19.922, 6.41, 3.7]] },
    { id: "cyg", latin: "Cygnus", vi: "Thiên Nga", en: "The Swan",
      stars: [[20.69, 45.28, 1.3], [20.37, 40.26, 2.2], [19.75, 45.13, 2.9], [20.77, 33.97, 2.5], [19.938, 35.08, 3.9], [19.512, 27.96, 3.1]],
      edges: [[0, 1], [1, 2], [1, 3], [1, 4], [4, 5]] },
    { id: "del", latin: "Delphinus", vi: "Hải Đồn", en: "The Dolphin",
      stars: [[20.554, 11.3, 4], [20.626, 14.6, 3.6], [20.661, 15.91, 3.8], [20.777, 16.12, 3.9], [20.724, 15.07, 4.4]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 1]] },
    { id: "peg", latin: "Pegasus", vi: "Phi Mã", en: "The Winged Horse",
      stars: [[23.079, 15.21, 2.5], [23.063, 28.08, 2.4], [0.14, 29.09, 2.1], [0.22, 15.18, 2.8], [22.691, 10.83, 3.4], [22.17, 6.2, 3.5], [21.736, 9.88, 2.4]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [4, 5], [5, 6]] },
  ];

  const wrap = (v, n) => ((v % n) + n) % n;
  /** Hiệu hai giờ xích kinh, trong khoảng -12..12. */
  const hourGap = (a, b) => wrap(a - b + 12, 24) - 12;

  /** Tách nhẹ những sao phải bấm mà nằm quá sát nhau (đầu Thiên Yết), để tay bấm trúng được. */
  function spread(stars) {
    for (let turn = 0; turn < 12; turn++) {
      stars.forEach((a, i) =>
        stars.slice(i + 1).forEach((b) => {
          const d = Math.hypot(b.x - a.x, b.y - a.y);
          if (d >= APART) return;
          const push = (APART - d) / 2 / d;
          const [dx, dy] = [(b.x - a.x) * push, (b.y - a.y) * push];
          a.x -= dx;
          a.y = Math.max(-FIT_H / 2, Math.min(FIT_H / 2, a.y - dy));
          b.x += dx;
          b.y = Math.max(-FIT_H / 2, Math.min(FIT_H / 2, b.y + dy));
        }),
      );
    }
  }

  /** Chiếu sao lên mặt phẳng quanh tâm chòm, bắc ở trên, đông bên trái, rồi phóng vừa khung. */
  function project(raw) {
    const every = [...raw.stars, ...(raw.extra || [])];
    const ra0 = wrap(raw.stars[0][0] + raw.stars.reduce((s, p) => s + hourGap(p[0], raw.stars[0][0]), 0) / raw.stars.length, 24);
    const dec0 = raw.stars.reduce((s, p) => s + p[1], 0) / raw.stars.length;
    const flat = every.map(([ra, dec, mag]) => {
      const h = hourGap(ra, ra0) * 15 * RAD;
      const [d, d0] = [dec * RAD, dec0 * RAD];
      return { x: -Math.cos(d) * Math.sin(h), y: -(Math.cos(d0) * Math.sin(d) - Math.sin(d0) * Math.cos(d) * Math.cos(h)), mag };
    });
    const span = (key) => {
      const v = flat.map((p) => p[key]);
      return [Math.min(...v), Math.max(...v)];
    };
    const [[x0, x1], [y0, y1]] = [span("x"), span("y")];
    const s = Math.min(FIT_W / (x1 - x0), FIT_H / (y1 - y0));
    const at = flat.map((p) => ({ x: (p.x - (x0 + x1) / 2) * s, y: (p.y - (y0 + y1) / 2) * s, mag: p.mag }));
    spread(at.slice(0, raw.stars.length));
    return { ...raw, ra: ra0, w: Math.max(30, (x1 - x0) * s), stars: at.slice(0, raw.stars.length), extra: at.slice(raw.stars.length) };
  }

  const SIGNS = RAW.map(project).sort((a, b) => a.ra - b.ra);
  const BY_ID = new Map(SIGNS.map((s) => [s.id, s]));

  // Dải trời cuộn tròn: mỗi chòm một chỗ, theo thứ tự xích kinh. Đông bên trái nên xích kinh tăng
  // thì `u` (đếm sang phải) giảm; ở đây `along` đếm theo chiều xích kinh, lúc vẽ mới đảo dấu.
  let run = 0;
  for (const s of SIGNS) {
    s.along = run + (s.w + GAP) / 2;
    run += s.w + GAP;
  }
  const AROUND = run;

  /** Xích kinh → chỗ trên dải trời, nội suy giữa hai tâm chòm liền nhau. */
  function along(ra) {
    const r = wrap(ra, 24);
    const n = SIGNS.length;
    let i = SIGNS.findLastIndex((s) => s.ra <= r);
    if (i < 0) i = n - 1;
    const [a, b] = [SIGNS[i], SIGNS[(i + 1) % n]];
    const t = wrap(r - a.ra, 24) / wrap(b.ra - a.ra, 24);
    return wrap(a.along + t * wrap(b.along - a.along, AROUND), AROUND);
  }

  /** Quãng đường ngắn nhất trên vòng trời, có dấu. */
  const arc = (a, b) => wrap(a - b + AROUND / 2, AROUND) - AROUND / 2;

  const days = (ts) => ts / DAY - 10957.5; // ngày kể từ J2000

  /** Giờ sao địa phương: xích kinh đang ở chính nam. `zone`: phút lệch UTC, thay cho kinh độ. */
  function starHour(ts, zone) {
    return wrap(18.697374558 + 24.06570982441908 * days(ts) + zone / 60, 24);
  }

  function toRa(lon, lat) {
    const e = 23.4393 * RAD;
    const [l, b] = [lon * RAD, lat * RAD];
    return wrap(Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l)) / RAD / 15, 24);
  }

  function sunLon(d) {
    const g = (357.529 + 0.98560028 * d) * RAD;
    return wrap(280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g), 360);
  }

  /** Mặt trăng, sai số khoảng một phần ba độ: đủ để vẽ. `age` 0..1: 0 trăng non, 0.5 trăng tròn. */
  function moon(ts) {
    const d = days(ts);
    const sun = sunLon(d);
    const l = 218.316 + 13.176396 * d;
    const m = (134.963 + 13.064993 * d) * RAD;
    const f = (93.272 + 13.22935 * d) * RAD;
    const D = (297.85 + 12.190749 * d) * RAD;
    const g = (357.529 + 0.98560028 * d) * RAD;
    const lon = l + 6.289 * Math.sin(m) + 1.274 * Math.sin(2 * D - m) + 0.658 * Math.sin(2 * D) + 0.214 * Math.sin(2 * m) - 0.186 * Math.sin(g) - 0.114 * Math.sin(2 * f);
    const lat = 5.128 * Math.sin(f);
    const age = wrap(lon - sun, 360) / 360;
    return { ra: toRa(lon, lat), age, lit: (1 - Math.cos(age * 2 * Math.PI)) / 2 };
  }

  const sun = (ts) => ({ ra: toRa(sunLon(days(ts)), 0) });

  const PHASES = [
    { vi: "Trăng non", en: "New moon" }, { vi: "Lưỡi liềm", en: "Crescent" },
    { vi: "Thượng huyền", en: "First quarter" }, { vi: "Trăng khuyết", en: "Gibbous" },
    { vi: "Trăng tròn", en: "Full moon" }, { vi: "Trăng khuyết", en: "Gibbous" },
    { vi: "Hạ huyền", en: "Last quarter" }, { vi: "Lưỡi liềm", en: "Crescent" },
  ];
  /** Bốn pha chính chỉ kéo dài khoảng một ngày rưỡi, còn lại là các pha giữa. */
  function phaseName(age) {
    const near = Math.round(age * 4);
    if (Math.abs(age * 4 - near) < 0.1) return PHASES[(near % 4) * 2];
    return PHASES[Math.floor(age * 4) * 2 + 1];
  }

  globalThis.StarSky = { SIGNS, BY_ID, AROUND, along, arc, wrap, starHour, moon, sun, phaseName };
})();
