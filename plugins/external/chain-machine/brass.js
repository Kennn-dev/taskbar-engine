// Hình vẽ của cỗ máy: đồng thau, đồng đỏ, sắt đen, đinh tán và hơi nước. Đơn vị u, taskbar cao 32 u.
// Phần đứng yên của mỗi bộ phận được vẽ sẵn một lần (paintBack, paintFront); mỗi khung hình chỉ vẽ phần cử động.
(function () {
  "use strict";
  const { R, RAIL, BALL_Y, clamp, ease } = globalThis.ChainPhysics;
  const { CHUTE, TILES, SLING, TRIP, CATCH, LOOP, SCREW, PEGS, SLOPE, CRADLE, LIFT, SLIDE, BELL } = globalThis.ChainParts;

  const H = 32;
  const INK = "#2b1a0e";
  const BRASS = ["#fff0b8", "#e3b04b", "#a8752a", "#6e4718"];
  const COPPER = ["#ffd2ac", "#d9814a", "#a04c22", "#642a12"];
  const IRON = ["#a59a92", "#5d544f", "#3a3330", "#1f1a18"];
  const STEEL = ["#ffffff", "#c3ccd4", "#7d8a96", "#3c4650"];
  const ENAMEL = ["#ff9a80", "#c8371f", "#8f1f10", "#5a1008"];
  const TEAL = ["#b5efe0", "#3f9d8b", "#256a5e", "#123f38"];
  const TAU = Math.PI * 2;

  /** Dải kim loại: sáng ở một phần ba trên, tối dần xuống dưới. */
  function metal(c, x1, y1, x2, y2, m) {
    const g = c.createLinearGradient(x1, y1, x2, y2);
    g.addColorStop(0, m[1]);
    g.addColorStop(0.22, m[0]);
    g.addColorStop(0.5, m[1]);
    g.addColorStop(0.82, m[2]);
    g.addColorStop(1, m[3]);
    return g;
  }
  function edge(c, w = 0.7) {
    c.lineWidth = w;
    c.strokeStyle = INK;
    c.stroke();
  }
  function box(c, x, y, w, h, m, r = 0.8, flat = false) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = flat ? metal(c, x, 0, x + w, 0, m) : metal(c, 0, y, 0, y + h, m);
    c.fill();
    edge(c);
  }
  function disc(c, x, y, r, m) {
    const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
    g.addColorStop(0, m[0]);
    g.addColorStop(0.45, m[1]);
    g.addColorStop(1, m[2]);
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fillStyle = g;
    c.fill();
    edge(c, Math.min(0.7, r * 0.3));
  }
  function rivet(c, x, y, r = 0.75) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fillStyle = BRASS[1];
    c.fill();
    c.beginPath();
    c.arc(x - r * 0.3, y - r * 0.3, r * 0.45, 0, TAU);
    c.fillStyle = BRASS[0];
    c.fill();
  }
  /** Thanh kim loại: viền tối, thân, rồi một vệt sáng. */
  function rod(c, pts, w, m) {
    const go = (width, color) => {
      c.beginPath();
      pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke();
    };
    c.lineCap = "round";
    c.lineJoin = "round";
    go(w + 1.2, INK);
    go(w, m[1]);
    c.save();
    c.translate(-w * 0.12, -w * 0.18);
    go(w * 0.36, m[0]);
    c.restore();
  }
  /** Bánh răng có nan hoa; `a` là góc quay. */
  function gear(c, x, y, r, teeth, a, m) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.beginPath();
    for (let i = 0; i < teeth; i++) {
      const s = (i / teeth) * TAU;
      const d = TAU / teeth;
      for (const [f, rr] of [[-0.28, r - 1], [-0.16, r + 1], [0.16, r + 1], [0.28, r - 1]]) {
        c.lineTo(Math.cos(s + f * d) * rr, Math.sin(s + f * d) * rr);
      }
    }
    c.closePath();
    // Bánh nhỏ để đặc: khoét nan ở cỡ này chỉ còn thấy gai.
    const spokes = r > 5.5 ? 5 : 0;
    for (let i = 0; i < spokes; i++) {
      const s = ((i + 0.5) / spokes) * TAU;
      const d = TAU / spokes / 2 - 0.28;
      c.moveTo(Math.cos(s - d) * r * 0.68, Math.sin(s - d) * r * 0.68);
      c.arc(0, 0, r * 0.68, s - d, s + d);
      c.arc(0, 0, r * 0.32, s + d * 0.7, s - d * 0.7, true);
      c.closePath();
    }
    c.fillStyle = m[1];
    c.fill("evenodd");
    edge(c, 0.55);
    c.restore();
    c.beginPath();
    c.arc(x, y, r * 0.84, Math.PI * 1.05, Math.PI * 1.6);
    c.lineWidth = 0.7;
    c.strokeStyle = m[0];
    c.stroke();
    disc(c, x, y, r * 0.2 + 0.5, IRON);
  }

  function ball(c, b, m = STEEL, r = R) {
    if (!b || !b.on) return;
    disc(c, b.x, b.y, r, m);
    // Một vạch khắc quay theo bi, để thấy bi đang lăn chứ không trượt.
    c.save();
    c.translate(b.x, b.y);
    c.rotate(b.rot || 0);
    c.beginPath();
    c.arc(0, 0, r * 0.58, -0.7, 0.7);
    c.lineWidth = 0.7;
    c.strokeStyle = m[3];
    c.stroke();
    c.restore();
  }

  /** Mặt ray nằm dưới tâm bi đúng một bán kính, về phía ngoài của đường cong. */
  function under(tr, a = 0, b = tr.length, off = R + 0.7, n = 60) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const p = tr.find(a + ((b - a) * i) / n);
      out.push([p.x - p.ty * off, p.y + p.tx * off]);
    }
    return out;
  }
  const post = (c, x, y, m = IRON) => rod(c, [[x, y], [x, 28]], 1, m);

  // ---- Phần đứng yên phía sau ----------------------------------------------------------

  const BACK = {
    start(c) {
      post(c, 24, 11);
      post(c, 34, 23);
      rod(c, under(CHUTE), 1.3, BRASS);
      // Phễu chứa bi.
      c.beginPath();
      c.moveTo(18.5, 1.5);
      c.lineTo(20.8, 9.6);
      c.lineTo(22.2, 9.6);
      c.lineTo(21.2, 1.5);
      c.closePath();
      c.fillStyle = COPPER[1];
      c.fill();
      edge(c, 0.6);
    },
    domino(c) {
      // Giá treo: dây từ đây kéo các quân đứng dậy khi lên dây.
      rod(c, [[13, 3.2], [67, 3.2]], 1, IRON);
      post(c, 13, 3.2);
      for (const t of TILES) disc(c, t.x - 1, 3.2, 1.2, BRASS);
    },
    sling(c) {
      rod(c, [[TRIP.x, TRIP.y], [TRIP.x - 3, 28]], 1, IRON);
      rod(c, [[SLING.x - 7, 28], [SLING.x, SLING.y], [SLING.x + 7, 28]], 1.6, IRON);
      post(c, 66, 12.5);
      for (const [a, , , d] of CATCH.slice(0, 3)) if (d < 26) post(c, a + 7.5, d);
      rod(c, [...CATCH.map((s) => [s[0], s[1] + 0.7]), [116, RAIL + 0.7]], 1.3, BRASS);
    },
    loop(c) {
      // Nồi hơi đồng đỏ có đai, ống dẫn cong xuống nòng.
      rod(c, [[21, 13], [25.5, 13], [25.5, 19]], 2, COPPER);
      post(c, 5.2, 19);
      post(c, 19.4, 19);
      box(c, 2.5, 5, 20, 14.6, COPPER, 4);
      for (const x of [5.6, 18.4]) box(c, x, 4.6, 1.6, 15.4, BRASS, 0.4, true);
      for (const y of [7, 12, 17]) {
        rivet(c, 6.4, y, 0.6);
        rivet(c, 19.2, y, 0.6);
      }
      box(c, 9.5, 1.4, 5, 4, BRASS, 0.8);
      disc(c, 12.3, 12.2, 5.6, BRASS);
      c.beginPath();
      c.arc(12.3, 12.2, 4.3, 0, TAU);
      c.fillStyle = "#fbf3dc";
      c.fill();
      c.beginPath();
      c.arc(12.3, 12.2, 3.6, -0.5, 0.75);
      c.lineWidth = 1;
      c.strokeStyle = ENAMEL[1];
      c.stroke();
      post(c, LOOP.x, 1.5);
      // Hai vòng ray lệch nhau: bi vào ở vòng sau, ra ở vòng trước.
      for (const [dx, m] of [[LOOP.shift / 2, [BRASS[1], BRASS[2]]], [-LOOP.shift / 2, BRASS]]) {
        const pts = [];
        for (let i = 0; i <= 48; i++) pts.push([LOOP.x + dx + Math.cos((i / 48) * TAU) * (LOOP.r + R), BALL_Y - LOOP.r + Math.sin((i / 48) * TAU) * (LOOP.r + R)]);
        rod(c, pts, 1.2, m);
      }
    },
    screw(c) {
      box(c, 2.4, 6, 5, 22, COPPER, 1, true);
      box(c, 1.6, 4.4, 6.6, 2.4, BRASS, 0.6);
      post(c, 12.5, 11);
      post(c, 24.4, 8);
      post(c, 52, 18);
      // Tấm chắn và máng dưới chùm chốt.
      rod(c, [[71.6, 11.5], [71, 21.7], [104, 26.9], [122, RAIL + 0.7]], 1.2, BRASS);
      rod(c, [[108.4, 3], [108.4, 14]], 1.2, BRASS);
      rod(c, [[72, 2], [108.4, 2]], 1, IRON);
      post(c, 88, 24.8);
    },
    cradle(c) {
      const a = CRADLE.x - 11;
      const b = CRADLE.x + CRADLE.gap * 4 + 11;
      post(c, a, 2.4, BRASS);
      post(c, b, 2.4, BRASS);
      rod(c, [[a - 1.5, 2], [b + 1.5, 2]], 1.7, BRASS);
    },
    lift(c) {
      rod(c, [[10, 2], [37, 2]], 1.4, IRON);
      post(c, 23, 2);
      box(c, 10.5, 26.2, 9, 2, ENAMEL, 0.6);
      for (const [x, y] of [[43, 15], [54, 25], [70, 16], [84, 23]]) post(c, x, y);
      rod(c, under(SLIDE, 3), 1.3, BRASS);
    },
    tube() {},
    finish(c) {
      rod(c, [[13, 28], [13, 3.4], [27, 3.4]], 1.5, IRON);
      // Còi hơi.
      box(c, 57.4, 15, 3.2, 13, COPPER, 0.6, true);
      box(c, 56.4, 12.6, 5.2, 2.4, BRASS, 0.5);
      box(c, 57, 5.4, 4, 6, BRASS, 1.6, true);
      box(c, 36.4, 7.6, 18, 16.4, BRASS, 1.6);
      for (const [x, y] of [[38, 9.2], [52.8, 9.2], [38, 22.4], [52.8, 22.4]]) rivet(c, x, y, 0.6);
      post(c, 45.4, 24.4);
    },
  };

  /** Bệ máy phía trước: ray đồng, dầm sắt và hàng đinh tán. Bi đã dùng xong rơi khuất sau nó. */
  function paintFront(c, part) {
    const w = part.w;
    c.fillStyle = metal(c, 0, 28.4, 0, H, IRON);
    c.fillRect(0, 28.4, w, H - 28.4);
    c.fillStyle = INK;
    c.fillRect(0, 28.1, w, 0.6);
    c.fillStyle = metal(c, 0, RAIL, 0, 28.4, BRASS);
    c.fillRect(0, RAIL, w, 1.3);
    for (let x = 5; x < w; x += 10) rivet(c, x, 30.3, 0.8);
    if (part.type === "tube") {
      const g = c.createLinearGradient(0, 20.6, 0, 27.4);
      g.addColorStop(0, "rgba(225, 240, 245, 0.5)");
      g.addColorStop(0.25, "rgba(255, 255, 255, 0.28)");
      g.addColorStop(0.5, "rgba(170, 200, 210, 0.12)");
      g.addColorStop(1, "rgba(90, 115, 125, 0.3)");
      c.fillStyle = g;
      c.fillRect(0, 20.6, w, 6.6);
      c.fillStyle = "rgba(43, 26, 14, 0.55)";
      c.fillRect(0, 20.3, w, 0.6);
      c.fillStyle = "rgba(255, 255, 255, 0.55)";
      c.fillRect(0, 21.6, w, 0.5);
      for (let x = 90; x < w - 20; x += 90) box(c, x - 1.6, 19.6, 3.2, 8.4, COPPER, 0.6);
      box(c, 0, 19, 3.6, 9.4, COPPER, 0.8);
      box(c, w - 3.6, 19, 3.6, 9.4, COPPER, 0.8);
    }
    if (part.type === "loop") {
      // Nòng: bi nằm sau khung này lúc nén hơi.
      box(c, 21.8, 19.6, 7.4, 2, BRASS, 0.6);
      box(c, 21.8, 26, 7.4, 2.4, BRASS, 0.6);
    }
  }

  // ---- Phần cử động ------------------------------------------------------------------------

  const LIVE = {
    start(c, p) {
      ball(c, p.balls[0]);
      // Cần gạt có tay cầm sơn đỏ.
      const a = -0.62 + p.lever * 1.12;
      const hx = 9 + Math.sin(a) * 18.5;
      const hy = 26 - Math.cos(a) * 18.5;
      rod(c, [[9, 26], [hx, hy]], 1.7, BRASS);
      c.beginPath();
      c.arc(9, 28, 6, Math.PI, 0);
      c.fillStyle = metal(c, 0, 22, 0, 28, BRASS);
      c.fill();
      edge(c);
      disc(c, 9, 26, 1.4, IRON);
      disc(c, hx, hy, 3.3, ENAMEL);
    },

    domino(c, p) {
      ball(c, p.balls[0]);
      ball(c, p.balls[1], COPPER);
      const colors = [BRASS, TEAL, COPPER];
      p.tiles.forEach((d, i) => {
        const D = TILES[i];
        const m = colors[i % 3];
        c.save();
        c.translate(D.x, RAIL);
        c.rotate(d.a);
        c.beginPath();
        c.roundRect(-D.t, -D.h, D.t, D.h, 0.5);
        c.fillStyle = metal(c, -D.t, 0, 0, 0, m);
        c.fill();
        edge(c, 0.6);
        c.fillStyle = m[3];
        c.fillRect(-D.t, -D.h * 0.55, D.t, 0.6);
        c.restore();
        // Dây kéo hiện ra khi quân đang được dựng dậy.
        if (p.raising && d.a > 0.02) {
          c.beginPath();
          c.moveTo(D.x - 1, 3.2);
          c.lineTo(D.x + D.h * Math.sin(d.a) - 1, RAIL - D.h * Math.cos(d.a));
          c.lineWidth = 0.5;
          c.strokeStyle = STEEL[1];
          c.stroke();
        }
      });
    },

    sling(c, p) {
      ball(c, p.balls[0]);
      const ta = -p.trip;
      rod(c, [[TRIP.x - Math.sin(ta) * -3, TRIP.y - 3], [TRIP.x, TRIP.y], [TRIP.x - Math.sin(ta) * TRIP.len, TRIP.y + Math.cos(ta) * TRIP.len]], 1.2, COPPER);
      disc(c, TRIP.x, TRIP.y, 1.3, BRASS);
      // Vòng đồng để bi bay qua: nửa sau, bi, rồi nửa trước.
      const ring = (from, to) => {
        c.save();
        c.translate(66, 7);
        c.rotate(Math.sin(p.hoop * 14) * p.hoop * 0.25);
        c.beginPath();
        c.ellipse(0, 0, 2.6, 5.8, 0, from, to);
        c.lineWidth = 2.1;
        c.strokeStyle = INK;
        c.stroke();
        c.lineWidth = 1.1;
        c.strokeStyle = p.hoop > 0.4 ? "#ffe9a0" : COPPER[1];
        c.stroke();
        c.restore();
      };
      ring(Math.PI / 2, Math.PI * 1.5);
      const { x, y, long, short } = SLING;
      const ex = Math.cos(p.arm);
      const ey = Math.sin(p.arm);
      const tip = [x - long * ex, y + long * ey];
      rod(c, [[x + short * ex, y - short * ey], tip], 1.8, BRASS);
      // Muỗng đỡ bi, xoay theo tay đòn.
      c.save();
      c.translate(tip[0], tip[1]);
      c.rotate(-p.arm);
      c.beginPath();
      c.arc(0, -1.2, 3.1, 0.15, Math.PI - 0.15);
      c.lineWidth = 1.6;
      c.strokeStyle = INK;
      c.stroke();
      c.lineWidth = 0.8;
      c.strokeStyle = BRASS[0];
      c.stroke();
      c.restore();
      ball(c, p.balls[1], COPPER);
      ring(-Math.PI / 2, Math.PI / 2);
      c.save();
      c.translate(x + short * ex, y - short * ey);
      c.rotate(-p.arm * 0.6);
      box(c, -3.6, -3.4, 7.2, 7.6, IRON, 1);
      rivet(c, 0, 0.3, 1.1);
      c.restore();
      disc(c, x, y, 1.9, BRASS);
    },

    loop(c, p) {
      const a = -Math.PI * 1.15 + p.gauge * Math.PI * 1.35;
      rod(c, [[12.3, 12.2], [12.3 + Math.cos(a) * 3.2, 12.2 + Math.sin(a) * 3.2]], 0.5, IRON);
      disc(c, 12.3, 12.2, 0.9, BRASS);
      const x = 21.5 + p.piston * 5;
      const b = p.balls[0];
      ball(c, b);
      if (b && b.on && (b.riding || p.piston > 0)) box(c, x, 22, 1.8, 4.6, STEEL, 0.4, true);
    },

    screw(c, p) {
      const spin = p.turn * TAU;
      // Pít-tông kéo bánh răng lớn, bánh nhỏ và dây đai quay trục vít.
      const a = spin * 0.36;
      const pin = [12.5 + Math.cos(a) * 4, 11 + Math.sin(a) * 4];
      rod(c, [[5, 9 + Math.sin(a) * 3], pin], 1, STEEL);
      gear(c, 24.4, 8, 4.6, 10, -a * 1.5 + 0.1, COPPER);
      gear(c, 12.5, 11, 6.9, 15, a, BRASS);
      disc(c, pin[0], pin[1], 1, STEEL);
      const press = p.pedal * 1.6;
      box(c, 9, 26 + press * 0.5, 6, 1.4, ENAMEL, 0.5);

      const dx = SCREW.x2 - SCREW.x1;
      const dy = SCREW.y2 - SCREW.y1;
      const len = Math.hypot(dx, dy);
      c.save();
      c.translate(SCREW.x1, SCREW.y1);
      c.rotate(Math.atan2(dy, dx));
      // Hệ tọa độ dọc trục vít. Lõi, ren phía sau, bi, rồi ren phía trước.
      const turn = (((p.turn % 1) + 1) % 1) * SCREW.pitch;
      const blade = (front) => {
        for (let s = turn - SCREW.pitch; s < len + SCREW.pitch; s += SCREW.pitch) {
          const at = s + (front ? 0 : SCREW.pitch / 2);
          if (at < 1 || at > len - 1) continue;
          c.beginPath();
          c.moveTo(at - 1.4, front ? 3.4 : -3.6);
          c.quadraticCurveTo(at + (front ? 1.6 : 1.2), 0, at + 1.4, front ? -3.6 : 3.4);
          c.lineWidth = front ? 2.3 : 1.6;
          c.strokeStyle = INK;
          c.stroke();
          c.lineWidth = front ? 1.3 : 0.8;
          c.strokeStyle = front ? COPPER[1] : COPPER[3];
          c.stroke();
        }
      };
      c.fillStyle = "rgba(200, 222, 228, 0.2)";
      c.fillRect(0, -4.4, len, 8.4);
      rod(c, [[-1, 0.4], [len, 0.4]], 1.3, IRON);
      blade(false);
      c.restore();
      ball(c, p.balls[0]);
      c.save();
      c.translate(SCREW.x1, SCREW.y1);
      c.rotate(Math.atan2(dy, dx));
      blade(true);
      for (const y of [-4.4, 4]) {
        c.fillStyle = INK;
        c.fillRect(1, y - 0.55, len - 2, 1.1);
        c.fillStyle = BRASS[1];
        c.fillRect(1, y - 0.25, len - 2, 0.6);
      }
      for (const x of [9, len - 7]) box(c, x, -5.2, 2, 10, BRASS, 0.5);
      c.restore();
      for (let i = 0; i < PEGS.length; i++) {
        const g = p.glow[i];
        if (g > 0) {
          c.beginPath();
          c.arc(PEGS[i].x, PEGS[i].y, 1.5 + (1 - g) * 5, 0, TAU);
          c.lineWidth = 0.9;
          c.strokeStyle = `rgba(255, 224, 130, ${g})`;
          c.stroke();
        }
        disc(c, PEGS[i].x, PEGS[i].y, 1.6, g > 0.3 ? ["#ffffff", "#ffe38a", "#d99a2a"] : BRASS);
      }
    },

    cradle(c, p) {
      ball(c, p.balls[0]);
      ball(c, p.balls[1], COPPER);
      p.bobs.forEach((q, i) => {
        const top = CRADLE.x + i * CRADLE.gap;
        const x = top + Math.sin(q.a) * CRADLE.len;
        const y = CRADLE.y + Math.cos(q.a) * CRADLE.len;
        c.beginPath();
        c.moveTo(top - 1.6, CRADLE.y);
        c.lineTo(x, y - 2);
        c.lineTo(top + 1.6, CRADLE.y);
        c.lineWidth = 1.1;
        c.strokeStyle = INK;
        c.stroke();
        c.lineWidth = 0.55;
        c.strokeStyle = BRASS[0];
        c.stroke();
        disc(c, x, y, CRADLE.r, STEEL);
      });
    },

    lift(c, p) {
      const cage = BALL_Y - p.up * LIFT.travel;
      const weight = 12.5 + p.up * 9;
      for (const [x, y] of [[LIFT.x, cage - 5], [LIFT.weightX, weight - 5]]) {
        c.beginPath();
        c.moveTo(x, 4.4);
        c.lineTo(x, Math.max(4.4, y));
        c.lineWidth = 1;
        c.strokeStyle = INK;
        c.stroke();
        c.lineWidth = 0.5;
        c.strokeStyle = "#e9d3a0";
        c.stroke();
      }
      c.beginPath();
      c.moveTo(LIFT.weightX, 1.4);
      c.lineTo(LIFT.x, 1.4);
      c.lineWidth = 0.6;
      c.strokeStyle = "#e9d3a0";
      c.stroke();
      gear(c, LIFT.weightX, 4.6, 2.9, 8, p.wheel, BRASS);
      gear(c, LIFT.x, 4.6, 2.9, 8, p.wheel, BRASS);
      box(c, LIFT.weightX - 4, weight - 5, 8, 9.5, IRON, 1.2);
      c.fillStyle = BRASS[1];
      c.fillRect(LIFT.weightX - 3.6, weight - 1.6, 7.2, 1.4);
      const b = p.balls[0];
      if (!b || b.x < LIFT.x + 1) ball(c, b);
      // Buồng thang: sàn, hai cột và chốt chặn.
      rod(c, [[LIFT.x - 3.6, cage + R + 0.6], [LIFT.x + 3.6, cage + R + 0.6]], 1.1, COPPER);
      rod(c, [[LIFT.x - 3.4, cage + R], [LIFT.x - 3.4, cage - 3.6], [LIFT.x + 3.4, cage - 3.6], [LIFT.x + 3.4, cage - 2]], 0.6, COPPER);
      if (b && b.x >= LIFT.x + 1) ball(c, b);
    },

    tube(c, p) {
      ball(c, p.balls[0]);
    },

    finish(c, p) {
      ball(c, p.balls[0]);
      c.save();
      c.translate(BELL.x, BELL.y);
      c.save();
      c.rotate(p.clapper);
      rod(c, [[0, 3], [0, 18.6]], 0.7, IRON);
      disc(c, 0, 18.8, 1.9, IRON);
      c.restore();
      c.rotate(p.bell);
      c.beginPath();
      c.moveTo(-1.6, 0.6);
      c.bezierCurveTo(-5.4, 2, -4, 11, -7.4, 16.6);
      c.quadraticCurveTo(0, 18.4, 7.4, 16.6);
      c.bezierCurveTo(4, 11, 5.4, 2, 1.6, 0.6);
      c.closePath();
      c.fillStyle = metal(c, -7, 0, 7, 0, BRASS);
      c.fill();
      edge(c);
      c.beginPath();
      c.moveTo(-5.4, 13.2);
      c.quadraticCurveTo(0, 14.8, 5.4, 13.2);
      c.lineWidth = 0.6;
      c.strokeStyle = BRASS[3];
      c.stroke();
      disc(c, 0, 0, 1.5, COPPER);
      c.restore();
      if (p.ring > 0) {
        for (let i = 0; i < 2; i++) {
          const t = (p.ring * 5 + i * 0.5) % 1;
          c.beginPath();
          c.arc(BELL.x, 15, 9 + (1 - t) * 6, -0.55, 0.55);
          c.moveTo(BELL.x + Math.cos(Math.PI - 0.55) * (9 + (1 - t) * 6), 15 + Math.sin(Math.PI - 0.55) * (9 + (1 - t) * 6));
          c.arc(BELL.x, 15, 9 + (1 - t) * 6, Math.PI - 0.55, Math.PI + 0.55);
          c.lineWidth = 0.9;
          c.strokeStyle = `rgba(255, 226, 140, ${t * Math.min(1, p.ring * 2)})`;
          c.stroke();
        }
      }
      counter(c, p.wheel);
    },
  };

  /** Bộ đếm lượt chạy: ba vòng số lăn như đồng hồ công tơ. */
  function counter(c, value) {
    c.save();
    c.beginPath();
    c.roundRect(38.6, 10.4, 13.6, 10.8, 0.6);
    c.fillStyle = "#f7edcf";
    c.fill();
    c.clip();
    c.font = '700 8.6px Georgia, "Times New Roman", serif';
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (let i = 0; i < 3; i++) {
      const unit = 10 ** (2 - i);
      const whole = Math.floor(value / unit);
      // Hàng chục, hàng trăm chỉ lăn khi hàng dưới sắp qua số 0.
      const low = (value % unit) / unit;
      const f = i === 2 ? value % 1 : clamp((low - (1 - 1 / unit)) * unit, 0, 1);
      const x = 41 + i * 4.5;
      c.fillStyle = "#33200f";
      c.fillText(String(whole % 10), x, 16.2 - ease(f) * 11);
      if (f > 0) c.fillText(String((whole + 1) % 10), x, 27.2 - ease(f) * 11);
    }
    c.fillStyle = "rgba(60, 35, 12, 0.45)";
    for (const x of [43, 47.5]) c.fillRect(x, 10, 0.6, 12);
    const g = c.createLinearGradient(0, 10.4, 0, 21.2);
    g.addColorStop(0, "rgba(60, 35, 12, 0.5)");
    g.addColorStop(0.3, "rgba(60, 35, 12, 0)");
    g.addColorStop(0.7, "rgba(60, 35, 12, 0)");
    g.addColorStop(1, "rgba(60, 35, 12, 0.5)");
    c.fillStyle = g;
    c.fillRect(38, 10, 15, 12);
    c.restore();
    c.beginPath();
    c.roundRect(38.6, 10.4, 13.6, 10.8, 0.6);
    edge(c, 0.6);
  }

  // ---- Hơi nước và tia va chạm ------------------------------------------------------------------

  /** Cụm hơi vẽ sẵn một lần: tâm trắng, rìa hơi sậm để còn thấy trên taskbar sáng. */
  function makePuff(canvas) {
    const n = 64;
    canvas.width = canvas.height = n;
    const c = canvas.getContext("2d");
    const g = c.createRadialGradient(n * 0.44, n * 0.4, 0, n / 2, n / 2, n / 2);
    g.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    g.addColorStop(0.5, "rgba(244, 238, 230, 0.7)");
    g.addColorStop(0.8, "rgba(176, 162, 150, 0.32)");
    g.addColorStop(1, "rgba(150, 135, 122, 0)");
    c.fillStyle = g;
    c.fillRect(0, 0, n, n);
    return canvas;
  }
  function paintPuffs(c, puffs, sprite) {
    for (const q of puffs) {
      const t = q.age / q.life;
      if (t >= 1) continue;
      c.globalAlpha = 0.8 * (1 - t) * Math.min(1, t * 8 + 0.3);
      c.drawImage(sprite, q.x - q.r, q.y - q.r, q.r * 2, q.r * 2);
    }
    c.globalAlpha = 1;
  }
  function paintSparks(c, sparks) {
    for (const s of sparks) {
      const t = s.age / 0.22;
      c.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = s.turn + (i / 5) * TAU;
        const r1 = (1.5 + t * 3) * s.size;
        const r2 = (2.6 + t * 4.4) * s.size;
        c.moveTo(s.x + Math.cos(a) * r1, s.y + Math.sin(a) * r1);
        c.lineTo(s.x + Math.cos(a) * r2, s.y + Math.sin(a) * r2);
      }
      c.lineCap = "round";
      c.lineWidth = 0.9;
      c.strokeStyle = `rgba(255, 214, 96, ${1 - t})`;
      c.stroke();
    }
  }

  /** Biển đồng khắc chữ, dùng cho tên bộ phận và lời nhắc; `x` là mép trái. */
  function plaque(c, text, x, size, font, limit) {
    c.font = `600 ${size}px ${font}`;
    c.textAlign = "left";
    c.textBaseline = "middle";
    const w = c.measureText(text).width + 12;
    const h = Math.max(17, size * 1.35);
    const at = clamp(x, 0.5, Math.max(0.5, limit - w - 0.5));
    const y = 15 - h / 2;
    c.beginPath();
    c.roundRect(at, y, w, h, 2);
    c.fillStyle = "#3a2513";
    c.fill();
    c.lineWidth = 1.1;
    c.strokeStyle = BRASS[1];
    c.stroke();
    c.fillStyle = "#ffeec2";
    c.fillText(text, at + 6, y + h / 2 + size * 0.05);
  }

  globalThis.ChainBrass = {
    H,
    paintBack: (c, part) => BACK[part.type](c, part),
    paintFront,
    paintLive: (c, part) => LIVE[part.type](c, part),
    makePuff, paintPuffs, paintSparks, plaque,
  };
})();
