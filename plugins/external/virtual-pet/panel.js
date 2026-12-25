// Bảng chăm sóc và các hình nhỏ quanh thú (tim, nút, bãi phân, đầu lâu). Tự vẽ cho dự án.
// Chỉ tính chỗ và vẽ theo ô; không biết gì về host.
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

  const H = 30;
  const BUTTON = 15;
  const HEARTS_W = 40;

  /**
   * Bảng cho thú ở ô `x`, trong dải rộng `width`: bên phải thú, hết chỗ thì bên trái.
   * `clear`: nửa bề ngang của thú. Dải hẹp thì bỏ phần tim (`info`), rồi bỏ bớt nút,
   * giữ nút cần nhất.
   */
  function layout({ x, width, view, clear = 20 }) {
    let buttons = view.phase === "dead" ? ["begin"] : ["feed", "stroke", ...(view.sick ? ["cure"] : [])];
    const row = () => buttons.length * (BUTTON + 2) + 3;
    const infoW = view.phase === "dead" ? 52 : HEARTS_W;
    const info = infoW + row() <= width;
    while (row() > width && buttons.length > 1) buttons = buttons.filter((b) => b !== (buttons.includes("stroke") ? "stroke" : "feed"));
    const w = (info ? infoW : 0) + row();
    let left = x + clear;
    if (left + w > width) left = x - clear - w;
    left = Math.round(Math.max(0, Math.min(left, width - w)));
    return {
      left,
      w,
      info,
      h: H,
      up: 4, // bảng nằm cách mặt đất chừng này
      buttons: buttons.map((act, i) => ({ act, x: left + w - (buttons.length - i) * (BUTTON + 2) - 1, up: 6, w: BUTTON, h: BUTTON })),
    };
  }

  /** Chỗ của từng bãi, nép về hai mép dải. */
  function poopSpots(n, width) {
    const fit = [width - 12, 4, width - 22, 14].slice(0, n).filter((x) => x >= 0 && x + 8 <= width);
    // Dải quá hẹp vẫn phải có chỗ để dọn.
    if (n > 0 && !fit.length) fit.push(0);
    return fit.map((x) => ({ x, w: 8, h: 7 }));
  }

  globalThis.PetPanel = { ART, COLORS, H, BUTTON, layout, poopSpots };
})();
