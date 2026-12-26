// Bảng chăm sóc và các hình nhỏ quanh thú (tim, nút, bãi phân, đầu lâu). Tự vẽ cho dự án.
// Chỉ tính chỗ; không biết gì về host. Bảng có cỡ riêng (CSS px, theo chiều cao taskbar),
// không theo cỡ ô của thú: thú phải thu nhỏ cho vừa taskbar, còn nút thì phải dễ bấm.
(function () {
  "use strict";

  const COLORS = {
    k: "#191623", w: "#ffffff", r: "#f0506e", R: "#ff9aae", d: "#4a4660", b: "#865638", B: "#ac7854", D: "#3e261e",
    y: "#ffd75a", o: "#e8a04a", c: "#8cd7fa", g: "#7ac86a", s: "#b8bccb",
  };

  const ART = {
    heart: [".r.r.", "rRrrr", "rrrrr", ".rrr.", "..r.."],
    empty: [".d.d.", "ddddd", "ddddd", ".ddd.", "..d.."],
    food: ["......ooo.", ".....oyyoo", ".....oyooo", ".....ooooo", "....woooo.", "...ww.....", ".www......", "www.......", ".w........"],
    smile: ["..yyyy..", ".yyyyyy.", "yykyykyy", "yyyyyyyy", "ykyyyyky", "yykkkkyy", ".yyyyyy.", "..yyyy.."],
    hand: ["..ww....", "..ww....", "..ww.w..", "..wwwww.", "w.wwwwww", "wwwwwwww", ".wwwwwww", "..wwwww."],
    pill: ["......rrr", ".....rRrr", "....rRrrr", "...wrrrr.", "..wwwrr..", ".wwwww...", "wwwww....", "wwww.....", ".ww......"],
    egg: ["...ww...", "..wwww..", ".wwcwww.", ".wwwwww.", "wwwwwcww", "wcwwwwww", "wwwwwwww", ".wwwcww.", "..wwww.."],
    poop: ["...D....", "..DbD...", ".DbbbD..", ".DbBbbD.", "DbbbbbbD", "DbBbbbbD", ".DDDDDD."],
    skull: [".wwwww.", "wwwwwww", "wkkwkkw", "wkkwkkw", "wwwkwww", ".wwwww.", ".wkwkw."],
  };

  /** Cỡ nút: gần kín chiều cao taskbar, trong khoảng này (CSS px). */
  const BUTTON = [24, 40];
  const GAP = 3;
  const PAD = 7;

  const heartStep = (unit) => 5 * unit + 1;

  /**
   * Bảng cho thú ở `x`, trong khoảng rộng `width`: bên phải thú, hết chỗ thì bên trái.
   * Mọi số là CSS px. `clear`: nửa bề ngang của thú; `bar`: chiều cao taskbar; `unit`: cỡ một
   * điểm của hình tim; `nameW`: bề ngang phần chữ. Hẹp thì bỏ tên, rồi bỏ tim, rồi bỏ bớt
   * nút, giữ nút cần nhất. `up` là độ cao so với đáy taskbar.
   */
  function layout({ x, width, bar, unit, nameW, view, clear = 20 }) {
    const size = Math.max(BUTTON[0], Math.min(BUTTON[1], Math.floor(bar) - 4));
    const h = size + 4;
    const up = Math.max(0, (bar - h) / 2);
    const heartsW = 4 * unit + 3 + 4 * heartStep(unit);
    let buttons = view.phase === "dead" ? ["begin"] : ["feed", "stroke", ...(view.sick ? ["cure"] : [])];
    let name = nameW > 0;
    let hearts = view.phase !== "dead";
    const total = () => (name ? PAD + nameW : 0) + (hearts ? PAD + heartsW : 0) + (name || hearts ? PAD : 2) + buttons.length * (size + GAP) - 1;
    if (total() > width) name = false;
    if (total() > width) hearts = false;
    while (total() > width && buttons.length > 1) buttons = buttons.filter((b) => b !== (buttons.includes("stroke") ? "stroke" : "feed"));
    const w = total();
    let left = x + clear;
    if (left + w > width) left = x - clear - w;
    left = Math.max(0, Math.min(left, width - w));
    const nameX = left + PAD;
    return {
      left,
      w,
      h,
      up,
      name: name ? { x: nameX, w: nameW } : null,
      hearts: hearts ? { x: name ? nameX + nameW + PAD : nameX, w: heartsW } : null,
      buttons: buttons.map((act, i) => ({ act, x: left + w - 2 - size - (buttons.length - 1 - i) * (size + GAP), up: up + 2, w: size, h: size })),
    };
  }

  /** Nới vùng bấm nhỏ ra ít nhất `min` mỗi chiều, quanh chính nó, đáy giữ trong khoảng cho phép. */
  function atLeast(r, min, { left, right, bottom }) {
    const w = Math.max(min, r.w);
    const h = Math.max(min, r.h);
    return {
      x: Math.max(left, Math.min(r.x - (w - r.w) / 2, right - w)),
      y: Math.min(r.y - (h - r.h) / 2, bottom - h),
      w,
      h,
    };
  }

  /** Chỗ của từng bãi, nép về hai mép dải. */
  function poopSpots(n, width) {
    const fit = [width - 12, 4, width - 22, 14].slice(0, n).filter((x) => x >= 0 && x + 8 <= width);
    // Dải quá hẹp vẫn phải có chỗ để dọn.
    if (n > 0 && !fit.length) fit.push(0);
    return fit.map((x) => ({ x, w: 8, h: 7 }));
  }

  globalThis.PetPanel = { ART, COLORS, heartStep, layout, atLeast, poopSpots };
})();
