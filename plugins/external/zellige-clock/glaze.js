// Men gạch theo giờ trong ngày, và cách phối màu thành hoa văn.
(function () {
  "use strict";

  // ground: nền của mảng số, ink: gạch làm số, grout: vữa, tiles: năm màu men của hoa văn.
  const GLAZES = {
    dawn: { ground: "#fbe9dd", ink: "#0d5c63", grout: "#c9a596", tiles: ["#0f7c80", "#f7ddd0", "#e38b86", "#6cc3bd", "#b24a5e"], done: "#d1656a", todo: "#efcfc1" },
    day: { ground: "#f7f4e9", ink: "#143c93", grout: "#b9b19d", tiles: ["#1a4bb0", "#f6f3e6", "#157a55", "#e8b330", "#5aa7d8"], done: "#157a55", todo: "#dcd6c2" },
    sunset: { ground: "#fbe3b4", ink: "#7c1f1b", grout: "#a0703f", tiles: ["#a32a20", "#f9dfa9", "#e58a1f", "#46302b", "#cf5b26"], done: "#c8461f", todo: "#edc988" },
    night: { ground: "#101d44", ink: "#f4c95a", grout: "#060c20", tiles: ["#17307a", "#0f6f7d", "#e2ae3c", "#e9e3cf", "#0b1a45"], done: "#33a3a6", todo: "#1c2d63" },
  };

  /** Bình minh 5–8, ban ngày 8–16, hoàng hôn 16–19, còn lại là đêm. */
  const periodOf = (hour) => (hour < 5 || hour >= 19 ? "night" : hour < 8 ? "dawn" : hour < 16 ? "day" : "sunset");

  const mod = (a, n) => ((a % n) + n) % n;

  // Mỗi hoa văn: kiểu lát và luật chọn màu theo vai của viên gạch.
  const PATTERNS = [
    // Sao trắng nhụy vàng trên nền chữ thập đậm.
    { lattice: "stars", pick: (t) => (t.role === 0 ? 3 : t.role < 9 ? 1 : t.role === 9 ? 2 : 0) },
    { lattice: "hexes", pick: (t) => (t.role < 6 ? (t.role % 2 ? 0 : 1) : 3) },
    { lattice: "diamonds", pick: (t) => [0, 1, 2, 1][mod((t.i + t.j) / 2 + (t.role === 0 || t.role === 1 ? 1 : 0), 4)] },
    // Sao xen kẽ hai màu, cánh so le.
    { lattice: "stars", pick: (t) => (t.role === 0 ? 1 : t.role < 9 ? (t.role % 2 ? (mod(t.i + t.j, 2) ? 0 : 2) : 3) : t.role === 9 ? 0 : 1) },
    { lattice: "hexes", pick: (t) => (t.role >= 6 ? 1 : [2, 0, 4][mod(t.i + t.j, 3)]) },
    { lattice: "diamonds", pick: (t) => (t.role % 2 ? (t.j % 2 ? 2 : 0) : mod(t.i, 4) < 2 ? 1 : 4) },
    // Chong chóng.
    { lattice: "stars", pick: (t) => (t.role === 0 ? 2 : t.role < 9 ? (t.role % 2 ? 4 : 0) : t.role === 9 ? 3 : 1) },
    { lattice: "hexes", pick: (t) => (t.role >= 6 ? 0 : [1, 1, 2, 2, 3, 3][t.role]) },
    { lattice: "diamonds", pick: (t) => (mod(t.i + t.j, 4) ? [1, 1, 0, 0][t.role] : [3, 3, 2, 2][t.role]) },
  ];

  /** Hoa văn của khoảng thời gian này; hai khoảng liền nhau luôn khác kiểu lát. */
  const patternAt = (day, minutes, every) => mod(day * Math.floor(1440 / every) + Math.floor(minutes / every), PATTERNS.length);

  const channels = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
  /** Đậm nhạt một màu: `k` từ -1 (đen) tới 1 (trắng). */
  function shade(hex, k) {
    const to = k < 0 ? 0 : 255;
    return `rgb(${channels(hex).map((c) => Math.round(c + (to - c) * Math.abs(k))).join(",")})`;
  }
  function luminance(hex) {
    const [r, g, b] = channels(hex).map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function contrast(a, b) {
    const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  }

  globalThis.ZelligeGlaze = { GLAZES, PATTERNS, periodOf, patternAt, shade, contrast };
})();
