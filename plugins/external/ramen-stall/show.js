// Dàn trang manga: khung quầy, khung bếp, bốn khung món rắc; khách, ông chủ, chữ tượng thanh. Không biết tới host.
(function () {
  "use strict";
  const { BLACK, WHITE, FONT, createInk, ink, shout, focus, burst } = globalThis.RamenInk;
  const { FOLKS, pose } = globalThis.RamenFolks;
  const K = globalThis.RamenKitchen;
  const S = globalThis.RamenStall;
  const { ease, clamp } = K;

  const H = 48;
  const W = 410;
  const HALL = { l: 1, r: 211 };
  const COOK = { l: 215, r: 309 };
  const CELLS = [0, 1, 2, 3].map((i) => ({ l: 313 + i * 24.2, r: 313 + i * 24.2 + 22 }));
  const TOP = 38; // mặt quầy
  const FEET = 39.5;
  const BOWL_Y = 41;
  const CHEF_REST = 243;
  const CHEF_POT = 251;
  const BOWL_X = 240;
  const POT_X = 285;
  const LEAN = 1.6; // mép khung hơi xiên

  const FOLK_W = 72;
  const FOLK_H = 46;

  const WORDS = {
    vi: { hello: "MỜI VÀO!", poof: "BỤP!", boo: "Ù... Ù...", thud: "RẦM!", drop: "TÕM!", lift: "CHÁT!", early: "CÒN CỨNG!", late: "NHŨN RỒI!", right: "CHUẨN!", wrong: "KHÔNG!", slide: "VÈO!", slurp: "SỤP!", gulp: "ỰC! ỰC!", zap: "XÈ!", great: "TUYỆT!", good: "NGON!", pay: "KENG!", put: "THẢ MÌ!", take: "VỚT!", serve: "BƯNG!" },
    en: { hello: "WELCOME!", poof: "POOF!", boo: "OOOH...", thud: "THUD!", drop: "PLOP!", lift: "FLICK!", early: "TOO HARD!", late: "TOO SOFT!", right: "PERFECT!", wrong: "NO!", slide: "WHOOSH!", slurp: "SLURP!", gulp: "GULP!", zap: "ZZT!", great: "AMAZING!", good: "YUM!", pay: "CLINK!", put: "DROP IT!", take: "LIFT!", serve: "SERVE!" },
  };

  function frame(x, p) {
    x.beginPath();
    x.moveTo(p.l + (p.l > 2 ? LEAN : 0), 1);
    x.lineTo(p.r + (p.r < W - 3 ? LEAN : 0), 1);
    x.lineTo(p.r - (p.r < W - 3 ? LEAN : 0), H - 1);
    x.lineTo(p.l - (p.l > 2 ? LEAN : 0), H - 1);
    x.closePath();
  }

  // ---- Nền đứng yên --------------------------------------------------------------------

  function paintPage(x, T) {
    x.fillStyle = WHITE;
    x.beginPath();
    x.roundRect(0, 0, W, H, 2);
    x.fill();
    x.save();
    frame(x, HALL);
    x.clip();
    paintStreet(x, T);
    paintCounter(x, HALL, T);
    x.restore();
    x.save();
    frame(x, COOK);
    x.clip();
    paintWall(x, T);
    paintCounter(x, COOK, T);
    x.restore();
    CELLS.forEach((c, i) => {
      x.save();
      frame(x, c);
      x.clip();
      x.fillStyle = i % 2 ? WHITE : T.tone(x, "light");
      x.fillRect(c.l - 3, 0, 30, H);
      // Khay đựng món rắc.
      x.beginPath();
      x.moveTo(c.l - 3, 38);
      x.lineTo(c.r + 3, 38);
      x.lineTo(c.r + 3, 50);
      x.lineTo(c.l - 3, 50);
      x.closePath();
      ink(x, BLACK, 1);
      x.fillStyle = WHITE;
      x.fillRect(c.l - 3, 40.4, 30, 1);
      x.restore();
    });
    x.lineWidth = 1.6;
    x.strokeStyle = BLACK;
    for (const p of [HALL, COOK, ...CELLS]) {
      frame(x, p);
      x.stroke();
    }
  }

  /** Phố đêm sau lưng khách: trời đen, trăng, mái nhà chấm tram, cột điện. */
  function paintStreet(x, T) {
    x.fillStyle = BLACK;
    x.fillRect(0, 0, 214, H);
    x.fillStyle = WHITE;
    for (const [sx, sy, r] of [[14, 15, 0.6], [58, 14, 0.8], [66, 22, 0.5], [84, 16, 0.6], [124, 20, 0.6], [150, 15, 0.8], [188, 14, 0.6], [203, 21, 0.7]]) {
      x.beginPath();
      x.arc(sx, sy, r, 0, 7);
      x.fill();
    }
    x.beginPath();
    x.arc(136, 18, 5.4, 0, 7);
    x.fill();
    x.fillStyle = BLACK;
    x.beginPath();
    x.arc(138.6, 16.6, 4.6, 0, 7);
    x.fill();
    const roofs = [[-2, 25, 24], [20, 30, 22], [46, 22, 17], [61, 28, 26], [86, 24, 14], [99, 31, 24], [122, 26, 19], [140, 29, 20], [158, 23, 16], [173, 30, 22], [194, 25, 20]];
    roofs.forEach(([l, t, w], i) => {
      x.beginPath();
      if (i % 3 === 1) {
        x.moveTo(l - 2, t + 4);
        x.lineTo(l + w / 2, t - 1.5);
        x.lineTo(l + w + 2, t + 4);
        x.lineTo(l + w, H);
        x.lineTo(l, H);
      } else x.rect(l, t, w, H);
      x.closePath();
      x.fillStyle = WHITE;
      x.fill();
      ink(x, T.tone(x, i % 2 ? "light" : "mid"), 1);
      x.fillStyle = i % 2 ? BLACK : WHITE;
      for (let wx = l + 3; wx < l + w - 3; wx += 4.6) if ((wx * 7 + i) % 5 < 3.4) x.fillRect(wx, t + 5.5, 2.2, 2.6);
    });
    x.strokeStyle = WHITE;
    x.lineWidth = 0.7;
    for (const s of [0, 2.4]) {
      x.beginPath();
      x.moveTo(-2, 14 + s);
      x.quadraticCurveTo(38, 21 + s, 74, 14.5 + s);
      x.quadraticCurveTo(140, 24 + s, 214, 12 + s);
      x.stroke();
    }
    x.beginPath();
    x.rect(72.6, 11, 2.8, 30);
    x.fillStyle = BLACK;
    x.fill();
    x.lineWidth = 0.8;
    x.strokeStyle = WHITE;
    x.stroke();
  }

  function paintWall(x, T) {
    x.fillStyle = WHITE;
    x.fillRect(COOK.l - 3, 0, 100, H);
    // Bóng tram chéo góc, kệ bát và thực đơn giấy dán tường.
    x.beginPath();
    x.moveTo(COOK.l - 3, 0);
    x.lineTo(COOK.l + 58, 0);
    x.lineTo(COOK.l - 3, 34);
    x.closePath();
    x.fillStyle = T.tone(x, "light");
    x.fill();
    x.fillStyle = BLACK;
    x.fillRect(262, 13.4, 50, 1.4);
    for (const [bx, n] of [[269, 3], [303, 2]]) {
      for (let i = 0; i < n; i++) {
        x.beginPath();
        x.moveTo(bx - 5, 9.6 - i * 2.6);
        x.lineTo(bx + 5, 9.6 - i * 2.6);
        x.quadraticCurveTo(bx + 4, 13 - i * 2.6, bx, 13.2 - i * 2.6);
        x.quadraticCurveTo(bx - 4, 13 - i * 2.6, bx - 5, 9.6 - i * 2.6);
        x.closePath();
        ink(x, WHITE, 0.9);
      }
    }
    for (let i = 0; i < 3; i++) {
      x.beginPath();
      x.rect(278.4 + i * 6, 2.6, 4.4, 9.4);
      ink(x, WHITE, 0.8);
      x.fillStyle = BLACK;
      for (let j = 0; j < 4; j++) x.fillRect(279.6 + i * 6, 4 + j * 1.9, 2 - (j % 2) * 0.7, 1);
    }
  }

  function paintCounter(x, p, T) {
    x.fillStyle = WHITE;
    x.fillRect(p.l - 3, TOP, p.r - p.l + 8, 12);
    x.fillStyle = BLACK;
    x.fillRect(p.l - 3, TOP, p.r - p.l + 8, 1.3);
    x.fillRect(p.l - 3, 43, p.r - p.l + 8, 6);
    x.fillStyle = T.tone(x, "deep");
    x.fillRect(p.l - 3, 44.4, p.r - p.l + 8, 5);
    x.strokeStyle = BLACK;
    x.lineWidth = 0.6;
    for (let gx = p.l + 8; gx < p.r; gx += 23) {
      x.beginPath();
      x.moveTo(gx, 41.4);
      x.lineTo(gx + 13, 41.4);
      x.stroke();
    }
  }

  // ---- Diễn --------------------------------------------------------------------------------

  function createShow({ rnd }) {
    const T = createInk();
    let page = null;
    let layer = null; // khung vẽ tạm cho từng người, để thêm viền trắng quanh hình
    let mask = null;
    let beat = 0;
    let shouts = [];
    let flying = []; // món rắc đang bay từ khung bên sang bát
    let coins = [];
    let wind = 0;
    let quake = 0;
    let chefX = CHEF_REST;
    let mood = { name: "calm", left: 0 };
    let idle = { name: "none", t: 0, wait: 3000 };
    let slurpAt = 0;

    const say = (text, at, y, more = {}) => shouts.push({ text, at, y, size: 15, tilt: (rnd() - 0.5) * 0.3, t: 0, life: 1000, ...more });
    const feel = (name, ms) => (mood = { name, left: ms });

    function build(k, canvasOf) {
      T.scale(k);
      page = canvasOf(W, H);
      const x = page.getContext("2d");
      x.setTransform(k, 0, 0, k, 0, 0);
      paintPage(x, T);
      layer = canvasOf(FOLK_W, FOLK_H);
      mask = canvasOf(FOLK_W, FOLK_H);
    }

    /** Sự kiện của quán thành chữ tượng thanh và phản ứng. `sfx` tắt thì chỉ diễn, không chữ. */
    function hear(events, stall, w) {
      for (const e of events) {
        const c = e.seat !== undefined ? S.SEATS[e.seat] : 0;
        switch (e.type) {
          case "enter":
            wind = 1;
            if (e.who === "ninja") say(w.poof, c, 7.5, { size: 17 });
            else if (e.who === "ghost") say(w.boo, 34, 20, { life: 1700, size: 14 });
            else if (!stall.job) say(w.hello, POT_X - 4, 8.5, { life: 1300, tilt: -0.05 });
            break;
          case "sit":
            if (e.who === "sumo") {
              quake = 1;
              say(w.thud, c, 7.5, { size: 18 });
            }
            break;
          case "drop":
            say(w.drop, POT_X - 2, 12, { size: 17 });
            break;
          case "lift":
            if (e.how === "right") {
              say(w.right, POT_X - 4, 10, { size: 17, life: 1300 });
              feel("glad", 1500);
            } else if (e.how === "early" || e.how === "late") {
              say(w[e.how], POT_X - 4, 10, { size: 15, life: 1400 });
              feel("oops", 1500);
            } else say(w.lift, POT_X - 6, 11, { size: 16 });
            break;
          case "top": {
            const from = CELLS[S.TOPPINGS.indexOf(e.kind)];
            flying.push({ kind: e.kind, x: (from.l + from.r) / 2, t: 0, slot: stall.job.on.length - 1 });
            break;
          }
          case "wrong": {
            const cell = CELLS[S.TOPPINGS.indexOf(e.kind)];
            say(w.wrong, Math.min(W - 26, (cell.l + cell.r) / 2), 22, { size: 17, life: 800 });
            feel("oops", 900);
            break;
          }
          case "slide":
            say(w.slide, 206, 26, { size: 17, life: 600, tilt: -0.14 });
            break;
          case "done":
            say(e.great ? w.great : w.good, c, 7.5, { size: e.great ? 18 : 15, life: 1700, tilt: -0.08 });
            if (e.great) feel("glad", 2600);
            break;
          case "leave":
            if (e.who === "ninja") say(w.poof, c, 7.5, { size: 17 });
            else say(w.pay, c, 27, { size: 14, life: 800 });
            coins.push({ x: c, t: 0 });
            break;
        }
      }
    }

    function step(dt, stall, w) {
      beat += dt;
      const slow = (v, ms) => Math.max(0, v - dt / ms);
      wind = slow(wind, 1600);
      quake = slow(quake, 420);
      if (mood.left > 0) mood.left -= dt;
      for (const list of [shouts, flying, coins]) for (const o of list) o.t += dt;
      shouts = shouts.filter((s) => s.t < s.life);
      flying = flying.filter((f) => f.t < 420);
      coins = coins.filter((c) => c.t < 2600);
      // Tiếng húp của người đang ăn.
      slurpAt -= dt;
      const eating = stall.seats.filter((c) => c?.phase === "eat" && c.t > 300 && S.FOLK[c.who].eat - c.t > 500);
      if (eating.length && slurpAt <= 0) {
        const c = eating[Math.floor(rnd() * eating.length)];
        const at = S.SEATS[c.seat];
        const text = c.who === "sumo" ? w.gulp : c.who === "robot" ? w.zap : w.slurp;
        // Đặt cạnh má, không che mặt: `from` là mép trái của chữ.
        say(text, at, 17 + rnd() * 7, { from: at + (c.who === "sumo" ? 22 : 13), size: 12 + rnd() * 3, life: 750 });
        slurpAt = 850 + rnd() * 500;
      }
      const job = stall.job;
      const there = job && ["empty", "boil", "lift"].includes(job.step) ? CHEF_POT : CHEF_REST;
      const was = chefX;
      chefX += (there - chefX) * (1 - Math.exp(-dt / 130));
      if (Math.abs(there - chefX) < 0.2) chefX = there;
      // Lúc vắng khách ông chủ lau quầy, ngáp hay chỉnh khăn.
      if (job || stall.seats.some(Boolean)) idle = { name: "none", t: 0, wait: 2500 };
      else {
        idle.t += dt;
        if (idle.name === "none" && idle.t > idle.wait) idle = { name: ["wipe", "yawn", "wipe", "nod"][Math.floor(rnd() * 4)], t: 0, wait: 0 };
        else if (idle.name !== "none" && idle.t > 2600) idle = { name: "none", t: 0, wait: 4000 + rnd() * 9000 };
      }
      const busy = stall.seats.some(Boolean) || job || shouts.length || flying.length || coins.length || wind > 0 || quake > 0 || idle.name !== "none" || was !== chefX;
      return { still: !busy };
    }

    // ---- Vẽ từng lớp ---------------------------------------------------------------------

    /** Vẽ một người vào khung tạm rồi dán ra, kèm viền trắng như hình cắt dán. */
    function sticker(x, cx, lift, fn) {
      const k = T.k;
      const g = layer.getContext("2d");
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, layer.width, layer.height);
      g.setTransform(k, 0, 0, k, (FOLK_W / 2) * k, (FOLK_H - 4) * k);
      const out = fn(g);
      const m = mask.getContext("2d");
      m.globalCompositeOperation = "copy";
      m.drawImage(layer, 0, 0);
      m.globalCompositeOperation = "source-in";
      m.fillStyle = WHITE;
      m.fillRect(0, 0, mask.width, mask.height);
      // Dán đúng vào điểm ảnh: ở taskbar 32 px mà lệch nửa điểm là mặt mũi nhòe hết.
      const l = Math.round((cx - FOLK_W / 2) * k);
      const t = Math.round((FEET - (FOLK_H - 4)) * k) + Math.round(lift * k);
      const rim = Math.max(1, Math.round(1.4 * k));
      x.save();
      x.setTransform(1, 0, 0, 1, 0, 0);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
        x.drawImage(mask, l + Math.round(dx * rim), t + Math.round(dy * rim));
      }
      x.drawImage(layer, l, t);
      x.restore();
      return out;
    }

    function smoke(x, cx, a) {
      for (let i = 0; i < 9; i++) {
        const b = i * 2.4;
        const r = (3 + (i % 3) * 2.4) * (1 - a * 0.75) + 1;
        x.beginPath();
        x.arc(cx + Math.cos(b) * (4 + a * 16), 24 + Math.sin(b) * (4 + a * 11), r, 0, 7);
        ink(x, i % 3 ? WHITE : T.tone(x, "light"), 1);
      }
    }

    function hall(x, stall, look, jolt) {
      const poses = stall.seats.map((c) => c && pose(c, S.FOLK[c.who], beat));
      const heads = [];
      // Ai được khen thì cả khung phía sau bừng sáng, nét tập trung dồn vào họ.
      stall.seats.forEach((c, i) => {
        if (c?.phase !== "happy" || !c.great) return;
        burst(x, c.x, 24, 40, 27, Math.floor(beat / 130) % 3, 15);
        ink(x, WHITE, 1.2);
        focus(x, c.x, 24, 27, 17, 62, Math.floor(beat / 90) % 4, 30);
        poses[i].praised = true;
      });
      stall.seats.forEach((c, i) => {
        if (!c) return;
        const who = FOLKS[c.who];
        const vanish = c.who === "ninja" && (c.phase === "enter" ? c.t < 260 : c.phase === "leave" && c.t > 160);
        if (!vanish) heads[i] = sticker(x, c.x, jolt, (g) => who.body(g, poses[i], T));
      });
      // Mặt quầy che chân khách.
      const k = T.k;
      x.drawImage(page, 0, TOP * k, 214 * k, (H - TOP) * k, 0, TOP, 214, H - TOP);
      for (const c of coins) {
        if (c.t < 250) continue;
        for (const d of [0, 4.6]) {
          x.beginPath();
          x.ellipse(c.x + d - 2, 41.4 - d * 0.1, 2.3, 1.2, 0, 0, 7);
          ink(x, WHITE, 0.9);
        }
      }
      stall.seats.forEach((c, i) => {
        if (!c) return;
        const who = FOLKS[c.who];
        const p = poses[i];
        if (c.phase === "eat" || c.phase === "happy") {
          const held = who.bowl?.(p) ?? { lift: 0 };
          K.bowl(x, c.x, BOWL_Y - held.lift, { left: 1 - p.empty, on: [], up: held.lift > 2 }, T);
        }
        if (heads[i] && who.front) {
          x.save();
          x.translate(c.x, FEET);
          x.lineJoin = "round";
          who.front(x, p, T, heads[i]);
          x.restore();
        }
        if (c.who === "ninja" && (c.phase === "enter" || c.phase === "leave")) smoke(x, c.x, clamp(c.t / S.POOF, 0, 1));
        if (c.who === "salary" && c.phase === "wait" && p.nap > 0.8) {
          for (let z = 0; z < 2; z++) {
            const a = ((beat / 1700 + z * 0.5) % 1);
            shout(x, { text: "Z", at: c.x - 11 - a * 7, y: 24 - a * 11, size: 8 + a * 6, tilt: -0.2 }, 0.5);
          }
        }
      });
      noren(x, look.name);
      stall.seats.forEach((c) => c?.phase === "wait" && bubble(x, c, stall.job));
      if (look.hover) tag(x, look.hover);
    }

    /** Rèm trước quán: mỗi tấm một chữ, có người vén qua thì phất. */
    function noren(x, name) {
      const letters = [...(name || "RAMEN")];
      const w = (HALL.r - HALL.l) / letters.length;
      // Tên có dấu thì hạ xuống và nhỏ đi một chút cho dấu khỏi bị khung cắt.
      const marks = /[^\x20-\x7e]/.test(letters.join(""));
      x.font = `${marks ? 9 : 11}px ${FONT}`;
      x.textAlign = "center";
      x.textBaseline = "middle";
      letters.forEach((ch, i) => {
        const l = HALL.l + i * w;
        const s = Math.sin(beat / 190 + i * 0.9) * 2.6 * wind * (1 - (i / letters.length) * 0.5);
        x.beginPath();
        x.moveTo(l + 0.4, 1);
        x.lineTo(l + w - 0.4, 1);
        x.quadraticCurveTo(l + w - 0.6, 6, l + w - 1 + s, 11 - Math.abs(s) * 0.5);
        x.quadraticCurveTo(l + w / 2 + s, 12.4, l + 1 + s, 11 - Math.abs(s) * 0.5);
        x.quadraticCurveTo(l + 0.6, 6, l + 0.4, 1);
        x.closePath();
        ink(x, BLACK, 0.6);
        x.strokeStyle = WHITE;
        x.lineWidth = 0.6;
        x.stroke();
        x.fillStyle = WHITE;
        x.fillText(ch, l + w / 2 + s * 0.5, marks ? 7.6 : 6.6);
      });
    }

    function bubble(x, c, job) {
      const mine = job && job.seat === c.seat;
      if (job && job.step === "slide" && mine) return;
      const list = mine ? c.order.filter((kind) => !job.on.includes(kind)) : [];
      const w = list.length ? 9 + list.length * 9.8 : 17;
      const cx = Math.min(HALL.r - w / 2 - 4, c.x + (c.who === "sumo" ? 22 : 14) + w / 2 + 2);
      const cy = 20.5;
      const h = 8.6;
      x.beginPath();
      x.ellipse(cx, cy, w / 2 + 1.5, h, 0, 0, 7);
      ink(x, WHITE, 2.4);
      x.beginPath();
      x.moveTo(cx - (w / 2 - 1), cy + 3);
      x.lineTo(cx - (w / 2 + 5), cy + 7);
      x.lineTo(cx - (w / 2 - 4), cy + 6.4);
      x.closePath();
      ink(x, WHITE, 1.2);
      x.beginPath();
      x.ellipse(cx, cy, w / 2 + 1.5, h, 0, 0, 7);
      ink(x, WHITE, 0);
      if (list.length) list.forEach((kind, i) => K.topping(x, kind, cx + (i - (list.length - 1) / 2) * 9.8, cy, 0.62));
      else {
        x.fillStyle = BLACK;
        const n = mine ? 3 : 1 + (Math.floor(beat / 500) % 3);
        for (let i = 0; i < n; i++) {
          x.beginPath();
          x.arc(cx - 4.4 + i * 4.4, cy, 1.4, 0, 7);
          x.fill();
        }
      }
    }

    function tag(x, { text, at, min }) {
      const fs = Math.max(13, min);
      x.font = `${fs}px ${FONT}`;
      x.textAlign = "center";
      x.textBaseline = "middle";
      const w = x.measureText(text).width + 9;
      const cx = clamp(at, w / 2 + 3, HALL.r - w / 2 - 2);
      x.beginPath();
      x.rect(cx - w / 2, 1.4, w, fs + 1.6);
      ink(x, WHITE, 1.4);
      x.fillStyle = BLACK;
      x.fillText(text, cx, 2.9 + fs / 2);
    }

    function acting(stall) {
      const job = stall.job;
      const a = { near: { x: -8, y: -1.5 }, far: { x: 8, y: -1.5 }, look: 0, mood: "calm", beat, nod: 0, shake: 0, blink: beat % 4100 < 130 };
      if (mood.left > 0) a.mood = mood.name;
      if (mood.left > 0 && mood.name === "oops") a.shake = Math.sin(beat / 45) * 0.8;
      if (mood.left > 0 && mood.name === "glad") a.nod = Math.abs(Math.sin(beat / 130)) * -1.4;
      if (job) {
        const { step, t } = job;
        const calm = a.mood === "calm";
        if (step === "listen") {
          a.near = { x: -10.5, y: -20 };
          a.look = -1;
          a.nod = Math.sin(t / 110) * 0.6;
        } else if (step === "empty") {
          a.far = { x: POT_X - 21 - chefX, y: -32 + 9.5 + Math.sin(beat / 200) * 0.8 };
          a.look = 1;
        } else if (step === "boil") {
          a.far = { x: POT_X - 21 - chefX, y: -21.5 };
          a.look = 1;
          if (calm) a.mood = "keen";
          a.nod = Math.max(0, Math.sin(beat / 250)) * 1.2;
          a.near = { x: -5, y: -4 };
        } else if (step === "lift") {
          a.far = { x: POT_X - 21 - chefX, y: -21.5 - liftOf(job) };
          a.look = 1;
        } else if (step === "top") {
          a.near = { x: -11, y: -3 };
          a.far = { x: 7, y: -3 - (flying.length ? 7 : 0) };
          a.look = flying.length ? 0.6 : 0;
        } else if (step === "ready") {
          a.near = { x: -13, y: -3 + Math.sin(beat / 170) };
          a.far = { x: 8, y: -4 };
          a.look = -1;
        } else if (step === "slide") {
          a.near = { x: -8 - ease(clamp(t / 180, 0, 1)) * 14, y: -5 };
          a.look = -1;
        }
      } else if (idle.name === "wipe") {
        a.near = { x: -9 + Math.sin(idle.t / 210) * 7, y: -0.6 };
        a.cloth = true;
        a.look = -0.5;
      } else if (idle.name === "yawn") {
        const m = Math.sin((idle.t / 2600) * Math.PI);
        a.near = { x: -8 - m * 6, y: -2 - m * 26 };
        a.far = { x: 8 + m * 6, y: -2 - m * 26 };
        a.mood = m > 0.4 ? "oops" : "calm";
        a.blink = m > 0.4;
      } else if (idle.name === "nod") {
        // Ngủ gật đứng.
        a.blink = true;
        a.nod = (idle.t % 1300) / 1300 * 3;
      } else if (stall.seats.some((c) => c?.phase === "eat")) {
        a.look = -1;
        a.near = { x: 6, y: -6.4 };
        a.far = { x: -6, y: -5 };
      }
      return a;
    }

    /** Vợt mì nhấc khỏi nồi, vẩy mạnh hai cái cho ráo. */
    function liftOf(job) {
      const u = clamp(job.t / S.LIFT, 0, 1);
      return ease(clamp(u * 3, 0, 1)) * 11 - (u > 0.33 ? Math.abs(Math.sin((u - 0.33) * 14)) * 5 : 0);
    }

    function cook(x, stall, look) {
      const job = stall.job;
      const step = job?.step;
      const k = T.k;
      x.save();
      x.beginPath();
      x.rect(262, 0, 60, H);
      x.clip();
      if (look.on && step === "empty") focus(x, POT_X, 27, 19, 18, 60, Math.floor(beat / 220) % 3, 22);
      if (look.on && step === "boil" && S.cooked(job.t) === "right") focus(x, POT_X, 27, 19, 18, 60, Math.floor(beat / 90) % 4, 30);
      x.restore();
      lantern(x, look.sold);
      K.chef(x, chefX, FEET, acting(stall), T);
      x.drawImage(page, 212 * k, TOP * k, 100 * k, (H - TOP) * k, 212, TOP, 100, H - TOP);
      const boil = step === "boil" ? 0.6 + 0.4 * clamp(job.t / S.READY_FROM, 0, 1) : 0.25;
      let basket = 0;
      if (step === "empty") basket = 10 + Math.sin(beat / 200) * 0.8;
      else if (step === "lift") basket = liftOf(job);
      K.pot(x, POT_X, BOWL_Y - 0.6, { boil, basket, beat, noodles: ["empty", "boil", "lift"].includes(step) }, T);
      K.steam(x, POT_X, 20, beat, step === "boil" ? 1 : 0.8);
      if (step === "boil") gauge(x, job.t);
      if (["empty", "boil", "lift", "top", "ready"].includes(step)) {
        const landed = job.on.filter((_, i) => !flying.some((f) => f.slot === i));
        // Tô xong rồi thì nhún nhảy đòi bưng.
        const hop = step === "ready" ? Math.abs(Math.sin(beat / 170)) * 2 : 0;
        K.bowl(x, BOWL_X, BOWL_Y - hop, { on: landed, left: 1, noodles: step === "top" || step === "ready" }, T);
      }
    }

    /** Đèn lồng đếm số tô bán hôm nay. */
    function lantern(x, sold) {
      const cx = 226.6;
      const sway = Math.sin(beat / 900) * 0.6 + Math.sin(beat / 120) * wind;
      x.save();
      x.translate(cx, 1);
      x.rotate(sway * 0.05);
      x.beginPath();
      x.rect(-4, 0, 8, 2);
      ink(x, BLACK, 0.5);
      x.beginPath();
      x.ellipse(0, 9.6, 9.8, 7.6, 0, 0, 7);
      ink(x, WHITE, 1.4);
      x.lineWidth = 0.5;
      for (const y of [5, 14.2]) {
        x.beginPath();
        x.moveTo(-7.8, y);
        x.quadraticCurveTo(0, y + 1.6, 7.8, y);
        x.stroke();
      }
      x.fillStyle = BLACK;
      const text = String(sold);
      x.font = `${text.length > 2 ? 10 : 13}px ${FONT}`;
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.fillText(text, 0, 10.4);
      x.restore();
    }

    /** Đồng hồ luộc mì: miếng bánh đen đầy dần, vạch trắng là lúc vừa tới. */
    function gauge(x, t) {
      const cx = 269;
      const cy = 8.6;
      const how = S.cooked(t);
      const r = 6 + (how === "right" ? Math.abs(Math.sin(beat / 110)) * 1 : 0);
      x.beginPath();
      x.arc(cx, cy, r + 1.4, 0, 7);
      ink(x, WHITE, 1.3);
      const a = clamp(t / S.READY_FROM, 0, 1) * Math.PI * 2;
      x.beginPath();
      x.moveTo(cx, cy);
      x.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + a);
      x.closePath();
      x.fillStyle = how === "late" ? T.tone(x, "mid") : BLACK;
      x.fill();
    }

    function toppings(x, stall, look) {
      const job = stall.job;
      CELLS.forEach((c, i) => {
        const kind = S.TOPPINGS[i];
        const cx = (c.l + c.r) / 2;
        const want = look.on && job?.step === "top" && job.need.includes(kind) && !job.on.includes(kind);
        x.save();
        frame(x, c);
        x.clip();
        if (want) {
          x.fillStyle = WHITE;
          x.fillRect(c.l - 3, 0, 30, H);
          focus(x, cx, 22, 11, 13, 40, Math.floor(beat / 120) % 4 + i, 24);
        }
        const hot = look.cell === i;
        const hop = want ? Math.abs(Math.sin(beat / 170 + i)) * 3 : hot ? 1.6 : 0;
        // Đống phía sau rồi tới miếng trên cùng.
        K.topping(x, kind, cx - 4.4, 32, 0.8, -0.5);
        K.topping(x, kind, cx + 4.6, 32.6, 0.8, 0.6);
        K.topping(x, kind, cx, 21.5 - hop, 1.12 + (hot ? 0.1 : 0), want ? Math.sin(beat / 170 + i) * 0.16 : 0);
        x.restore();
        if (hot || want) {
          x.lineWidth = 2.6;
          x.strokeStyle = BLACK;
          frame(x, c);
          x.stroke();
        }
      });
    }

    /**
     * look: { name, sold, on: người dùng bấm được, cell: khung đang rê, hover: {text, at, min}, sfx, words, min }
     */
    function paint(x, stall, look) {
      const k = T.k;
      const job = stall.job;
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.drawImage(page, 0, 0);
      x.setTransform(k, 0, 0, k, 0, 0);
      x.lineJoin = "round";
      const jolt = quake > 0 ? Math.sin(quake * 40) * quake * 1.8 : 0;
      x.save();
      frame(x, HALL);
      x.clip();
      if (jolt) x.drawImage(page, 0, 0, 214 * k, H * k, 0, jolt, 214, H);
      x.translate(0, jolt);
      hall(x, stall, look, jolt);
      x.restore();
      x.save();
      frame(x, COOK);
      x.clip();
      cook(x, stall, look);
      x.restore();
      toppings(x, stall, look);
      x.lineWidth = 1.6;
      x.strokeStyle = BLACK;
      for (const p of [HALL, COOK]) {
        frame(x, p);
        x.stroke();
      }
      // Từ đây vẽ đè qua khung, đúng kiểu manga.
      if (job?.step === "slide") {
        const u = ease(clamp(job.t / S.SLIDE, 0, 1));
        const bx = BOWL_X + (S.SEATS[job.seat] - BOWL_X) * u;
        x.lineWidth = 1;
        for (let i = 0; i < 5; i++) {
          x.beginPath();
          x.moveTo(bx + 13, 33 + i * 1.9);
          x.lineTo(Math.min(BOWL_X + 8, bx + 24 + ((i * 17) % 23)), 33 + i * 1.9);
          x.strokeStyle = WHITE;
          x.lineWidth = 2.4;
          x.stroke();
          x.strokeStyle = BLACK;
          x.lineWidth = 0.9;
          x.stroke();
        }
        K.bowl(x, bx, BOWL_Y, { on: job.on, left: 1 }, T);
      }
      for (const f of flying) {
        const u = f.t / 420;
        const tx = BOWL_X - 6 + f.slot * 6;
        K.topping(x, f.kind, f.x + (tx - f.x) * u, 21 + (31 - 21) * u - Math.sin(u * Math.PI) * 13, 1.1 - u * 0.5, u * 7);
      }
      if (look.on && job) {
        const size = Math.max(15, look.min);
        const throb = 0.3 + 0.7 * Math.abs(Math.sin(beat / 200));
        const cue = (text, at) => shout(x, { text, at, y: 9.5 - throb, size, tilt: -0.07 }, 0.5);
        if (!shouts.some((s) => s.at > 212 && s.t < s.life * 0.8)) {
          if (job.step === "empty") cue(look.words.put, POT_X + 1);
          else if (job.step === "boil" && S.cooked(job.t) === "right") cue(look.words.take, POT_X + 4);
          else if (job.step === "ready") cue(look.words.serve, POT_X - 4);
        }
      }
      if (look.sfx) {
        for (const s of shouts) {
          const size = Math.max(s.size, look.min);
          x.font = `${size}px ${FONT}`;
          const half = x.measureText(s.text).width / 2 + 3;
          shout(x, { ...s, size, at: clamp(s.from ? s.from + half : s.at, half, W - half) }, s.t / s.life);
        }
      }
    }

    return { build, hear, step, paint };
  }

  /** Khung nào nằm dưới con trỏ: "cook", 0..3, hoặc null. */
  function hit(ux, uy) {
    if (uy < 0 || uy > H) return null;
    if (ux >= COOK.l && ux < COOK.r + 2) return "cook";
    const i = CELLS.findIndex((c) => ux >= c.l - 1.2 && ux < c.r + 1.2);
    return i < 0 ? null : i;
  }

  globalThis.RamenShow = { createShow, hit, W, H, HALL, COOK, WORDS };
})();
