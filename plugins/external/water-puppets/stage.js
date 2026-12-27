// Sân khấu: tờ giấy điệp mép xé, mặt trời hay trăng, thủy đình có mành, sóng nước hai lớp, ô chữ đỏ.
// Toạ độ là đơn vị của tranh: cả tờ cao 32 đơn vị (bằng taskbar).
(function () {
  "use strict";
  const { COLORS: C, print, poly, oval, dot, line, drawActor } = globalThis.Puppets;

  const H = 32;
  const WATER = 24;
  const HOUSE = 58; // bề ngang thủy đình
  const BOARD = 68; // bề ngang ô chữ
  const MIN_STAGE = 150;
  const MAX_STAGE = 620;
  const TAU = Math.PI * 2;
  const FONT = '"Lalezar Roi", "Segoe UI", sans-serif';

  const PAPERS = {
    diep: { paper: "#f1e4c3", shell: "#fffaf0", shade: "#dcc899", water: "#7fa9a0", deep: "#5c8c8a" },
    vang: { paper: "#efc35a", shell: "#fbe3a1", shade: "#d9a53a", water: "#7ba58d", deep: "#588874" },
    do: { paper: "#d9694a", shell: "#f0a184", shade: "#bb4d31", water: "#6d9a9a", deep: "#4b7c80" },
  };

  /** Số "ngẫu nhiên" cố định theo `n`, để tờ giấy vẽ lại vẫn y như cũ. */
  const noise = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

  /** Chia bề ngang (CSS px) thành thủy đình, sân khấu, ô chữ. */
  function arrange(width, bar) {
    let unit = bar / H;
    let stage = width / unit - HOUSE - BOARD;
    if (stage < MIN_STAGE) {
      unit = width / (HOUSE + BOARD + MIN_STAGE);
      stage = MIN_STAGE;
    }
    stage = Math.min(MAX_STAGE, stage);
    return { unit, stage, width: HOUSE + stage + BOARD, board: { x: HOUSE + stage + 3, w: BOARD - 6 } };
  }

  function sheetPath(ctx, w) {
    ctx.beginPath();
    ctx.moveTo(0.6, 0.5);
    for (let x = 6; x < w - 3; x += 6) ctx.lineTo(x, 0.2 + noise(x) * 0.7);
    ctx.lineTo(w - 0.6, 0.6);
    for (let y = 3; y < H; y += 2.6) ctx.lineTo(w - 0.3 - noise(y + 9) * 1.5, y);
    for (let x = w - 4; x > 2; x -= 6) ctx.lineTo(x, H - 0.1 - noise(x + 5) * 0.5);
    for (let y = H - 2; y > 1; y -= 2.6) ctx.lineTo(0.3 + noise(y + 3) * 1.5, y);
    ctx.closePath();
  }

  /** Lớp tĩnh phía sau: giấy, bóng điệp, mây, mặt trời hoặc trăng. */
  function drawBack(ctx, plan, k, night) {
    const w = plan.width;
    sheetPath(ctx, w);
    ctx.fillStyle = k.paper;
    ctx.fill();
    ctx.save();
    ctx.clip();
    // Vỏ điệp quét bằng chổi lá thông: vệt ngang mảnh lấp lánh.
    for (let i = 0; i < w * 0.8; i++) {
      ctx.fillStyle = i % 4 ? k.shell : k.shade;
      ctx.globalAlpha = 0.25 + noise(i) * 0.45;
      ctx.fillRect(noise(i + 0.5) * w, noise(i + 0.9) * 26, 1 + noise(i + 0.2) * 5, 0.35);
    }
    ctx.globalAlpha = 1;
    const sx = HOUSE + plan.stage * 0.8;
    ctx.lineCap = ctx.lineJoin = "round";
    if (night) {
      print(ctx, C.yellow, (c) => { c.arc(sx, 8.5, 4.6, 0.6, 4.6); c.quadraticCurveTo(sx - 0.6, 9.6, sx + 3.8, 11.1); }, 0.7);
      for (let i = 0; i < 6; i++) print(ctx, C.yellow, oval(HOUSE + plan.stage * (0.1 + i * 0.16) + noise(i) * 14, 3.4 + noise(i + 7) * 7, 0.8, 0.8), 0.5);
    } else {
      print(ctx, C.red, oval(sx, 8.6, 4.8, 4.8), 0.7);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU;
        line(ctx, [[sx + Math.cos(a) * 6.2, 8.6 + Math.sin(a) * 6.2], [sx + Math.cos(a) * 7.6, 8.6 + Math.sin(a) * 7.6]], 0.7, C.red);
      }
    }
    // Mây xoắn như trong tranh.
    ctx.globalAlpha = 0.5;
    for (const f of [0.18, 0.5]) {
      const [x, y] = [HOUSE + plan.stage * f, 7 + f * 3];
      ctx.beginPath();
      ctx.moveTo(x - 13, y + 3);
      ctx.lineTo(x + 13, y + 3);
      ctx.arc(x + 11, y + 1, 2, Math.PI / 2, -2.4, true);
      ctx.moveTo(x + 9.6, y);
      ctx.arc(x + 4, y - 0.4, 3.6, 0.1, -2.9, true);
      ctx.moveTo(x + 0.6, y);
      ctx.arc(x - 4, y + 0.6, 2.7, -0.4, -3.4, true);
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = k.shade;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /** Lớp tĩnh của thủy đình (không gồm mành): cột, hai tầng mái cong, đèn. */
  function drawHouse(ctx, night) {
    ctx.lineCap = ctx.lineJoin = "round";
    for (const x of [7, HOUSE - 9]) print(ctx, C.red, poly([x - 1.5, 9], [x + 1.5, 9], [x + 1.5, 30], [x - 1.5, 30]), 0.7);
    const roof = (cx, y, half, h, color) => print(ctx, color, (c) => {
      c.moveTo(cx - half - 3, y - 2.6);
      c.quadraticCurveTo(cx - half + 1, y + 0.4, cx - half + 5, y);
      c.lineTo(cx + half - 5, y);
      c.quadraticCurveTo(cx + half - 1, y + 0.4, cx + half + 3, y - 2.6);
      c.quadraticCurveTo(cx + half - 5, y - 1.6, cx + half - 9, y - h);
      c.lineTo(cx - half + 9, y - h);
      c.quadraticCurveTo(cx - half + 5, y - 1.6, cx - half - 3, y - 2.6);
    });
    const cx = (HOUSE - 2) / 2;
    roof(cx, 11, 25, 4.6, C.green);
    print(ctx, C.yellow, poly([cx - 13, 4.4], [cx + 13, 4.4], [cx + 13, 6.4], [cx - 13, 6.4]), 0.6);
    roof(cx, 5, 17, 3.4, C.green);
    for (let x = cx - 17; x <= cx + 17; x += 3.4) line(ctx, [[x, 7.2], [x * 1.12 - cx * 0.12, 10.4]], 0.4);
    for (const d of [-1, 1]) line(ctx, [[cx + d * 1.4, 1.8], [cx + d * 5, 1.4], [cx + d * 6.4, 0.6]], 0.9, C.red);
    dot(ctx, cx, 1.2, 1, C.red);
    if (night) for (const x of [12.5, HOUSE - 14.5]) dot(ctx, x, 14.5, 4.4, "rgba(255, 220, 120, 0.45)");
  }

  /** Mành tre: từng nẹp đung đưa, bị rẽ ra khi có con rối đi qua (`part` 0–1). */
  function drawBlind(ctx, t, part, night) {
    const [x0, x1, top, bottom] = [9, HOUSE - 11, 11.6, 27];
    const n = 9;
    const w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const open = part * (i / n) ** 2 * 5;
      const swing = Math.sin(t * 1.3 + i * 0.7) * 0.5 - open;
      const x = x0 + i * w;
      print(ctx, i % 2 ? C.yellow : "#d79a3a", poly([x, top], [x + w, top], [x + w + swing, bottom], [x + swing, bottom]), 0.5);
      if (i % 3 === 1) print(ctx, C.red, poly([x + w / 2 + swing * 0.5, 17], [x + w / 2 + 1.7 + swing * 0.5, 19.4], [x + w / 2 + swing * 0.5, 21.8], [x + w / 2 - 1.7 + swing * 0.5, 19.4]), 0.4);
    }
    for (const x of [12.5, HOUSE - 14.5]) {
      const a = Math.sin(t * 1.7 + x) * 0.8;
      line(ctx, [[x, 11], [x + a * 0.5, 12.6]], 0.6);
      print(ctx, night ? "#ffd766" : C.red, oval(x + a, 14.6, 1.9, 2.3), 0.6);
      line(ctx, [[x + a, 17], [x + a * 1.4, 19]], 0.6, C.red);
    }
  }

  const surface = (x, t) => Math.sin(x * 0.21 + t * 1.3) * 0.6 + Math.sin(x * 0.09 - t * 0.8) * 0.5;

  /** Một lớp nước. Lớp trước có hoa văn thủy ba in nét trắng. */
  function drawWater(ctx, w, t, k, front) {
    const top = front ? WATER + 1 : WATER - 1.6;
    ctx.beginPath();
    ctx.moveTo(1.2, H - 0.6);
    for (let x = 1.2; x < w - 1; x += 4) ctx.lineTo(x, top + surface(x + (front ? 0 : 40), front ? t : -t));
    ctx.lineTo(w - 1.4, top);
    ctx.lineTo(w - 1.4, H - 0.6);
    ctx.closePath();
    ctx.fillStyle = front ? k.water : k.deep;
    ctx.fill();
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = C.k;
    ctx.stroke();
    if (!front) return;
    ctx.save();
    ctx.clip();
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = C.white;
    ctx.beginPath();
    for (const [row, gap] of [[0, 11], [1, 11]]) {
      const slide = Math.sin(t * 0.5 + row) * 4 + row * gap * 0.5;
      const y = WATER + 5.4 + row * 3;
      for (let x = slide - gap; x < w + gap; x += gap) {
        for (const r of [4.2, 2.3]) {
          ctx.moveTo(x + r, y + surface(x, t) * 0.5);
          ctx.arc(x, y + surface(x, t) * 0.5, r, 0, Math.PI, true);
        }
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  /** Ô chữ đỏ như triện khắc gỗ: hai dòng. Cũng là nút gọi diễn. */
  function drawBoard(ctx, board, lines, hover) {
    const { x, w } = board;
    print(ctx, hover ? "#d9553a" : C.red, poly([x, 3], [x + w - 0.6, 2.2], [x + w, 28.8], [x + 0.8, 29.6]), 1);
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = C.white;
    ctx.strokeRect(x + 2.4, 4.8, w - 4.6, 22.4);
    ctx.fillStyle = C.white;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    lines.forEach((text, i) => {
      ctx.font = `11.4px ${FONT}`;
      const room = w - 8;
      const wide = ctx.measureText(text).width;
      if (wide > room) ctx.font = `${(11.4 * room) / wide}px ${FONT}`;
      ctx.fillText(text, x + w / 2, i ? 25.4 : 13.5);
    });
  }

  /** Diễn viên, cắt ở mép mành để con rối từ trong thủy đình bước ra. */
  function drawActors(ctx, plan, actors) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(HOUSE - 14, 0, plan.stage + 15, H);
    ctx.clip();
    ctx.translate(HOUSE - 6, WATER);
    for (const a of actors) drawActor(ctx, a);
    ctx.restore();
  }

  globalThis.PuppetStage = { H, WATER, HOUSE, PAPERS, arrange, drawBack, drawHouse, drawBlind, drawWater, drawBoard, drawActors };
})();
