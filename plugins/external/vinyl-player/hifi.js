// Hình của dàn máy: gỗ, nhôm xước, đĩa nhựa, mặt số sáng đèn. Vẽ bằng canvas, không có file ảnh nào.
// Mọi số đo theo "ô": 1 ô = 1/32 chiều cao taskbar. Mặt máy hát nhìn chéo từ trên xuống.
(function () {
  "use strict";
  const { tip, PIVOT, RECORD_R, LABEL_R } = globalThis.VinylDeck;

  /** Độ dẹt của mặt đĩa khi nhìn chéo. */
  const FLAT = 0.29;
  const H = 32;
  const DISC_Y = 13;
  const TAU = Math.PI * 2;

  const WOODS = {
    walnut: { base: "#6b3f22", dark: "#3c2010", light: "#9a6238", lip: "#4b2a15" },
    teak: { base: "#a5662f", dark: "#6d3d17", light: "#cf9150", lip: "#7f4a1f" },
    rosewood: { base: "#55211a", dark: "#2a0d0b", light: "#87402f", lip: "#3a1410" },
  };
  /** Màu nhãn đĩa thời đó: chọn theo tên bài, bài nào cũng có một màu riêng của nó. */
  const LABELS = [
    ["#d9531e", "#f6e3bd"],
    ["#1f6f78", "#f2d9a0"],
    ["#b3282d", "#f4d7c4"],
    ["#e0a526", "#5b2c12"],
    ["#3f5f2a", "#efe2b4"],
    ["#4a2d63", "#f0c987"],
  ];

  function hash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  const labelOf = (title) => (title ? LABELS[hash(title) % LABELS.length] : LABELS[0]);

  /** Số ngẫu nhiên cố định: vân gỗ không đổi mỗi lần vẽ lại. */
  function noise(seed) {
    let s = seed;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /**
   * Xếp các khối theo bề ngang có được (ô). Hẹp dần thì bỏ đồng hồ kim, rồi bìa đĩa, rồi mặt số.
   * @returns khối nào không có chỗ thì là `null`.
   */
  function layout(room, wantMeters) {
    const DECK = 104;
    const KEYS = 79;
    const EDGE = 4;
    const least = DECK + KEYS + EDGE;
    let left = Math.min(room, 620) - least;
    const take = (want) => (left >= want ? ((left -= want), true) : false);
    const dial = take(96);
    const sleeve = take(30);
    const meters = wantMeters && take(78);
    const dialW = dial ? 96 + Math.max(0, Math.min(left, 190)) : 0;

    let x = 2;
    const put = (w) => {
      const r = { x, w };
      x += w;
      return r;
    };
    const out = { sleeve: sleeve ? put(30) : null, deck: put(DECK) };
    out.dial = dial ? put(dialW) : null;
    out.meters = meters ? put(78) : null;
    out.keys = put(KEYS);
    out.width = x + EDGE - 2;
    out.disc = { x: out.deck.x + 43, y: DISC_Y };
    out.key = Object.fromEntries(
      ["prev", "play", "next"].map((k, i) => [k, { x: out.keys.x + 3 + i * 25, y: 3, w: 24, h: 24 }]),
    );
    return out;
  }

  function rounded(g, x, y, w, h, r) {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
  }

  function drawWood(g, x, y, w, h, wood, seed) {
    const fill = g.createLinearGradient(0, y, 0, y + h);
    fill.addColorStop(0, wood.light);
    fill.addColorStop(0.16, wood.base);
    fill.addColorStop(1, wood.dark);
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.fillStyle = fill;
    g.fillRect(x, y, w, h);
    const rnd = noise(seed);
    // Vân dài chạy ngang, lượn quanh vài mắt gỗ.
    const knots = Array.from({ length: Math.ceil(w / 130) }, () => ({ x: x + rnd() * w, y: y + rnd() * h, s: 8 + rnd() * 14 }));
    for (let i = 0; i < h * 1.5; i++) {
      const y0 = y + (i / (h * 1.5)) * h + rnd() * 0.6;
      const phase = rnd() * 9;
      g.beginPath();
      for (let px = x; px <= x + w; px += 5) {
        let py = y0 + Math.sin(px / 47 + phase * 0.25) * 0.8;
        for (const k of knots) {
          const d = (px - k.x) / k.s;
          py += Math.sign(y0 - k.y || 1) * 1.6 * Math.exp(-d * d);
        }
        g.lineTo(px, py);
      }
      g.lineWidth = 0.25 + rnd() * 0.45;
      g.globalAlpha = 0.16 + rnd() * 0.3;
      g.strokeStyle = rnd() < 0.7 ? wood.dark : wood.light;
      g.stroke();
    }
    g.restore();
  }

  function drawBrushed(g, x, y, w, h, r) {
    const fill = g.createLinearGradient(0, y, 0, y + h);
    fill.addColorStop(0, "#f3e9d2");
    fill.addColorStop(0.45, "#cfc0a0");
    fill.addColorStop(1, "#a8977a");
    g.save();
    rounded(g, x, y, w, h, r);
    g.fillStyle = fill;
    g.fill();
    g.clip();
    const rnd = noise(77);
    for (let i = 0; i < h * 3; i++) {
      g.globalAlpha = 0.05 + rnd() * 0.12;
      g.fillStyle = rnd() < 0.5 ? "#ffffff" : "#6d5c40";
      g.fillRect(x, y + rnd() * h, w, 0.3);
    }
    g.restore();
    g.lineWidth = 0.5;
    g.strokeStyle = "rgba(40,22,8,0.75)";
    rounded(g, x, y, w, h, r);
    g.stroke();
  }

  /** Ô kính lõm trong mặt nhôm. */
  function drawGlass(g, x, y, w, h, color) {
    rounded(g, x, y, w, h, 2);
    g.fillStyle = color;
    g.fill();
    g.lineWidth = 0.8;
    g.strokeStyle = "rgba(30,16,6,0.9)";
    g.stroke();
  }

  function ellipse(g, x, y, r) {
    g.beginPath();
    g.ellipse(x, y, r, r * FLAT, 0, 0, TAU);
  }

  /** Mặt đồng hồ kim: tâm quay nằm dưới mép kính. */
  const METER = { w: 36, h: 22, y: 4, pivot: 27, len: 20, from: -0.72, to: 0.72 };
  const meterX = (at, i) => at.meters.x + 2 + i * (METER.w + 2);

  /** Phần đứng yên của dàn máy. */
  function drawCabinet(g, at, look) {
    const wood = WOODS[look.wood] || WOODS.walnut;
    const w = at.width;
    g.save();
    rounded(g, 0, 0.5, w, H - 0.5, 2.5);
    g.clip();
    drawWood(g, 0, 0, w, 27, wood, 11);
    // Mép trước của thùng gỗ, tối hơn vì không hứng đèn.
    drawWood(g, 0, 26.5, w, 5.5, { base: wood.lip, dark: wood.dark, light: wood.base }, 23);
    g.fillStyle = "rgba(255,225,180,0.35)";
    g.fillRect(0, 26.3, w, 0.5);
    g.fillRect(0, 0.5, w, 0.6);
    g.restore();

    if (at.sleeve) {
      // Khe gỗ để dựng bìa đĩa.
      g.fillStyle = "rgba(0,0,0,0.5)";
      rounded(g, at.sleeve.x + 0.5, 24.5, 28, 2.6, 1);
      g.fill();
    }

    drawPlatter(g, at);

    const plate = { x: at.deck.x + at.deck.w, w: at.width - at.deck.x - at.deck.w - 3 };
    drawBrushed(g, plate.x, 1.8, plate.w, 24.6, 1.6);
    if (at.dial) drawGlass(g, at.dial.x + 2.5, 3.6, at.dial.w - 5, 21, "#160c06");
    if (at.meters) {
      for (const i of [0, 1]) drawGlass(g, meterX(at, i), METER.y - 0.4, METER.w, METER.h - 0.6, "#1c120a");
    }
    for (const k of Object.values(at.key)) {
      rounded(g, k.x - 0.6, k.y - 0.6, k.w + 1.2, k.h - 0.4, 1.6);
      g.fillStyle = "#24160c";
      g.fill();
    }
  }

  function drawPlatter(g, at) {
    const { x, y } = at.disc;
    ellipse(g, x, y + 2.6, RECORD_R + 3);
    g.fillStyle = "rgba(0,0,0,0.45)";
    g.fill();
    // Vành mâm nhôm, dày 2 ô.
    const rim = g.createLinearGradient(x - 43, 0, x + 43, 0);
    for (const [p, c] of [[0, "#6f6a62"], [0.22, "#e9e3d6"], [0.45, "#8f887c"], [0.7, "#f7f1e4"], [1, "#6a645a"]]) rim.addColorStop(p, c);
    ellipse(g, x, y + 1.7, RECORD_R + 1.8);
    g.fillStyle = rim;
    g.fill();
    ellipse(g, x, y, RECORD_R + 1.6);
    g.fillStyle = "#3a342c";
    g.fill();
    ellipse(g, x, y, RECORD_R);
    g.fillStyle = "#57493b";
    g.fill();
    g.lineWidth = 0.3;
    g.strokeStyle = "rgba(0,0,0,0.35)";
    for (let r = 8; r < RECORD_R; r += 6) {
      ellipse(g, x, y, r);
      g.stroke();
    }
    // Đế trục cần và cọc gác cần.
    const px = x + PIVOT.x;
    const py = y + PIVOT.y * FLAT;
    g.fillStyle = "rgba(0,0,0,0.4)";
    g.beginPath();
    g.ellipse(px + 0.6, py + 1.6, 5.4, 2.6, 0, 0, TAU);
    g.fill();
    g.fillStyle = "#2b2622";
    g.beginPath();
    g.ellipse(px, py + 0.6, 5, 2.3, 0, 0, TAU);
    g.fill();
    g.fillStyle = "#b9b1a2";
    g.beginPath();
    g.ellipse(px, py, 4.4, 1.9, 0, 0, TAU);
    g.fill();
    g.fillStyle = "#2b2622";
    g.fillRect(x + 53.2, y + 3, 1.8, 3.4);
  }

  /** Vạch nhấp nháy ở vành mâm: thấy rõ mâm đang quay, kể cả khi đĩa đen tuyền. */
  function drawStrobe(g, at, angle) {
    const { x, y } = at.disc;
    const n = 44;
    g.fillStyle = "#2a241d";
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = angle + (i / n) * TAU;
      const s = Math.sin(a);
      if (s < 0.05) continue;
      const wide = 0.25 + 0.75 * s;
      g.rect(x + Math.cos(a) * (RECORD_R + 1.7) - wide / 2, y + s * (RECORD_R + 1.7) * FLAT + 0.55, wide, 0.95);
    }
    g.fill();
  }

  /**
   * Đĩa. `out` 0: đang dựng trong bìa (mặt đĩa hướng về người xem), 1: nằm trên mâm.
   */
  function drawRecord(g, at, deck) {
    const s = deck.slide;
    const home = at.sleeve ? { x: at.sleeve.x + 14, y: 13, r: 11 } : { x: at.disc.x, y: -16, r: RECORD_R };
    const e = s * s * (3 - 2 * s);
    const x = home.x + (at.disc.x - home.x) * e;
    // Tay nhấc đĩa đi theo một vòng cung nhỏ.
    const y = home.y + (at.disc.y - home.y) * e - (at.sleeve ? Math.sin(e * Math.PI) * 2 : 0);
    const rx = home.r + (RECORD_R - home.r) * e;
    const ry = at.sleeve ? home.r + (RECORD_R * FLAT - home.r) * e : RECORD_R * FLAT;
    if (!at.sleeve && s === 0) return;

    g.save();
    g.translate(x, y);
    g.scale(rx, ry);
    const disc = (r) => {
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
    };
    disc(1);
    g.fillStyle = "#0d0b0c";
    g.fill();

    // Rãnh, và khoảng trống giữa các bài.
    g.lineWidth = 0.012;
    for (let i = 0; i < 9; i++) {
      disc(0.94 - i * 0.063);
      g.strokeStyle = i % 3 === 1 ? "rgba(255,255,255,0.17)" : "rgba(255,255,255,0.07)";
      g.stroke();
    }
    // Vệt sáng đèn đứng yên; đĩa hơi vênh nên nó khẽ đưa qua lại theo vòng quay.
    const sway = Math.sin(deck.angle) * 0.07;
    for (const [a, w, alpha] of [[-0.55, 0.34, 0.3], [-0.42, 0.1, 0.4], [Math.PI - 0.5, 0.3, 0.22]]) {
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, 0.97, a + sway - w / 2, a + sway + w / 2);
      g.closePath();
      g.fillStyle = `rgba(255,236,205,${alpha})`;
      g.fill();
    }

    g.rotate(deck.angle);
    // Vài hạt bụi quay cùng đĩa.
    g.fillStyle = "rgba(255,255,255,0.5)";
    for (const [r, a] of [[0.8, 0.4], [0.62, 2.7], [0.71, 4.4]]) g.fillRect(Math.cos(a) * r, Math.sin(a) * r, 0.03, 0.045);

    const [ink, paper] = labelOf(deck.title);
    const lr = LABEL_R / RECORD_R;
    disc(lr);
    g.fillStyle = paper;
    g.fill();
    g.beginPath();
    g.arc(0, 0, lr, 0, Math.PI);
    g.closePath();
    g.fillStyle = ink;
    g.fill();
    g.fillRect(-lr * 0.7, -lr * 0.52, lr * 1.4, lr * 0.16);
    g.fillRect(-lr * 0.45, -lr * 0.28, lr * 0.9, lr * 0.1);
    disc(lr);
    g.lineWidth = 0.02;
    g.strokeStyle = "rgba(0,0,0,0.55)";
    g.stroke();
    disc(0.045);
    g.fillStyle = "#efe7d8";
    g.fill();
    g.restore();
  }

  /** Bìa đĩa dựng trong khe: ảnh bìa thật nếu có, không thì bìa sọc cong kiểu thập niên 70. */
  function drawSleeve(g, at, deck, image) {
    if (!at.sleeve) return;
    const x = at.sleeve.x + 2;
    const y = 1.2;
    const s = 24.6;
    g.save();
    g.fillStyle = "rgba(0,0,0,0.4)";
    g.fillRect(x + 1, y + 0.8, s, s);
    g.beginPath();
    g.rect(x, y, s, s);
    g.clip();
    if (image) {
      const side = Math.min(image.width, image.height);
      g.imageSmoothingQuality = "high";
      g.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, x, y, s, s);
    } else {
      const [ink, paper] = labelOf(deck.title);
      g.fillStyle = paper;
      g.fillRect(x, y, s, s);
      const bands = [ink, "#e7a13a", "#7a2f1d", "#2f6b66"];
      bands.forEach((c, i) => {
        g.lineWidth = 2.9;
        g.strokeStyle = c;
        g.beginPath();
        g.moveTo(x + 3.2 + i * 2.9, y - 2);
        g.lineTo(x + 3.2 + i * 2.9, y + 8);
        g.arc(x + s, y + 8, s - 3.2 - i * 2.9, Math.PI, Math.PI / 2, true);
        g.stroke();
      });
    }
    // Mép bìa bị đĩa cấn thành vòng tròn mờ, như bìa cũ.
    g.lineWidth = 0.5;
    g.strokeStyle = "rgba(255,255,255,0.2)";
    g.beginPath();
    g.arc(x + s / 2, y + s / 2, 11, 0, TAU);
    g.stroke();
    g.fillStyle = "rgba(255,255,255,0.35)";
    g.fillRect(x, y, s, 0.5);
    g.fillStyle = "rgba(0,0,0,0.4)";
    g.fillRect(x + s - 0.6, y, 0.6, s);
    g.restore();
  }

  function drawArm(g, at, deck, armEnd) {
    const { x, y } = at.disc;
    const t = tip(deck.arm * armEnd);
    const z = 2.2 + deck.lift * 3.4;
    const p = { x: x + PIVOT.x, y: y + PIVOT.y * FLAT - 2.6 };
    const n = { x: x + t.x, y: y + t.y * FLAT };
    const head = { x: n.x, y: n.y - z };
    // Cần chữ S: phình về phía ngoài rồi vòng vào đầu kim.
    const bend = (o) => {
      const dx = head.x - p.x;
      const dy = head.y + o - p.y;
      g.beginPath();
      g.moveTo(p.x, p.y + o);
      g.bezierCurveTo(p.x + dx * 0.3 + 5, p.y + o + dy * 0.45, p.x + dx * 0.75 + 5.5, p.y + o + dy * 0.6, head.x + 1, head.y + o);
    };
    g.save();
    g.lineCap = "round";
    // Bóng xa dần khi cần nhấc lên.
    g.strokeStyle = `rgba(0,0,0,${0.5 - deck.lift * 0.22})`;
    g.lineWidth = 1.5;
    bend(z + 0.6);
    g.stroke();
    g.strokeStyle = "#4e473d";
    g.lineWidth = 2.3;
    bend(0);
    g.stroke();
    g.strokeStyle = "#f4eee0";
    g.lineWidth = 1.2;
    bend(-0.25);
    g.stroke();

    // Đối trọng ở đuôi cần.
    const back = Math.atan2(p.y - head.y, p.x + 4 - head.x);
    g.translate(p.x, p.y);
    g.fillStyle = "#1f1b18";
    g.beginPath();
    g.ellipse(Math.cos(back) * 5, Math.sin(back) * 2.6, 3.2, 2.5, 0, 0, TAU);
    g.fill();
    g.fillStyle = "#d8cfbd";
    g.beginPath();
    g.ellipse(0, 0, 2.6, 2, 0, 0, TAU);
    g.fill();
    g.fillStyle = "#5a5145";
    g.beginPath();
    g.ellipse(0, -0.3, 1.2, 0.9, 0, 0, TAU);
    g.fill();
    g.translate(-p.x, -p.y);

    // Đầu kim: vỏ đen, tai nhấc, và mũi kim chạm rãnh.
    g.strokeStyle = "#e8dfcd";
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(head.x - 0.6, head.y + 1);
    g.lineTo(head.x - 0.9, n.y - deck.lift * 3.4);
    g.stroke();
    g.translate(head.x, head.y);
    g.rotate(0.18 + deck.arm * 0.35);
    g.fillStyle = "#15110f";
    rounded(g, -2.3, -1.4, 4, 3.4, 0.7);
    g.fill();
    g.fillStyle = "#e9542b";
    g.fillRect(-2.3, 1, 4, 0.8);
    g.strokeStyle = "#e8dfcd";
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(1.6, 0);
    g.quadraticCurveTo(3.6, 0, 4, -1.4);
    g.stroke();
    g.restore();
  }

  /** Mặt số: đèn nền, vạch dò, kim đỏ chỉ chỗ đang nghe. `strip`: tên bài (dài thì trôi) và ca sĩ, đã vẽ sẵn. */
  function drawDial(g, at, look, view) {
    if (!at.dial) return;
    const x = at.dial.x + 3;
    const w = at.dial.w - 6;
    const y = 4;
    const h = 20.2;
    g.save();
    rounded(g, x, y, w, h, 1.6);
    g.clip();
    g.fillStyle = "#160c06";
    g.fillRect(x, y, w, h);
    const glow = g.createLinearGradient(0, y + h, 0, y);
    glow.addColorStop(0, look.lamp);
    glow.addColorStop(0.9, "rgba(0,0,0,0)");
    g.globalAlpha = 0.07 + view.light * 0.34;
    g.fillStyle = glow;
    g.fillRect(x, y, w, h);

    g.globalAlpha = 0.4 + view.light * 0.5;
    g.fillStyle = look.lamp;
    const n = Math.floor((w - 8) / 4);
    for (let i = 0; i <= n; i++) {
      const tall = i % 5 === 0 ? 2 : 1;
      g.fillRect(x + 4 + (i / n) * (w - 8) - 0.25, y + h - tall - 0.4, 0.5, tall);
    }
    if (view.strip) {
      g.globalAlpha = 0.45 + view.light * 0.55;
      g.save();
      g.beginPath();
      g.rect(x + 3, y, w - 6, h);
      g.clip();
      const { title, artist, loop } = view.strip;
      // Chữ nằm đúng ô pixel thì mới nét ở màn hình 100%.
      const snap = (v) => Math.round(v * view.pixel) / view.pixel;
      const ty = snap(y + (artist ? -3.3 : -0.6));
      for (const dx of loop ? [0, loop] : [0]) g.drawImage(title.canvas, snap(x + 3 - view.scroll + dx), ty, title.w, title.h);
      if (artist) g.drawImage(artist.canvas, snap(x + 3), snap(y + 6.9), artist.w, artist.h);
      g.restore();
    }
    if (view.needle !== null) {
      g.globalAlpha = 0.55 + view.light * 0.45;
      g.fillStyle = "#ff4a2a";
      const nx = x + 4 + view.needle * (w - 8);
      g.fillRect(nx - 0.5, y + h - 4, 1.2, 4);
    }
    // Kính hắt sáng phía trên.
    g.globalAlpha = 0.09;
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + w, y);
    g.lineTo(x + w, y + 3);
    g.lineTo(x, y + 6);
    g.fill();
    g.restore();
  }

  function drawMeters(g, at, look, deck, light) {
    if (!at.meters) return;
    for (const i of [0, 1]) {
      const x = meterX(at, i) + 0.6;
      const w = METER.w - 1.2;
      const y = METER.y;
      const h = METER.h - 1.4;
      const cx = x + w / 2;
      const cy = y + METER.pivot;
      g.save();
      rounded(g, x, y, w, h, 1.4);
      g.clip();
      g.fillStyle = "#2a1c0e";
      g.fillRect(x, y, w, h);
      g.globalAlpha = 0.45 + light * 0.55;
      const face = g.createRadialGradient(cx, y + h, 2, cx, y + h, w * 0.75);
      face.addColorStop(0, "#fff3cf");
      face.addColorStop(1, "#e2b868");
      g.fillStyle = face;
      g.fillRect(x, y, w, h);
      g.globalAlpha = 1;
      const arc = (from, to, color, wide) => {
        g.beginPath();
        g.arc(cx, cy, METER.len, -Math.PI / 2 + from, -Math.PI / 2 + to);
        g.strokeStyle = color;
        g.lineWidth = wide;
        g.stroke();
      };
      arc(METER.from, 0.3, "#2b1c10", 0.6);
      arc(0.3, METER.to, "#c2261a", 1.7);
      g.strokeStyle = "#2b1c10";
      g.lineWidth = 0.55;
      for (let k = 0; k <= 8; k++) {
        const a = METER.from + (k / 8) * (METER.to - METER.from);
        const out = METER.len + (k % 2 ? 1.6 : 2.6);
        g.beginPath();
        g.moveTo(cx + Math.sin(a) * METER.len, cy - Math.cos(a) * METER.len);
        g.lineTo(cx + Math.sin(a) * out, cy - Math.cos(a) * out);
        g.stroke();
      }
      const a = METER.from + deck.meters[i] * (METER.to - METER.from);
      const line = (o, color, wide) => {
        g.beginPath();
        g.moveTo(cx + o, cy + o);
        g.lineTo(cx + Math.sin(a) * (METER.len + 1.6) + o, cy - Math.cos(a) * (METER.len + 1.6) + o);
        g.strokeStyle = color;
        g.lineWidth = wide;
        g.stroke();
      };
      line(0.8, "rgba(60,30,0,0.3)", 0.9);
      line(0, "#1a100a", 0.9);
      g.fillStyle = "#1a100a";
      g.beginPath();
      g.ellipse(cx, y + h + 0.6, 6, 2.6, 0, 0, TAU);
      g.fill();
      g.restore();
    }
  }

  function icon(g, part, playing) {
    const tri = (x, dir) => {
      g.moveTo(x - 2.8 * dir, -3.6);
      g.lineTo(x + 2.8 * dir, 0);
      g.lineTo(x - 2.8 * dir, 3.6);
      g.closePath();
    };
    g.beginPath();
    if (part === "play") {
      if (playing) {
        g.rect(-3.3, -3.6, 2.3, 7.2);
        g.rect(1, -3.6, 2.3, 7.2);
      } else {
        g.moveTo(-3, -4.3);
        g.lineTo(4.4, 0);
        g.lineTo(-3, 4.3);
        g.closePath();
      }
    } else {
      const d = part === "next" ? 1 : -1;
      tri(-2.6 * d, d);
      tri(2.4 * d, d);
      g.rect(d > 0 ? 5 : -6.4, -3.6, 1.4, 7.2);
    }
    g.fill();
  }

  /** Phím đàn bằng nhựa ngà, lún xuống khi bấm. Đèn nhỏ trên phím giữa báo máy đang chạy hay từ chối. */
  function drawKeys(g, at, look, deck, view) {
    for (const [part, k] of Object.entries(at.key)) {
      const down = deck.keys[part] > 0 ? 1.5 : 0;
      const top = k.y + down;
      const h = k.h - 3.4;
      g.fillStyle = "#24160c";
      g.fillRect(k.x, k.y, k.w, k.h - 1.4);
      g.fillStyle = part === "play" ? "#7c2d12" : "#8d7d62";
      rounded(g, k.x + 0.5, top + 1, k.w - 1, h + 1 - down * 0.5, 1.6);
      g.fill();
      const face = g.createLinearGradient(0, top, 0, top + h);
      const [a, b] = part === "play" ? ["#f0793a", "#cc4d1a"] : ["#fbf4e2", "#dccfae"];
      face.addColorStop(0, a);
      face.addColorStop(1, b);
      g.fillStyle = face;
      rounded(g, k.x + 0.5, top, k.w - 1, h, 1.6);
      g.fill();
      g.fillStyle = "rgba(255,255,255,0.5)";
      g.fillRect(k.x + 2, top + 0.6, k.w - 4, 0.6);
      g.save();
      g.translate(k.x + k.w / 2, top + h / 2 + (part === "play" ? 1.4 : 0));
      g.globalAlpha = view.can[part] ? 1 : 0.38;
      g.fillStyle = part === "play" ? "#fff6e4" : "#3b2412";
      icon(g, part, view.playing);
      g.restore();
      if (part === "play") {
        const red = deck.refused > 0 && Math.floor(deck.refused * 6) % 2 === 1;
        g.fillStyle = red ? "#ff2d1c" : view.playing ? "#fff2b0" : "#6b220c";
        g.beginPath();
        g.arc(k.x + k.w / 2, top + 3, 1.3, 0, TAU);
        g.fill();
      }
    }
  }

  globalThis.VinylHifi = {
    H, FLAT, layout, drawCabinet, drawStrobe, drawRecord, drawSleeve, drawArm, drawDial, drawMeters, drawKeys, labelOf,
  };
})();
