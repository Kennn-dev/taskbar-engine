// Con rối và đạo cụ, vẽ theo lối in ván khắc Đông Hồ: mảng màu phẳng in lệch nhẹ so với nét đen.
// Mỗi con là nhiều khúc rời xoay quanh khớp. Gốc toạ độ của con rối nằm ở mặt nước, y âm là lên trên.
(function () {
  "use strict";
  const TAU = Math.PI * 2;

  // Màu của tranh Đông Hồ: than lá tre, sỏi son, hoa hoè, lá chàm, vỏ điệp.
  const C = { k: "#221c17", red: "#c63f28", yellow: "#e9ae34", green: "#5b8f55", blue: "#2f5d7c", white: "#fdf6e3", brown: "#94603a", skin: "#f4cf9f", pink: "#e58a72" };
  /** Bản màu lệch bản nét chừng này. */
  const SLIP = 0.45;

  /** In một mảng: màu trước (hơi lệch), nét đen sau. */
  function print(ctx, color, path, w = 0.8) {
    ctx.beginPath();
    path(ctx);
    if (color) {
      ctx.save();
      ctx.translate(SLIP, SLIP * 0.7);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
    }
    if (w) {
      ctx.lineWidth = w;
      ctx.strokeStyle = C.k;
      ctx.stroke();
    }
  }
  const poly = (...pts) => (c) => {
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
  };
  const oval = (x, y, a, b, r = 0) => (c) => c.ellipse(x, y, a, b, r, 0, TAU);
  function dot(ctx, x, y, r, color = C.k) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function line(ctx, pts, w, color = C.k) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  /** Khúc tay chân: nét đen dày rồi màu đè lên. */
  function limb(ctx, pts, w, color) {
    line(ctx, pts, w + 1.3);
    line(ctx, pts, w, color);
  }
  function at(ctx, x, y, angle, draw, flip = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(flip, 1);
    draw();
    ctx.restore();
  }

  /** Khuỷu tay giữa vai và bàn tay, hai khúc dài bằng nhau. */
  function elbow([ax, ay], [bx, by], half, bend) {
    const dx = bx - ax;
    const dy = by - ay;
    const d = Math.min(half * 2 - 0.01, Math.hypot(dx, dy) || 0.01);
    const k = d / (Math.hypot(dx, dy) || 0.01);
    const h = Math.sqrt(half * half - (d / 2) ** 2) * bend;
    const end = [ax + dx * k, ay + dy * k];
    return [[ax + (dx * k) / 2 - (dy * k * h) / d, ay + (dy * k) / 2 + (dx * k * h) / d], end];
  }

  // ---- Người --------------------------------------------------------------------

  const DRESS = {
    teu: { shirt: C.red, arm: C.skin, belly: true },
    farmer: { shirt: C.brown, arm: C.brown, hat: "cone" },
    woman: { shirt: C.red, arm: C.skin, skirt: C.k, hat: "scarf" },
    planter: { shirt: C.green, arm: C.green, skirt: C.k, hat: "cone" },
    elder: { shirt: C.blue, arm: C.blue, hat: "turban", beard: true },
    king: { shirt: C.yellow, arm: C.yellow, hat: "crown", beard: true },
    guard: { shirt: C.green, arm: C.green, hat: "band" },
    red: { shirt: C.skin, arm: C.skin, belt: C.red, hat: "band" },
    blue: { shirt: C.skin, arm: C.skin, belt: C.blue, hat: "tuft" },
    boy: { shirt: C.red, arm: C.skin, hat: "tufts" },
  };

  function face(ctx, a, dress) {
    const look = 1 + (a.look ?? 0);
    print(ctx, C.skin, oval(0, 0, 3.7, 3.8));
    dot(ctx, look + 1.2, 1.1, 0.75, C.pink);
    dot(ctx, look - 2.6, 1.1, 0.75, C.pink);
    const blink = a.blink ? 0.12 : 0.55;
    for (const x of [look - 1.4, look + 1.1]) {
      ctx.beginPath();
      ctx.ellipse(x, -0.6, 0.5, blink, 0, 0, TAU);
      ctx.fillStyle = C.k;
      ctx.fill();
    }
    const mouth = a.mouth ?? 0;
    ctx.beginPath();
    ctx.ellipse(look - 0.2, 1.7, 1.1, 0.3 + mouth * 1.1, 0, 0, Math.PI + (mouth > 0.1 ? TAU / 2 : 0));
    ctx.fillStyle = mouth > 0.1 ? C.red : C.k;
    ctx.fill();
    if (dress.beard) print(ctx, a.kind === "king" ? C.k : C.white, poly([look - 1.4, 2.6], [look + 1.2, 2.6], [look + 0.2, 6]), 0.5);
    switch (dress.hat) {
      case "cone":
        print(ctx, C.yellow, poly([-5.8, -1.6], [0, -6.8], [5.8, -1.6]));
        line(ctx, [[-2.6, -1.8], [0, -6.4], [2.6, -1.8]], 0.4);
        break;
      case "scarf":
        print(ctx, C.k, (c) => { c.arc(0, -0.4, 4, Math.PI * 0.95, Math.PI * 2.02); c.lineTo(0, -2.2); c.closePath(); });
        break;
      case "turban":
        print(ctx, C.k, oval(0, -2.8, 3.9, 1.5));
        break;
      case "crown":
        print(ctx, C.red, poly([-3.6, -2], [-4.4, -5], [-1.6, -4.2], [0, -7], [1.6, -4.2], [4.4, -5], [3.6, -2]));
        dot(ctx, 0, -4, 0.7, C.yellow);
        break;
      case "band":
        dot(ctx, 0, -3.9, 1.3);
        print(ctx, C.red, poly([-3.7, -1.6], [-3.3, -3], [3.3, -3], [3.7, -1.6]), 0.5);
        break;
      case "tuft":
        print(ctx, C.k, (c) => c.arc(0, -0.8, 3.7, Math.PI * 1.1, Math.PI * 1.9));
        dot(ctx, 0, -4.4, 1.2);
        break;
      default: // Tễu và trẻ chăn trâu: hai trái đào
        dot(ctx, -2.7, -3.2, 1.5);
        dot(ctx, 2.7, -3.2, 1.5);
    }
  }

  /**
   * Người đứng ở mặt nước. `hands`: hai bàn tay so với vai giữa (0, -11.5) — [tay sau, tay trước].
   * `prop(ctx, tay)` vẽ đạo cụ ở tay trước.
   */
  function person(ctx, a) {
    const dress = DRESS[a.dress];
    const [back, front] = a.hands ?? [[-3.5, 5], [3.5, 5]];
    const sway = a.lean ?? 0;
    const arm = (from, to, bend) => {
      const s = [from, -11];
      const [e, h] = elbow(s, [to[0], to[1] - 11.5], 3.6, to[1] < 0 && to[0] * from > 0 ? -bend : bend); // giơ tay thì khuỷu bật ra ngoài
      limb(ctx, [s, e, h], 1.7, dress.arm);
      dot(ctx, ...h, 1.15);
      dot(ctx, ...h, 0.75, C.skin);
      return h;
    };
    ctx.save();
    ctx.rotate(sway);
    a.backProp?.(ctx);
    arm(-2.4, back, 1);
    for (const x of [-2, 2]) print(ctx, C.skin, oval(x, 5.6, 1.5, 1.1), 0.6);
    const skirt = dress.skirt ?? dress.shirt;
    print(ctx, skirt, poly([-2.8, -6], [2.8, -6], [4.6, 5], [-4.6, 5]));
    print(ctx, dress.shirt, poly([-2.5, -12.6], [2.5, -12.6], [3.5, -5.2], [-3.5, -5.2]));
    if (dress.belly) {
      print(ctx, C.skin, oval(0.4, -8.4, 2.3, 3), 0.5);
      dot(ctx, 0.9, -7.4, 0.4);
      print(ctx, C.yellow, poly([-3.6, -5.6], [3.6, -5.6], [3.8, -4.2], [-3.8, -4.2]), 0.5);
    } else if (dress.belt) print(ctx, dress.belt, poly([-3.5, -5.6], [3.5, -5.6], [4.6, 5], [-4.6, 5]));
    else line(ctx, [[0.6, -12.4], [0.9, -5.4]], 0.5);
    at(ctx, 0, -15.6, a.head ?? 0, () => face(ctx, a, dress));
    const h = arm(2.4, front, -1);
    a.prop?.(ctx, h);
    ctx.restore();
  }

  // ---- Đạo cụ --------------------------------------------------------------------

  const props = {
    /** Quạt mo xoè ra theo `open` 0–1. */
    fan: (open, angle = -0.6) => (ctx, [x, y]) => at(ctx, x, y, angle, () => {
      const half = 0.25 + open * 0.9;
      print(ctx, C.yellow, (c) => { c.moveTo(0, 0); c.arc(0, 0, 6, -Math.PI / 2 - half, -Math.PI / 2 + half); c.closePath(); });
      for (let i = -1; i <= 1; i++) line(ctx, [[0, 0], [Math.sin(i * half * 0.55) * 5.8, -Math.cos(i * half * 0.55) * 5.8]], 0.4);
    }),
    stick: (angle, len = 9, w = 0.9) => (ctx, [x, y]) => at(ctx, x, y, angle, () => line(ctx, [[0, 2], [0, -len]], w)),
    sword: (angle) => (ctx, [x, y]) => at(ctx, x, y, angle, () => {
      print(ctx, C.white, poly([-0.8, 0], [0.8, 0], [0.8, -8], [0, -10.5], [-0.8, -8]), 0.6);
      line(ctx, [[-2, 0], [2, 0]], 1.4, C.red);
    }),
    /** Nơm úp ếch. */
    trap: (angle) => (ctx, [x, y]) => at(ctx, x, y, angle, () => {
      print(ctx, C.yellow, poly([-1.4, -1], [1.4, -1], [4.2, 7], [-4.2, 7]));
      for (const k of [-0.5, 0, 0.5]) line(ctx, [[k * 2, -1], [k * 5.6, 7]], 0.4);
      line(ctx, [[-2.8, 3], [2.8, 3]], 0.4);
    }),
    flute: () => (ctx, [x, y]) => line(ctx, [[x - 3.4, y - 0.8], [x + 5, y + 0.4]], 1.3, C.k),
    drumstick: (angle) => (ctx, [x, y]) => at(ctx, x, y, angle, () => {
      line(ctx, [[0, 0], [0, -4.6]], 0.8);
      dot(ctx, 0, -4.8, 1, C.red);
    }),
    seedling: () => (ctx, [x, y]) => sprout(ctx, x, y + 1, 1),
  };

  function sprout(ctx, x, y, k) {
    for (const [dx, w] of [[-1.8, 0.9], [0, 1.1], [1.8, 0.9]]) line(ctx, [[x, y], [x + dx * k, y - 5 * k]], w, C.green);
  }

  // ---- Con vật --------------------------------------------------------------------

  /** Trâu: `step` là nhịp chân, `nod` là đầu gật. */
  function buffalo(ctx, a) {
    const s = a.step ?? 0;
    const leg = (x, k) => limb(ctx, [[x, -3], [x + Math.sin(s + k) * 1.8, 1], [x + Math.sin(s + k) * 2.4 - 0.4, 5]], 1.9, "#4a4038");
    line(ctx, [[-8.5, -9], [-11, -6 + Math.sin(s * 0.7) * 1.2], [-10.4 + Math.sin(s * 0.7) * 1.6, -2]], 1);
    leg(-5.6, 0);
    leg(4.4, 2.2);
    print(ctx, "#6d5f52", (c) => {
      c.moveTo(-9, -5);
      c.bezierCurveTo(-10, -12, -3, -12, 2, -11.6);
      c.bezierCurveTo(6, -13.4, 9, -10, 8, -5);
      c.bezierCurveTo(7, -0.6, -8, -0.4, -9, -5);
    });
    line(ctx, [[-6, -8.6], [-3.6, -6.6], [-5.6, -4]], 0.5);
    leg(-7.2, 3.1);
    leg(6, 5.2);
    at(ctx, 7.4, -9.6, (a.nod ?? 0) + 0.15, () => {
      print(ctx, "#6d5f52", (c) => { c.moveTo(-1, -2.4); c.lineTo(3.2, -3); c.quadraticCurveTo(8.6, -0.4, 7.6, 2.4); c.quadraticCurveTo(4, 4, -1, 2.6); c.closePath(); });
      print(ctx, C.white, (c) => { c.moveTo(0.4, -2.6); c.quadraticCurveTo(-4.4, -5.4, -1.2, -8.4); c.quadraticCurveTo(-1.6, -5.4, 2.4, -3.2); c.closePath(); }, 0.7);
      dot(ctx, 3.4, -0.8, 0.7, C.white);
      dot(ctx, 3.6, -0.8, 0.45);
      dot(ctx, 6.8, 0.9, 0.4);
      print(ctx, C.pink, oval(-0.2, 0.2, 1, 1.8, -0.5), 0.5);
    });
  }

  function duck(ctx, a) {
    const flap = a.flap ?? 0;
    print(ctx, a.color ?? C.white, (c) => { c.moveTo(-5.4, -3.4); c.quadraticCurveTo(-3, -1.6, 0, -2.6); c.quadraticCurveTo(4.6, -3.4, 3.8, 0.8); c.lineTo(-3.4, 1); c.quadraticCurveTo(-5.4, -0.4, -5.4, -3.4); });
    at(ctx, 2.6, -1.8, a.neck ?? 0, () => {
      print(ctx, a.color ?? C.white, (c) => { c.moveTo(-1.2, 0.6); c.lineTo(-0.8, -4); c.arc(0.6, -4.6, 1.9, Math.PI, 0.5); c.lineTo(1.2, 0.6); }, 0.8);
      print(ctx, C.yellow, poly([2.3, -5.2], [5, -4.4 - (a.quack ?? 0)], [2.3, -4]), 0.6);
      dot(ctx, 1, -5, 0.5);
    });
    at(ctx, 0.6, -1.4, -flap * 1.3, () => print(ctx, a.wing ?? C.yellow, poly([0, -0.8], [-4.8, -1], [-3.6, 1.4], [-0.4, 1.2]), 0.7));
  }

  function fox(ctx, a) {
    const s = a.step ?? 0;
    at(ctx, -5, -5.6, Math.sin(s * 0.8) * 0.25 - 0.3, () => {
      print(ctx, C.red, (c) => { c.moveTo(0, -1); c.quadraticCurveTo(-5, -4.6, -9.4, -1.4); c.quadraticCurveTo(-5, 2.4, 0, 1); c.closePath(); });
      print(ctx, C.white, poly([-9.4, -1.4], [-6.8, -2.8], [-6.8, 0.6]), 0.5);
    });
    const leg = (x, k) => limb(ctx, [[x, -4], [x + Math.sin(s + k) * 2.4, 0], [x + Math.sin(s + k) * 3.4, 3]], 1.2, C.red);
    leg(-3.6, 0);
    leg(3.4, 2);
    print(ctx, C.red, oval(0, -5.4, 5.6, 2.7));
    leg(-4.4, 3.1);
    leg(2.6, 5);
    at(ctx, 5, -7, a.nod ?? 0, () => {
      print(ctx, C.red, poly([-2, -2.4], [-1.8, -5.6], [0.4, -3.4], [2.2, -5.4], [2.8, -2], [7, 0.8], [2, 2.4], [-1.8, 1.4]));
      dot(ctx, 7, 0.7, 0.7);
      dot(ctx, 2.2, -1, 0.55);
      if (a.bite) at(ctx, 6.6, 3.4, 0.5, () => duck(ctx, { ...a.bite }), 1);
    });
  }

  function frog(ctx, a) {
    const j = a.jump ?? 0; // 0 ngồi, 1 duỗi hết chân
    const leg = (k) => limb(ctx, [[-2 * k, -1], [-4.6 - j * 1.6, -2.6 + j * 2.6 + k], [-3 - j * 6.4, 0.4 + j * 3 + k]], 1.2, C.green);
    leg(1);
    print(ctx, C.green, (c) => { c.moveTo(-4, 0); c.quadraticCurveTo(-3.6, -4.4, 1, -5.2); c.quadraticCurveTo(5.4, -4.6, 4.6, -1.8); c.quadraticCurveTo(1, 1.2, -4, 0); });
    limb(ctx, [[1.6, -1], [2.4 + j * 2, 0.8 + j]], 1, C.green);
    print(ctx, C.white, oval(2, -5.2, 1.3, 1.3), 0.7);
    dot(ctx, 2.4, -5.2, 0.55);
    line(ctx, [[2.4, -2.4], [4.4, -2.6]], 0.6);
    if (a.croak) print(ctx, C.white, oval(3, -0.6, 1.8 * a.croak, 1.5 * a.croak), 0.6);
  }

  function turtle(ctx, a) {
    const s = a.step ?? 0;
    for (const x of [-4.4, 4]) at(ctx, x, -1, Math.sin(s + x) * 0.5, () => print(ctx, C.yellow, oval(0, 1.6, 1.3, 2.4), 0.7));
    at(ctx, 6, -2.6, -(a.raise ?? 0.5), () => {
      print(ctx, C.yellow, (c) => { c.moveTo(-1, -1.3); c.lineTo(3.6, -1.6); c.quadraticCurveTo(7.4, -2, 7, 0.4); c.quadraticCurveTo(5, 1.8, -1, 1.5); c.closePath(); });
      dot(ctx, 5, -0.9, 0.5);
      if (a.sword) at(ctx, 7, 0.4, Math.PI / 2 + 0.25, () => props.sword(0)(ctx, [0, 2]));
    });
    print(ctx, C.green, (c) => { c.moveTo(-7.6, -0.6); c.bezierCurveTo(-6.6, -9.6, 6.6, -9.6, 7.6, -0.6); c.closePath(); });
    line(ctx, [[-3.6, -1], [-2.4, -6.4], [2.4, -6.4], [3.6, -1]], 0.6);
    line(ctx, [[-6.4, -3.6], [-3, -3.8], [3, -3.8], [6.4, -3.6]], 0.6);
  }

  function fish(ctx, a) {
    const s = Math.sin(a.step ?? 0);
    print(ctx, C.red, poly([-3.2, 0], [-6.4, -2.6 + s], [-5.6, 0], [-6.4, 2.6 + s]), 0.7);
    print(ctx, a.color ?? C.red, (c) => { c.moveTo(-3.8, 0); c.quadraticCurveTo(0, -4, 4.6, 0); c.quadraticCurveTo(0, 3.6, -3.8, 0); });
    dot(ctx, 2.6, -0.4, 0.5);
    line(ctx, [[1, -1.8], [0.4, 0], [1, 1.6]], 0.5);
  }

  /** Đầu rồng nhìn sang phải; `jaw` 0–1 là há miệng. */
  function dragonHead(ctx, a) {
    const jaw = a.jaw ?? 0;
    line(ctx, [[-2, -3.4], [-7, -6.2], [-9.6, -5]], 1, a.fin);
    at(ctx, 0, 1, jaw * 0.6, () => print(ctx, a.color, poly([-1.6, -0.6], [7, 0.2], [6.4, 1.8], [-1, 2.6]), 0.8));
    print(ctx, a.fin, poly([-3.6, -3.4], [-7.4, -1.8], [-4.4, -0.8], [-7, 1.6], [-3, 1.8]), 0.7);
    at(ctx, 0, 0, -jaw * 0.35, () => {
      print(ctx, a.color, (c) => { c.moveTo(-3.6, 1.2); c.quadraticCurveTo(-4.2, -4.4, 0.4, -4.2); c.quadraticCurveTo(3, -2.4, 7, -3.2); c.quadraticCurveTo(9.4, -2, 7.8, 0.4); c.closePath(); });
      line(ctx, [[-0.6, -4], [-2.6, -7.6], [-4.6, -7.4]], 1.1);
      print(ctx, C.white, oval(1.4, -2.2, 1.3, 1.2), 0.7);
      dot(ctx, 1.8, -2.1, 0.55);
      dot(ctx, 7, -1.6, 0.4);
      print(ctx, C.white, poly([5, 0.4], [6.6, 0.3], [5.9, 1.9]), 0.4);
      line(ctx, [[7.4, -1], [10.2, -2.6 + Math.sin(a.t * 5) * 0.8], [11.8, -1.2 + Math.sin(a.t * 5 + 1)]], 0.6);
    });
  }

  /** Một khúc mình rồng, `r` là nửa bề dày. */
  function dragonPart(ctx, a) {
    print(ctx, a.fin, poly([-1.8, -a.r + 0.4], [0, -a.r - 2.4], [1.8, -a.r + 0.4]), 0.6);
    print(ctx, a.color, oval(0, 0, a.r * 1.25, a.r), 0.8);
    line(ctx, [[-0.8, -a.r * 0.6], [0.7, 0], [-0.8, a.r * 0.6]], 0.5);
  }
  function dragonTail(ctx, a) {
    print(ctx, a.fin, poly([1.4, -1], [-3.6, -3.4], [-2.2, -0.4], [-5.8, 0.6], [-2.2, 1.2], [-3, 3.6], [1.4, 1]), 0.7);
  }

  /** Phượng: cổ, cánh, đuôi đều cử động. */
  function phoenix(ctx, a) {
    const f = a.flap ?? 0;
    [C.green, C.yellow, C.red].forEach((color, i) => {
      const w = Math.sin(a.t * 3 - i * 0.6) * 1.6;
      print(ctx, color, (c) => { c.moveTo(-3, -5); c.quadraticCurveTo(-8, -11 + i * 3.4 + w, -14, -9 + i * 4 + w); c.quadraticCurveTo(-8, -7 + i * 3.4 + w, -3, -3); c.closePath(); }, 0.7);
      dot(ctx, -12, -8.6 + i * 4 + w, 0.8, C.blue);
    });
    const wing = (k, color) => at(ctx, 0, -6, -f * k, () => print(ctx, color, poly([1.6, 0], [-1, -7.6], [-3, -5.6], [-4.6, -6.4], [-5, -3.6], [-6.8, -3.4], [-3, 1.2]), 0.7));
    wing(0.8, C.yellow);
    print(ctx, a.color, oval(0, -4.4, 4.4, 3.2, -0.25));
    at(ctx, 3, -6, a.neck ?? 0, () => {
      print(ctx, a.color, (c) => { c.moveTo(-1.6, 1.6); c.quadraticCurveTo(3, -2, 0.4, -6.4); c.arc(2, -7.4, 1.9, Math.PI, 0.6); c.quadraticCurveTo(4, -1, 1.6, 2.4); c.closePath(); });
      print(ctx, C.yellow, poly([3.8, -8], [6.6, -7], [3.8, -6.4]), 0.6);
      dot(ctx, 2.4, -7.7, 0.5);
      for (const k of [-1, 0, 1]) line(ctx, [[1.6, -9], [0.4 + k * 1.6, -12 + Math.abs(k)]], 0.8, C.red);
    });
    wing(1.15, a.wing ?? C.green);
  }

  function egg(ctx, a) {
    const open = a.open ?? 0;
    if (open > 0) at(ctx, 0, -3 - open * 3, 0, () => duck(ctx, { color: C.yellow, wing: C.red, flap: Math.abs(Math.sin(a.t * 9)), quack: 0.6 }));
    print(ctx, C.white, (c) => { c.moveTo(-3.4, -3); c.lineTo(-1.6, -4); c.lineTo(0, -2.6); c.lineTo(1.8, -4); c.lineTo(3.4, -3); c.quadraticCurveTo(3.2, 1.6, 0, 1.6); c.quadraticCurveTo(-3.2, 1.6, -3.4, -3); });
    at(ctx, 3 * Math.min(1, open), -3, open * 1.9, () => print(ctx, C.white, (c) => { c.moveTo(-3.4 - 3 * Math.min(1, open), 0); c.quadraticCurveTo(-2.6 - 3 * Math.min(1, open), -5.4, -3 * Math.min(1, open), -5.4); c.quadraticCurveTo(2.6 - 3 * Math.min(1, open), -5.4, 3.4 - 3 * Math.min(1, open), 0); c.closePath(); }));
  }

  /** Thuyền; `crew` là những người ngồi trên, `oar` là nhịp chèo. */
  function boat(ctx, a) {
    const w = a.size ?? 16;
    for (const m of a.crew ?? []) at(ctx, m.x, -1.6, 0, () => person(ctx, m), m.dir ?? 1);
    print(ctx, a.color ?? C.brown, (c) => { c.moveTo(-w, -5); c.quadraticCurveTo(-w * 0.8, -1.4, 0, -1.2); c.quadraticCurveTo(w * 0.8, -1.4, w + 1, -6); c.quadraticCurveTo(w * 0.8, 4, 0, 4); c.quadraticCurveTo(-w * 0.8, 4, -w, -5); });
    line(ctx, [[-w * 0.8, 0.4], [w * 0.82, 0.2]], 0.8, a.trim ?? C.yellow);
    dot(ctx, w * 0.84, -2, 0.8, C.white);
    dot(ctx, w * 0.86, -2, 0.45);
    (a.oars ?? []).forEach((x) => {
      const s = a.oar ?? 0;
      const [dx, dy] = [Math.cos(s) * 4.4, Math.max(-1, Math.sin(s) * 2.6)];
      line(ctx, [[x + 2, -6], [x - dx, 3 + dy]], 1);
      print(ctx, C.red, oval(x - dx * 1.1, 3.6 + dy, 0.9, 1.8, dx * 0.12), 0.5);
    });
  }

  /** Cây cau mọc từ mặt nước. */
  function palm(ctx, a) {
    line(ctx, [[0, 5], [0.6, -14]], 3);
    line(ctx, [[0, 5], [0.6, -14]], 1.7, C.brown);
    for (let y = -11; y < 3; y += 3.2) line(ctx, [[-1, y], [1.4, y]], 0.5);
    for (const k of [-1.25, -0.75, 0.05, 0.75, 1.25]) {
      at(ctx, 0.6, -14, k + Math.sin(a.t * 1.6 + k) * 0.08 + (a.shake ?? 0) * Math.sin(a.t * 26) * 0.12, () => {
        print(ctx, C.green, (c) => { c.moveTo(0, 0); c.quadraticCurveTo(2, -4, 0.6, -8); c.quadraticCurveTo(-1.6, -4, 0, 0); }, 0.6);
      });
    }
    for (const x of [-0.8, 0.8, 2]) print(ctx, C.yellow, oval(x, -12.4, 0.9, 1.1), 0.5);
  }

  function drum(ctx, a) {
    const hit = a.hit ?? 0;
    print(ctx, C.red, (c) => { c.moveTo(-4, -8); c.quadraticCurveTo(-5.6, -3, -4, 3); c.lineTo(4, 3); c.quadraticCurveTo(5.6, -3, 4, -8); c.closePath(); });
    print(ctx, C.white, oval(0, -8 + hit * 0.5, 4.2, 1.4));
    for (const x of [-2.6, 0, 2.6]) dot(ctx, x, -5.4, 0.5, C.yellow);
  }

  function pearl(ctx, a) {
    for (let i = 0; i < 5; i++) {
      const b = (i / 5) * TAU + a.t * 2;
      line(ctx, [[Math.cos(b) * 3, Math.sin(b) * 3], [Math.cos(b + 0.3) * 5, Math.sin(b + 0.3) * 5]], 1, C.red);
    }
    print(ctx, C.yellow, oval(0, 0, 2.7, 2.7));
    dot(ctx, -0.7, -0.8, 0.8, C.white);
  }

  function flag(ctx, a) {
    line(ctx, [[0, 6], [0, -17]], 1);
    const w = (x) => Math.sin(a.t * 5 - x) * 0.8;
    print(ctx, C.yellow, (c) => { c.moveTo(0, -17); c.lineTo(9, -17 + w(2)); c.lineTo(9, -9 + w(2)); c.lineTo(0, -9); c.closePath(); });
    print(ctx, C.red, poly([1.8, -15.2 + w(0.5)], [7, -15.2 + w(1.6)], [7, -10.8 + w(1.6)], [1.8, -10.8 + w(0.5)]), 0.5);
  }

  const DRAW = {
    person, buffalo, duck, fox, frog, turtle, fish, dragonHead, dragonPart, dragonTail, phoenix, egg, boat, palm, drum, pearl, flag,
    sprout: (ctx, a) => sprout(ctx, 0, 1, a.k ?? 1),
    drop: (ctx, a) => print(ctx, C.white, oval(0, 0, a.r, a.r), 0.6),
    plough(ctx, a) {
      line(ctx, [[-6, -7], [-1, 2], [3, 2.6]], 1.6);
      line(ctx, [[-1, 1], [13, -6 + Math.sin(a.step ?? 0) * 0.4]], 1.1);
    },
    dragonfly(ctx, a) {
      const f = Math.sin(a.t * 40) * 0.35;
      for (const k of [-0.5, 0.5]) at(ctx, 0.4, -0.2, k + f, () => print(ctx, C.white, oval(0, -2.4, 0.9, 2.4), 0.45));
      line(ctx, [[-4.6, 0.6], [1, 0]], 1.1, C.red);
      dot(ctx, 1.6, -0.1, 0.9);
    },
    lotus(ctx, a) {
      line(ctx, [[0, 4], [a.sway * 2, -7]], 1, C.green);
      at(ctx, a.sway * 2, -8, a.sway * 0.4, () => {
        const o = 0.35 + (a.bloom ?? 1) * 0.55;
        for (const k of [-o, o]) at(ctx, 0, 1.6, k, () => print(ctx, C.pink, oval(0, -2.6, 1.5, 3), 0.7));
        print(ctx, C.pink, oval(0, -1.2, 1.7, 3), 0.7);
      });
    },
    pad(ctx) {
      print(ctx, C.green, (c) => { c.ellipse(0, 1, 6, 1.9, 0, 0.3, TAU - 0.15); c.lineTo(0, 1); c.closePath(); }, 0.7);
    },
    note(ctx, a) {
      ctx.globalAlpha = a.fade;
      dot(ctx, 0, 0, 1.1);
      line(ctx, [[1, 0], [1, -4], [2.8, -3]], 0.7);
      ctx.globalAlpha = 1;
    },
  };

  /** Vẽ diễn viên `a` ở (a.x, a.y): `dir` -1 là quay trái, `tilt` là nghiêng cả con, `scale` cho con nhỏ. */
  function drawActor(ctx, a) {
    ctx.lineCap = ctx.lineJoin = "round";
    at(ctx, a.x, a.y, a.tilt ?? 0, () => {
      if (a.scale) ctx.scale(a.scale, a.scale);
      DRAW[a.kind](ctx, a);
    }, a.dir ?? 1);
  }

  globalThis.Puppets = { COLORS: C, KINDS: Object.keys(DRAW), props, print, poly, oval, dot, line, drawActor };
})();
