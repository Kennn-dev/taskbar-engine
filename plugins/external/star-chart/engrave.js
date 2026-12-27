// Tay nghề khắc đồng: nét thuôn, gạch bóng, giấy cũ và bản đồng, sao, trăng, mặt trời, dao khắc.
(function () {
  "use strict";
  const TAU = Math.PI * 2;

  const SKINS = {
    /** Bản in ban ngày: giấy ngả vàng, mực nâu đen, tô tay. */
    paper: { ground: "#e9dcbd", edge: "#cdb98d", ink: "#2b2018", soft: "#6b5438", star: "#2b2018", hot: "#b0361c", moon: "#f8f0da", dark: "#3b2e22", tint: 0.5, speck: "#a98d58" },
    /** Bản đồng ban đêm: chính tấm đồng đã khắc, nét sáng trên nền tối. */
    plate: { ground: "#2c1a12", edge: "#170c08", ink: "#eab98a", soft: "#9c6a48", star: "#ffe3bd", hot: "#ff9a5c", moon: "#ffe9c8", dark: "#4a2c1d", tint: 0.42, speck: "#5a3522" },
  };

  /** Góc quay và độ dời của một phần hình lúc `t` giây; `live` 0..1 là mức cử động. */
  function pose(ctx, part, t, live) {
    const { joint: j, bob: b } = part;
    if (!live) return;
    if (b) ctx.translate(b[0] * Math.sin(t * b[2] * TAU + b[3]) * live, b[1] * Math.sin(t * b[2] * TAU + b[3]) * live);
    if (!j) return;
    ctx.translate(j.x, j.y);
    ctx.rotate(j.a * Math.sin(t * j.s * TAU + j.p) * live);
    ctx.translate(-j.x, -j.y);
  }

  function trace(ctx, pts, upTo = pts.length) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < upTo; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  }

  /** Gạch bóng song song, dày ở phía khuất sáng (dưới bên phải). */
  function hatch(ctx, box, skin, thin, t) {
    const [x0, y0, x1, y1] = box;
    const [w, h] = [x1 - x0, y1 - y0];
    ctx.beginPath();
    for (let d = 0; d < (w + h) * t; d += 1.7) {
      // Đường chéo xuống trái, chỉ phủ phần khuất: bắt đầu từ quá nửa hình.
      const from = Math.max(0, d - h);
      const to = Math.min(d, w);
      const cut = from + (to - from) * 0.1;
      if (d < (w + h) * 0.42) continue;
      ctx.moveTo(x0 + cut, y0 + d - cut);
      ctx.lineTo(x0 + to, y0 + d - to);
    }
    ctx.lineWidth = thin;
    ctx.strokeStyle = skin.ink;
    ctx.globalAlpha = 0.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /**
   * Vẽ hình một chòm quanh gốc tọa độ. `done` 0..1 là tiến độ khắc: nét viền, rồi gạch bóng, rồi màu.
   * Trả về đầu mũi dao đang khắc, hoặc null.
   */
  function figure(ctx, fig, skin, { done = 1, t = 0, live = 0, px = 1 }) {
    const cut = Math.min(1, done / 0.7) * fig.len;
    const shade = Math.min(1, Math.max(0, (done - 0.6) / 0.25));
    const wash = Math.min(1, Math.max(0, (done - 0.75) / 0.25));
    let left = cut;
    let tip = null;
    ctx.lineJoin = ctx.lineCap = "round";
    for (const p of fig.parts) {
      if (left <= 0) break;
      const upTo = Math.min(p.len, Math.ceil(left));
      left -= p.len;
      ctx.save();
      pose(ctx, p, t, live);
      if (p.dot) {
        ctx.beginPath();
        ctx.arc(p.dot[0], p.dot[1], Math.max(p.dot[2], 0.5 / px), 0, TAU);
        ctx.fillStyle = skin.ink;
        ctx.fill();
        ctx.restore();
        continue;
      }
      if (p.closed && upTo === p.len) {
        trace(ctx, p.line);
        ctx.fillStyle = skin.ground;
        ctx.fill();
        if (wash) {
          ctx.globalAlpha = skin.tint * wash;
          ctx.fillStyle = p.fill;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        if (p.hatch && shade) {
          ctx.save();
          ctx.clip();
          hatch(ctx, p.box, skin, Math.max(0.35, 0.42 / px), shade);
          ctx.restore();
        }
      }
      trace(ctx, p.line, upTo);
      ctx.lineWidth = p.heavy ? 1.35 : p.closed ? 0.8 : 0.6;
      ctx.strokeStyle = skin.ink;
      ctx.stroke();
      ctx.restore();
      if (left <= 0 && done < 0.7) tip = p.line[upTo - 1];
    }
    return tip;
  }

  /** Sao khắc: tâm đặc và các tia thuôn, sao sáng nhiều tia hơn. `glow` 0..1 làm tia dài ra. */
  function star(ctx, x, y, mag, skin, glow = 0, color = skin.star) {
    const r = Math.max(1.2, 2.7 - mag * 0.38) * (1 + glow * 0.5);
    const rays = mag < 1.6 ? 8 : mag < 3.1 ? 6 : 5;
    ctx.beginPath();
    for (let i = 0; i < rays * 2; i++) {
      const a = (i * Math.PI) / rays - Math.PI / 2 + glow * 0.4;
      const q = i % 2 ? r * 0.42 : r * (rays === 8 && i % 4 ? 0.95 : 1.35);
      ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  /** Nét nối hai sao, chừa một khoảng quanh mỗi sao như bản đồ cổ. `t` 0..1: đã khắc tới đâu. */
  function link(ctx, a, b, color, t = 1, wide = 0.9) {
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const trim = Math.min(2.6, len * 0.25);
    const at = (d) => [a.x + ((b.x - a.x) * d) / len, a.y + ((b.y - a.y) * d) / len];
    ctx.beginPath();
    ctx.moveTo(...at(trim));
    ctx.lineTo(...at(trim + (len - trim * 2) * t));
    ctx.lineWidth = wide;
    ctx.lineCap = "round";
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  /** Mặt trăng có mặt người như bản khắc cổ. `age` 0..1; bắc bán cầu: trăng đầu tháng sáng bên phải. */
  function moon(ctx, x, y, r, age, skin, blink = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fillStyle = skin.dark;
    ctx.fill();
    const k = Math.cos(age * TAU); // 1 trăng non, -1 trăng tròn
    const right = age < 0.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, !right);
    ctx.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, right === k > 0);
    ctx.fillStyle = skin.moon;
    ctx.fill();
    if (r > 6) {
      ctx.save();
      ctx.clip();
      // Mắt, mũi, miệng và nét gạch má, chỉ hiện ở phần sáng.
      ctx.lineCap = "round";
      ctx.strokeStyle = "#5b4028";
      ctx.lineWidth = r * 0.09;
      ctx.beginPath();
      for (const s of [-1, 1]) {
        ctx.moveTo(s * r * 0.55, -r * 0.34);
        ctx.quadraticCurveTo(s * r * 0.36, -r * 0.5, s * r * 0.2, -r * 0.34);
      }
      ctx.moveTo(-r * 0.02, -r * 0.24);
      ctx.quadraticCurveTo(r * 0.16, r * 0.1, -r * 0.06, r * 0.16);
      ctx.moveTo(-r * 0.32, r * 0.42);
      ctx.quadraticCurveTo(0, r * 0.66, r * 0.34, r * 0.38);
      if (blink) for (const s of [-1, 1]) ctx.moveTo(s * r * 0.5, -r * 0.14), ctx.lineTo(s * r * 0.24, -r * 0.14);
      ctx.stroke();
      ctx.fillStyle = "#5b4028";
      if (!blink) {
        ctx.beginPath();
        for (const s of [-1, 1]) ctx.moveTo(s * r * 0.37 + r * 0.1, -r * 0.14), ctx.arc(s * r * 0.37, -r * 0.14, r * 0.1, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = skin.ink;
    ctx.stroke();
    ctx.restore();
  }

  function sun(ctx, x, y, r, skin, turn) {
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i * TAU) / 24 + turn;
      const q = i % 2 ? r * 1.15 : i % 4 ? r * 1.6 : r * 2;
      ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    ctx.closePath();
    ctx.fillStyle = "#d9962f";
    ctx.fill();
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = skin.ink;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = "#f3c667";
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#5b3a1c";
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + s * r * 0.36, y - r * 0.15, r * 0.13, 0, TAU);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(x, y + r * 0.1, r * 0.45, 0.4, Math.PI - 0.4);
    ctx.strokeStyle = "#5b3a1c";
    ctx.stroke();
  }

  /** Dao khắc: mũi thép chéo, cán gỗ tròn. Mũi nằm ở (x, y). */
  function burin(ctx, x, y, wobble) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.62 + wobble);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(3, -1);
    ctx.lineTo(11, -1);
    ctx.lineTo(11, 0.9);
    ctx.lineTo(2, 0.9);
    ctx.closePath();
    ctx.fillStyle = "#c9ced2";
    ctx.fill();
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = "#3a332c";
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(10.6, -2, 3.4, 4, 1);
    ctx.ellipse(16, 0, 3.4, 3.1, 0, 0, TAU);
    ctx.fillStyle = "#8a4b26";
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /** Nền: giấy có vân và vết ố, hoặc tấm đồng có vết mài. Cố định theo hạt giống để không nhấp nháy. */
  function ground(ctx, w, h, skin) {
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 2.5);
    ctx.fillStyle = skin.edge;
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(0.6, 0.6, w - 1.2, h - 1.2, 2);
    ctx.fillStyle = skin.ground;
    ctx.fill();
    ctx.save();
    ctx.clip();
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    ctx.strokeStyle = ctx.fillStyle = skin.speck;
    ctx.lineWidth = 0.4;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    for (let i = 0; i < w / 5; i++) {
      const [x, y, l] = [rnd() * w, rnd() * h, 2 + rnd() * 9];
      ctx.moveTo(x, y);
      ctx.lineTo(x + l, y + (rnd() - 0.5) * 1.4);
    }
    ctx.stroke();
    for (let i = 0; i < w / 26; i++) {
      ctx.globalAlpha = 0.05 + rnd() * 0.1;
      ctx.beginPath();
      ctx.ellipse(rnd() * w, rnd() * h, 2 + rnd() * 9, 1 + rnd() * 4, rnd() * 3, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  globalThis.StarEngrave = { SKINS, figure, star, link, moon, sun, burin, ground };
})();
