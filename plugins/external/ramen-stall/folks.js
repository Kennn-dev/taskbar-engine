// Bảy vị khách, mỗi người một tật. Nhìn từ phía bếp: họ ngồi sau quầy, mặt hướng về ta.
// Gốc tọa độ ở mặt quầy, y âm là lên trên. Từng bộ phận cử động riêng.
(function () {
  "use strict";
  const { BLACK, WHITE, ink, arm } = globalThis.RamenInk;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = (t) => t * t * (3 - 2 * t);

  /** Bát trước mặt khách. */
  const BOWL = { y: -7.5 };

  /**
   * Dáng chung theo giai đoạn. `t`: ms trong giai đoạn, `beat`: đồng hồ của quán (ms).
   * hand: tay phải cầm đũa; strands: đang kéo mì từ bát lên miệng.
   */
  function pose(c, f, beat) {
    const u = c.phase === "eat" ? clamp(c.t / f.eat, 0, 1) : 0;
    const p = { u, bob: 0, tilt: 0, sink: 0, eyes: "open", mouth: 0, hand: null, strands: false, sway: 0, empty: 0, beat, t: c.t, phase: c.phase, look: 0, great: c.great };
    const moving = c.phase === "enter" || c.phase === "leave";
    if (moving) {
      const pace = { granny: 260, sumo: 210, ghost: 480, robot: 180 }[c.who] ?? 130;
      p.bob = c.who === "ghost" ? Math.sin(beat / pace) * 1.6 : -Math.abs(Math.sin(beat / pace)) * 2;
      p.sway = Math.sin(beat / pace) * (c.who === "sumo" ? 0.09 : 0.05);
      p.tilt = p.sway;
      p.look = c.phase === "leave" ? -1 : 1;
      p.eyes = c.phase === "leave" ? "happy" : "open";
    } else if (c.phase === "wait") {
      p.look = Math.sin(beat / 1700 + c.nth) > 0.3 ? 1 : 0;
      p.eyes = (beat + c.nth * 700) % 3300 < 140 ? "shut" : "open";
    } else if (c.phase === "eat") {
      // Gắp lên, hút, nhai; lặp lại tới hết bát.
      const cycle = 1050;
      const m = (c.t % cycle) / cycle;
      const up = m < 0.35 ? ease(m / 0.35) : m < 0.72 ? 1 : 1 - ease((m - 0.72) / 0.28);
      p.hand = { x: 8 - up * 1.2, y: BOWL.y - 2.6 - up * 4.2 };
      p.strands = m > 0.12 && m < 0.74;
      p.mouth = m > 0.3 && m < 0.74 ? 0.8 : 0.25 + 0.25 * Math.abs(Math.sin(c.t / 85));
      p.bob = up * 1.6;
      p.eyes = m > 0.35 && m < 0.74 ? "shut" : "open";
      p.empty = u;
    } else if (c.phase === "happy") {
      p.empty = 1;
      p.eyes = c.great ? "star" : "happy";
      p.mouth = c.great ? 1 : 0.4;
      p.bob = -Math.abs(Math.sin(c.t / (c.great ? 120 : 260))) * (c.great ? 2.6 : 1);
      p.tilt = Math.sin(c.t / 200) * 0.07;
    }
    return p;
  }

  // ---- Mảnh dùng chung ---------------------------------------------------------------

  function eyes(x, p, gap = 3.6, y = -0.5, size = 1.5, color = BLACK) {
    const dx = p.look * 1.1;
    x.strokeStyle = x.fillStyle = color;
    x.lineWidth = 1.3;
    x.lineCap = "round";
    for (const s of [-1, 1]) {
      const ex = s * gap + dx;
      x.beginPath();
      if (p.eyes === "shut") {
        x.moveTo(ex - 1.7, y + 0.4);
        x.lineTo(ex + 1.7, y + 0.4);
        x.stroke();
      } else if (p.eyes === "happy") {
        x.arc(ex, y + 1.2, 1.8, Math.PI * 1.1, Math.PI * 1.9);
        x.stroke();
      } else if (p.eyes === "star") {
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 1.1 : 2.9;
          const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
          x[i ? "lineTo" : "moveTo"](ex + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        x.fill();
      } else {
        x.ellipse(ex, y, size * 0.8, size * 1.25, 0, 0, 7);
        x.fill();
      }
    }
    x.lineCap = "butt";
  }

  function mouth(x, p, y = 4.2, w = 2) {
    x.beginPath();
    if (p.mouth > 0.15) {
      x.ellipse(p.look * 0.8, y, w * (0.7 + p.mouth * 0.3), 0.6 + p.mouth * 1.9, 0, 0, 7);
      x.fillStyle = BLACK;
      x.fill();
    } else {
      x.moveTo(p.look * 0.8 - w * 0.7, y);
      x.lineTo(p.look * 0.8 + w * 0.7, y);
      x.strokeStyle = BLACK;
      x.lineWidth = 1.1;
      x.stroke();
    }
  }

  function torso(x, half, top, fill, slope = 3) {
    x.beginPath();
    x.moveTo(-half, 2);
    x.lineTo(-half, top + slope);
    x.quadraticCurveTo(-half + 0.5, top, -half + 5, top - 0.6);
    x.lineTo(half - 5, top - 0.6);
    x.quadraticCurveTo(half - 0.5, top, half, top + slope);
    x.lineTo(half, 2);
    x.closePath();
    ink(x, fill);
  }

  /** Mì kéo từ bát lên miệng, các sợi uốn lệch nhau. */
  function strands(x, from, to, beat, loose = 0) {
    x.lineCap = "round";
    for (const [w, color] of [[2.1, BLACK], [0.9, WHITE]]) {
      x.lineWidth = w;
      x.strokeStyle = color;
      for (let i = -1; i <= 1; i++) {
        const wig = Math.sin(beat / 60 + i * 2) * (0.8 + loose);
        x.beginPath();
        x.moveTo(from.x + i * 1.7, from.y);
        x.bezierCurveTo(from.x + i * 1.7 + wig, from.y - 3, to.x + i * 1.1 - wig, to.y + 4, to.x + i * 0.8, to.y);
        x.stroke();
      }
    }
    x.lineCap = "butt";
  }

  function chopsticks(x, h) {
    x.lineCap = "round";
    for (const s of [0, 1.5]) {
      x.beginPath();
      x.moveTo(h.x + 2.5, h.y - 2.5 - s * 0.7);
      x.lineTo(h.x - 6.5, h.y + 1 - s * 0.4);
      x.lineWidth = 1.2;
      x.strokeStyle = BLACK;
      x.stroke();
    }
    x.lineCap = "butt";
  }

  /** Tay chung cho người ăn bằng đũa; vẽ sau bát để tay nằm trước. */
  function dine(x, p, shoulder, sleeve, head) {
    if (!p.hand) return;
    if (p.strands) strands(x, { x: -1, y: BOWL.y - 0.5 }, { x: head.x, y: head.y + 4.4 }, p.beat);
    arm(x, shoulder, p.hand, { fill: sleeve, side: -1, len: 5.6, wide: 3.6 });
    chopsticks(x, p.hand);
  }

  // ---- Từng người ----------------------------------------------------------------------
  // Mỗi người: body (sau bát) và front (trước bát). Trả về chỗ đầu để đặt chữ, bong bóng.

  const FOLKS = {
    /** Nhân viên tan ca: ngủ gục trong lúc chờ, cà vạt buộc trên trán. */
    salary: {
      body(x, p, T) {
        const nap = p.phase === "wait" ? ease(clamp((p.t - 900) / 900, 0, 1)) : 0;
        const jolt = p.phase === "eat" && p.t < 500 ? Math.sin(p.t / 25) * 0.8 : 0;
        torso(x, 12.5, -9 + nap * 2.5, BLACK);
        x.beginPath();
        x.moveTo(-4, -9.6 + nap * 2.5);
        x.lineTo(0, -1);
        x.lineTo(4, -9.6 + nap * 2.5);
        x.closePath();
        ink(x, WHITE, 0.8);
        const h = { x: jolt - nap * 2, y: -18 + p.bob + nap * 9 + Math.sin(p.beat / 700) * nap * 0.8 };
        p.nap = nap;
        x.save();
        x.translate(h.x, h.y);
        x.rotate(p.tilt - nap * 0.35);
        x.beginPath();
        x.ellipse(0, 0, 8, 8.6, 0, 0, 7);
        ink(x, WHITE);
        // Râu lún phún.
        x.save();
        x.clip();
        x.fillStyle = T.tone(x, "light");
        x.fillRect(-9, 3.4, 18, 7);
        x.restore();
        x.beginPath();
        x.moveTo(-8.3, -1.5);
        x.quadraticCurveTo(-9.5, -10, 0, -10.2);
        x.quadraticCurveTo(9.5, -10, 8.3, -1.5);
        x.lineTo(6, -5);
        x.lineTo(2, -4.2);
        x.lineTo(-2, -5.6);
        x.lineTo(-6, -4);
        x.closePath();
        ink(x, BLACK, 0.8);
        x.fillStyle = WHITE;
        x.fillRect(-8.6, -6.6, 17.2, 2);
        const flap = Math.sin(p.beat / 170) * (p.phase === "wait" ? 0.4 : 1.6);
        x.beginPath();
        x.moveTo(7.8, -6.4);
        x.lineTo(14.5, -7 + flap);
        x.lineTo(15.5, -3.4 + flap);
        x.lineTo(8, -4.4);
        x.closePath();
        ink(x, WHITE, 1);
        eyes(x, nap > 0.3 ? { ...p, eyes: "shut" } : p.phase === "eat" && p.t < 500 ? { ...p, eyes: "open" } : p, 3.4, 0);
        mouth(x, nap > 0.3 ? { ...p, mouth: 0.35 } : p, 4.6);
        if (nap > 0.6) {
          // Bong bóng mũi phồng xẹp theo nhịp thở.
          const r = 1.8 + (Math.sin(p.beat / 700) + 1) * 1.1;
          x.beginPath();
          x.arc(2.4 + r * 0.7, 2.4 + r * 0.5, r, 0, 7);
          ink(x, WHITE, 0.9);
        }
        x.restore();
        if (nap > 0.3) arm(x, { x: -10, y: -5 }, { x: 5, y: -1.5 }, { fill: BLACK, side: 1, len: 8 });
        return h;
      },
      front: (x, p, T, h) => dine(x, p, { x: 11, y: -6.5 }, BLACK, h),
    },

    /** Nữ sinh cận thị: hơi nóng làm kính mờ trắng, phải dừng lại lau. */
    student: {
      body(x, p, T) {
        torso(x, 10.5, -8.5, WHITE);
        x.beginPath();
        x.moveTo(-8, -9);
        x.lineTo(0, -2);
        x.lineTo(8, -9);
        x.lineTo(4.6, -9);
        x.lineTo(0, -5);
        x.lineTo(-4.6, -9);
        x.closePath();
        ink(x, BLACK, 0.5);
        const h = { x: 0, y: -17.5 + p.bob };
        x.save();
        x.translate(h.x, h.y);
        x.rotate(p.tilt);
        const swing = Math.sin(p.beat / 190) * (p.phase === "enter" || p.phase === "leave" ? 1.4 : 0.3);
        // Tóc bob phía sau.
        x.beginPath();
        x.moveTo(-9, -2);
        x.quadraticCurveTo(-10, -11, 0, -11);
        x.quadraticCurveTo(10, -11, 9, -2);
        x.lineTo(10.4 + swing, 7.6);
        x.lineTo(5, 7);
        x.lineTo(-5, 7);
        x.lineTo(-10.4 + swing, 7.6);
        x.closePath();
        ink(x, BLACK, 0.8);
        x.beginPath();
        x.ellipse(0, 0.6, 7, 7.6, 0, 0, 7);
        ink(x, WHITE, 1);
        x.beginPath();
        x.moveTo(-7.4, 0);
        x.quadraticCurveTo(-7, -7.5, 0, -7.6);
        x.quadraticCurveTo(7, -7.5, 7.4, 0);
        x.lineTo(5.4, -3.4);
        x.lineTo(1.6, -2.8);
        x.lineTo(-3, -3.6);
        x.closePath();
        ink(x, BLACK, 0.6);
        const wipe = p.phase === "eat" && p.u > 0.42 && p.u < 0.6;
        const fog = p.phase === "eat" && !wipe;
        x.strokeStyle = BLACK;
        x.lineWidth = 1.2;
        for (const s of [-1, 1]) {
          x.beginPath();
          x.arc(s * 3.8, 0.8, 3.2, 0, 7);
          ink(x, WHITE, 1.2);
          if (fog) {
            x.fillStyle = T.tone(x, "light");
            x.fill();
            x.beginPath();
            x.moveTo(s * 3.8 - 1.6, 2);
            x.lineTo(s * 3.8 + 1.2, -0.8);
            x.lineWidth = 0.8;
            x.stroke();
          }
        }
        if (!fog) eyes(x, wipe ? { ...p, eyes: "shut" } : p, 3.8, 0.8, 1.4);
        mouth(x, p, 5.6, 1.6);
        x.restore();
        p.wipe = wipe;
        return h;
      },
      front(x, p, T, h) {
        if (p.wipe) {
          // Buông đũa, hai tay lau kính.
          const rub = Math.sin(p.t / 55) * 1.6;
          arm(x, { x: -9, y: -6 }, { x: -3.8 + rub, y: h.y + 2 }, { side: 1, len: 7 });
          arm(x, { x: 9, y: -6 }, { x: 3.8 + rub, y: h.y + 2 }, { side: -1, len: 7 });
        } else dine(x, p, { x: 9, y: -6 }, WHITE, h);
      },
    },

    /** Bà cụ: đi rất chậm, ăn nhanh như chớp. */
    granny: {
      body(x, p, T) {
        const shake = Math.sin(p.beat / 45) * (p.phase === "eat" ? 0 : 0.35);
        torso(x, 10, -6, T.tone(x, "mid"), 4);
        x.beginPath();
        x.moveTo(-5, -6.4);
        x.lineTo(0, 0);
        x.lineTo(5, -6.4);
        x.closePath();
        ink(x, WHITE, 0.9);
        const h = { x: shake, y: -13.5 + p.bob * 0.5 };
        x.save();
        x.translate(h.x, h.y);
        x.rotate(p.tilt);
        x.beginPath();
        x.arc(0, -9.6, 3.6, 0, 7);
        ink(x, WHITE);
        x.beginPath();
        x.moveTo(-3, -12.6);
        x.lineTo(4.6, -8.4);
        x.strokeStyle = BLACK;
        x.lineWidth = 1.3;
        x.stroke();
        x.beginPath();
        x.ellipse(0, 0, 8.2, 7.4, 0, 0, 7);
        ink(x, WHITE);
        // Tóc bạc chải ngược, vài nét.
        x.lineWidth = 0.8;
        for (const [a, b] of [[-6.4, -3], [-3, -1.2], [0, 0], [3, 1.2], [6.4, 3]]) {
          x.beginPath();
          x.moveTo(a, -4.4 + Math.abs(a) * 0.25);
          x.quadraticCurveTo(a * 0.8, -6.5, b, -7.4);
          x.stroke();
        }
        const fierce = p.phase === "eat";
        if (fierce) {
          x.lineWidth = 1.5;
          for (const s of [-1, 1]) {
            x.beginPath();
            x.moveTo(s * 5.6, -3.6);
            x.lineTo(s * 1.6, -1.8);
            x.stroke();
          }
          eyes(x, { ...p, eyes: "open" }, 3.4, 0.2, 1.1);
        } else eyes(x, p.eyes === "open" ? { ...p, eyes: "shut" } : p, 3.4, 0);
        x.lineWidth = 0.6;
        for (const s of [-1, 1]) {
          x.beginPath();
          x.arc(s * 5.4, 2.2, 1.6, -0.8, 0.9);
          x.stroke();
        }
        mouth(x, fierce ? { ...p, mouth: 0.9 } : p, 4, 1.7);
        x.restore();
        if (p.phase !== "eat") {
          // Gậy chống trước ngực, nhấp nhô theo bước.
          const lift = p.phase === "enter" || p.phase === "leave" ? Math.max(0, Math.sin(p.beat / 260)) * 2.4 : 0;
          x.lineWidth = 3.2;
          x.strokeStyle = BLACK;
          x.beginPath();
          x.moveTo(12, 2 - lift);
          x.lineTo(12, -10 - lift);
          x.stroke();
          x.beginPath();
          x.arc(9.8, -10 - lift, 2.2, Math.PI, 0);
          x.lineWidth = 2;
          x.stroke();
          arm(x, { x: 8, y: -3.5 }, { x: 11.6, y: -7.6 - lift }, { fill: WHITE, side: 1, len: 5, wide: 3.4 });
        }
        return h;
      },
      front(x, p, T, h) {
        if (p.phase !== "eat") return;
        // Tay nhanh tới mức thấy nhiều bàn tay một lúc.
        strands(x, { x: -1, y: BOWL.y - 0.5 }, { x: h.x, y: h.y + 4 }, p.t * 3, 1);
        for (let i = 0; i < 3; i++) {
          const m = Math.sin(p.t / 34 + i * 2.1);
          const hand = { x: 5 + i * 1.4, y: BOWL.y - 3 - (m + 1) * 2.4 };
          arm(x, { x: 8.5, y: -4 }, hand, { fill: WHITE, side: -1, len: 5.5, wide: 3 });
          chopsticks(x, hand);
        }
      },
    },

    /** Đô vật: to choán chỗ, bưng cả bát dốc một hơi. */
    sumo: {
      body(x, p, T) {
        const heave = Math.sin(p.beat / 520) * 0.5;
        torso(x, 21, -12 - heave, WHITE, 6);
        x.strokeStyle = BLACK;
        x.lineWidth = 1;
        for (const s of [-1, 1]) {
          x.beginPath();
          x.arc(s * 7.5, -6 - heave * 0.5, 6, 0.5, 2.6);
          x.stroke();
        }
        const tip = p.phase === "eat" ? ease(clamp((p.u - 0.12) / 0.2, 0, 1)) * (1 - ease(clamp((p.u - 0.86) / 0.14, 0, 1))) : 0;
        p.tip = tip;
        const h = { x: 0, y: -20 + p.bob * 0.7 - tip };
        x.save();
        x.translate(h.x, h.y);
        x.rotate(p.tilt * 0.6);
        // Búi tóc.
        x.beginPath();
        x.ellipse(0, -9.4, 3.8, 2.2, 0, 0, 7);
        ink(x, BLACK, 0.8);
        x.beginPath();
        x.moveTo(-9.2, -2);
        x.quadraticCurveTo(-8.6, -9.6, 0, -9.6);
        x.quadraticCurveTo(8.6, -9.6, 9.2, -2);
        x.closePath();
        ink(x, BLACK, 0.8);
        x.beginPath();
        x.moveTo(-8.8, -3.4);
        x.quadraticCurveTo(-12.6, 7.6, 0, 8.4);
        x.quadraticCurveTo(12.6, 7.6, 8.8, -3.4);
        x.quadraticCurveTo(0, -7.4, -8.8, -3.4);
        x.closePath();
        ink(x, WHITE);
        x.fillStyle = T.tone(x, "light");
        for (const s of [-1, 1]) {
          x.beginPath();
          x.ellipse(s * 6.2, 3.4, 2.6, 1.8, 0, 0, 7);
          x.fill();
        }
        x.lineWidth = 1.8;
        for (const s of [-1, 1]) {
          x.beginPath();
          x.moveTo(s * 2, -2.6);
          x.lineTo(s * 5.4, -3.6);
          x.stroke();
        }
        eyes(x, tip > 0.3 ? { ...p, eyes: "shut" } : p, 3.4, 0.2, 1);
        mouth(x, tip > 0.3 ? { ...p, mouth: 1 } : p, 4.6, 2.4);
        x.restore();
        return h;
      },
      front(x, p, T, h) {
        const lift = p.tip ?? 0;
        if (p.phase !== "eat" && p.phase !== "happy") return;
        if (p.phase === "happy") {
          // Xoa bụng.
          const a = p.t / 150;
          arm(x, { x: 17, y: -6 }, { x: 6 + Math.cos(a) * 2.4, y: -3 + Math.sin(a) * 1.4 }, { side: 1, len: 8.5, wide: 6 });
          return;
        }
        const y = BOWL.y + 1 - lift * 5;
        arm(x, { x: -17, y: -6 }, { x: -10.5, y }, { side: -1, len: 7, wide: 6 });
        arm(x, { x: 17, y: -6 }, { x: 10.5, y }, { side: 1, len: 7, wide: 6 });
      },
      /** Bát được nhấc và nghiêng về miệng. */
      bowl: (p) => ({ lift: (p.tip ?? 0) * 6.5, tilt: 0, up: true }),
    },

    /** Người máy: xì hơi, tóe lửa vì nước dùng. */
    robot: {
      body(x, p, T) {
        const rattle = p.phase === "eat" ? Math.sin(p.t / 28) * 0.5 : 0;
        x.beginPath();
        x.rect(-3, -12, 6, 5);
        ink(x, T.tone(x, "mid"), 1);
        x.beginPath();
        x.roundRect(-12, -8.6, 24, 12, 2);
        ink(x, T.tone(x, "light"));
        for (const s of [-1, 1]) {
          x.beginPath();
          x.arc(s * 12, -6, 3, 0, 7);
          ink(x, WHITE);
        }
        x.beginPath();
        x.arc(-6, -3.6, 2, 0, 7);
        ink(x, WHITE, 0.9);
        x.beginPath();
        x.moveTo(-6, -3.6);
        const dial = p.phase === "eat" ? p.t / 60 : -0.6;
        x.lineTo(-6 + Math.cos(dial) * 1.8, -3.6 + Math.sin(dial) * 1.8);
        x.stroke();
        const h = { x: rattle, y: -19 + p.bob * 0.6 - (p.phase === "happy" ? Math.abs(Math.sin(p.t / 150)) * 2.4 : 0) };
        x.save();
        x.translate(h.x, h.y);
        x.rotate(p.tilt * 0.5);
        const wag = Math.sin(p.beat / 140) * (p.phase === "happy" ? 2.4 : 0.6);
        x.beginPath();
        x.moveTo(0, -7);
        x.quadraticCurveTo(0, -9.5, wag, -11);
        x.lineWidth = 1.2;
        x.strokeStyle = BLACK;
        x.stroke();
        x.beginPath();
        x.arc(wag, -11.4, 1.7, 0, 7);
        ink(x, BLACK, 0.4);
        x.beginPath();
        x.roundRect(-9.5, -7.4, 19, 14.6, 2.4);
        ink(x, WHITE);
        x.beginPath();
        x.roundRect(-7.4, -5, 14.8, 6.4, 1.6);
        ink(x, BLACK, 0.6);
        eyes(x, { ...p, eyes: p.phase === "wait" && p.beat % 2400 < 200 ? "shut" : p.eyes === "shut" ? "happy" : p.eyes }, 3.6, -1.8, 1.5, WHITE);
        const jaw = p.mouth * 2.2;
        x.beginPath();
        x.rect(-4.6, 2.9, 9.2, 1.4 + jaw);
        ink(x, BLACK, 0.6);
        x.fillStyle = WHITE;
        for (let i = -1; i <= 1; i++) x.fillRect(i * 2.4 - 0.4, 2.9, 0.8, 1.4 + jaw);
        x.restore();
        if (p.phase === "eat") {
          // Hơi phụt từ hai tai, tia lửa lóe theo nhịp.
          for (const s of [-1, 1]) {
            const a = ((p.t + (s > 0 ? 260 : 0)) % 520) / 520;
            x.beginPath();
            x.arc(s * (12 + a * 7), h.y - 1 - a * 4, 1.4 + a * 2.4, 0, 7);
            ink(x, WHITE, 1 - a * 0.6);
          }
          if (p.t % 700 < 170) {
            x.lineWidth = 1.3;
            x.beginPath();
            x.moveTo(9, -10);
            x.lineTo(13, -13);
            x.lineTo(12.4, -10.4);
            x.lineTo(17, -12.6);
            x.stroke();
          }
        }
        return h;
      },
      front: (x, p, T, h) => dine(x, p, { x: 12, y: -5.6 }, WHITE, h),
    },

    /** Ma: bay là là, mì hút vào thì rơi tuột ra ngoài. */
    ghost: {
      body(x, p, T) {
        const hover = Math.sin(p.beat / 480) * 1.5 - 1;
        const h = { x: Math.sin(p.beat / 900) * 1.2, y: -19 + hover + p.bob * 0.4 };
        x.save();
        x.translate(h.x, h.y);
        x.rotate(p.tilt + Math.sin(p.beat / 900) * 0.04);
        // Áo trắng tan dần xuống dưới thành chấm.
        x.beginPath();
        x.moveTo(-8, 6);
        x.quadraticCurveTo(-13, 10, -11, 16);
        for (let i = 0; i <= 5; i++) x.lineTo(-11 + i * 4.4, 15.5 + (i % 2 ? 0 : 3) + Math.sin(p.beat / 200 + i) * 0.9);
        x.quadraticCurveTo(13, 10, 8, 6);
        x.closePath();
        ink(x, WHITE);
        x.fillStyle = T.tone(x, "light");
        x.fill();
        // Tóc dài rũ, đung đưa.
        const sway = Math.sin(p.beat / 620) * 1.6;
        x.beginPath();
        x.moveTo(-8.4, 0);
        x.quadraticCurveTo(-9, -9.6, 0, -9.6);
        x.quadraticCurveTo(9, -9.6, 8.4, 0);
        x.quadraticCurveTo(9.5, 8, 8 + sway, 14);
        x.lineTo(4 + sway * 0.6, 9);
        x.lineTo(-4 + sway * 0.6, 9);
        x.lineTo(-8 + sway, 14);
        x.quadraticCurveTo(-9.5, 8, -8.4, 0);
        x.closePath();
        ink(x, BLACK, 0.6);
        x.beginPath();
        x.moveTo(-5.4, -4);
        x.quadraticCurveTo(-6.4, 7, 0, 7.6);
        x.quadraticCurveTo(6.4, 7, 5.4, -4);
        x.closePath();
        ink(x, WHITE, 0.8);
        x.beginPath();
        x.moveTo(-3.2, -4.6);
        x.lineTo(0, -10.4);
        x.lineTo(3.2, -4.6);
        x.closePath();
        ink(x, WHITE, 1);
        eyes(x, p, 2.7, 0, 1.3);
        if (p.eyes === "open") {
          x.lineWidth = 0.6;
          for (const s of [-1, 1]) {
            x.beginPath();
            x.arc(s * 2.7 + p.look, 0.4, 2.4, 0.4, 2.6);
            x.stroke();
          }
        }
        mouth(x, p, 4.4, 1.5);
        x.restore();
        // Hai tay rũ trước ngực.
        if (p.phase !== "eat") {
          for (const s of [-1, 1]) {
            const d = Math.sin(p.beat / 480 + s) * 0.8;
            const w = { x: h.x + s * 7, y: h.y + 9 + d };
            arm(x, { x: h.x + s * 7.5, y: h.y + 12 }, w, { side: s, len: 4, wide: 3.4 });
            x.beginPath();
            x.moveTo(w.x - 1.4, w.y);
            x.lineTo(w.x + s * 0.4, w.y + 4.4);
            x.lineTo(w.x + 1.4, w.y);
            ink(x, WHITE, 0.9);
          }
        }
        return h;
      },
      front(x, p, T, h) {
        if (p.phase !== "eat") return;
        dine(x, p, { x: h.x + 8, y: -6.5 }, WHITE, h);
        // Mì tuột qua người rơi xuống.
        for (let i = 0; i < 3; i++) {
          const a = ((p.t + i * 330) % 990) / 990;
          const y = h.y + 8 + a * a * 13;
          x.beginPath();
          x.moveTo(-8 + i * 2.6, y);
          x.quadraticCurveTo(-6.4 + i * 2.6, y + 2, -8 + i * 2.6, y + 4.4);
          x.lineWidth = 2.2;
          x.strokeStyle = BLACK;
          x.stroke();
          x.lineWidth = 0.9;
          x.strokeStyle = WHITE;
          x.stroke();
        }
      },
    },

    /** Ninja: hiện ra trong khói, ăn không ai kịp thấy, rồi biến mất. */
    ninja: {
      body(x, p, T) {
        const dart = p.phase === "wait" ? Math.sign(Math.sin(p.beat / 420)) : 0;
        torso(x, 11.5, -8.6, BLACK);
        x.beginPath();
        x.moveTo(-6, -9);
        x.lineTo(3, 1);
        x.moveTo(6, -9);
        x.lineTo(-3, 1);
        x.strokeStyle = WHITE;
        x.lineWidth = 1;
        x.stroke();
        // Chuôi kiếm sau vai.
        x.save();
        x.translate(9, -11);
        x.rotate(0.6);
        x.beginPath();
        x.rect(-1.5, -9, 3, 9);
        ink(x, WHITE, 1.1);
        x.beginPath();
        x.moveTo(-1.5, -6);
        x.lineTo(1.5, -4);
        x.moveTo(-1.5, -3);
        x.lineTo(1.5, -1);
        x.stroke();
        x.restore();
        const h = { x: 0, y: -18 + p.bob };
        // Khăn quàng bay.
        x.beginPath();
        const w = Math.sin(p.beat / 150) * 1.6;
        x.moveTo(-5, -10);
        x.quadraticCurveTo(-12, -13 + w, -17, -9 - w);
        x.lineTo(-15, -6 - w);
        x.quadraticCurveTo(-11, -9 + w, -5, -7);
        x.closePath();
        ink(x, T.tone(x, "mid"), 1);
        x.save();
        x.translate(h.x, h.y);
        x.rotate(p.tilt);
        x.beginPath();
        x.ellipse(0, 0, 8.4, 8.8, 0, 0, 7);
        ink(x, BLACK, 0.8);
        x.beginPath();
        x.moveTo(-7.6, -2.6);
        x.quadraticCurveTo(0, -4.6, 7.6, -2.6);
        x.lineTo(6.8, 2.2);
        x.quadraticCurveTo(0, 0.8, -6.8, 2.2);
        x.closePath();
        ink(x, WHITE, 0.6);
        eyes(x, { ...p, look: dart }, 3.3, -0.9, 1.2);
        x.restore();
        return h;
      },
      front(x, p, T, h) {
        if (p.phase !== "eat") return;
        x.strokeStyle = BLACK;
        // Chỉ thấy vệt tay chém ngang dọc.
        for (let i = 0; i < 7; i++) {
          const a = p.t / 40 + i * 1.9;
          x.lineWidth = 0.8 + (i % 3) * 0.6;
          x.beginPath();
          x.arc(Math.cos(a) * 2, -11, 6 + (i % 4) * 1.8, a, a + 1.1);
          x.stroke();
        }
      },
    },
  };

  globalThis.RamenFolks = { FOLKS, BOWL, pose };
})();
