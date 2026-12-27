// Hình của bưu điện: áp phích kiến tạo thập niên 1920. Ba màu mực, mảng chéo, chữ to dần theo tiếng loa.
(function () {
  "use strict";
  const { KINDS, INTAKE, MOUTH, JOB, WRONG } = globalThis.PostOffice;
  const { drawClerk, drawSwitchman, drawCaller, poly, dot, ease, mix } = globalThis.PostPeople;

  const H = 32;
  const TAU = Math.PI * 2;
  const TY = 6.7; // tâm đường ống chính
  const R = 5.2;
  const FLOOR = 30.4;
  const DESK = 24.6;
  const DIAG = 14; // đoạn chéo của ống nhánh, sau đó uốn nằm ngang
  const FLAT = 11;
  const LAND = 27; // chỗ viên ống nằm trên bàn, tính từ chỗ rẽ
  const CLERK = 58; // tính từ mép gian
  const SACK = 77;
  const FONT = '"Anton Post", "Arial Narrow", Impact, sans-serif';
  const CITIES = [["HÀ", "NỘI"], ["SÀI", "GÒN"], ["ĐÀ", "LẠT"], ["CẦN", "THƠ"], ["HẢI", "PHÒNG"]];

  // paper: nền · ink: mực đậm · hot: mực đỏ · soft: bóng nhạt trên nền · face: da
  const INKS = {
    cream: { paper: "#efe3c8", ink: "#1a1512", hot: "#d2281b", soft: "#d9c7a0", face: "#f3dfbd", glass: "#e3d3ae" },
    black: { paper: "#1a1512", ink: "#efe3c8", hot: "#e0301f", soft: "#3a302a", face: "#f3dfbd", glass: "#352c26" },
    red: { paper: "#c92619", ink: "#1a1512", hot: "#efe3c8", soft: "#a81c11", face: "#f3dfbd", glass: "#b32014" },
  };
  const DARK = "#1a1512";
  const CREAM = "#efe3c8";

  function symbol(g, kind, x, y, r, color, hole) {
    g.fillStyle = color;
    g.beginPath();
    switch (kind) {
      case "circle":
        g.arc(x, y, r, 0, TAU);
        break;
      case "triangle":
        g.moveTo(x, y - r * 1.08);
        g.lineTo(x + r * 1.15, y + r * 0.92);
        g.lineTo(x - r * 1.15, y + r * 0.92);
        break;
      case "square":
        g.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
        break;
      case "cross": {
        const w = r * 0.38;
        g.rect(x - w, y - r * 1.05, w * 2, r * 2.1);
        g.rect(x - r * 1.05, y - w, r * 2.1, w * 2);
        break;
      }
      default:
        g.arc(x, y, r, 0, TAU);
        g.fill();
        g.fillStyle = hole;
        g.beginPath();
        g.arc(x, y, r * 0.48, 0, TAU);
    }
    g.fill();
  }

  /** Vị trí trên ống nhánh sau khi đi `s`: chéo 45° rồi uốn nằm ngang. */
  function branchPoint(s) {
    const q = Math.SQRT1_2;
    if (s <= DIAG) return { x: s * q, y: s * q, a: Math.PI / 4 };
    const k = Math.min(1, (s - DIAG) / FLAT);
    const r = FLAT / (Math.PI / 4);
    const a = (Math.PI / 4) * (1 - k);
    return { x: DIAG * q + r * (Math.sin(Math.PI / 4) - Math.sin(a)), y: DIAG * q + r * (Math.cos(a) - Math.cos(Math.PI / 4)), a };
  }

  function drawCapsule(g, kit, c, x, y, a) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const body = c.express ? DARK : kit === INKS.red ? DARK : "#d2281b";
    const band = c.express ? "#d2281b" : DARK;
    g.fillStyle = body;
    g.beginPath();
    g.roundRect(-9.4, -3.9, 18.8, 7.8, 3.4);
    g.fill();
    if (kit !== INKS.cream) {
      g.strokeStyle = CREAM;
      g.lineWidth = 0.6;
      g.stroke();
    }
    g.fillStyle = band;
    g.fillRect(-7.4, -4.3, 1.9, 8.6);
    g.fillRect(5.5, -4.3, 1.9, 8.6);
    g.fillStyle = CREAM;
    g.fillRect(-4.9, -4.1, 9.8, 8.2);
    if (c.again) {
      g.strokeStyle = "#d2281b";
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(-4.6, 3.8);
      g.lineTo(4.6, -3.8);
      g.stroke();
    }
    symbol(g, KINDS[c.dest], 0, 0, 3.1, DARK, CREAM);
    g.restore();
  }

  // ---- Lớp tĩnh ------------------------------------------------------------------

  function drawBack(g, plan, kit) {
    const W = plan.width;
    g.fillStyle = kit.paper;
    g.fillRect(0, 0, W, H);
    // Tia chéo từ máy bơm toả ra sau lưng mọi thứ
    for (let i = 0; i < plan.bays; i++) {
      const x = plan.from[i];
      const end = x + plan.bay;
      const flip = i % 2;
      poly(g, kit.soft, x - 6, H, x + 26, 0, x + 40, 0, x + 8, H);
      // Tấm nền sau lưng nhân viên, rồi tấm biển nơi đến
      poly(g, flip ? kit.ink : kit.hot, x + 35, H, x + 49, 11, x + 86, 11, x + 72, H);
      poly(g, flip ? kit.hot : kit.ink, x + 76, H, x + 90, 11, end + 11, 11, end - 3, H);
      sign(g, plan, i, flip ? kit.hot : kit.ink);
    }
    // Bánh răng vỡ góc và mảng tròn của máy bơm
    dot(g, kit.hot, 15, 18, 15.4);
    poly(g, kit.soft, 42, H, 70, 0, 82, 0, 54, H);
    poly(g, DARK, 25, H, 46, 0, 68, 0, 47, H); // nền tối sau lưng ông loa
    // Hạt mực in: chấm nhỏ cố định, để mảng màu không phẳng lì
    let s = 7;
    g.globalAlpha = 0.09;
    for (let i = 0; i < W * 1.1; i++) {
      s = (s * 16807) % 2147483647;
      g.fillStyle = i % 2 ? CREAM : DARK;
      g.fillRect(((s >> 3) % (W * 10)) / 10, (s % 320) / 10, 0.5, 0.5);
    }
    g.globalAlpha = 1;
    // Sàn
    g.fillStyle = kit.ink;
    g.fillRect(0, FLOOR, W, H - FLOOR);
    for (let i = 0; i < plan.bays; i++) desk(g, plan.from[i], kit);
    tube(g, plan, kit);
  }

  function sign(g, plan, i, back) {
    const x = plan.from[i];
    const room = plan.bay - 92;
    const color = back === CREAM ? DARK : CREAM;
    const named = room > 27;
    symbol(g, KINDS[i], x + (named ? 95 : 91 + room / 2), 22, named ? 5.6 : 6, color, back);
    if (!named) return;
    g.fillStyle = color;
    g.textAlign = "left";
    g.textBaseline = "alphabetic";
    g.font = `7.2px ${FONT}`;
    CITIES[i].forEach((w, k) => g.fillText(w, x + 105.5 - k * 2.4, 21 + k * 7.95, room - 11));
  }

  function desk(g, x, kit) {
    const top = kit.paper === CREAM || kit === INKS.red ? DARK : CREAM;
    g.fillStyle = top;
    g.fillRect(x + 31, DESK, 38, 1.8);
    g.fillRect(x + 34, DESK + 1.8, 32, FLOOR - DESK - 1.8);
    const stripe = top === DARK ? CREAM : DARK;
    g.save();
    g.beginPath();
    g.rect(x + 35.2, DESK + 2.6, 29.6, 2.4);
    g.clip();
    for (let k = 0; k < 8; k++) poly(g, k % 2 ? "#d2281b" : stripe, x + 32 + k * 4.4, FLOOR, x + 35 + k * 4.4, DESK, x + 37.4 + k * 4.4, DESK, x + 34.4 + k * 4.4, FLOOR);
    g.restore();
  }

  function tube(g, plan, kit) {
    const end = plan.junction.at(-1);
    g.fillStyle = kit.ink;
    g.fillRect(MOUTH - 15, TY - R - 1.2, end - MOUTH + 15, R * 2 + 2.4);
    g.fillStyle = kit.glass;
    g.fillRect(MOUTH - 12, TY - R, end - MOUTH + 12, R * 2);
    // Vệt sáng trên ống và các đai nối
    g.fillStyle = kit.paper;
    g.fillRect(MOUTH - 12, TY - R + 1.2, end - MOUTH + 12, 1.3);
    for (let i = 0; i < plan.bays; i++) {
      const x = plan.from[i];
      const n = 2;
      for (let k = 1; k <= n && i < plan.bays - 1; k++) {
        g.fillStyle = kit.ink;
        g.fillRect(x + 26 + ((plan.bay - 26) * k) / (n + 1), 0, 3.4, TY + R + 1.6);
        g.fillStyle = kit.hot;
        g.fillRect(x + 26.9 + ((plan.bay - 26) * k) / (n + 1), 0, 1.6, TY + R + 1.6);
      }
    }
    for (const x of plan.junction) {
      g.strokeStyle = kit.ink;
      g.lineCap = "butt";
      g.lineWidth = R * 2 + 2.4;
      const p = branchPoint(DIAG + 1.5);
      g.beginPath();
      g.moveTo(x, TY);
      g.lineTo(x + p.x, TY + p.y);
      g.stroke();
      // Máng dưới miệng ống dẫn vào mặt bàn
      poly(g, kit.ink, x + 6, TY + 15.5, x + 18, DESK, x + 18, DESK + 1.8, x + 14, DESK + 1.8);
    }
  }

  // ---- Lớp động ------------------------------------------------------------------

  function flywheel(g, turn) {
    g.save();
    g.translate(15, 18);
    // Thanh truyền và pít-tông nối lên ống
    const px = Math.cos(turn) * 5.4;
    const py = Math.sin(turn) * 5.4;
    g.rotate(turn);
    g.strokeStyle = DARK;
    g.lineWidth = 2.6;
    g.beginPath();
    g.arc(0, 0, 10.2, 0, TAU);
    g.stroke();
    g.lineWidth = 1.7;
    g.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3;
      g.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
      g.lineTo(-Math.cos(a) * 10, -Math.sin(a) * 10);
    }
    g.stroke();
    g.fillStyle = DARK;
    g.beginPath();
    g.arc(0, 0, 9.6, -0.5, 0.5);
    g.lineTo(0, 0);
    g.fill();
    g.rotate(-turn);
    const top = -Math.sqrt(Math.max(1, 19 * 19 - (px - 14) ** 2)) * 0.62 + py * 0.4;
    g.strokeStyle = CREAM;
    g.lineWidth = 2.2;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(17, Math.max(-14, top));
    g.stroke();
    dot(g, CREAM, px, py, 2);
    dot(g, DARK, 0, 0, 2.2);
    g.restore();
  }

  /** Chữ to dần từ miệng ra ngoài, như tiếng loa. */
  function shoutText(g, text, x0, x1, cy, h0, h1, color) {
    const chars = [...text];
    g.textBaseline = "alphabetic";
    g.textAlign = "left";
    g.fillStyle = color;
    g.font = `10px ${FONT}`;
    const widths = chars.map((ch) => g.measureText(ch).width / 10);
    // Cỡ chữ tăng đều theo vị trí; chỉnh hệ số ngang cho vừa khít loa.
    const total = widths.reduce((a, w) => a + w + 0.05, 0) || 1;
    let run = 0;
    const size = (u) => mix(h0, h1, u);
    const natural = chars.reduce((a, _, i) => {
      const u = (run + widths[i] / 2) / total;
      run += widths[i] + 0.05;
      return a + (widths[i] + 0.05) * size(u);
    }, 0);
    const squeeze = Math.min(1.25, (x1 - x0) / natural);
    let x = x0 + (x1 - x0 - natural * squeeze) / 2;
    run = 0;
    chars.forEach((ch, i) => {
      const u = (run + widths[i] / 2) / total;
      run += widths[i] + 0.05;
      const s = size(u);
      g.save();
      g.translate(x, cy + s * 0.43);
      g.scale((squeeze * s) / 10, s / 10);
      g.fillText(ch, 0, 0);
      g.restore();
      x += (widths[i] + 0.05) * s * squeeze;
    });
  }

  function megaphone(g, kit, call, t) {
    const k = call.loud;
    const jolt = k > 0.6 ? Math.sin(t * 60) * 0.5 : 0;
    const back = k > 0 ? DARK : "#d2281b";
    const out = 97 + k * 2;
    poly(g, back === "#d2281b" && kit === INKS.red ? DARK : back, 52, 22.4, out, 13 + jolt, out, FLOOR, 52, 25.4);
    shoutText(g, call.text, 57, out - 2, k > 0 ? 23.8 : 23.2, k > 0 ? 5.6 : 6.2, k > 0 ? 11 : 12.6, CREAM);
  }

  function valve(g, kit, x, swing, last, hot) {
    const a = (Math.PI / 4) * swing;
    // Nhánh đang mở thì sáng, đang đóng thì bịt kín
    const p = branchPoint(DIAG + 0.6);
    g.lineCap = "butt";
    g.strokeStyle = swing > 0.5 ? kit.glass : kit.ink;
    g.lineWidth = R * 2;
    g.beginPath();
    g.moveTo(x + 3, TY + 3);
    g.lineTo(x + p.x, TY + p.y);
    g.stroke();
    dot(g, kit.ink, x, TY, 7.6);
    if (hot) {
      g.strokeStyle = kit.hot;
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(x, TY, 7.4, 0, TAU);
      g.stroke();
    }
    g.save();
    g.translate(x, TY);
    g.rotate(a);
    g.fillStyle = kit.glass;
    g.beginPath();
    g.rect(-6.4, -R + 0.8, 13.8, R * 2 - 1.6);
    g.fill();
    poly(g, last ? kit.ink : kit.hot, -2.6, -3.4, 4.8, 0, -2.6, 3.4, -0.8, 0);
    g.restore();
  }

  const LEVER = 13;
  function leverEnd(swing) {
    const a = mix(0.5, -0.35, swing);
    return [-5 + Math.sin(-a) * LEVER * 0.6, TY + 5 + Math.cos(a) * LEVER * 0.66];
  }
  function lever(g, kit, x, swing) {
    const [ex, ey] = leverEnd(swing);
    g.strokeStyle = kit.ink;
    g.lineWidth = 1.7;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x - 4, TY + 5.4);
    g.lineTo(x + ex, ey);
    g.stroke();
    dot(g, kit.hot, x + ex, ey, 2.3);
  }

  function sack(g, x, d) {
    const n = d.sack / 8;
    const h = 5.5 + n * 6;
    const w = 4.6 + n * 1.6;
    const hop = d.cheer > 0 ? Math.abs(Math.sin(d.cheer * 8)) * 1.6 : 0;
    const y = FLOOR - hop;
    g.fillStyle = CREAM;
    g.strokeStyle = DARK;
    g.lineWidth = 1;
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(x - w * 0.7, y - h);
    g.quadraticCurveTo(x - w * 1.5, y - h * 0.3, x - w, y);
    g.lineTo(x + w, y);
    g.quadraticCurveTo(x + w * 1.5, y - h * 0.3, x + w * 0.7, y - h);
    g.closePath();
    g.fill();
    g.stroke();
    if (d.sack > 2) poly(g, CREAM, x - 3, y - h, x - 1.6, y - h - 2.6, x + 2.8, y - h - 1.4, x + 2.4, y - h);
    g.fillStyle = "#d2281b";
    g.fillRect(x - w * 0.95, y - h * 0.45, w * 1.9, 1.7);
  }

  function letter(g, x, y, a, wrong) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = CREAM;
    g.strokeStyle = DARK;
    g.lineWidth = 0.8;
    g.beginPath();
    g.rect(-4, -2.6, 8, 5.2);
    g.fill();
    g.moveTo(-4, -2.6);
    g.lineTo(0, 0.6);
    g.lineTo(4, -2.6);
    g.stroke();
    if (!wrong) dot(g, "#d2281b", 2.4, 1.2, 1);
    g.restore();
  }

  function clerkInk(i, kit) {
    const flip = i % 2;
    const panel = flip ? kit.ink : kit.hot;
    const dark = panel === DARK;
    return {
      cloth: dark ? "#d2281b" : DARK,
      sleeve: dark ? "#b51f14" : panel === CREAM ? "#3a2f29" : "#2c231e",
      trim: dark ? CREAM : panel === "#d2281b" || panel === "#e0301f" ? CREAM : "#d2281b",
      face: "#f6e6c6",
      shade: panel === CREAM ? "#d9a27c" : "#dca988",
      hair: dark ? "#8f1a10" : DARK,
      line: DARK,
      paper: CREAM,
      tool: dark ? CREAM : DARK,
    };
  }

  /** Vẽ phần động của cả tờ. `view` = { turn, call, hover, bursts } do main.js giữ. */
  function drawFront(g, o, kit, view) {
    const { plan, t } = o;
    flywheel(g, view.turn);
    megaphone(g, kit, view.call, t);
    g.save();
    g.translate(51, 23.2);
    drawCaller(g, { cloth: "#d2281b", hat: "#d2281b", trim: CREAM, face: "#f6e6c6", shade: "#dca988", line: DARK }, view.call.loud, t);
    g.restore();

    for (let i = 0; i < plan.bays; i++) valve(g, kit, plan.junction[i], o.swing[i], i === plan.bays - 1, view.hover === i);

    for (const b of view.bursts) if (b.kind === "puff") puff(g, b, kit);
    if (o.loaded) {
      const k = ease(o.loaded.t / 0.35);
      drawCapsule(g, kit, o.loaded, MOUTH - (1 - k) * 4, mix(TY + 14, TY, k), (1 - k) * -0.6);
      // Cửa nạp che nửa dưới lúc viên ống trồi lên
      if (k < 1) megaphone(g, kit, view.call, t);
    }

    for (let i = 0; i < plan.bays; i++) {
      const d = o.desks[i];
      const x = plan.from[i];
      const jx = plan.junction[i];
      const c = clerkInk(i, kit);
      sack(g, x + SACK, d);
      const j = d.job;
      const times = j?.right === false ? WRONG : JOB;
      g.save();
      g.beginPath();
      g.rect(x + 20, 0, 70, DESK);
      g.clip();
      g.translate(x + CLERK, DESK);
      const coming = o.capsules.some((k) => k.on === i || (k.on === null && k.dest === i && k.x > jx - 46 && k.x < jx));
      const under = j ? jx + LAND - (x + CLERK) : -15;
      if (j) deskCapsule(g, kit, j, times, under - (LAND - 20), under);
      drawClerk(g, i, d, c, { t, target: [under + 1, -7.4], coming, times });
      g.restore();
      if (j?.right && j.t > times.fly - 0.1) {
        const k = Math.min(1, (j.t - times.fly + 0.1) / 0.5);
        const from = jx + LAND;
        letter(g, mix(from, x + SACK, k), mix(20, 19, k) - Math.sin(k * Math.PI) * 6, k * 5, false);
      }
    }

    for (const c of [...o.capsules].reverse()) {
      if (c.on === null) drawCapsule(g, kit, c, c.x, TY, 0);
      else {
        const p = branchPoint(c.s);
        drawCapsule(g, kit, c, plan.junction[c.on] + p.x, TY + p.y, p.a);
      }
    }
    for (let i = 0; i < plan.bays - 1; i++) lever(g, kit, plan.junction[i], o.swing[i]);

    const h = o.helper;
    const near = plan.junction.findIndex((x) => Math.abs(x - 7 - h.x) < 3);
    const end = near >= 0 ? leverEnd(o.swing[near]) : null;
    g.save();
    g.translate(h.x, FLOOR);
    const suit = kit === INKS.red ? CREAM : "#d2281b";
    drawSwitchman(g, h, { cloth: suit, line: kit === INKS.black ? "#8c7b68" : DARK, face: "#f6e6c6", paper: "#fff6e0" }, t, end && [plan.junction[near] + end[0] - h.x, end[1] - FLOOR]);
    g.restore();
    for (const b of view.bursts) if (b.kind !== "puff") spark(g, b, plan, kit);
  }

  /** Viên ống trên bàn: trượt vào, nảy theo mỗi cú dấu, rồi biến thành thư hoặc rơi xuống cửa sập. */
  function deskCapsule(g, kit, j, times, from, to) {
    const slide = ease(j.t / times.land);
    let y = -3.9;
    let a = 0;
    for (const h of times.hits) if (j.t > h && j.t < h + 0.16) y -= Math.sin(((j.t - h) / 0.16) * Math.PI) * 1.4;
    if (j.t > times.fly) {
      const k = (j.t - times.fly) / (times.done - times.fly);
      if (j.right) {
        g.globalAlpha = Math.max(0, 1 - k * 1.6);
      } else {
        y += k * k * 16; // bàn che mất: rơi xuống cửa sập
        a = -k * 0.9;
      }
    }
    drawCapsule(g, kit, j.cap, mix(from, to, slide), y, a);
    g.globalAlpha = 1;
  }

  function puff(g, b, kit) {
    const k = b.t / b.life;
    g.globalAlpha = 1 - k;
    for (let i = 0; i < 3; i++) dot(g, kit.paper, b.x - k * (6 + i * 5), TY + (i - 1) * 2.6 * k, 1 + k * 2.4);
    g.globalAlpha = 1;
  }
  function spark(g, b, plan, kit) {
    const k = b.t / b.life;
    const x = plan.junction[b.bay] + LAND;
    g.strokeStyle = b.right ? (kit === INKS.red ? DARK : "#d2281b") : DARK;
    g.lineWidth = 1.2 * (1 - k) + 0.4;
    g.lineCap = "round";
    g.beginPath();
    for (const a of [-2.8, -2.2, -0.9, -0.35]) {
      const r0 = 7 + k * 5;
      g.moveTo(x + Math.cos(a) * r0, 21 + Math.sin(a) * r0 * 0.8);
      g.lineTo(x + Math.cos(a) * (r0 + 3), 21 + Math.sin(a) * (r0 + 3) * 0.8);
    }
    g.stroke();
  }

  globalThis.PostPoster = { INKS, H, drawBack, drawFront, branchPoint };
})();
