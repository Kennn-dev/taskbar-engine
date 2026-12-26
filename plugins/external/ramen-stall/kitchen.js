// Ông chủ, nồi nước, bát mì và bốn món rắc. Chỉ vẽ.
(function () {
  "use strict";
  const { BLACK, WHITE, ink, arm } = globalThis.RamenInk;

  const ease = (t) => t * t * (3 - 2 * t);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // ---- Món rắc: vẽ quanh gốc, cỡ chừng 16 u -----------------------------------------------

  const TOPPING = {
    egg(x) {
      x.beginPath();
      x.ellipse(0, 0, 7.6, 6, -0.3, 0, 7);
      ink(x, WHITE, 1.4);
      x.beginPath();
      x.arc(0.6, 0.4, 3.1, 0, 7);
      ink(x, BLACK, 0.2);
      x.beginPath();
      x.arc(-0.4, -0.6, 0.9, 0, 7);
      x.fillStyle = WHITE;
      x.fill();
    },
    nori(x) {
      x.save();
      x.rotate(0.12);
      x.beginPath();
      x.rect(-5.4, -7.2, 10.8, 14.4);
      ink(x, BLACK, 1);
      x.strokeStyle = WHITE;
      x.lineWidth = 0.7;
      x.beginPath();
      x.moveTo(-3.4, -4.6);
      x.lineTo(2, -5);
      x.moveTo(-1.6, -1);
      x.lineTo(3.4, -1.4);
      x.moveTo(-3.6, 3);
      x.lineTo(0.6, 2.7);
      x.stroke();
      x.restore();
    },
    naruto(x) {
      x.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const r = 7 + Math.cos(a * 10) * 0.9;
        x[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
      }
      x.closePath();
      ink(x, WHITE, 1.4);
      x.beginPath();
      for (let i = 0; i <= 26; i++) {
        const a = i * 0.36;
        const r = 0.5 + i * 0.16;
        x[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
      }
      x.lineWidth = 1.5;
      x.strokeStyle = BLACK;
      x.stroke();
    },
    chili(x) {
      x.beginPath();
      x.moveTo(4.6, -5.4);
      x.quadraticCurveTo(8.4, 3.4, -7.4, 6.4);
      x.quadraticCurveTo(-1, 1.8, 0.4, -4.4);
      x.quadraticCurveTo(2.4, -7, 4.6, -5.4);
      x.closePath();
      ink(x, BLACK, 1);
      x.beginPath();
      x.moveTo(2.6, -5.6);
      x.quadraticCurveTo(2.6, -8, 5.4, -8.6);
      x.lineWidth = 1.6;
      x.stroke();
      x.beginPath();
      x.moveTo(4, -2);
      x.quadraticCurveTo(4, 2, -0.6, 3.6);
      x.strokeStyle = WHITE;
      x.lineWidth = 0.8;
      x.stroke();
    },
  };

  function topping(x, kind, cx, cy, size, turn = 0) {
    x.save();
    x.translate(cx, cy);
    x.rotate(turn);
    x.scale(size, size);
    TOPPING[kind](x);
    x.restore();
  }

  /** Bát mì, đáy ở (cx, y). `on`: món rắc, `left`: còn bao nhiêu mì 0..1. */
  function bowl(x, cx, y, { on = [], left = 1, up = false, noodles = true }, T) {
    x.save();
    x.translate(cx, y);
    if (left > 0.1 && noodles && !up) {
      on.forEach((kind, i) => topping(x, kind, -6 + i * 6, -9.5 - left * 1.2, 0.55, i * 0.5 - 0.4));
      x.beginPath();
      x.ellipse(0, -7.6, 9, 1 + left * 2, 0, Math.PI, 0);
      ink(x, WHITE, 1);
      x.lineWidth = 0.7;
      for (let i = -2; i <= 2; i++) {
        x.beginPath();
        x.arc(i * 3.2, -7.4, 1.8 * left, Math.PI, 0);
        x.stroke();
      }
    }
    x.beginPath();
    x.moveTo(-11, -7.8);
    x.lineTo(11, -7.8);
    x.quadraticCurveTo(10, -1.6, 4.6, -1);
    x.lineTo(4.6, 0);
    x.lineTo(-4.6, 0);
    x.lineTo(-4.6, -1);
    x.quadraticCurveTo(-10, -1.6, -11, -7.8);
    x.closePath();
    ink(x, WHITE, 1.4);
    x.save();
    x.clip();
    x.fillStyle = BLACK;
    for (let i = -3; i <= 3; i++) {
      x.beginPath();
      x.moveTo(i * 3.8 - 1.9, -4.4);
      x.lineTo(i * 3.8, -6.6);
      x.lineTo(i * 3.8 + 1.9, -4.4);
      x.closePath();
      x.fill();
    }
    x.restore();
    x.restore();
  }

  /** Nồi nước trên bếp. `boil`: 0..1 sôi mạnh, `basket`: vợt có trong nồi, nhấc lên bao nhiêu. */
  function pot(x, cx, y, { boil, basket, beat, noodles }, T) {
    x.save();
    x.translate(cx, y);
    if (basket !== null) {
      // Vợt mì, cán dài chìa sang phía ông chủ.
      const by = -18 - basket;
      x.lineWidth = 2;
      x.strokeStyle = BLACK;
      x.beginPath();
      x.moveTo(-4, by);
      x.lineTo(-17, by - 5);
      x.stroke();
      x.beginPath();
      x.moveTo(-5, by);
      x.lineTo(5, by);
      x.lineTo(3.4, by + 8);
      x.lineTo(-3.4, by + 8);
      x.closePath();
      ink(x, WHITE, 1.2);
      x.lineWidth = 0.6;
      for (let i = -2; i <= 2; i++) {
        x.beginPath();
        x.moveTo(i * 1.9, by);
        x.lineTo(i * 1.4, by + 8);
        x.stroke();
      }
      if (noodles) {
        x.beginPath();
        x.ellipse(0, by, 4.4, 2, 0, Math.PI, 0);
        ink(x, WHITE, 1);
      }
    }
    // Bọt sôi nhảy trên miệng nồi.
    if (boil > 0) {
      for (let i = 0; i < 5; i++) {
        const a = ((beat / 420 + i * 0.37) % 1);
        x.beginPath();
        x.arc(-9 + i * 4.5, -15.4 - Math.sin(a * Math.PI) * 3.4 * boil, 1.2 + (i % 2) * 0.6, 0, 7);
        ink(x, WHITE, 0.9);
      }
    }
    x.beginPath();
    x.ellipse(0, -15, 13.4, 2.4, 0, 0, 7);
    ink(x, WHITE, 1.3);
    x.beginPath();
    x.moveTo(-13.4, -15);
    x.lineTo(-12.4, -1.6);
    x.quadraticCurveTo(0, 1.6, 12.4, -1.6);
    x.lineTo(13.4, -15);
    x.quadraticCurveTo(0, -10.6, -13.4, -15);
    x.closePath();
    ink(x, BLACK, 1.2);
    x.fillStyle = T.tone(x, "deep");
    x.beginPath();
    x.moveTo(3, -12.4);
    x.lineTo(10, -13.2);
    x.lineTo(9.4, -2.4);
    x.lineTo(3, -1.2);
    x.closePath();
    x.fill();
    x.fillStyle = WHITE;
    x.fillRect(-9.8, -11.4, 1.6, 8.4);
    for (const s of [-1, 1]) {
      x.beginPath();
      x.arc(s * 14, -9.6, 2.2, 0, 7);
      x.lineWidth = 1.5;
      x.strokeStyle = BLACK;
      x.stroke();
    }
    x.restore();
  }

  /** Khói: ba dải cuộn, nét đen lót trắng. */
  function steam(x, cx, y, beat, strong) {
    x.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const sx = cx + (i - 1) * 6.5;
      const rise = ((beat / 2600 + i * 0.33) % 1);
      const top = y - 3 - rise * 9;
      const w = Math.sin(beat / 420 + i * 2) * 2;
      for (const [lw, color] of [[3.2, WHITE], [1, BLACK]]) {
        x.lineWidth = lw * strong;
        x.strokeStyle = color;
        x.beginPath();
        x.moveTo(sx, top + 9);
        x.bezierCurveTo(sx + 3.4 + w, top + 6, sx - 3.4 - w, top + 3, sx + w * 0.6, top);
        x.stroke();
      }
    }
    x.lineCap = "butt";
  }

  /**
   * Ông chủ quán: khăn buộc trán, ria mép, hai cánh tay lực lưỡng.
   * `act`: { near, far } đích của hai tay (so với chân ông), look, mood, shake.
   */
  function chef(x, cx, y, a, T) {
    x.save();
    x.translate(cx, y);
    const breath = Math.sin(a.beat / 560) * 0.35;
    // Tay xa.
    arm(x, { x: 11, y: -10 + breath }, a.far, { side: a.far.y < -12 ? 1 : -1, len: 9, wide: 5.4 });
    x.beginPath();
    x.moveTo(-12, 2);
    x.lineTo(-13, -9 + breath);
    x.quadraticCurveTo(-11, -13, -5, -13 + breath);
    x.lineTo(5, -13 + breath);
    x.quadraticCurveTo(11, -13, 13, -9 + breath);
    x.lineTo(12, 2);
    x.closePath();
    ink(x, WHITE);
    // Tạp dề đen.
    x.beginPath();
    x.moveTo(-6, -8.4);
    x.lineTo(6, -8.4);
    x.lineTo(9, 2);
    x.lineTo(-9, 2);
    x.closePath();
    ink(x, BLACK, 0.8);
    x.lineWidth = 1.4;
    x.beginPath();
    x.moveTo(-6, -8.4);
    x.lineTo(-3.4, -13);
    x.moveTo(6, -8.4);
    x.lineTo(3.4, -13);
    x.stroke();
    const hx = (a.look || 0) * 1.4;
    x.save();
    x.translate(hx * 0.6 + (a.shake || 0), -20.5 + breath * 1.4 + (a.nod || 0));
    x.rotate((a.look || 0) * 0.05);
    x.beginPath();
    x.moveTo(-7.8, -4);
    x.quadraticCurveTo(-9, 7.6, 0, 8.6);
    x.quadraticCurveTo(9, 7.6, 7.8, -4);
    x.quadraticCurveTo(0, -11.4, -7.8, -4);
    x.closePath();
    ink(x, WHITE);
    // Tóc húi cua dưới khăn.
    x.beginPath();
    x.moveTo(-7.6, -4.8);
    x.quadraticCurveTo(-6.4, -10.4, 0, -10.4);
    x.quadraticCurveTo(6.4, -10.4, 7.6, -4.8);
    x.closePath();
    ink(x, BLACK, 0.8);
    x.beginPath();
    x.rect(-8.3, -6.4, 16.6, 3.2);
    ink(x, WHITE, 1.1);
    const f = Math.sin(a.beat / 230) * 0.8;
    for (const s of [-1, 1]) {
      x.beginPath();
      x.moveTo(8, -5);
      x.lineTo(12.6, -5 + s * 3 + f);
      x.lineTo(10.4, -5 + s * 0.6);
      x.closePath();
      ink(x, WHITE, 1);
    }
    // Lông mày rậm, mắt, ria.
    x.fillStyle = x.strokeStyle = BLACK;
    x.lineCap = "round";
    const m = a.mood;
    for (const s of [-1, 1]) {
      x.lineWidth = 1.9;
      x.beginPath();
      const slope = m === "keen" ? 1.2 : m === "oops" ? -1.2 : 0.2;
      x.moveTo(hx + s * 5.6, -1.4 - slope);
      x.lineTo(hx + s * 2, -1.4 + slope * 0.5);
      x.stroke();
      x.lineWidth = 1.2;
      x.beginPath();
      if (m === "glad" || a.blink) {
        x.arc(hx + s * 3.6, 2.2, 1.6, Math.PI * 1.1, Math.PI * 1.9);
        x.stroke();
      } else {
        x.arc(hx + s * 3.6, 1.5, 1, 0, 7);
        x.fill();
      }
    }
    x.beginPath();
    x.moveTo(hx, 3.4);
    x.quadraticCurveTo(hx - 4.8, 3, hx - 5.8, 6.4);
    x.quadraticCurveTo(hx - 2.6, 5.4, hx, 5.6);
    x.quadraticCurveTo(hx + 2.6, 5.4, hx + 5.8, 6.4);
    x.quadraticCurveTo(hx + 4.8, 3, hx, 3.4);
    x.fill();
    if (m === "glad" || m === "oops") {
      x.beginPath();
      x.ellipse(hx, 6.9, 1.7, m === "oops" ? 1.4 : 0.9, 0, 0, 7);
      x.fill();
    }
    x.lineCap = "butt";
    x.restore();
    a.near && arm(x, { x: -11, y: -10 + breath }, a.near, { side: a.near.y < -12 ? -1 : 1, len: 9, wide: 5.4 });
    x.restore();
  }

  globalThis.RamenKitchen = { topping, bowl, pot, steam, chef, ease, clamp };
})();
