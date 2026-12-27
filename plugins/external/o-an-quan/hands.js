// Hai bàn tay (nhìn từ trên xuống) và con chuồn chuồn đậu chơi trên khay.
// Mỗi ngón là một phần riêng: khum lại để nhón quân, xòe ra để thả, gõ nhịp lúc nghĩ.
(function () {
  "use strict";
  const { COBALT, brush } = globalThis.QuanCeramic;

  // Đầu ngón nằm quanh gốc tọa độ, cánh tay kéo về phía +y. [khớp gốc, đầu ngón lúc nhón, đầu ngón lúc xòe]
  const FINGERS = [
    { root: [-4.1, 9.2], pinch: [-1.7, 1.9], open: [-6.6, 1.2], thick: 3 },
    { root: [-1.4, 7.8], pinch: [-0.5, 0.4], open: [-2.5, -2.2], thick: 3.1 },
    { root: [1.5, 7.9], pinch: [0.9, 0.7], open: [2, -1.8], thick: 3 },
    { root: [4.2, 9.4], pinch: [2.2, 2.2], open: [6.2, 1.4], thick: 2.7 },
  ];
  const THUMB = { root: [-4.6, 14], pinch: [-2.6, 3.4], open: [-9.4, 7.4], thick: 3.3 };

  const LOOKS = [
    { skin: "#f0c39c", line: "#6a2d0e", nail: "#ffe6d0", sleeve: "#a34e1c", cuff: "#fff3df", trim: "#6a2d0e" },
    { skin: "#d7e4f6", line: "#12295f", nail: "#ffffff", sleeve: "#1c3f94", cuff: "#f6f9fc", trim: "#12295f" },
  ];
  const mix = (a, b, k) => a + (b - a) * k;

  function finger(ctx, f, i, hand, color, extra) {
    const drum = hand.drum ? Math.max(0, Math.sin(hand.clock * 9 - i * 0.85)) * 2.6 : 0;
    const tx = mix(f.pinch[0], f.open[0], hand.open);
    const ty = mix(f.pinch[1], f.open[1], hand.open) + drum;
    // Ngón khum: khớp giữa phồng ra ngoài so với đường thẳng.
    const bow = (1 - hand.open) * 1.6 * Math.sign(f.root[0] || 1);
    ctx.beginPath();
    ctx.moveTo(f.root[0], f.root[1]);
    ctx.quadraticCurveTo((f.root[0] + tx) / 2 + bow, (f.root[1] + ty) / 2, tx, ty);
    ctx.lineCap = "round";
    ctx.lineWidth = f.thick + extra;
    ctx.strokeStyle = color;
    ctx.stroke();
    return [tx, ty];
  }

  function silhouette(ctx, hand, color, extra) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 13.4, 5.9 + extra / 2, 6 + extra / 2, 0, 0, 7);
    ctx.fill();
    ctx.beginPath();
    ctx.rect(-3.6 - extra / 2, 16, 7.2 + extra, 12);
    ctx.fill();
    finger(ctx, THUMB, 4, hand, color, extra);
    FINGERS.forEach((f, i) => finger(ctx, f, i, hand, color, extra));
  }

  /** `hand`: { side, x, y, open 0–1, lift 0–1, drum, clock }. Tay máy thò từ mép trên nên xoay ngược lại. */
  function drawHand(ctx, hand) {
    const look = LOOKS[hand.side];
    const turn = hand.side === 0 ? 0 : Math.PI;
    const pose = () => {
      ctx.rotate(turn + (hand.tilt || 0));
    };
    ctx.save();
    ctx.translate(hand.x + 1.5 + hand.lift * 1.8, hand.y + 1.6 + hand.lift * 2);
    pose();
    silhouette(ctx, hand, "rgba(14,24,54,.2)", 0.6);
    ctx.restore();

    ctx.save();
    ctx.translate(hand.x, hand.y - hand.lift * 1.6);
    pose();
    silhouette(ctx, hand, look.line, 1.3);
    silhouette(ctx, hand, look.skin, 0);
    // Kẽ ngón và móng.
    FINGERS.forEach((f, i) => {
      const drum = hand.drum ? Math.max(0, Math.sin(hand.clock * 9 - i * 0.85)) * 2.6 : 0;
      const tx = mix(f.pinch[0], f.open[0], hand.open);
      const ty = mix(f.pinch[1], f.open[1], hand.open) + drum;
      ctx.beginPath();
      ctx.ellipse(tx, ty - 0.2, 0.85, 1.05, 0, 0, 7);
      ctx.fillStyle = look.nail;
      ctx.fill();
      if (!i) return;
      ctx.beginPath();
      ctx.moveTo(f.root[0] - 1.4, f.root[1] - 1.8);
      ctx.lineTo(f.root[0] - 1.5, f.root[1] + 1.2);
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = look.line;
      ctx.stroke();
    });
    // Tay áo.
    ctx.fillStyle = look.trim;
    ctx.fillRect(-7, 20.4, 14, 30);
    ctx.fillStyle = look.sleeve;
    ctx.fillRect(-6.3, 23, 12.6, 30);
    ctx.fillStyle = look.cuff;
    ctx.fillRect(-6.3, 21, 12.6, 2.3);
    ctx.restore();
  }

  // ---- Chuồn chuồn ---------------------------------------------------------------------

  function createDragonfly(random = Math.random) {
    let from = null;
    let to = null;
    let t = 0;
    let rest = 0;
    let flap = 0;
    const fly = {
      x: 0, y: 0, angle: 0, shown: false, flying: false, beat: 0,
      /** Bay từ ngoài vào, rồi đổi chỗ đậu, thỉnh thoảng giật cánh. Trả về `true` khi cần vẽ nhanh. */
      step(dt, perches, width) {
        flap += dt;
        if (!fly.shown) {
          fly.shown = true;
          fly.x = random() < 0.5 ? -12 : width + 12;
          fly.y = -6;
          rest = 0;
        }
        if (!fly.flying) {
          rest -= dt;
          fly.beat = rest % 3 < 0.35 ? Math.sin(flap * 40) : 0;
          if (rest <= 0) go(perches[Math.floor(random() * perches.length)]);
          return fly.flying || fly.beat !== 0;
        }
        t += dt / Math.max(0.7, Math.hypot(to.x - from.x, to.y - from.y) / 110);
        const k = Math.min(1, t);
        const e = k * k * (3 - 2 * k);
        const px = fly.x;
        const py = fly.y;
        fly.x = mix(from.x, to.x, e) + Math.sin(k * Math.PI * 3) * 3 * (1 - k);
        fly.y = mix(from.y, to.y, e) - Math.sin(k * Math.PI) * 7;
        const want = Math.atan2(fly.y - py, fly.x - px);
        if (k < 0.92) fly.angle += Math.atan2(Math.sin(want - fly.angle), Math.cos(want - fly.angle)) * Math.min(1, dt * 7);
        fly.beat = Math.sin(flap * 55);
        if (k >= 1) {
          fly.flying = false;
          if (to.leave) fly.shown = false;
          rest = 5 + random() * 14;
        }
        return true;
      },
      /** Có người tới: bay đi mất. */
      shoo(width) {
        if (!fly.shown || to?.leave) return;
        go({ x: fly.x < width / 2 ? -14 : width + 14, y: -8, leave: true });
      },
      hide() {
        fly.shown = fly.flying = false;
        to = null;
      },
    };
    function go(p) {
      from = { x: fly.x, y: fly.y };
      to = p;
      t = 0;
      fly.flying = true;
    }
    return fly;
  }

  function drawDragonfly(ctx, fly) {
    if (!fly.shown) return;
    ctx.save();
    ctx.translate(fly.x + 1.2, fly.y + (fly.flying ? 3.5 : 1.2));
    ctx.rotate(fly.angle);
    brush(ctx, [5, 0, 0, 0, -9, 0], 2, "rgba(14,24,54,.2)");
    ctx.restore();
    ctx.save();
    ctx.translate(fly.x, fly.y);
    ctx.rotate(fly.angle);
    ctx.lineWidth = 0.45;
    ctx.strokeStyle = COBALT;
    ctx.fillStyle = "rgba(150,185,235,.75)";
    for (const s of [-1, 1]) {
      for (const [x, lean] of [[1.8, 0.25], [-0.4, -0.3]]) {
        ctx.save();
        ctx.translate(x, 0);
        ctx.rotate(s * (Math.PI / 2 - lean + fly.beat * 0.32));
        ctx.beginPath();
        ctx.ellipse(4.8, 0, 4.7, 1.25, 0, 0, 7);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
    brush(ctx, [1, 0, -4, 0.5 + fly.beat * 0.3, -10, 0], 1.8, "#b4500f");
    ctx.fillStyle = "#7a2f0b";
    ctx.beginPath();
    ctx.ellipse(1.4, 0, 2.5, 1.4, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#12295f";
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(4.2, s * 0.85, 1, 0, 7);
      ctx.fill();
    }
    ctx.restore();
  }

  globalThis.QuanHands = { drawHand, createDragonfly, drawDragonfly };
})();
