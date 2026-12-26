// Cây nến và những thứ chuyển động trong ô kính: lửa, sáp, que diêm, chụp tắt nến, khói, trăng, hoa nở.
// `createScene` chỉ tính số; `paintScene` vẽ. Đơn vị "u", taskbar cao 32 u.
(function () {
  "use strict";
  const { H, LEAD, FLOWER_R, GLASS, paintFlower, framePath, shade, dice } = globalThis.CandleGlass;
  const TAU = Math.PI * 2;

  const BASE = 27; // mặt đĩa nến
  const STUB = 1.6; // sáp còn lại khi cháy hết
  const BODY = 12;
  const WIDE = 8;
  const WICK = 1.8;
  const MATCH_MS = 1150;
  const STRIKE = 0.55; // que diêm chạm bấc ở chừng này của `MATCH_MS`
  const WAVE_MS = 3200;
  const SMOKE_MS = 2600;
  const GLEAM_MS = 1500;
  const GLEAM_EVERY = [18_000, 34_000];

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (t) => t * t * (3 - 2 * t);
  const mix = (a, b, t) => a + (b - a) * t;

  function createScene({ rnd = dice(7) } = {}) {
    const s = { flame: 0, cap: 0, tall: 1, moon: 0, lean: 0, push: 0, match: 0, smoke: 0, wave: 0, gleam: 0, blow: 0, drop: null, open: [], time: 0 };
    let nextDrop = 3000;
    let nextGleam = 6000;
    let nextGust = 4000;
    let gust = 0;
    let begun = false;

    /** `v`: { mode, share: phần còn lại 0–1, flowers, today, blowing: 0–1 } */
    function step(dt, v) {
      const sec = dt / 1000;
      s.time += sec;
      const toward = (key, goal, speed) => (s[key] += (goal - s[key]) * (1 - Math.exp(-speed * sec)));
      const settle = (key, goal, speed) => {
        toward(key, goal, speed);
        if (Math.abs(s[key] - goal) < 0.004) s[key] = goal;
      };
      const tall = v.mode === "idle" ? 1 : v.mode === "rest" ? 0 : v.share;
      const open = Array.from({ length: v.flowers }, (_, i) => (i < v.today ? 1 : 0));
      if (!begun) {
        // Mở app giữa phiên: hiện đúng ngay, không diễn lại từ đầu.
        begun = true;
        Object.assign(s, { flame: v.mode === "burn" ? 1 : 0, cap: v.mode === "paused" ? 1 : 0, moon: v.mode === "rest" ? 1 : 0, tall, open });
      }
      s.match = Math.max(0, s.match - dt / MATCH_MS);
      const waiting = s.match > 1 - STRIKE;
      const was = s.flame;
      settle("flame", v.mode === "burn" && !waiting ? 1 : 0, v.mode === "burn" ? 5 : 9);
      if (was > 0.3 && s.flame <= 0.3 && v.mode !== "burn") s.smoke = 1;
      s.smoke = Math.max(0, s.smoke - dt / SMOKE_MS);
      settle("cap", v.mode === "paused" ? 1 : 0, 7);
      settle("moon", v.mode === "rest" && s.wave < 0.35 ? 1 : 0, 2);
      settle("tall", tall, 3);
      s.blow = v.blowing;
      s.wave = Math.max(0, s.wave - dt / WAVE_MS);
      if (s.open.length !== open.length) s.open = open;
      open.forEach((goal, i) => {
        // Hoa mới nở khi quầng sáng lan tới.
        if (goal && s.wave > 0.72) return;
        const d = goal - s.open[i];
        s.open[i] = Math.abs(d) < 0.01 ? goal : s.open[i] + Math.sign(d) * Math.min(Math.abs(d), sec / 1.3);
      });

      // Lửa: tự đung đưa, thỉnh thoảng có gió, và ngả theo cú rê chuột.
      if ((nextGust -= dt) < 0) {
        nextGust = 3500 + rnd() * 7000;
        gust = (rnd() - 0.5) * 7;
      }
      gust *= Math.exp(-1.6 * sec);
      const idleSway = Math.sin(s.time * 2.1) * 0.5 + Math.sin(s.time * 5.3 + 1) * 0.3;
      s.push += (-s.push * 5 + gust * 6) * sec;
      s.push = clamp(s.push, -4, 4);
      toward("lean", idleSway + s.push + v.blowing * 5, 9);

      if (v.mode === "burn" && s.flame > 0.8) {
        if (!s.drop && (nextDrop -= dt) < 0) {
          nextDrop = 5000 + rnd() * 6000;
          s.drop = { side: rnd() < 0.5 ? -1 : 1, t: 0 };
        }
      }
      // Giọt sáp phồng lên ở miệng nến rồi mới chảy.
      if (s.drop && (s.drop.t += sec / 3.2) >= 1) s.drop = null;

      if (v.mode === "idle" && s.gleam === 0 && (nextGleam -= dt) < 0) {
        nextGleam = GLEAM_EVERY[0] + rnd() * (GLEAM_EVERY[1] - GLEAM_EVERY[0]);
        s.gleam = 1;
      }
      s.gleam = Math.max(0, s.gleam - dt / GLEAM_MS);

      const busy = s.match > 0 || s.smoke > 0 || s.wave > 0 || s.gleam > 0 || s.drop || (s.flame > 0 && s.flame <= 1);
      const moving = s.cap % 1 !== 0 || s.moon % 1 !== 0 || Math.abs(s.tall - tall) > 0.002 || s.open.some((o) => o % 1 !== 0);
      return { ...s, open: [...s.open], still: !busy && !moving, share: v.share };
    }

    return {
      step,
      /** Vừa đọc xong bản lưu: hiện đúng trạng thái ngay, không diễn từ đầu. */
      restart: () => (begun = false),
      light: () => (s.match = 1),
      finish: () => (s.wave = 1),
      /** Rê chuột nhanh qua lửa: `power` âm là sang trái. */
      draft: (power) => (s.push = clamp(s.push + power, -4, 4)),
    };
  }

  /** Đỉnh nến và tâm ngọn lửa. */
  const topOf = (tall) => BASE - STUB - BODY * tall;
  const heart = (f) => ({ y: topOf(f.tall) - WICK - 3.6 });

  const moonAt = (f, width) => {
    const t = 1 - f.share;
    return { x: mix(13, width - 13, t), y: 17 - Math.sin(t * Math.PI) * 7 };
  };

  /** Các nguồn sáng sau lớp kính: { x, y, r, power, cool }. */
  function lights(f, width) {
    const cx = width / 2;
    const list = [];
    const beat = 0.94 + 0.04 * Math.sin(f.time * 9.7) + 0.03 * Math.sin(f.time * 23 + 2);
    if (f.flame > 0.01) {
      // Nến càng gần hết, ánh sáng càng lan rộng ra cả ô kính.
      const reach = mix(40, cx + 34, 1 - f.tall);
      list.push({ x: cx + f.lean * 0.6, y: heart(f).y, r: reach * (0.96 + 0.05 * beat) * mix(0.5, 1, f.flame), power: f.flame * beat * (1 - 0.5 * f.blow), cool: false });
    }
    if (f.cap > 0.01) list.push({ x: cx, y: topOf(f.tall), r: 26, power: 0.28 * f.cap, cool: false });
    if (f.wave > 0) {
      const t = 1 - f.wave;
      list.push({ x: cx, y: 14, r: 12 + (cx + 60) * smooth(clamp(t / 0.4)), power: clamp((1 - t) / 0.55), cool: false });
    }
    if (f.moon > 0.01) list.push({ ...moonAt(f, width), r: 46, power: 0.8 * f.moon, cool: true });
    return list;
  }

  function outlined(ctx, fill, thick = 1.6) {
    ctx.lineWidth = thick;
    ctx.lineJoin = "round";
    ctx.strokeStyle = LEAD;
    ctx.stroke();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function dish(ctx, cx, glow) {
    const k = 0.5 + 0.55 * glow;
    ctx.beginPath();
    ctx.arc(cx - 10.4, BASE + 0.6, 2.1, 0, TAU);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = LEAD;
    ctx.stroke();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = shade("#e8a33c", k);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 9.5, BASE - 0.6);
    ctx.lineTo(cx + 9.5, BASE - 0.6);
    ctx.quadraticCurveTo(cx + 8, BASE + 3, cx + 4, BASE + 3.4);
    ctx.lineTo(cx - 4, BASE + 3.4);
    ctx.quadraticCurveTo(cx - 8, BASE + 3, cx - 9.5, BASE - 0.6);
    ctx.closePath();
    outlined(ctx, shade("#d9822b", k));
    ctx.fillStyle = shade("#ffd27a", k);
    ctx.fillRect(cx - 7.6, BASE + 0.1, 15.2, 0.9);
  }

  function wax(ctx, cx, f, glow) {
    const top = topOf(f.tall);
    const [l, r] = [cx - WIDE / 2, cx + WIDE / 2];
    const low = BASE - 0.6;
    const body = ctx.createLinearGradient(0, top, 0, top + 14);
    body.addColorStop(0, shade("#ffe6b0", 0.52 + 0.55 * glow));
    body.addColorStop(1, shade("#e9b98a", 0.45 + 0.35 * glow));
    ctx.beginPath();
    ctx.rect(l, top, WIDE, Math.max(0.6, low - top));
    outlined(ctx, body);
    // Mỗi đoạn kính là một phần tư cây nến: cháy tới đâu mất đoạn tới đó.
    ctx.lineWidth = 0.8;
    for (let i = 1; i < 4; i++) {
      const y = BASE - STUB - (BODY * i) / 4;
      if (y < top + 1.6) continue;
      ctx.beginPath();
      ctx.moveTo(l, y + 0.7);
      ctx.lineTo(r, y - 0.7);
      ctx.stroke();
    }
    ctx.fillStyle = `rgba(255, 255, 255, ${0.16 + 0.24 * glow})`;
    ctx.fillRect(l + 1, top + 1.5, 1.1, Math.max(0, low - top - 2.5));

    // Sáp chảy ở miệng nến, dài ra khi nến cháy.
    const long = Math.min(1 - f.tall, 0.6) * 5;
    const room = Math.max(0.4, low - top);
    const [a, b] = [Math.min(room, 2.2 + long), Math.min(room, 1.6 + long * 0.6)];
    ctx.beginPath();
    ctx.moveTo(l - 0.7, top);
    ctx.quadraticCurveTo(cx, top - 1.3, r + 0.7, top);
    ctx.lineTo(r + 0.7, top + b);
    ctx.quadraticCurveTo(r - 0.4, top + b + 1.2, r - 1.3, top + b * 0.55);
    ctx.quadraticCurveTo(cx + 0.6, top + 0.6, cx - 1.2, top + a * 0.6);
    ctx.quadraticCurveTo(l + 0.9, top + a + 1.4, l - 0.7, top + a);
    ctx.closePath();
    outlined(ctx, shade("#fff3d2", 0.6 + 0.5 * glow), 1);

    if (f.drop) {
      const swell = clamp(f.drop.t / 0.3);
      const fall = smooth(clamp((f.drop.t - 0.3) / 0.7));
      const y = mix(top + 1.2, low - 1, fall);
      const x = f.drop.side < 0 ? l - 0.5 : r + 0.5;
      ctx.beginPath();
      ctx.ellipse(x, y, 1.1 * swell, 1.6 * swell, 0, 0, TAU);
      outlined(ctx, shade("#fff3d2", 0.7 + 0.45 * glow), 0.9);
    }
  }

  function wick(ctx, cx, f) {
    const top = topOf(f.tall) - 0.5;
    ctx.beginPath();
    ctx.moveTo(cx, top);
    ctx.quadraticCurveTo(cx, top - WICK * 0.6, cx + 0.5 + f.lean * 0.1, top - WICK);
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = LEAD;
    ctx.stroke();
    if (f.flame < 0.4 && f.smoke > 0.2) {
      ctx.beginPath();
      ctx.arc(cx + 0.5, top - WICK, 0.7, 0, TAU);
      ctx.fillStyle = "#ff7a3c";
      ctx.fill();
    }
  }

  function flameShape(ctx, x, y, w, h, lean) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x - w, y - h * 0.08, x - w * 0.95 + lean * 0.25, y - h * 0.5, x + lean, y - h);
    ctx.bezierCurveTo(x + w * 0.95 + lean * 0.35, y - h * 0.5, x + w, y - h * 0.08, x, y);
    ctx.closePath();
  }

  function flame(ctx, cx, f) {
    if (f.flame <= 0.02) return;
    const y = topOf(f.tall) - 0.7;
    const x = cx + 0.3;
    const flick = Math.sin(f.time * 11) * 0.5 + Math.sin(f.time * 17.3) * 0.35;
    const h = (10.4 + flick) * f.flame * (1 - 0.35 * f.blow);
    const w = (3.7 - flick * 0.25) * mix(0.5, 1, f.flame);
    flameShape(ctx, x, y, w, h, f.lean);
    outlined(ctx, "#ff8a2b", 1.5);
    flameShape(ctx, x, y - 0.5, w * 0.68, h * 0.74, f.lean * 0.68);
    ctx.fillStyle = "#ffd34d";
    ctx.fill();
    flameShape(ctx, x, y - 0.7, w * 0.36, h * 0.46, f.lean * 0.36);
    ctx.fillStyle = "#fffbe6";
    ctx.fill();
  }

  function match(ctx, cx, f) {
    if (f.match <= 0) return;
    const t = 1 - f.match;
    const near = t < STRIKE ? smooth(t / STRIKE) : 1 - smooth((t - STRIKE) / (1 - STRIKE));
    const x = cx + 1.5 + (1 - near) * 22;
    const y = topOf(f.tall) - WICK - 1 - (1 - near) * 5;
    ctx.beginPath();
    ctx.moveTo(x + 0.6, y);
    ctx.lineTo(x + 15, y - 6.5);
    ctx.lineCap = "round";
    ctx.lineWidth = 2.7;
    ctx.strokeStyle = LEAD;
    ctx.stroke();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = "#e6c18f";
    ctx.stroke();
    ctx.lineCap = "butt";
    flameShape(ctx, x, y + 1, 1.9, 5 + Math.sin(f.time * 21) * 0.6, 1.5 * (t < STRIKE ? 1 : -1));
    outlined(ctx, "#ffb23e", 1);
  }

  function snuffer(ctx, cx, f) {
    if (f.cap <= 0.01) return;
    const y = mix(-12, topOf(f.tall) - 0.2, smooth(f.cap));
    ctx.beginPath();
    ctx.moveTo(cx + 0.5, y - 8.5);
    ctx.quadraticCurveTo(cx + 5, y - 12, cx + 17, y - 9);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = LEAD;
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "#c98f3c";
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 4.4, y);
    ctx.quadraticCurveTo(cx - 3.6, y - 6.8, cx, y - 9);
    ctx.quadraticCurveTo(cx + 3.6, y - 6.8, cx + 4.4, y);
    ctx.closePath();
    outlined(ctx, "#b9772c");
    ctx.beginPath();
    ctx.moveTo(cx - 2.6, y - 1.2);
    ctx.quadraticCurveTo(cx - 2.2, y - 5.4, cx - 0.4, y - 7.2);
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = "#f3c878";
    ctx.stroke();
  }

  function smoke(ctx, cx, f) {
    if (f.smoke <= 0) return;
    const t = 1 - f.smoke;
    const from = topOf(f.tall) - WICK - 1;
    const len = 4 + t * 16;
    ctx.lineCap = "round";
    for (const [dx, a, w] of [[0, 0.75, 1.5], [1.6, 0.4, 1]]) {
      ctx.beginPath();
      for (let i = 0; i <= 12; i++) {
        const k = i / 12;
        const y = from - t * 7 - k * len;
        const x = cx + dx * k + Math.sin(k * 6 - f.time * 3.2 + dx) * (0.4 + k * 2.6);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.lineWidth = w;
      ctx.strokeStyle = `rgba(226, 220, 240, ${a * Math.sin(Math.PI * Math.min(1, f.smoke * 1.1))})`;
      ctx.stroke();
    }
    ctx.lineCap = "butt";
  }

  function moon(ctx, f, width) {
    if (f.moon <= 0.01) return;
    const { x, y } = moonAt(f, width);
    ctx.save();
    ctx.globalAlpha = f.moon;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, TAU);
    outlined(ctx, "#2b4f9e", 1.4);
    ctx.beginPath();
    ctx.arc(x, y, 5.2, 0, TAU);
    ctx.fillStyle = "#f4f6ff";
    ctx.fill();
    ctx.clip();
    // Phần khuyết là một mảnh kính xanh đè lên mặt trăng.
    ctx.beginPath();
    ctx.arc(x + 2.7, y - 1.8, 4.3, 0, TAU);
    outlined(ctx, "#2b4f9e", 1.2);
    ctx.restore();
  }

  function gleam(ctx, f, width) {
    if (f.gleam <= 0) return;
    const x = mix(-20, width + 20, 1 - f.gleam);
    ctx.save();
    framePath(ctx, width, 1.6);
    ctx.clip();
    ctx.globalCompositeOperation = "screen";
    for (const [d, w, a] of [[0, 9, 0.3], [12, 3, 0.22]]) {
      ctx.beginPath();
      ctx.moveTo(x + d + 6, 0);
      ctx.lineTo(x + d + 6 + w, 0);
      ctx.lineTo(x + d - 6 + w, H);
      ctx.lineTo(x + d - 6, H);
      ctx.fillStyle = `rgba(200, 215, 255, ${a})`;
      ctx.fill();
    }
    ctx.restore();
  }

  /** Mọi thứ nằm trước lớp kính. */
  function paintScene(ctx, f, { width, spots, glass, today }) {
    const cx = width / 2;
    const sources = lights(f, width);
    const reach = (x, y) => sources.reduce((m, l) => Math.max(m, l.power * clamp(1 - Math.hypot(x - l.x, y - l.y) / l.r)), 0);
    spots.forEach((s, i) => paintFlower(ctx, s, f.open[i] || 0, reach(s.x, s.y), GLASS[glass].flower, today > spots.length + i));
    moon(ctx, f, width);
    const glow = Math.max(f.flame, 0.25 * f.cap, f.wave * 0.8, 0.2 * f.moon);
    dish(ctx, cx, glow);
    wax(ctx, cx, f, glow);
    wick(ctx, cx, f);
    flame(ctx, cx, f);
    smoke(ctx, cx, f);
    match(ctx, cx, f);
    snuffer(ctx, cx, f);
    gleam(ctx, f, width);
  }

  globalThis.CandleScene = { createScene, paintScene, lights, topOf, FLOWER_R };
})();
