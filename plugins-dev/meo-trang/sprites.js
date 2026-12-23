// Hình pixel của mèo và cuộn len, vẽ bằng code (tự vẽ cho dự án, không lấy từ nguồn ngoài).
// Mỗi hình là một lưới ký tự; "." là trong suốt, các ký tự khác tra trong PALETTE.
(function () {
  "use strict";

  const CAT_W = 26;
  const CAT_H = 16;
  const YARN = 8;

  const PALETTE = {
    O: "#5c6278", // viền
    W: "#ffffff", // lông
    S: "#d6dcea", // bóng
    P: "#f5a0b2", // tai, mũi
    E: "#22222a", // mắt
    K: "#969cac", // ria
    M: "#be465a", // miệng
  };

  function grid(w, h) {
    return Array.from({ length: h }, () => Array(w).fill("."));
  }

  function put(g, x, y, c) {
    if (y >= 0 && y < g.length && x >= 0 && x < g[0].length) g[y][x] = c;
  }

  function stamp(g, rows, x, y) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] !== ".") put(g, x + i, y + j, row[i]);
    });
  }

  const HEAD = [
    "..O......O..",
    ".OPO....OPO.",
    ".OWWOOOOWWO.",
    "OWWWWWWWWWWO",
    "OWWWWWWWWWWO",
    "OWWWWWWWWWWO",
    "OWWWWWWWWWWO",
    "OSWWWWWWWWSO",
    ".OOOOOOOOOO.",
  ];

  function head(g, x, y, { eyes = "open", mouth = "shut", look = 0 } = {}) {
    stamp(g, HEAD, x, y);
    for (const e of [3 + look, 8 + look]) {
      if (eyes === "open") {
        put(g, x + e, y + 4, "E");
        put(g, x + e, y + 5, "E");
      } else if (eyes === "shut") {
        put(g, x + e - 1, y + 5, "E");
        put(g, x + e, y + 5, "E");
      } else {
        // happy: mắt cười ^
        put(g, x + e - 1, y + 5, "E");
        put(g, x + e, y + 4, "E");
        put(g, x + e + 1, y + 5, "E");
      }
    }
    const n = 5 + look;
    const noseY = mouth === "shut" ? 6 : 5;
    for (const a of [0, 1]) {
      put(g, x + n + a, y + noseY, "P");
      if (mouth !== "shut") put(g, x + n + a, y + 6, "M");
      if (mouth === "wide") put(g, x + n + a, y + 7, "M");
    }
    for (const a of [-1, 0, 11, 12]) put(g, x + a, y + 6, "K");
  }

  function body(g, x0, y0, x1, y1) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const side = x === x0 || x === x1;
        const cap = y === y0 || y === y1;
        if (side && cap) continue;
        put(g, x, y, side || cap ? "O" : y === y1 - 1 ? "S" : "W");
      }
    }
  }

  const TAILS = [
    [[3, 9], [2, 8], [1, 7], [1, 6], [1, 5]],
    [[3, 9], [2, 9], [1, 8], [0, 7], [0, 6]],
    [[3, 8], [2, 7], [2, 6], [2, 5], [3, 4]],
  ];
  const LEGS = [
    [4, 7, 11, 14],
    [5, 6, 12, 13],
    [4, 7, 11, 14],
    [3, 8, 10, 15],
  ];

  function walk(k, face) {
    const g = grid(CAT_W, CAT_H);
    k %= 4;
    const tail = TAILS[[0, 1, 0, 2][k]];
    tail.forEach(([x, y]) => put(g, x, y, "O"));
    tail.slice(0, -1).forEach(([x, y]) => x < 3 && put(g, x + 1, y, "W"));
    body(g, 3, 7, 15, 13);
    LEGS[k].forEach((x, i) => {
      const up = (k === 1 && i % 2 === 0) || (k === 3 && i % 2 === 1);
      for (let y = 13; y < (up ? 15 : 16); y++) {
        put(g, x, y, "O");
        put(g, x + 1, y, "W");
      }
      if (!up) put(g, x + 1, 15, "O");
    });
    head(g, 11, 2 + (k % 2), face);
    return g;
  }

  function sit(k, face, paw = 0) {
    const g = grid(CAT_W, CAT_H);
    const tail = k % 2 ? [[4, 14], [3, 14], [2, 14], [1, 13]] : [[4, 14], [3, 14], [2, 13], [2, 12]];
    for (const [x, y] of tail) {
      put(g, x, y, "O");
      put(g, x, y + 1, "O");
    }
    body(g, 5, 7, 16, 15);
    for (const x of [10, 13]) {
      put(g, x, 13, "O");
      put(g, x, 14, "O");
    }
    head(g, 7, 1, face);
    for (let i = 0; i < paw; i++) {
      put(g, 17 + i, 11, "O");
      put(g, 17 + i, 12, "W");
      put(g, 17 + i, 13, "O");
    }
    if (paw) put(g, 17 + paw, 12, "O");
    return g;
  }

  function sleep(k) {
    const g = grid(CAT_W, CAT_H);
    body(g, 2, 8 - (k % 2), 18, 15);
    head(g, 10, 7, { eyes: "shut" });
    for (const [x, y] of [[2, 14], [1, 14], [1, 15], [2, 15], [3, 15], [4, 15], [5, 15], [6, 15], [7, 15]]) {
      put(g, x, y, "O");
    }
    return g;
  }

  /** Nhìn từ sau lưng, dùng cho một nhịp của "xoay vòng". */
  function back() {
    const g = grid(CAT_W, CAT_H);
    body(g, 5, 6, 16, 15);
    head(g, 7, 1);
    for (let y = 4; y < 8; y++) for (let x = 8; x < 18; x++) put(g, x, y, "W");
    for (const x of [6, 19]) put(g, x, 7, ".");
    for (let y = 8; y < 14; y++) {
      put(g, 11, y, "O");
      put(g, 12, y, "S");
    }
    return g;
  }

  function flip(g) {
    return g.map((row) => row.slice().reverse());
  }

  /** Lưới của mèo cho một khung hình mà brain trả về. */
  function cat(f) {
    const face = { eyes: f.eyes, mouth: f.mouth, look: f.facing < 0 ? -f.look : f.look };
    let g;
    if (f.pose === "walk") g = walk(f.frame, face);
    else if (f.pose === "sleep") g = sleep(f.frame);
    else if (f.pose === "back") g = back();
    else g = sit(f.frame, face, f.paw);
    return f.facing < 0 ? flip(g) : g;
  }

  const BALL = ["..dddd..", ".dccccd.", "dccccccd", "dccccccd", "dccccccd", "dccccccd", ".dccccd.", "..dddd.."];
  const THREADS = [
    [[2, 2], [3, 3], [4, 4], [5, 5], [4, 2], [5, 3]],
    [[3, 2], [3, 3], [3, 4], [3, 5], [5, 3], [5, 4]],
    [[5, 2], [4, 3], [3, 4], [2, 5], [3, 2], [2, 3]],
    [[2, 3], [3, 3], [4, 3], [5, 3], [3, 5], [4, 5]],
  ];

  function yarn(k) {
    const g = grid(YARN, YARN);
    stamp(g, BALL, 0, 0);
    THREADS[((k % 4) + 4) % 4].forEach(([x, y]) => put(g, x, y, "l"));
    return g;
  }

  /** Ba màu của cuộn len (đậm, chính, sáng) từ màu người dùng chọn. */
  function yarnPalette(hex) {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex || "");
    const rgb = m ? m.slice(1).map((h) => parseInt(h, 16)) : [226, 84, 120];
    const mix = (to, t) => `rgb(${rgb.map((v) => Math.round(v + (to - v) * t)).join(",")})`;
    return { d: mix(0, 0.3), c: mix(0, 0), l: mix(255, 0.4) };
  }

  const FONT = {
    m: ["....", "#####", "#.#.#", "#.#.#", "#.#.#"],
    e: ["....", ".##.", "####", "#...", ".##."],
    o: ["....", ".##.", "#..#", "#..#", ".##."],
    w: [".....", "#.#.#", "#.#.#", "#.#.#", ".#.#."],
    "!": ["#", "#", "#", ".", "#"],
    "♥": [".#.#.", "#####", "#####", ".###.", "..#.."],
    z: ["....", "####", "..#.", ".#..", "####"],
  };

  /** Chữ pixel cao 5 ô → danh sách ô [x, y] và bề rộng. */
  function text(s) {
    const cells = [];
    let x = 0;
    for (const ch of s) {
      const rows = FONT[ch];
      if (!rows) {
        x += 2;
        continue;
      }
      rows.forEach((r, y) => {
        for (let i = 0; i < r.length; i++) if (r[i] === "#") cells.push([x + i, y]);
      });
      x += Math.max(...rows.map((r) => r.length)) + 1;
    }
    return { cells, width: Math.max(0, x - 1) };
  }

  globalThis.MeoSprites = { CAT_W, CAT_H, YARN, PALETTE, cat, yarn, yarnPalette, text };
})();
