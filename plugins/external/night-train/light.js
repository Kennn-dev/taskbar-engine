// Ánh sáng theo giờ: mỗi mốc là một bảng màu phẳng như mực in áp phích, giữa hai mốc thì pha dần.
(function () {
  "use strict";
  const NAMES = ["sky1", "sky2", "sky3", "farL", "farD", "midL", "midD", "nearL", "nearD", "ground", "water", "stone", "tint", "cloud"];
  const mix = {
    night: ["#0f1f3d", "#17305a", "#24476f", "#42638f", "#26426b", "#1d3d5a", "#142c47", "#113044", "#0b2030", "#0a1826", "#2b5279", "#54698a", "#13244a", "#2c4a74"],
    // Giữa đêm và bình minh, giữa hoàng hôn và đêm: không có mốc này thì cam pha xanh ra xám.
    violet: ["#1a2752", "#4b3f74", "#9b5f86", "#7d5f8e", "#3b3a68", "#2e3560", "#23294f", "#1c2c4a", "#14213a", "#10192f", "#6d5a8a", "#75688c", "#1e2450", "#5a4a80"],
    dawn: ["#3f4f82", "#cf7f8d", "#f8bd8c", "#f6ab90", "#8a5b83", "#725b86", "#524874", "#3f4668", "#303654", "#262b47", "#e6a692", "#d9a79a", "#7a4f78", "#f7c9a8"],
    morning: ["#6fb4c6", "#aad5cd", "#f8e4ba", "#fdecca", "#7599ad", "#6da488", "#4b8372", "#377260", "#2a5a4f", "#234c44", "#63acb9", "#efdcb8", "#ffffff", "#fff6df"],
    day: ["#4ba0b6", "#7fc1c4", "#cde5ce", "#f5eed6", "#5b8ca2", "#62a180", "#417f6c", "#306d58", "#25584b", "#1f4a42", "#459bb2", "#ecdcb9", "#ffffff", "#fbf7e6"],
    golden: ["#2f7f93", "#f0a64a", "#fad47d", "#fab86b", "#a2543f", "#85603e", "#624736", "#4b4c36", "#373c2f", "#2b3028", "#eda551", "#e9b577", "#c46a35", "#fbdc9a"],
    dusk: ["#232a5c", "#8d3f71", "#ea744f", "#c96070", "#4b2f63", "#402f5e", "#2e244c", "#262246", "#1b1937", "#161531", "#b5546c", "#9d6a7c", "#3f2658", "#b9586f"],
  };
  // [giờ, bảng màu, đèn (0–1), nhuộm tối cho tàu và người (0–1)]
  const HOURS = [
    [0, "night", 1, 0.42],
    [4.6, "night", 1, 0.42],
    [5.1, "violet", 0.9, 0.34],
    [5.6, "dawn", 0.7, 0.2],
    [7, "morning", 0, 0],
    [10, "day", 0, 0],
    [15.2, "day", 0, 0],
    [16.8, "golden", 0.15, 0.1],
    [18, "dusk", 0.9, 0.28],
    [18.6, "violet", 1, 0.36],
    [19.2, "night", 1, 0.42],
    [24, "night", 1, 0.42],
  ];
  const FIXED = { day: 11, sunset: 17.1, night: 22 };

  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const blend = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));

  /** Giờ dùng để chọn màu: giờ thật, hoặc giờ cố định người dùng chọn. */
  const hourFor = (mode, hour) => FIXED[mode] ?? ((hour % 24) + 24) % 24;

  function at(hour) {
    const i = Math.max(1, HOURS.findIndex((h) => h[0] > hour));
    const [h0, a, lamp0, dark0] = HOURS[i - 1];
    const [h1, b, lamp1, dark1] = HOURS[i];
    const t = (hour - h0) / (h1 - h0);
    const p = { hour, lamp: lamp0 + (lamp1 - lamp0) * t, dark: dark0 + (dark1 - dark0) * t };
    NAMES.forEach((n, k) => (p[n] = blend(mix[a][k], mix[b][k], t)));
    const under = (dark) => {
      const cache = new Map();
      return (color) => {
        if (!cache.has(color)) cache.set(color, blend(color, p.tint, dark));
        return cache.get(color);
      };
    };
    /** Màu của vật thể dưới ánh sáng lúc này; `closeUp` cho thứ đứng gần đèn. */
    p.lit = under(p.dark);
    p.closeUp = under(p.dark * 0.35);
    return p;
  }

  /** Mặt trời 5:40–18:20, mặt trăng phần còn lại. `x`, `y`: 0–1, y = 1 là đỉnh trời. */
  function lamp(hour) {
    const sun = hour > 5.6 && hour < 18.4;
    const u = sun ? (hour - 5.6) / 12.8 : (((hour + 24 - 18.4) % 24) / 11.2);
    return { sun, x: 0.08 + u * 0.84, y: Math.sin(Math.PI * u) };
  }

  globalThis.TrainLight = { at, lamp, hourFor, blend };
})();
