// Vẽ khay sơn mài, mặt nước, mực, tờ giấy đang nhấc, bản in treo trên dây, bút và lược. Chỉ vẽ.
(function () {
  "use strict";
  const { D } = globalThis.MarbleInk;
  const H = 32;
  const TAU = Math.PI * 2;
  /** Bốn chén mực bên trái, tờ giấy trắng và chồng bản in bên phải. */
  const POTS = 54;
  const DOCK = 48;
  const RIM = 2;
  const FONT = '"Segoe UI", system-ui, sans-serif';

  const PALETTES = {
    koi: { inks: ["#d63f25", "#1b1c22", "#e8a62f"], water: ["#f3efe2", "#dfe4da"] },
    indigo: { inks: ["#1e356f", "#5fa0c9", "#e27750"], water: ["#eef1ec", "#d8e4e6"] },
    matcha: { inks: ["#6d9440", "#1f3b2c", "#ecc548"], water: ["#f4f2df", "#dfe8d2"] },
    sakura: { inks: ["#de4f7b", "#4c2857", "#f5aaa6"], water: ["#fbf0ec", "#ecdfe4"] },
    peacock: { inks: ["#0c8488", "#6a359b", "#f3ad35"], water: ["#eef3ea", "#d7e6e2"] },
  };

  function createTray(makeCanvas) {
    const ink = makeCanvas();
    const ig = ink.getContext("2d");
    const frame = makeCanvas();
    const fg = frame.getContext("2d");
    let W = 0;
    let L = 0;
    let k = 1;
    let colors = PALETTES.koi;
    let paperTile = null;

    const rnd = (seed) => {
      let s = seed;
      return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    };

    function layout(width, scale, palette) {
      const next = PALETTES[palette] ? palette : "koi";
      if (width === W && scale === k && colors === PALETTES[next]) return;
      W = width;
      k = scale;
      colors = PALETTES[next];
      L = W - POTS - DOCK;
      ink.width = Math.max(1, Math.round(L * k));
      ink.height = Math.max(1, Math.round(D * k));
      frame.width = Math.max(1, Math.round(W * k));
      frame.height = Math.max(1, Math.round(H * k));
      paperTile = paper();
      paintFrame();
    }

    /** Giấy dó: sợi mảnh rải khắp. */
    function paper() {
      const c = makeCanvas();
      c.width = Math.round(120 * k);
      c.height = Math.round(H * k);
      const g = c.getContext("2d");
      g.scale(k, k);
      g.fillStyle = "#f8f2e2";
      g.fillRect(0, 0, 120, H);
      const r = rnd(9);
      g.lineWidth = 0.22;
      for (let i = 0; i < 190; i++) {
        g.strokeStyle = r() < 0.5 ? "rgba(255,255,255,.9)" : "rgba(168,142,98,.33)";
        const [x, y] = [r() * 120, r() * H];
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + (r() - 0.5) * 9, y + (r() - 0.5) * 6, x + (r() - 0.5) * 14, y + (r() - 0.5) * 8);
        g.stroke();
      }
      return c;
    }

    function fillPaper(g, x, y, w, h) {
      g.save();
      g.beginPath();
      g.rect(x, y, w, h);
      g.clip();
      for (let i = x; i < x + w; i += 120) g.drawImage(paperTile, i, 0, 120, H);
      g.restore();
    }

    function round(g, x, y, w, h, r) {
      g.beginPath();
      if (g.roundRect) g.roundRect(x, y, w, h, r);
      else g.rect(x, y, w, h);
    }

    function paintFrame() {
      const g = fg;
      g.setTransform(k, 0, 0, k, 0, 0);
      g.clearRect(0, 0, W, H);
      const wood = g.createLinearGradient(0, 0, 0, H);
      wood.addColorStop(0, "#4b1712");
      wood.addColorStop(0.12, "#2a0c0b");
      wood.addColorStop(0.85, "#1b0808");
      wood.addColorStop(1, "#3a110e");
      g.fillStyle = wood;
      round(g, 0, 0, W, H, 4);
      g.fill();
      // Vàng rắc trên sơn mài.
      const r = rnd(31);
      for (let i = 0; i < 90; i++) {
        const x = i % 2 ? r() * POTS : W - DOCK + r() * DOCK;
        g.fillStyle = `rgba(232,182,92,${0.15 + r() * 0.5})`;
        g.beginPath();
        g.ellipse(x, r() * H, 0.25 + r() * 0.45, 0.2 + r() * 0.25, r() * 3, 0, TAU);
        g.fill();
      }
      g.strokeStyle = "#d9a441";
      g.lineWidth = 0.6;
      round(g, POTS - 0.7, RIM - 0.7, L + 1.4, D + 1.4, 3);
      g.stroke();
      // Lòng khay để trống cho nước.
      g.globalCompositeOperation = "destination-out";
      g.fillStyle = "#000";
      round(g, POTS, RIM, L, D, 2.4);
      g.fill();
      g.globalCompositeOperation = "source-over";
      // Bóng của thành khay trên mặt nước.
      const shade = g.createLinearGradient(0, RIM, 0, RIM + 4);
      shade.addColorStop(0, "rgba(40,16,10,.4)");
      shade.addColorStop(1, "rgba(40,16,10,0)");
      g.fillStyle = shade;
      g.fillRect(POTS + 0.4, RIM, L - 0.8, 4);
    }

    const potX = (i) => 7.4 + i * 13.1;
    function pots(g, s) {
      for (let i = 0; i < 4; i++) {
        const x = potX(i);
        const on = s.pick === i;
        const up = s.hotPot === i ? 0.8 : 0;
        g.save();
        g.translate(x, 16.4 - up);
        g.fillStyle = "rgba(0,0,0,.45)";
        g.beginPath();
        g.ellipse(0.3, 2 + up, 6, 5.9, 0, 0, TAU);
        g.fill();
        g.fillStyle = on ? "#f6d27a" : "#efe6d4";
        g.beginPath();
        g.arc(0, 0, 5.9, 0, TAU);
        g.fill();
        g.fillStyle = "#b9ac94";
        g.beginPath();
        g.arc(0, 0.25, 4.9, 0, TAU);
        g.fill();
        g.fillStyle = i < 3 ? colors.inks[i] : "#cfe0e2";
        g.beginPath();
        // Mực trong chén sóng sánh khi vừa chấm bút.
        const wob = s.dip?.pot === i ? Math.sin(s.dip.t * 26) * s.dip.left * 0.9 : 0;
        g.ellipse(0, 0.5, 4.5 + wob * 0.4, 4.4 - wob * 0.4, wob * 0.3, 0, TAU);
        g.fill();
        g.strokeStyle = "rgba(255,255,255,.65)";
        g.lineWidth = 0.7;
        g.lineCap = "round";
        g.beginPath();
        g.arc(0, 0.5, 3.1, 3.5 + wob, 4.6 + wob);
        g.stroke();
        if (s.next === i && s.pick < 0) {
          // Chấm nhỏ báo màu sắp nhỏ khi để tự đổi màu.
          g.fillStyle = "#f6d27a";
          g.beginPath();
          g.arc(0, 9.6, 1.05, 0, TAU);
          g.fill();
        }
        g.restore();
      }
    }

    function path(g, p) {
      g.beginPath();
      g.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
      g.closePath();
    }

    /** Lớp mực: giọt sau nằm trong lòng giọt trước; giọt nước trong thì khoét thủng. */
    function paintInk(g, drops, scale, edge = true) {
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.lineJoin = "round";
      for (const d of drops) {
        path(g, d.p);
        if (d.ink < 0) {
          g.globalCompositeOperation = "destination-out";
          g.fillStyle = "#000";
          g.fill();
          g.globalCompositeOperation = "source-over";
          continue;
        }
        g.fillStyle = colors.inks[d.ink];
        g.fill();
        if (edge) {
          // Mực dồn đậm ở viền, như mực thật trên mặt nước.
          g.strokeStyle = "rgba(20,8,10,.32)";
          g.lineWidth = 0.35;
          g.stroke();
        }
      }
    }

    function water(g) {
      const w = g.createLinearGradient(0, 0, 0, D);
      w.addColorStop(0, colors.water[0]);
      w.addColorStop(1, colors.water[1]);
      g.fillStyle = w;
      g.fillRect(0, 0, L, D);
    }

    /** Ánh sáng lướt trên mặt nước: vài vệt cong trôi chậm. */
    function sheen(g, t) {
      g.save();
      g.lineCap = "round";
      for (let i = 0; i < L / 34; i++) {
        const x = ((i * 37 + t * (1.4 + (i % 3) * 0.7)) % (L + 40)) - 20;
        const y = 5 + ((i * 11) % 19) + Math.sin(t * 0.7 + i) * 1.2;
        const len = 5 + (i % 4) * 2.4;
        g.strokeStyle = `rgba(255,255,255,${0.26 + 0.2 * Math.sin(t * 0.9 + i * 1.7)})`;
        g.lineWidth = 0.75;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + len / 2, y - 1.3 + Math.sin(t + i) * 0.6, x + len, y + 0.3);
        g.stroke();
      }
      g.restore();
    }

    function ripples(g, list) {
      for (const r of list) {
        for (let n = 0; n < 2; n++) {
          const u = r.t - n * 0.16;
          if (u <= 0) continue;
          g.strokeStyle = `rgba(255,255,255,${Math.max(0, 0.6 - u * 0.62)})`;
          g.lineWidth = 0.7;
          g.beginPath();
          g.arc(r.x, r.y, 2 + u * 17, 0, TAU);
          g.stroke();
        }
      }
    }

    // ---- Nhấc bản in ---------------------------------------------------------------

    /** `u` 0–1 trải giấy, 1–2 mực ngấm, 2–3 lột giấy từ trái sang phải. */
    function sheet(g, u) {
      if (u < 1) {
        // Mép giấy đang trải là một cuộn tròn lăn sang phải.
        const x = (1 - (1 - u) ** 2) * (L + 8);
        fillPaper(g, 0, 0, Math.min(L, x), D);
        curl(g, x, 5.4 * (1 - u * 0.6), 1);
      } else if (u < 2) {
        fillPaper(g, 0, 0, L, D);
        g.globalAlpha = Math.min(1, (u - 1) * 1.25) ** 1.4;
        g.drawImage(ink, 0, 0, L, D);
        g.globalAlpha = 1;
      } else {
        const x = (u - 2) ** 1.5 * (L + 14);
        const from = Math.min(L, x);
        g.save();
        g.beginPath();
        g.rect(from, 0, L - from + 1, D);
        g.clip();
        fillPaper(g, from, 0, L - from, D);
        g.drawImage(ink, 0, 0, L, D);
        g.restore();
        curl(g, x, 2.6 + (u - 2) * 5, 0);
      }
    }

    function curl(g, x, r, inked) {
      const s = g.createLinearGradient(x + r + 5, 0, x + r, 0);
      s.addColorStop(0, "rgba(60,30,20,0)");
      s.addColorStop(1, "rgba(60,30,20,.4)");
      g.fillStyle = s;
      g.fillRect(x + r - 0.5, 0, 6, D);
      const c = g.createLinearGradient(x - r, 0, x + r, 0);
      c.addColorStop(0, "#cdbf9f");
      c.addColorStop(0.3, "#fffdf4");
      c.addColorStop(0.62, "#efe5cd");
      c.addColorStop(1, "#a08f6c");
      g.fillStyle = c;
      g.fillRect(x - r, -0.5, r * 2, D + 1);
      if (!inked) {
        // Mặt có mực thấp thoáng ở mép cuộn.
        g.globalAlpha = 0.5;
        g.drawImage(ink, Math.max(0, Math.min(ink.width - 2, x * k)), 0, Math.max(1, Math.min(ink.width, r * k)), ink.height, x + r * 0.25, 0, r * 0.75, D);
        g.globalAlpha = 1;
      }
    }

    /** Bản in: giấy dó có vân, mép xé, một dấu son nhỏ. */
    function makePrint(drops) {
      const s = 2;
      const c = makeCanvas();
      c.width = Math.round(L * s);
      c.height = D * s;
      const g = c.getContext("2d");
      const layer = makeCanvas();
      layer.width = c.width;
      layer.height = c.height;
      paintInk(layer.getContext("2d"), drops, s, false);
      g.setTransform(s, 0, 0, s, 0, 0);
      fillPaper(g, 0, 0, L, D);
      g.globalAlpha = 0.94;
      g.drawImage(layer, 0, 0, L, D);
      g.globalAlpha = 0.16;
      g.globalCompositeOperation = "soft-light";
      fillPaper(g, 0, 0, L, D);
      return c.toDataURL("image/webp", 0.82);
    }

    // ---- Treo bản in ---------------------------------------------------------------

    /** Tờ giấy treo bằng kẹp, đung đưa như vải: cắt thành dải dọc, dải sau trễ hơn dải trước. */
    function hanging(g, s) {
      const wall = g.createLinearGradient(0, 0, 0, D);
      wall.addColorStop(0, "#3b1a17");
      wall.addColorStop(1, "#200d0d");
      g.fillStyle = wall;
      g.fillRect(0, 0, L, D);
      const img = s.image;
      if (!img?.width) return;
      const slide = (1 - Math.min(1, s.shownFor * 2.2)) ** 3;
      // Bản in lúc khay dài hơn bây giờ thì chỉ treo vừa phần chỗ có.
      const ih = D - 4.4;
      const iw = Math.min(L - 8, (img.width / img.height) * ih);
      const sw = Math.min(img.width, (iw / ih) * img.height);
      const x0 = (L - iw) / 2 + slide * L;
      const pegs = Math.max(2, Math.round(iw / 60) + 1);
      const pegX = (i) => x0 + 5 + ((iw - 10) * i) / (pegs - 1);
      const n = Math.ceil(iw * 0.8);
      const gust = 0.35 + 0.65 * Math.max(0, Math.sin(s.t * 0.35)) + s.gust;
      const sag = (x) => {
        const between = ((x - x0 - 5) / (iw - 10)) * (pegs - 1);
        return Math.sin(Math.PI * (between - Math.floor(between))) ** 2;
      };
      for (let i = 0; i < n; i++) {
        const x = x0 + (iw * i) / n;
        const wave = Math.sin(x * 0.11 - s.t * 2.3) * gust;
        const slope = Math.cos(x * 0.11 - s.t * 2.3) * gust;
        const top = 2.4 + sag(x) * 0.9;
        const h = ih + wave * 0.8 * (0.4 + sag(x));
        g.drawImage(img, (sw * i) / n, 0, sw / n, img.height, x, top, iw / n + 0.25, h);
        g.fillStyle = slope > 0 ? `rgba(255,250,235,${Math.min(0.3, slope * 0.13)})` : `rgba(45,18,12,${Math.min(0.32, -slope * 0.17)})`;
        g.fillRect(x, top, iw / n, h);
      }
      g.strokeStyle = "#caa468";
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(0, 1.4);
      for (let x = 0; x <= L; x += 6) g.lineTo(x, 1.7 + Math.sin(s.t * 1.9 + x * 0.05) * 0.14 * gust);
      g.stroke();
      for (let i = 0; i < pegs; i++) {
        g.save();
        g.translate(pegX(i), 2.6);
        g.rotate(Math.sin(s.t * 2.3 - pegX(i) * 0.11) * 0.11 * gust);
        g.fillStyle = "#e3bd7c";
        round(g, -1.2, -2.6, 2.4, 6, 0.7);
        g.fill();
        g.fillStyle = "#7a4c22";
        g.fillRect(-1.2, -0.3, 2.4, 0.7);
        g.restore();
      }
    }

    // ---- Hai chỗ bấm bên phải --------------------------------------------------------

    function dock(g, s) {
      const x = W - DOCK;
      // Xấp giấy trắng: góc giấy vểnh lên khi trỏ vào.
      g.save();
      g.translate(x + 13, 16);
      const lift = s.hotDock === "lift" ? 1 : 0;
      g.rotate(-0.05);
      for (let i = 2; i >= 0; i--) {
        g.fillStyle = ["#fdf8ea", "#e9dfc6", "#d3c6a6"][i];
        g.fillRect(-9 + i * 0.7, -10.6 + i * 0.9, 17, 21);
      }
      const c = 6 + lift * 3;
      g.fillStyle = "#2a0c0b";
      g.beginPath();
      g.moveTo(8.2, 10.6);
      g.lineTo(8.2 - c, 10.6);
      g.lineTo(8.2, 10.6 - c);
      g.fill();
      g.fillStyle = "#cdbd97";
      g.beginPath();
      g.moveTo(8 - c, 10.4);
      g.lineTo(8, 10.4 - c);
      g.lineTo(7.6 - c * 0.8, 10 - c * 0.8);
      g.fill();
      // Vân mực gợi ý việc của xấp giấy này.
      g.lineWidth = 1.25;
      for (let i = 0; i < 3; i++) {
        g.strokeStyle = s.canLift ? colors.inks[i] : "#c9bea4";
        g.beginPath();
        for (let q = -6; q <= 5; q += 1) g.lineTo(q, -5.6 + i * 3.3 + Math.sin(q * 0.75 + i + s.t * lift * 3) * 1.1);
        g.stroke();
      }
      g.restore();
      // Khung bản in mới nhất.
      g.save();
      g.translate(x + 35, 16);
      const n = s.count;
      g.rotate(0.03 + (s.hotDock === "show" ? Math.sin(s.t * 5) * 0.05 : 0));
      g.fillStyle = s.showing ? "#f6d27a" : "#d9a441";
      g.fillRect(-9.4, -10.4, 18.8, 20.8);
      g.fillStyle = "#2a0c0b";
      g.fillRect(-8.3, -9.3, 16.6, 18.6);
      if (s.thumb?.width) {
        const side = Math.min(s.thumb.width, s.thumb.height);
        g.drawImage(s.thumb, Math.max(0, (s.thumb.width - side) / 2), 0, side, s.thumb.height, -7.4, -8.4, 14.8, 16.8);
      }
      if (n) {
        g.fillStyle = "#c8301c";
        round(g, 1.4, 2.4, 9, 9, 1.4);
        g.fill();
        g.fillStyle = "#fff4e2";
        g.font = `700 7.6px ${FONT}`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(String(n), 5.9, 7.2);
        g.textAlign = "start";
      }
      g.restore();
    }

    // ---- Bút và lược ---------------------------------------------------------------

    function brush(g, x, y, press, color) {
      g.save();
      g.translate(x, y - (1 - press) * 3.2);
      g.lineCap = "round";
      g.strokeStyle = "rgba(40,20,12,.25)";
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(1.4, 2.6 + (1 - press) * 2);
      g.lineTo(9, -3);
      g.stroke();
      g.strokeStyle = "#c79a58";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(4.4, -6);
      g.lineTo(12, -17);
      g.stroke();
      g.strokeStyle = "#7a5228";
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(4, -5.4);
      g.lineTo(5.2, -7.2);
      g.stroke();
      // Lông bút bẹp xuống khi chạm nước.
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(3, -6);
      g.quadraticCurveTo(-0.4 - press, -4.4 + press, -0.4 - press * 0.4, 0.4);
      g.quadraticCurveTo(3.4 + press, -1.2 + press, 5.3, -4.4);
      g.closePath();
      g.fill();
      g.restore();
    }

    function comb(g, x, y, angle, teeth) {
      g.save();
      g.translate(x, y);
      const span = (teeth - 1) * 7;
      const [nx, ny] = [-Math.sin(angle), Math.cos(angle)];
      g.lineCap = "round";
      if (teeth > 1) {
        g.strokeStyle = "rgba(40,20,12,.25)";
        g.lineWidth = 2.6;
        g.beginPath();
        g.moveTo((-nx * span) / 2 + 2.6, (-ny * span) / 2 - 1);
        g.lineTo((nx * span) / 2 + 2.6, (ny * span) / 2 - 1);
        g.stroke();
        g.strokeStyle = "#b98544";
        g.lineWidth = 2.1;
        g.beginPath();
        g.moveTo((-nx * span) / 2 + 2, (-ny * span) / 2 - 3.6);
        g.lineTo((nx * span) / 2 + 2, (ny * span) / 2 - 3.6);
        g.stroke();
      }
      for (let i = 0; i < teeth; i++) {
        const o = (i - (teeth - 1) / 2) * 7;
        const tall = teeth > 1 ? [2, -3.6] : [7, -13];
        g.strokeStyle = "#5d3917";
        g.lineWidth = 1.15;
        g.beginPath();
        g.moveTo(nx * o, ny * o);
        g.lineTo(nx * o + tall[0], ny * o + tall[1]);
        g.stroke();
        g.fillStyle = "rgba(255,255,255,.8)";
        g.beginPath();
        g.arc(nx * o, ny * o, 0.75, 0, TAU);
        g.fill();
      }
      g.restore();
    }

    function plate(g, text, x, size) {
      g.font = `600 ${size}px ${FONT}`;
      const w = g.measureText(text).width + 9;
      const h = size * 1.5;
      const left = Math.max(1, Math.min(W - w - 1, x - w / 2));
      const top = (H - h) / 2;
      g.fillStyle = "#1d0909ee";
      round(g, left, top, w, h, 3);
      g.fill();
      g.fillStyle = "#fbeed3";
      g.textBaseline = "middle";
      g.fillText(text, left + 4.5, top + h / 2 + 0.3);
    }

    function draw(g, s) {
      g.setTransform(s.scale, 0, 0, s.scale, 0, 0);
      g.save();
      round(g, POTS - 0.3, RIM - 0.3, L + 0.6, D + 0.6, 2.4);
      g.clip();
      g.translate(POTS, RIM);
      if (s.showing) hanging(g, s);
      else {
        water(g);
        if (s.inkDirty) {
          ig.setTransform(1, 0, 0, 1, 0, 0);
          ig.clearRect(0, 0, ink.width, ink.height);
          paintInk(ig, s.drops, k);
        }
        if (s.lift < 0 || s.lift < 1) g.drawImage(ink, 0, 0, L, D);
        sheen(g, s.t);
        ripples(g, s.ripples);
        if (s.lift >= 0) sheet(g, s.lift);
      }
      g.restore();
      g.drawImage(frame, 0, 0, W, H);
      pots(g, s);
      dock(g, s);
      // Bản vừa in bay nhỏ dần vào khung.
      if (s.fly) {
        const e = 1 - (1 - s.fly.u) ** 3;
        const [w, h] = [60 * (1 - e) + 15 * e, D * (1 - e) + 17 * e];
        const x = POTS + L - 30 + (W - DOCK + 35 - (POTS + L - 30)) * e;
        g.save();
        g.translate(x, 16 - Math.sin(e * Math.PI) * 3);
        g.rotate(Math.sin(e * Math.PI) * 0.25);
        if (s.fly.image.width) g.drawImage(s.fly.image, Math.max(0, s.fly.image.width - s.fly.image.height * 2), 0, Math.min(s.fly.image.width, s.fly.image.height * 2), s.fly.image.height, -w / 2, -h / 2, w, h);
        g.restore();
      }
      if (s.tool) {
        g.save();
        g.beginPath();
        g.rect(0, 0, W, H);
        g.clip();
        if (s.tool.kind === "comb") comb(g, POTS + s.tool.x, RIM + s.tool.y, s.tool.angle, s.tool.teeth);
        else brush(g, POTS + s.tool.x, RIM + s.tool.y, s.tool.press, s.tool.ink < 0 ? "#dfe9ea" : colors.inks[s.tool.ink]);
        g.restore();
      }
      if (s.note) plate(g, s.note.text, s.note.x ?? POTS + L / 2, s.noteSize);
    }

    return { layout, draw, makePrint, potX, get length() { return L; } };
  }

  globalThis.MarbleTray = { createTray, PALETTES, POTS, DOCK, RIM, H };
})();
