// Khuôn chữ, giấy in và đồ nghề của xưởng in: chỉ vẽ, tính theo u (taskbar cao 48 u).
(function () {
  "use strict";
  const { randomFrom } = globalThis.PressPuzzle;

  const H = 48;
  const CELL = 29;
  const GAP = 9;
  const EDGE = 6;
  const LINE = 84; // chỗ treo giấy và số ngày
  const HINT = 114;
  const SHOP = 74; // chỗ cỗ máy và chú thợ
  const WOOD = '"Alfa Slab One", Rockwell, Georgia, serif';
  const METAL = '"Playfair Display", Georgia, serif';
  const SMALL = '"Roboto Slab", Georgia, serif';

  const STOCK = {
    cream: { paper: "#ead9b8", sheet: "#fbf3df", ink: "#211b18", soft: "#cdb88f", red: "#c5321f" },
    kraft: { paper: "#b98f5f", sheet: "#f4e6c8", ink: "#1f1714", soft: "#94703f", red: "#a92716" },
    night: { paper: "#26211f", sheet: "#f3e8cf", ink: "#eadfc6", soft: "#4b423c", red: "#e4553c" },
  };
  /** Mực in trên giấy luôn sẫm, kể cả khi nền xưởng tối. */
  const INK = "#211b18";
  const STAMP = "#c5321f";

  /** Vị trí mọi thứ theo số chữ của hôm nay. */
  function layout(n, split) {
    const bed = LINE + HINT;
    const bedW = n * CELL + (split ? GAP : 0) + EDGE * 2;
    const slotX = (s) => bed + EDGE + s * CELL + (split && s >= split ? GAP : 0) + CELL / 2;
    return { hint: LINE, bed, bedW, slots: Array.from({ length: n }, (_, s) => slotX(s)), shop: bed + bedW, width: bed + bedW + SHOP };
  }

  function box(x, l, t, w, h, r) {
    x.beginPath();
    x.roundRect(l, t, w, h, r);
  }

  /** Vết mực không đều: chấm nhỏ màu giấy nằm trên mảng mực. */
  function speckle(x, l, t, w, h, color, n, seed) {
    const rnd = randomFrom(seed);
    x.fillStyle = color;
    for (let i = 0; i < n; i++) {
      const r = 0.2 + rnd() * 0.45;
      x.fillRect(l + rnd() * w, t + rnd() * h, r * (1 + rnd()), r);
    }
  }

  // ---- Con chữ -------------------------------------------------------------------

  const isMetal = (k, seed) => randomFrom(seed * 13 + k * 101)() < 0.42;

  function glyph(x, ch, metal, cx, base, size) {
    x.font = metal ? `900 ${size}px ${METAL}` : `400 ${size}px ${WOOD}`;
    x.textAlign = "center";
    x.textBaseline = "alphabetic";
    // Chữ rộng như M, W, Ư thì ép ngang cho vừa thân chữ.
    const w = x.measureText(ch).width || 1;
    const fit = Math.min(1, (CELL - 5) / w);
    x.save();
    x.translate(cx, base);
    x.scale(fit, 1);
    x.fillText(ch, 0, 0);
    x.restore();
  }

  const size = (metal) => (metal ? 32 : 29);
  const BASE = 38.5;

  /** Một con chữ gỗ hay chì, nhìn từ trên xuống. Tâm ở x = 0. */
  function paintBlock(x, { ch, metal, inked, mirror, seed }) {
    const l = -CELL / 2 + 0.8;
    const w = CELL - 1.6;
    const [body, light, dark] = metal ? ["#59626b", "#8d98a2", "#343b42"] : ["#c28f4f", "#e2b877", "#7c5327"];
    box(x, l, 3, w, 42, 1.6);
    x.fillStyle = dark;
    x.fill();
    box(x, l, 3, w, 40.4, 1.6);
    x.fillStyle = body;
    x.fill();
    x.save();
    x.clip();
    const rnd = randomFrom(seed * 31 + 7);
    if (metal) {
      // Vết xước và rãnh trên thân chữ chì.
      x.strokeStyle = "rgba(210, 222, 232, 0.28)";
      x.lineWidth = 0.4;
      for (let i = 0; i < 6; i++) {
        const y = 4 + rnd() * 38;
        x.beginPath();
        x.moveTo(l + rnd() * w * 0.6, y);
        x.lineTo(l + w * (0.5 + rnd() * 0.5), y + (rnd() - 0.5) * 5);
        x.stroke();
      }
    } else {
      // Vân gỗ chạy dọc thân.
      x.strokeStyle = "rgba(110, 66, 24, 0.38)";
      x.lineWidth = 0.6;
      const knot = l + rnd() * w;
      for (let i = 0; i < 8; i++) {
        const gx = l + (i + rnd() * 0.7) * (w / 7.5);
        const bend = (gx - knot) * 0.25;
        x.beginPath();
        x.moveTo(gx, 2);
        x.bezierCurveTo(gx + bend, 16, gx - bend * 0.6, 30, gx + (rnd() - 0.5) * 2, 46);
        x.stroke();
      }
    }
    x.fillStyle = light;
    x.fillRect(l, 3, w, 0.9);
    x.fillRect(l, 3, 0.8, 41);
    x.restore();
    x.save();
    if (mirror) x.scale(-1, 1);
    const s = size(metal);
    // Mặt chữ nổi: cạnh tối phía dưới, rồi tới mặt chữ.
    x.fillStyle = metal ? "#23292f" : "#5d3712";
    glyph(x, ch, metal, 0.5, BASE + 0.9, s);
    x.fillStyle = inked ? "#d8301b" : metal ? "#eef1ee" : "#2e1a0a";
    glyph(x, ch, metal, 0, BASE, s);
    if (inked) {
      x.globalCompositeOperation = "source-atop";
      x.globalAlpha = 0.35;
      glyphShine(x);
    }
    x.restore();
  }

  function glyphShine(x) {
    x.fillStyle = "#ffb09a";
    x.fillRect(-CELL / 2 + 3, 12, 1.2, 20);
  }

  /** Chữ in ra giấy. `kind`: right (đúng ô), wrong (sai ô), ghost (hằn qua mặt sau), final (bản đẹp hai màu). */
  function paintPrint(x, { ch, metal, kind, seed }) {
    const s = size(metal);
    if (kind === "wrong" || kind === "ghost") {
      x.globalAlpha = kind === "ghost" ? 0.1 : 0.34;
      x.fillStyle = INK;
      glyph(x, ch, metal, 0, BASE, s);
      x.globalAlpha = 1;
      return;
    }
    if (kind === "final") {
      x.fillStyle = STAMP;
      glyph(x, ch, metal, 1.5, BASE + 1.1, s);
      x.fillStyle = INK;
    } else x.fillStyle = STAMP;
    glyph(x, ch, metal, 0, BASE, s);
    speckle(x, -CELL / 2 + 2, 14, CELL - 4, 26, STOCK.cream.sheet, 15, seed);
  }

  // ---- Nền đứng yên -----------------------------------------------------------------

  function paintPanel(x, L, stock) {
    const c = STOCK[stock];
    box(x, 0.5, 0.5, L.width - 1, H - 1, 2.5);
    x.fillStyle = c.paper;
    x.fill();
    x.save();
    x.clip();
    const rnd = randomFrom(99);
    // Sợi giấy.
    x.strokeStyle = c.soft;
    x.lineWidth = 0.35;
    x.globalAlpha = 0.55;
    for (let i = 0; i < L.width / 5; i++) {
      const px = rnd() * L.width;
      const py = rnd() * H;
      x.beginPath();
      x.moveTo(px, py);
      x.quadraticCurveTo(px + 2, py + rnd() * 3 - 1.5, px + 3 + rnd() * 3, py + rnd() * 2);
      x.stroke();
    }
    x.globalAlpha = 1;
    x.restore();
    // Khung kẻ đôi, một nét dày một nét mảnh như viền áp phích.
    x.strokeStyle = c.ink;
    x.lineWidth = 1.4;
    box(x, 0.9, 0.9, L.width - 1.8, H - 1.8, 2.2);
    x.stroke();
    x.lineWidth = 0.5;
    box(x, 2.9, 2.9, L.width - 5.8, H - 5.8, 1);
    x.stroke();
    paintBed(x, L);
  }

  /** Khung sắt giữ chữ, có thanh gỗ chèn và ốc đồng. */
  function paintBed(x, L) {
    box(x, L.bed, 1.2, L.bedW, H - 2.4, 1.5);
    x.fillStyle = "#1b1918";
    x.fill();
    box(x, L.bed + 1.6, 2.4, L.bedW - 3.2, H - 4.8, 1);
    x.fillStyle = "#393431";
    x.fill();
    x.fillStyle = "#282422";
    for (const s of L.slots) x.fillRect(s - CELL / 2 + 0.8, 3, CELL - 1.6, 42);
    const last = L.slots.length;
    for (let s = 1; s < last; s++) {
      const space = L.slots[s] - L.slots[s - 1] - CELL;
      if (space < 1) continue;
      // Thanh gỗ chèn ở chỗ khoảng trắng.
      const at = L.slots[s - 1] + CELL / 2 + 0.8;
      x.fillStyle = "#6d4a28";
      x.fillRect(at, 4, space - 1.6, 40);
      x.fillStyle = "#8c6438";
      x.fillRect(at, 4, 1.2, 40);
    }
    for (const bx of [L.bed + 3.4, L.bed + L.bedW - 3.4]) {
      for (const by of [8, 40]) {
        x.fillStyle = "#c99a3c";
        x.beginPath();
        x.arc(bx, by, 1.5, 0, 7);
        x.fill();
        x.fillStyle = "#6b4b12";
        x.fillRect(bx - 1.1, by - 0.25, 2.2, 0.5);
      }
    }
  }

  /** Bàn tay chỉ, dấu chỉ dẫn quen thuộc của thợ in. `poke`: 0..1, đẩy ngón tay tới. */
  function paintFist(x, cx, cy, poke, c) {
    x.save();
    x.translate(cx, cy);
    x.fillStyle = c.ink;
    box(x, -10, -5.4, 4.6, 11, 0.8);
    x.fill();
    x.fillStyle = c.red;
    x.fillRect(-5.2, -4.6, 1.6, 9.4);
    x.lineWidth = 1.1;
    x.strokeStyle = c.ink;
    x.fillStyle = c.paper;
    const p = poke * 2.2;
    x.beginPath();
    x.moveTo(-3, -4);
    x.quadraticCurveTo(-0.5, -5.6, 2.2, -4.2);
    x.lineTo(9 + p, -4);
    x.quadraticCurveTo(11.2 + p, -2.8, 9 + p, -1.5);
    x.lineTo(3.4, -1.3);
    x.quadraticCurveTo(5, 0, 3.6, 0.9);
    x.quadraticCurveTo(4.8, 2, 3, 2.9);
    x.quadraticCurveTo(3.8, 4.4, 1.6, 4.8);
    x.lineTo(-3, 4.4);
    x.closePath();
    x.fill();
    x.stroke();
    x.lineWidth = 0.6;
    x.beginPath();
    x.moveTo(3.4, -1.3);
    x.lineTo(0, -1);
    x.moveTo(3.6, 0.9);
    x.lineTo(0.6, 1);
    x.moveTo(3, 2.9);
    x.lineTo(0.6, 2.9);
    x.stroke();
    x.restore();
  }

  /** Hai dòng chữ nhỏ; `min` là cỡ chữ nhỏ nhất còn đọc được, tính ra u. */
  function paintNote(x, text, l, w, color, min) {
    let fs = Math.max(min, 15.5);
    x.fillStyle = color;
    x.textAlign = "left";
    x.textBaseline = "alphabetic";
    let lines;
    for (; ; fs -= 0.5) {
      x.font = `700 ${fs}px ${SMALL}`;
      lines = wrap(x, text, w);
      if ((lines.length <= 2 && lines.every((s) => x.measureText(s).width <= w)) || fs <= min * 0.86) break;
    }
    lines = lines.slice(0, 2);
    const lead = fs * 1.16;
    const top = H / 2 + fs * 0.34 - ((lines.length - 1) * lead) / 2;
    lines.forEach((s, i) => x.fillText(s, l, top + i * lead));
  }

  function wrap(x, text, w) {
    const lines = [];
    for (const word of text.split(" ")) {
      const last = lines.at(-1);
      if (last !== undefined && x.measureText(`${last} ${word}`).width <= w) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    // Chia hai dòng cho cân, đừng để một chữ rơi xuống một mình.
    if (lines.length === 2) {
      const all = text.split(" ");
      let best = lines;
      for (let i = 1; i < all.length; i++) {
        const pair = [all.slice(0, i).join(" "), all.slice(i).join(" ")];
        if (Math.max(...pair.map((s) => x.measureText(s).width)) < Math.max(...best.map((s) => x.measureText(s).width))) best = pair;
      }
      return best;
    }
    return lines;
  }

  // ---- Máy in ------------------------------------------------------------------------

  /** Trục lăn chạy ngang khuôn. `turn`: góc lăn; `wet`: đang mang mực. */
  function paintCarriage(x, cx, turn, wet) {
    x.save();
    x.translate(cx, 0);
    x.fillStyle = "rgba(0, 0, 0, 0.3)";
    x.fillRect(-9, 3, 20, 43);
    for (const [y, h] of [[0.8, 4], [43.2, 4]]) {
      box(x, -9.5, y, 19, h, 1.2);
      x.fillStyle = "#15130f";
      x.fill();
      x.fillStyle = "#c99a3c";
      x.beginPath();
      x.arc(0, y + h / 2, 1.3, 0, 7);
      x.fill();
    }
    x.beginPath();
    x.rect(-7.5, 4, 15, 40);
    x.fillStyle = wet ? "#b3240f" : "#4c5156";
    x.fill();
    x.save();
    x.clip();
    // Vệt sáng và các vạch chạy quanh trục cho thấy trục đang quay.
    x.fillStyle = wet ? "#7d1507" : "#2b2f33";
    for (let i = 0; i < 6; i++) {
      const a = turn + (i * Math.PI) / 3;
      if (Math.cos(a) < 0) continue;
      const w = 0.4 + Math.cos(a) * 1.3;
      x.fillRect(Math.sin(a) * 7.5 - w / 2, 4, w, 40);
    }
    x.fillStyle = "rgba(255, 255, 255, 0.4)";
    x.fillRect(-3.6, 4, 1.3, 40);
    x.restore();
    x.lineWidth = 1;
    x.strokeStyle = "#15130f";
    x.strokeRect(-7.5, 4, 15, 40);
    x.restore();
  }

  /** Bánh xe tay quay. Trả lại chỗ cầm để tay chú thợ nắm vào. */
  const WHEEL = { r: 8.6, y: 27 };
  const handle = (cx, a) => ({ x: cx + Math.cos(a) * WHEEL.r, y: WHEEL.y + Math.sin(a) * WHEEL.r });

  function paintWheel(x, cx, a, c, lit) {
    x.strokeStyle = c.ink;
    x.lineCap = "round";
    // Chân máy.
    x.lineWidth = 2.2;
    x.beginPath();
    x.moveTo(cx, WHEEL.y);
    x.lineTo(cx - 5, 45);
    x.moveTo(cx, WHEEL.y);
    x.lineTo(cx + 5, 45);
    x.stroke();
    x.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const b = a + (i * Math.PI) / 2;
      x.beginPath();
      x.moveTo(cx, WHEEL.y);
      x.lineTo(cx + Math.cos(b) * WHEEL.r, WHEEL.y + Math.sin(b) * WHEEL.r);
      x.stroke();
    }
    x.lineWidth = 2;
    x.strokeStyle = lit ? c.red : c.ink;
    x.beginPath();
    x.arc(cx, WHEEL.y, WHEEL.r, 0, 7);
    x.stroke();
    x.fillStyle = c.ink;
    x.beginPath();
    x.arc(cx, WHEEL.y, 2.1, 0, 7);
    x.fill();
    const h = handle(cx, a);
    x.fillStyle = c.red;
    x.beginPath();
    x.arc(h.x, h.y, 2.3, 0, 7);
    x.fill();
    x.lineCap = "butt";
  }

  // ---- Dây phơi và chuỗi ngày -----------------------------------------------------------

  const PEGS = 6;

  /** `sheets`: số lần in của 6 ngày gần nhất, 0 là không giải. `sway`: gió, `fresh`: 0..1 tờ mới vừa treo. */
  function paintLine(x, { sheets, streak, today, sway, drop }, c, label, min) {
    const sag = (px) => 7 + Math.sin(((px - 6) / 72) * Math.PI) * 2.4;
    x.strokeStyle = c.ink;
    x.lineWidth = 0.7;
    x.beginPath();
    x.moveTo(5, 6.6);
    for (let px = 6; px <= 78; px += 6) x.lineTo(px, sag(px));
    x.stroke();
    sheets.forEach((pulls, i) => {
      const px = 11.5 + i * 12.2;
      const py = sag(px);
      const last = i === PEGS - 1;
      if (pulls > 0) {
        const lift = last ? (1 - drop) * -14 : 0;
        const a = Math.sin(sway * 1.7 + i * 1.3) * 0.5 + (last ? Math.sin(drop * 9) * (1 - drop) * 3 : 0);
        x.beginPath();
        x.moveTo(px - 4.2, py + lift);
        x.lineTo(px + 4.2, py + lift);
        x.quadraticCurveTo(px + 4.6 + a * 0.4, py + 6 + lift, px + 4 + a, py + 11.5 + lift);
        x.quadraticCurveTo(px + a, py + 12.4 + lift, px - 4.2 + a, py + 11.2 + lift);
        x.quadraticCurveTo(px - 4 + a * 0.4, py + 6 + lift, px - 4.2, py + lift);
        x.fillStyle = "#fbf3df";
        x.fill();
        x.lineWidth = 0.5;
        x.stroke();
        // Mỗi vạch là một lần quay máy; một vạch đỏ là giải ngay lần đầu.
        x.fillStyle = pulls === 1 ? STAMP : INK;
        const n = Math.min(4, pulls);
        for (let m = 0; m < n; m++) x.fillRect(px - 2.6 + a * 0.6, py + 3.6 + lift + m * 1.9, 5.2, 1.1);
      }
      x.fillStyle = last && !today ? c.red : c.ink;
      x.fillRect(px - 0.8, py - 2, 1.6, 3.6);
    });
    x.fillStyle = streak > 0 ? c.red : c.ink;
    x.font = `400 24px ${WOOD}`;
    x.textAlign = "left";
    x.textBaseline = "alphabetic";
    const text = String(streak);
    x.fillText(text, 7, 43);
    const w = x.measureText(text).width;
    x.fillStyle = c.ink;
    x.font = `700 ${Math.max(min, 14)}px ${SMALL}`;
    x.fillText(label, 10 + w, 42.6);
  }

  /** Tờ giấy phủ lên khuôn, từ `from` tới `to`. Mép giấy hơi răng cưa. */
  function sheetPath(x, from, to, top, bottom) {
    const rnd = randomFrom(5);
    x.beginPath();
    x.moveTo(from, top);
    for (let px = from + 6; px < to; px += 6) x.lineTo(px, top + rnd() * 0.7);
    x.lineTo(to, top);
    x.lineTo(to, bottom);
    for (let px = to - 6; px > from; px -= 6) x.lineTo(px, bottom - rnd() * 0.7);
    x.lineTo(from, bottom);
    x.closePath();
  }

  globalThis.PressForme = {
    H, CELL, PEGS, STOCK, INK, STAMP, WOOD, METAL, SMALL, HINT,
    layout, isMetal, paintBlock, paintPrint, paintPanel, paintFist, paintNote, paintCarriage, paintWheel, paintLine, sheetPath, handle, box,
  };
})();
