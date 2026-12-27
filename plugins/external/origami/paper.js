// Vẽ giấy: mỗi mảnh một mặt phẳng, sáng tối theo độ nghiêng thật của nó, hai mặt hai màu.
(function () {
  "use strict";
  const H = 32;
  const EYE = 7; // khoảng cách mắt nhìn, đơn vị giấy
  const LIGHT = [-0.36, -0.56, 0.75];
  const BACK = [250, 246, 236];
  const GOLD = [226, 176, 52];
  const PAPERS = {
    bright: {
      crane: [[214, 52, 46], [38, 92, 168], [224, 122, 32]],
      rabbit: [[232, 118, 150], [128, 104, 190], [96, 164, 178]],
      butterfly: [[240, 160, 36], [58, 140, 206], [198, 66, 128]],
      penguin: [[44, 66, 112], [40, 100, 108], [82, 62, 124]],
      caterpillar: [[92, 166, 66], [44, 148, 118], [186, 176, 44]],
    },
    soft: {
      crane: [[232, 142, 132], [134, 168, 210], [236, 184, 138]],
      rabbit: [[240, 178, 194], [186, 172, 220], [160, 204, 208]],
      butterfly: [[244, 206, 132], [156, 196, 228], [226, 158, 188]],
      penguin: [[122, 140, 178], [124, 164, 168], [154, 140, 184]],
      caterpillar: [[164, 204, 144], [138, 196, 176], [216, 208, 134]],
    },
    kraft: {
      crane: [[186, 138, 88], [164, 112, 74], [140, 108, 82]],
      rabbit: [[198, 158, 112], [170, 128, 92], [150, 122, 98]],
      butterfly: [[204, 152, 84], [176, 118, 70], [158, 124, 88]],
      penguin: [[112, 90, 74], [124, 92, 66], [98, 86, 78]],
      caterpillar: [[168, 146, 92], [148, 134, 84], [186, 150, 96]],
    },
  };

  /** Pháp tuyến của mảnh, luôn quay về phía người xem. */
  function normal(p) {
    const [a, b] = [p[0], p[1]];
    let best = [0, 0, 1];
    let size = 0;
    for (let i = 2; i < p.length; i++) {
      const c = p[i];
      const u = [b[0] - a[0], b[1] - a[1], (b[2] || 0) - (a[2] || 0)];
      const v = [c[0] - a[0], c[1] - a[1], (c[2] || 0) - (a[2] || 0)];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const d = Math.hypot(...n);
      if (d > size) {
        size = d;
        best = n.map((q) => q / d);
      }
    }
    return best[2] < 0 ? best.map((q) => -q) : best;
  }

  const SHADE = [38, 30, 58];
  function tone(rgb, b) {
    const to = b > 1 ? [255, 255, 255] : SHADE;
    const k = Math.min(0.62, b > 1 ? (b - 1) * 1.15 : (1 - b) * 0.92);
    return `rgb(${rgb.map((v, i) => Math.round(v + (to[i] - v) * k)).join()})`;
  }

  function paint(c, item, papers) {
    const { view, shape, flip } = item;
    const front = item.gold ? GOLD : (PAPERS[papers] ?? PAPERS.bright)[item.model.id][item.tint];
    c.save();
    c.translate(item.x, item.y);
    c.rotate(item.turn * flip * item.model.face);
    c.scale(view.s * flip, view.s);
    c.translate(-view.x, -view.y);
    c.lineJoin = "round";
    const thin = 1 / view.s;
    const list = shape.map((f, i) => ({ f, i })).sort((a, b) => a.f.z - b.f.z || a.i - b.i);
    let level = null;
    for (const { f, i } of list) {
      const n = normal(f.pts);
      const lit = 0.52 + 0.64 * Math.max(0, n[0] * flip * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
      // Giấy gấp nhiều lớp không bao giờ phẳng hẳn: mỗi mảnh hơi vênh một kiểu nên sáng tối khác nhau.
      const warp = shape.length > 2 ? (((i * 37) % 11) - 5) * 0.017 : 0;
      const b = lit + warp;
      const pts = f.pts.map(([x, y, z = 0]) => {
        const k = EYE / (EYE - z);
        return [view.x + (x - view.x) * k, y * k + (1 - k) * view.y * 0.6];
      });
      c.beginPath();
      pts.forEach((p, j) => (j ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
      c.closePath();
      // Bóng của lớp trên đổ xuống lớp dưới.
      if (level !== null && f.z !== level) {
        c.lineWidth = 1.7 * thin;
        c.strokeStyle = "rgba(30, 20, 40, 0.16)";
        c.stroke();
      }
      level = f.z;
      const rgb = f.up ? front : BACK;
      const [p, q] = [pts[0], pts[Math.floor(pts.length / 2)]];
      const g = c.createLinearGradient(p[0], p[1], q[0], q[1]);
      g.addColorStop(0, tone(rgb, b + 0.07));
      g.addColorStop(1, tone(rgb, b - 0.09));
      c.fillStyle = g;
      c.fill();
      // Mép giấy và nếp gấp: một nét sậm mảnh cùng tông.
      c.lineWidth = 0.55 * thin;
      c.strokeStyle = tone(rgb, b - 0.42);
      c.stroke();
    }
    c.restore();
  }

  function shadow(c, item) {
    const high = Math.max(0, 30.5 - item.y);
    if (high > 26) return;
    const w = 11 - high * 0.2;
    c.beginPath();
    c.ellipse(item.x, 31, w, 0.9, 0, 0, Math.PI * 2);
    c.fillStyle = `rgba(10, 8, 20, ${0.3 * (1 - high / 26)})`;
    c.fill();
  }

  /** Nhãn giấy cạnh tờ đang chờ. */
  function label(c, text, x, side, size, font, limit) {
    c.font = `600 ${size}px ${font}`;
    c.textAlign = "left";
    c.textBaseline = "middle";
    const w = c.measureText(text).width + 12;
    const at = Math.min(Math.max(1, side > 0 ? x : x - w), Math.max(1, limit - w - 1));
    const h = Math.max(17, size * 1.4);
    const y = 16 - h / 2;
    c.beginPath();
    c.moveTo(at, y);
    c.lineTo(at + w - 5, y);
    c.lineTo(at + w, y + 5);
    c.lineTo(at + w, y + h);
    c.lineTo(at, y + h);
    c.closePath();
    c.fillStyle = "#fbf7ec";
    c.fill();
    c.lineWidth = 0.6;
    c.strokeStyle = "#8d8371";
    c.stroke();
    // Góc nhãn gấp lại.
    c.beginPath();
    c.moveTo(at + w - 5, y);
    c.lineTo(at + w - 5, y + 5);
    c.lineTo(at + w, y + 5);
    c.closePath();
    c.fillStyle = "#d9cfb8";
    c.fill();
    c.stroke();
    c.fillStyle = "#33291f";
    c.fillText(text, at + 6, 16.4);
    return [at - 1, at + w + 1];
  }

  globalThis.OrigamiPaper = { H, PAPERS, normal, paint, shadow, label };
})();
