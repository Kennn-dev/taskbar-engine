// Người trong bưu điện: nhân viên đóng dấu sau bàn, người bẻ ghi, ông loa. Vẽ bằng mảng phẳng, khớp nối riêng.
(function () {
  "use strict";
  const TAU = Math.PI * 2;
  const { sin, cos, hypot, atan2, acos, max, min, abs } = Math;
  const ease = (x) => ((x = max(0, min(1, x))), x * x * (3 - 2 * x));
  const mix = (a, b, k) => a + (b - a) * k;

  /** Khớp giữa của tay hay chân hai khúc dài `l`; `bend` chọn phía gập. */
  function joint(ax, ay, bx, by, l, bend) {
    const d = min(hypot(bx - ax, by - ay), l * 2 - 0.01);
    const a = atan2(by - ay, bx - ax) + bend * acos(max(-1, min(1, d / (2 * l))));
    return [ax + cos(a) * l, ay + sin(a) * l];
  }

  function limb(g, ax, ay, bx, by, l, bend, w, color) {
    const far = hypot(bx - ax, by - ay);
    if (far > l * 2) [bx, by] = [ax + ((bx - ax) * l * 2) / far, ay + ((by - ay) * l * 2) / far];
    const [kx, ky] = joint(ax, ay, bx, by, l, bend);
    g.strokeStyle = color;
    g.lineWidth = w;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(kx, ky);
    g.lineTo(bx, by);
    g.stroke();
    return [bx, by];
  }

  function poly(g, color, ...pts) {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) g[i ? "lineTo" : "moveTo"](pts[i], pts[i + 1]);
    g.closePath();
    g.fill();
  }
  function dot(g, color, x, y, r) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }

  // Mỗi người một dáng, một cái mũ, một thói quen lúc rảnh.
  const CREW = [
    { hat: "cap", wide: 6.4, tall: 0, nose: 2.4, habit: "tea" },
    { hat: "bun", wide: 5.6, tall: 0.6, nose: 1.7, habit: "letter" },
    { hat: "bald", wide: 7.6, tall: -0.8, nose: 2.6, habit: "doze", moustache: true },
    { hat: "scarf", wide: 6, tall: 0.2, nose: 1.8, habit: "drum" },
    { hat: "visor", wide: 5.4, tall: 1, nose: 3, habit: "polish", glasses: true },
  ];

  function hat(g, who, c) {
    switch (who.hat) {
      case "cap":
        poly(g, c.cloth, -3.9, -1.3, -3.6, -4.2, 3.6, -5, 4.1, -1.6);
        poly(g, c.trim, -6, -0.6, -3.7, -2.1, 4.1, -2.1, 4.1, -1.1);
        break;
      case "bun":
        g.fillStyle = c.hair;
        g.beginPath();
        g.arc(0.5, -0.8, 4.1, Math.PI * 1.02, TAU + 0.9);
        g.fill();
        dot(g, c.hair, 4.1, -3.4, 2.1);
        break;
      case "bald":
        poly(g, c.hair, 1.4, -2, 3.9, -2, 3.8, 2.4, 2, 2.4);
        break;
      case "scarf":
        g.fillStyle = c.trim;
        g.beginPath();
        g.arc(0.3, -0.6, 4.2, Math.PI * 0.98, TAU + 1);
        g.fill();
        poly(g, c.trim, 3, 1.4, 6.6, 1.2, 5.4, 4.2);
        break;
      default:
        g.fillStyle = c.hair;
        g.beginPath();
        g.arc(0.4, -0.6, 4, Math.PI * 1.05, TAU + 0.6);
        g.fill();
        poly(g, c.trim, -7, -1.4, -3.6, -2.7, 4, -2.7, 4, -1.5);
    }
  }

  /** Đầu nhìn nghiêng sang trái, gốc ở tâm sọ. `mouth` 0 ngậm … 1 há. */
  function head(g, who, c, { shut = false, mouth = 0, brow = 0 } = {}) {
    dot(g, c.face, 0, 0, 3.7);
    poly(g, c.face, -3.2, -1.2, -3.2 - who.nose, 1.1, -2.6, 1.5);
    poly(g, c.face, -3.3, 1, -2.8, 4, 1.6, 4, 2.4, 1.6);
    poly(g, c.shade, 1.6, 3.9, 0.2, 1.4, 2.6, -1.8, 3.8, 0.6, 2.4, 3.2);
    hat(g, who, c);
    g.strokeStyle = c.line;
    g.lineCap = "butt";
    g.lineWidth = 1;
    g.beginPath();
    if (shut) {
      g.moveTo(-2.9, 0.1);
      g.lineTo(-1.1, 0.1);
    } else {
      g.moveTo(-2.1, -0.8);
      g.lineTo(-2.1, 0.7);
    }
    g.stroke();
    if (brow) {
      g.beginPath();
      g.moveTo(-3.4, -1.9 + max(0, brow) * 1.1);
      g.lineTo(-0.8, -1.9 - brow * 0.9);
      g.stroke();
    }
    if (who.glasses) {
      g.lineWidth = 0.7;
      g.beginPath();
      g.arc(-2.1, 0, 1.7, 0, TAU);
      g.moveTo(-0.4, -0.2);
      g.lineTo(2.4, -0.6);
      g.stroke();
    }
    if (who.moustache) poly(g, c.line, -4.6, 1.9, -2.2, 1.5, -1.2, 2.9, -3.6, 2.8);
    if (mouth > 0.05) {
      g.fillStyle = c.line;
      g.beginPath();
      g.ellipse(-2.6, 2.9, 0.9, 0.4 + mouth, 0, 0, TAU);
      g.fill();
    }
  }

  function stampTool(g, c, x, y, tilt) {
    g.save();
    g.translate(x, y);
    g.rotate(tilt);
    g.fillStyle = c.tool;
    g.fillRect(-0.9, -2.2, 1.8, 3.4);
    dot(g, c.tool, 0, -2.4, 1.5);
    g.fillStyle = c.trim;
    g.fillRect(-2.7, 1, 5.4, 2);
    g.restore();
  }

  /**
   * Nhân viên thứ `i`, ngồi sau bàn, gốc ở giữa mép bàn. `target` là chỗ đặt viên ống (so với gốc).
   * `d` là trạng thái bàn trong office.js; `coming` là có viên ống đang rơi xuống bàn này.
   */
  function drawClerk(g, i, d, c, { t, target, coming, times }) {
    const who = CREW[i % CREW.length];
    const phase = t + i * 3.7;
    const sway = sin(phase * 1.3) * 0.35;
    let hx = -0.4 + sway;
    let hy = -11 - who.tall + sin(phase * 2.1) * 0.2;
    let tilt = sway * 0.05;
    let face = { shut: phase % 4.3 < 0.13 };
    const lift = [-6.5, -9.5];
    let right = [-6.5, -1.6]; // tay cầm dấu
    let left = [5.5, -0.6];
    let tool = 0.1;
    let extra = null;
    const j = d.job;

    if (j) {
      const near = times.hits.reduce((a, h) => (abs(h - j.t) < abs(a - j.t) ? h : a));
      const u = j.t - near;
      // Giơ dấu lên, dừng một thoáng rồi đập xuống thật nhanh.
      const down = u < -0.3 ? ease((j.t - 0.05) / 0.2) * 0 : u < -0.09 ? 0 : u < 0 ? (u + 0.09) / 0.09 : u < 0.1 ? 1 : 1 - ease((u - 0.1) / 0.18);
      const ready = ease(j.t / 0.25) * (1 - ease((j.t - times.fly) / 0.2));
      right = [mix(-6.5, mix(lift[0], target[0], down), ready), mix(-1.6, mix(lift[1], target[1] - 3, down), ready)];
      hx -= down * 1.6 * ready + ready * 0.8;
      hy += down * 1.5 * ready;
      tilt -= 0.12 * ready + down * 0.12;
      face = j.right ? { brow: 0 } : { brow: 1, mouth: j.t > 0.9 ? 0.5 : 0 };
      if (!j.right && j.t < 1) {
        hx += sin(j.t * 22) * 0.9; // lắc đầu
        left = [4.5, -7];
      }
      if (j.t > times.fly) {
        // Tay kia hất lá thư sang bao, hay gạt viên nhầm xuống cửa sập.
        const k = ease((j.t - times.fly) / 0.3);
        left = j.right ? [mix(-6, 9, k), mix(-3, -6.5, sin(k * Math.PI))] : left;
        if (!j.right) right = [mix(-6, target[0] - 3, sin(k * Math.PI)), -2.2];
      }
    } else if (d.cheer > 0) {
      const w = sin(t * 16);
      right = [-6.5 + w, -14];
      left = [6.5 + w, -13.5];
      hy -= abs(sin(t * 8)) * 1.2;
      face = { mouth: 1, shut: true };
      tool = 0.5 + w * 0.3;
    } else if (d.sulk > 0) {
      face = { brow: 1 };
      right = [-4, -3];
      left = [3, -3];
      hy += 0.6;
    } else if (coming) {
      tilt = 0.22; // ngước nhìn ống
      hx += 0.8;
      right = [-6.8, -5];
      face = { brow: -0.6 };
    } else {
      const loop = (phase % 7) / 7;
      const up = ease((loop - 0.45) / 0.1) * (1 - ease((loop - 0.72) / 0.1));
      if (who.habit === "tea") {
        left = [mix(5.5, -3.6, up), mix(-1.6, -7.4, up)];
        tilt += up * 0.3;
        extra = () => {
          g.fillStyle = c.paper;
          g.fillRect(left[0] - 1.8, left[1] - 2, 3.4, 2.8);
        };
      } else if (who.habit === "letter") {
        left = [-3.5, -4.2 - up];
        right = [-8.5, -4 - up];
        tilt -= 0.16;
        face.brow = up > 0.5 ? -1 : 0;
        extra = () => poly(g, c.paper, left[0] - 6.4, left[1] - 3, left[0] - 0.6, left[1] - 3.6, left[0] + 0.2, left[1] + 1.4, left[0] - 5.6, left[1] + 2);
      } else if (who.habit === "doze") {
        const sag = 0.5 + 0.5 * sin(phase * 0.9);
        hy += 1 + sag * 1.6;
        hx -= sag * 1.4;
        tilt -= 0.15 + sag * 0.3;
        face = { shut: true };
      } else if (who.habit === "drum") {
        const beat = loop > 0.4 ? abs(sin(phase * 9)) : 0;
        left = [6, -0.4 - beat * 1.8];
        tilt += loop > 0.4 ? sin(phase * 9) * 0.1 : 0;
      } else {
        right = [-5, -5];
        left = [-3 + sin(phase * 8) * 1.4, -5.6];
        tilt -= 0.2;
        tool = 1.3;
      }
    }

    // Người
    limb(g, who.wide - 1.4, -5.6, left[0], left[1], 5, d.cheer > 0 && !j ? -1 : 1, 2.7, c.sleeve);
    poly(g, c.cloth, -who.wide, 0.5, -who.wide + 0.8, -5.4, -2, -7.2, 2.6, -7.2, who.wide - 0.6, -5.6, who.wide, 0.5);
    poly(g, c.paper, -3.6, -7, 0.6, -7, -2.2, -3.4);
    poly(g, c.trim, -2.6, -6.6, -1.2, -6.6, -1.6, -2.6, -2.8, -3.4);
    g.save();
    g.translate(hx, hy);
    g.rotate(tilt);
    head(g, who, c, face);
    g.restore();
    dot(g, c.face, ...left, 1.4);
    extra?.();
    const end = limb(g, -who.wide + 1.6, -5, right[0], right[1], 6.4, 1, 2.7, c.sleeve);
    if (who.habit !== "letter" || j || coming || d.cheer > 0 || d.sulk > 0) stampTool(g, c, end[0], end[1], tool);
    dot(g, c.face, ...end, 1.4);
  }

  /** Người bẻ ghi: đi, kéo cần, hoặc ngồi thùng đọc báo. Gốc ở mặt đất. `lever` là đầu cần so với gốc. */
  function drawSwitchman(g, h, c, t, lever) {
    g.save();
    g.scale(h.dir, 1);
    const L = 3.7;
    if (h.state === "read") {
      const page = sin(t * 0.8) > 0.96 ? 1 : 0;
      g.fillStyle = c.line;
      g.fillRect(-4.4, -5, 6.4, 5);
      limb(g, -1, -5.6, 4.4, -0.4, L, -1, 2.2, c.cloth);
      limb(g, -1, -5.6, 3, -0.4, L, -1, 2.2, c.cloth);
      poly(g, c.cloth, -2.8, -5, -2.2, -11, 1.2, -11, 1, -5);
      small(g, c, -0.2, -13.2, -0.08);
      limb(g, -0.6, -10, 4, -8.4, 2.9, 1, 1.8, c.cloth);
      poly(g, c.paper, 3.2, -12.4, 8.2 - page * 2, -13, 8.4 - page * 2, -6.6, 3.4, -6);
      g.fillStyle = c.line;
      for (let k = 0; k < 3; k++) g.fillRect(4.4, -11.2 + k * 1.7, 2.8 - page, 0.7);
    } else {
      const walking = h.state === "walk";
      const p = h.walked / 2.5;
      const pull = h.state === "pull" ? ease(h.t / 0.3) * (1 - ease((h.t - 0.5) / 0.2)) : 0;
      const bob = walking ? abs(sin(p)) * 0.7 : pull * 1.6;
      const hip = -6.4 + bob;
      const lean = walking ? 0.8 : -pull * 1.6;
      for (const s of [0, Math.PI]) {
        const fx = walking ? sin(p + s) * 3 : (s ? 1.6 : -1.6) + pull * (s ? 1.4 : -1.4);
        const fy = walking ? min(0, -cos(p + s) * 1.6) : 0;
        limb(g, 0, hip, fx, -0.6 + fy, L, -1, 2.2, c.line);
      }
      const sh = hip - 5;
      const swing = walking ? sin(p) * 2.6 : sin(t * 1.4) * 0.3;
      limb(g, lean, sh + 0.6, lean - swing, hip + 0.4, 2.9, 1, 1.8, c.cloth);
      poly(g, c.cloth, -2, hip + 0.8, lean - 2.2, sh - 0.4, lean + 1.8, sh - 0.4, 1.9, hip + 0.8);
      small(g, c, lean + 0.2, sh - 2.7, walking ? 0.05 : -pull * 0.2);
      if (pull > 0 && lever) limb(g, lean, sh + 0.6, lever[0] * h.dir, lever[1], 4.4, 1, 1.8, c.cloth);
      else limb(g, lean, sh + 0.6, lean + swing + 0.6, hip + 0.4, 2.9, -1, 1.8, c.cloth);
    }
    g.restore();
  }
  function small(g, c, x, y, tilt) {
    g.save();
    g.translate(x, y);
    g.rotate(tilt);
    dot(g, c.face, 0, 0, 2.4);
    poly(g, c.face, 1.8, -0.6, 3.6, 0.8, 1.6, 1.1);
    poly(g, c.line, -2.7, -0.6, -2.3, -2.7, 2, -3, 4.2, -0.9);
    g.restore();
  }

  /** Ông loa nhìn nghiêng sang phải, gốc ở khóe miệng. `shout` 0–1. */
  function drawCaller(g, c, shout, t) {
    const open = 0.8 + shout * (2.4 + sin(t * 26) * 0.7);
    g.save();
    g.translate(-shout * 0.6, 0);
    poly(g, c.cloth, -24, 14, -19, 6.6, -9, 5, -4, 14); // vai
    // Mặt: trán, sống mũi, môi trên, môi dưới, cằm
    poly(g, c.face, -13, 12, -13.4, -4, -5, -11, -1.4, -8, -0.8, -5.2, 3.6, -2.2, 0.6, -1.5, 1.4, -0.5, 0, -open * 0.25, -3, 0, -0.4, open, 0.7, open + 1, -0.8, open + 2, -0.6, open + 4.2, -5, open + 5.4, -7, 12);
    poly(g, c.shade, -13, 12, -13.4, -4, -9.4, -7, -8.6, 0, -4.4, open + 5.2, -7, 12);
    poly(g, c.line, -3.4, 0, 0.6, -open * 0.25, 0, open);
    poly(g, c.line, -10.6, -3.6, -8.4, -4.2, -8, -0.6, -9.8, 0.6); // tóc mai
    // Mũ lưỡi trai
    poly(g, c.hat, -14.8, -3.4, -13.4, -11.4, -4, -14.6, 1.2, -9.8, -1.6, -7, -9, -5);
    poly(g, c.hat, -4, -8.4, 1, -10.2, 6, -6.8, -1.6, -6.4);
    dot(g, c.trim, -4.8, -10.8, 1.4);
    g.strokeStyle = c.line;
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(-2.6, -4.7);
    g.lineTo(-2.6, -2.9);
    g.stroke();
    g.restore();
  }

  globalThis.PostPeople = { drawClerk, drawSwitchman, drawCaller, poly, dot, ease, mix };
})();
