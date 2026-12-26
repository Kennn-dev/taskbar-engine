// Hình: nền kiểu Bauhaus, dây đàn, và vũ công. Chỉ vẽ, không biết host.
(function () {
  "use strict";
  const TAU = Math.PI * 2;
  const RED = "#d8321f";
  const BLUE = "#2458a6";
  const YELLOW = "#f2b50c";
  const INK = "#171514";
  const CREAM = "#f0e7d3";
  /** Mọi hình vẽ theo ô 32 px chiều cao rồi phóng theo chiều cao thật. */
  const BASE = 32;
  const DANCER_W = 40;
  const KINDS = ["disc", "bars", "pendulum", "rings", "tiles"];

  const THEMES = {
    cream: { paper: CREAM, line: INK, halo: CREAM, mark: INK },
    black: { paper: INK, line: CREAM, halo: INK, mark: CREAM },
    none: { paper: null, line: CREAM, halo: INK, mark: CREAM },
    noneLight: { paper: null, line: INK, halo: CREAM, mark: INK },
  };

  /** Lò xo tắt dần: giá trị đuổi theo đích, có nhún. */
  function spring(value, stiff, damp) {
    return { v: value, to: value, s: 0, stiff, damp };
  }
  function run(p, dt) {
    p.s += ((p.to - p.v) * p.stiff - p.s * p.damp) * dt;
    p.v += p.s * dt;
  }
  const calm = (p, eps) => Math.abs(p.to - p.v) < eps && Math.abs(p.s) < eps * 8;

  function createStage(random = Math.random) {
    let shapes = [];
    let W = 0;
    let H = BASE;
    let k = 1;
    let dancerX = 0;

    // Vũ công: từng khớp một lò xo riêng.
    const d = {
      armL: spring(0.5, 160, 11), armR: spring(0.5, 160, 11),
      elbowL: spring(0.2, 120, 9), elbowR: spring(0.2, 120, 9),
      squat: spring(0, 220, 15), lean: spring(0, 120, 9),
      turn: spring(0, 40, 9), split: spring(0.15, 150, 13), nod: spring(0, 140, 10),
      y: 0, vy: 0, rest: 0, side: 1,
    };
    const joints = ["armL", "armR", "elbowL", "elbowR", "squat", "lean", "turn", "split", "nod"];

    function layout(width, height) {
      const old = shapes;
      W = width;
      H = height;
      k = H / BASE;
      dancerX = W - (DANCER_W / 2) * k;
      const room = W - DANCER_W * k;
      const n = Math.max(1, Math.round(room / (48 * k)));
      shapes = Array.from({ length: n }, (_, i) => ({
        kind: KINDS[i % KINDS.length],
        x: ((i + 0.5) * room) / n,
        a: old[i]?.a ?? 0, va: old[i]?.va ?? 0, e: old[i]?.e ?? 0, t: old[i]?.t ?? 0,
        turn: old[i]?.turn ?? spring(0, 90, 9),
      }));
      return { x0: 6 * k, x1: room - 2 * k };
    }

    /** Một nốt vừa vang ở x: hình ở sau nó nhúc nhích, vũ công múa theo. `high`: 0 trầm – 1 cao. */
    function note(x, loud, high) {
      let near = shapes[0];
      for (const s of shapes) if (Math.abs(s.x - x) < Math.abs(near.x - x)) near = s;
      if (near) {
        near.e = Math.min(1, near.e + 0.35 + 0.65 * loud);
        near.t = 0;
        near.va += (near.va < 0 ? -1 : 1) * (2 + 5 * loud);
        near.turn.to += TAU / 4;
      }
      dance(loud, high);
    }

    function dance(loud, high) {
      d.side = -d.side;
      // Nốt trầm: khuỵu gối, dang chân, tay thấp. Nốt cao: bật nhảy, tay vươn lên.
      const up = -0.5 + 1.9 * high;
      d.armL.to = up + (d.side > 0 ? 0.5 : -0.35);
      d.armR.to = up + (d.side > 0 ? -0.35 : 0.5);
      d.elbowL.to = d.side > 0 ? 0.9 : -0.3;
      d.elbowR.to = d.side > 0 ? -0.3 : 0.9;
      d.squat.to = high < 0.45 ? 0.9 - high : 0;
      d.split.to = 0.25 + 0.75 * (1 - high);
      d.lean.to = d.side * (0.12 + 0.16 * loud);
      d.nod.to = -d.side * 0.5;
      d.turn.to += d.side * (0.8 + 1.4 * loud);
      if (high >= 0.45 && d.y === 0) d.vy = 38 + 34 * high * loud;
      d.rest = 0.55;
    }

    /** Lúc vắng khách: một cử động nhỏ, rồi lại đứng yên. */
    function fidget() {
      const pick = Math.floor(random() * 3);
      if (pick === 0) {
        d.nod.to = random() < 0.5 ? -0.45 : 0.45;
        d.turn.to += 0.9;
      } else if (pick === 1) {
        const arm = random() < 0.5 ? "armL" : "armR";
        d[arm].to = 1.2;
        d.nod.to = arm === "armL" ? -0.3 : 0.3;
      } else {
        d.squat.to = 0.6;
        d.split.to = 0.7;
        d.turn.to -= 1.2;
      }
      d.rest = 0.9;
    }

    function step(dt) {
      for (const s of shapes) {
        s.t += dt;
        s.a += s.va * dt;
        s.va *= Math.exp(-1.6 * dt);
        if (Math.abs(s.va) < 0.04) s.va = 0;
        s.e *= Math.exp(-1.9 * dt);
        if (s.e < 0.015) s.e = 0;
        run(s.turn, dt);
        if (calm(s.turn, 0.004)) [s.turn.v, s.turn.s] = [s.turn.to, 0];
      }
      for (const j of joints) run(d[j], dt);
      if (d.vy !== 0 || d.y > 0) {
        d.y += d.vy * dt;
        d.vy -= 260 * dt;
        if (d.y <= 0) {
          d.y = d.vy = 0;
          d.squat.s += 6; // chạm đất thì nhún
        }
      }
      if (d.rest > 0 && (d.rest -= dt) <= 0) {
        d.rest = 0;
        d.armL.to = d.armR.to = 0.5;
        d.elbowL.to = d.elbowR.to = 0.2;
        d.squat.to = d.lean.to = d.nod.to = 0;
        d.split.to = 0.15;
      }
    }

    const busy = () =>
      d.rest > 0 || d.y > 0 || d.vy !== 0 || joints.some((j) => !calm(d[j], 0.01)) ||
      shapes.some((s) => s.e > 0 || s.va !== 0 || s.turn.v !== s.turn.to);

    // ---- vẽ ----

    const DRAW = {
      disc(c, s, t) {
        c.rotate(-0.6 + s.a);
        half(c, 13, 0, RED);
        half(c, 13, Math.PI, t.mark);
        dot(c, 0, 0, 4.5, t.halo);
        dot(c, 7.5, 0, 1.8, t.halo);
      },
      bars(c, s, t) {
        [[20, BLUE], [13, YELLOW], [25, t.mark], [16, RED], [9, BLUE]].forEach(([h, color], i) => {
          const hop = s.e * 8 * Math.sin(s.t * 13 - i * 1.1);
          c.fillStyle = color;
          c.fillRect(-15 + i * 6.2, 16 - h - hop, 4.6, h + hop + 1);
        });
      },
      pendulum(c, s, t) {
        c.translate(0, -16);
        c.rotate(0.6 * s.e * Math.sin(s.t * 7));
        c.fillStyle = YELLOW;
        poly(c, [[0, 0], [15, 25], [-15, 25]]);
        c.rotate(0.35 * s.e * Math.sin(s.t * 7 - 0.9));
        dot(c, 0, 20, 5.5, RED);
      },
      rings(c, s, t) {
        c.translate(0, 13);
        [[21, BLUE], [15, t.halo], [10.5, RED], [5, t.mark]].forEach(([r, color], i) => {
          c.save();
          c.rotate((i % 2 ? -1 : 1) * 0.5 * s.e * Math.sin(s.t * 8 - i * 0.7));
          half(c, r, Math.PI, color);
          c.restore();
        });
      },
      tiles(c, s, t) {
        c.fillStyle = BLUE;
        c.fillRect(-13, -13, 13, 13);
        c.fillStyle = t.mark;
        c.fillRect(0, 0, 13, 13);
        c.save();
        c.translate(6.5, -6.5);
        c.rotate(s.turn.v);
        quarter(c, 13, YELLOW);
        c.restore();
        c.save();
        c.translate(-6.5, 6.5);
        c.rotate(-s.turn.v);
        quarter(c, 13, RED);
        c.restore();
      },
    };

    function half(c, r, from, color) {
      c.fillStyle = color;
      c.beginPath();
      c.arc(0, 0, r, from, from + Math.PI);
      c.fill();
    }
    /** Một phần tư hình tròn nằm vừa ô vuông cạnh `size`, tâm ô ở gốc. */
    function quarter(c, size, color) {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(-size / 2, size / 2);
      c.arc(-size / 2, size / 2, size, -Math.PI / 2, 0);
      c.fill();
    }
    function dot(c, x, y, r, color) {
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.fill();
    }
    function poly(c, points) {
      c.beginPath();
      for (const [x, y] of points) c.lineTo(x, y);
      c.closePath();
      c.fill();
    }

    /** Vũ công theo kiểu "Ba lê tam tấu": đầu tròn, váy đĩa, chân tay que có khớp cầu. */
    function dancer(c, t) {
      c.save();
      c.translate(dancerX, H);
      c.scale(k, k);
      // Phông tròn và sàn.
      dot(c, 0, -15, 14.5, YELLOW);
      c.fillStyle = t.mark;
      c.fillRect(-18, -2, 36, 2);

      const sq = Math.max(-0.4, d.squat.v);
      const hip = -10.5 + sq * 3.2 - d.y * 0.32;
      const foot = -2.6 - Math.min(3.4, d.y * 0.4);
      const split = Math.max(0, d.split.v) * 7;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.strokeStyle = INK;
      c.lineWidth = 1.5;
      for (const side of [-1, 1]) {
        const fx = side * (1.8 + split);
        c.beginPath();
        c.moveTo(side * 1.4, hip);
        c.lineTo(side * (2.4 + split * 0.75 + Math.max(0, sq) * 2), (hip + foot) / 2);
        c.lineTo(fx, foot);
        c.stroke();
        dot(c, fx, foot, 1.5, RED);
      }

      c.translate(0, hip);
      c.rotate(d.lean.v);
      // Tay: vai → khuỷu → bàn tay.
      for (const [side, arm, elbow] of [[-1, d.armL.v, d.elbowL.v], [1, d.armR.v, d.elbowR.v]]) {
        const a = 1.1 - arm * 1.15; // 0 = ngang vai, dương = buông xuống
        const ex = side * (2 + 5 * Math.cos(a));
        const ey = -7.6 + 5 * Math.sin(a);
        const b = a - elbow;
        const hx = ex + side * 4.6 * Math.cos(b);
        const hy = ey + 4.6 * Math.sin(b);
        c.strokeStyle = INK;
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(side * 1.5, -7.6);
        c.lineTo(ex, ey);
        c.lineTo(hx, hy);
        c.stroke();
        dot(c, hx, hy, 1.6, BLUE);
      }
      // Thân: tam giác ngược.
      c.fillStyle = RED;
      poly(c, [[-3.4, -8.8], [3.4, -8.8], [0, -1]]);
      // Váy: ba đĩa nghiêng theo góc xoay, mỗi đĩa trễ hơn đĩa trên một chút.
      [[4.6, -3.2, CREAM], [7.4, -1.2, BLUE], [9.6, 1, INK]].forEach(([r, y, color], i) => {
        const wave = Math.sin(d.turn.v * 2 - i * 0.8) * Math.min(1, Math.abs(d.turn.s) / 3) * 0.32;
        c.save();
        c.translate(0, y);
        c.rotate(wave - d.lean.v * 0.6);
        c.fillStyle = color;
        c.beginPath();
        c.ellipse(0, 0, r, 1.5 + Math.abs(wave) * 2, 0, 0, TAU);
        c.fill();
        c.restore();
      });
      // Đầu: quả cầu hai màu, đường chia trượt đi khi xoay người.
      c.translate(0, -12);
      c.rotate(d.nod.v * 0.5);
      dot(c, 0, 0, 3.9, CREAM);
      const face = Math.cos(d.turn.v + 1.15);
      c.fillStyle = INK;
      c.beginPath();
      c.arc(0, 0, 3.9, -Math.PI / 2, Math.PI / 2);
      c.ellipse(0, 0, 3.9 * Math.abs(face), 3.9, 0, Math.PI / 2, -Math.PI / 2, face < 0);
      c.fill();
      dot(c, 0, -4.6, 1.4, RED);
      c.restore();
    }

    function strings(c, board, isRoot, t) {
      const n = 12;
      const h = board.height;
      const top = 3.5 * k;
      const end = h - 3.5 * k;
      for (const s of board.list) {
        const w = (2.5 - 1.5 * board.high(s)) * Math.sqrt(k);
        const path = (extra) => {
          for (let j = 0; j <= n; j++) {
            const u = j / n;
            const y = top + (end - top) * u;
            const x = board.xAt(s, y) + board.offset(s, u) * (extra === undefined ? 1 : 0) + (extra ?? 0) * Math.sin(Math.PI * u);
            c.lineTo(x, y);
          }
        };
        const b = board.blur(s);
        if (b > 0.6) {
          // Vệt mờ hình thoi: vùng dây quét qua khi rung.
          c.globalAlpha = 0.28;
          c.fillStyle = t.line;
          c.beginPath();
          path(b);
          for (let j = n; j >= 0; j--) {
            const u = j / n;
            const y = top + (end - top) * u;
            c.lineTo(board.xAt(s, y) - b * Math.sin(Math.PI * u), y);
          }
          c.fill();
          c.globalAlpha = 1;
        }
        c.lineCap = "round";
        c.beginPath();
        path();
        c.strokeStyle = t.halo;
        c.lineWidth = w + 1.8;
        c.stroke();
        c.strokeStyle = t.line;
        c.lineWidth = w;
        c.stroke();
        // Chốt: nốt chủ là chấm đỏ to, để biết quãng tám bắt đầu ở đâu.
        const root = isRoot(s.i);
        for (const y of [top, end]) {
          dot(c, board.xAt(s, y), y, (root ? 3.2 : 2.1) * Math.sqrt(k), t.halo);
          dot(c, board.xAt(s, y), y, (root ? 2.5 : 1.5) * Math.sqrt(k), root ? RED : t.line);
        }
      }
    }

    /** Loa gạch chéo: gảy mà app đang tắt tiếng. */
    function muted(c, t) {
      c.save();
      c.translate(dancerX - 27 * k, H / 2);
      c.scale(k, k);
      dot(c, 0, 0, 9.5, RED);
      c.fillStyle = CREAM;
      c.fillRect(-5, -2, 3, 4);
      poly(c, [[-3, -2], [1.5, -5], [1.5, 5], [-3, 2]]);
      c.strokeStyle = CREAM;
      c.lineWidth = 1.6;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(3, -2);
      c.lineTo(6.4, 2);
      c.moveTo(6.4, -2);
      c.lineTo(3, 2);
      c.stroke();
      c.restore();
    }

    function draw(c, board, { theme, isRoot, mute }) {
      const t = THEMES[theme] ?? THEMES.cream;
      if (t.paper) {
        c.fillStyle = t.paper;
        c.fillRect(0, 0, W, H);
      }
      for (const s of shapes) {
        c.save();
        c.translate(s.x, H / 2);
        c.scale(k, k);
        DRAW[s.kind](c, s, t);
        c.restore();
      }
      dancer(c, t);
      strings(c, board, isRoot, t);
      if (mute) muted(c, t);
    }

    return {
      layout, note, fidget, step, draw,
      get busy() { return busy(); },
      onDancer: (x) => x >= dancerX - (DANCER_W / 2) * k,
      dancer: d,
      get shapes() { return shapes; },
    };
  }

  globalThis.StringStage = { createStage, THEMES };
})();
