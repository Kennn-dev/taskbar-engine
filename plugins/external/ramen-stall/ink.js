// Đồ nghề vẽ manga: chỉ có đen và trắng, sắc xám là chấm tram. Tính theo u (taskbar cao 48 u).
(function () {
  "use strict";
  const BLACK = "#0d0d0f";
  const WHITE = "#ffffff";
  const FONT = '"Bangers", Impact, "Arial Black", sans-serif';

  function createInk() {
    let k = 1;
    let tones = {};

    /** Ô chấm tram so le, tính bằng điểm ảnh màn hình để chấm luôn đều và nét. */
    function cell(name) {
      const [gap, size, dark] = { light: [2.3, 1], mid: [1.9, 1.35], deep: [2.3, 0.8, true] }[name];
      const n = Math.max(2, Math.round(gap * k)) * 2;
      const c = document.createElement("canvas");
      c.width = c.height = n;
      const x = c.getContext("2d");
      if (dark) {
        x.fillStyle = BLACK;
        x.fillRect(0, 0, n, n);
      }
      x.fillStyle = dark ? WHITE : BLACK;
      const r = Math.max(0.5, (size * k) / 2);
      for (const [px, py] of [[n / 4, n / 4], [(n * 3) / 4, (n * 3) / 4]]) {
        x.beginPath();
        if (r < 1) x.rect(Math.floor(px), Math.floor(py), 1, 1);
        else x.arc(px, py, r, 0, 7);
        x.fill();
      }
      return c;
    }

    /** Mẫu chấm, khớp điểm ảnh dù ngữ cảnh đang phóng to `k` lần. */
    function tone(x, name) {
      const c = (tones[name] ??= cell(name));
      const p = x.createPattern(c, "repeat");
      if (p?.setTransform) p.setTransform(new DOMMatrix().scale(1 / k));
      return p;
    }

    return {
      tone,
      scale(next) {
        if (next === k) return;
        k = next;
        tones = {};
      },
      get k() {
        return k;
      },
    };
  }

  /** Tô rồi viền mực. */
  function ink(x, fill, width = 1.3) {
    if (fill) {
      x.fillStyle = fill;
      x.fill();
    }
    if (width) {
      x.strokeStyle = BLACK;
      x.lineWidth = width;
      x.stroke();
    }
  }

  /** Chữ tượng thanh: đen viền trắng, nghiêng, bung ra rồi đứng lại. `a`: tuổi 0..1. */
  function shout(x, { text, at, y, size, tilt = -0.1, invert = false }, a) {
    const pop = a < 0.14 ? 0.5 + (a / 0.14) * 0.65 : a < 0.24 ? 1.15 - ((a - 0.14) / 0.1) * 0.15 : 1;
    x.save();
    x.translate(at, y);
    x.rotate(tilt);
    x.scale(pop, pop);
    x.font = `${size}px ${FONT}`;
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.lineJoin = "round";
    x.lineWidth = size * 0.34;
    x.strokeStyle = invert ? BLACK : WHITE;
    x.strokeText(text, 0, 0);
    x.fillStyle = invert ? WHITE : BLACK;
    x.fillText(text, 0, 0);
    x.restore();
  }

  /** Nét tập trung: các vệt nhọn chụm về tâm, chừa một khoảng trống bầu dục ở giữa. */
  function focus(x, cx, cy, rx, ry, out, seed, n = 26) {
    x.fillStyle = BLACK;
    for (let i = 0; i < n; i++) {
      const j = Math.sin((i + 1) * 78.233 + seed * 12.9898) * 43758.5453;
      const f = j - Math.floor(j);
      const a = ((i + f * 0.7) / n) * Math.PI * 2;
      const w = 0.018 + f * 0.035;
      const near = 1 + f * 0.35;
      x.beginPath();
      x.moveTo(cx + Math.cos(a) * rx * near, cy + Math.sin(a) * ry * near);
      x.lineTo(cx + Math.cos(a - w) * out, cy + Math.sin(a - w) * out);
      x.lineTo(cx + Math.cos(a + w) * out, cy + Math.sin(a + w) * out);
      x.closePath();
      x.fill();
    }
  }

  /** Bong bóng nổ hình gai. */
  function burst(x, cx, cy, rx, ry, seed, n = 13) {
    x.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const j = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453;
      const f = j - Math.floor(j);
      const r = i % 2 ? 0.72 + f * 0.08 : 0.94 + f * 0.22;
      const a = (i / (n * 2)) * Math.PI * 2;
      x[i ? "lineTo" : "moveTo"](cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r);
    }
    x.closePath();
  }

  /** Hai đoạn tay hay chân; trả lại chỗ khuỷu. `side`: gập về phía nào. */
  function joint(from, to, a, b, side) {
    const d = Math.min(a + b - 0.1, Math.max(Math.abs(a - b) + 0.1, Math.hypot(to.x - from.x, to.y - from.y)));
    const dir = Math.atan2(to.y - from.y, to.x - from.x);
    const bend = Math.acos(Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d)))) * side;
    return {
      mid: { x: from.x + Math.cos(dir + bend) * a, y: from.y + Math.sin(dir + bend) * a },
      end: { x: from.x + Math.cos(dir) * d, y: from.y + Math.sin(dir) * d },
    };
  }

  /** Cánh tay có viền: vẽ đậm bằng mực rồi phủ ruột lên. */
  function arm(x, from, to, { len = 9, side = 1, wide = 4.6, fill = WHITE } = {}) {
    const j = joint(from, to, len, len, side);
    const line = (w, color) => {
      x.lineWidth = w;
      x.strokeStyle = color;
      x.beginPath();
      x.moveTo(from.x, from.y);
      x.lineTo(j.mid.x, j.mid.y);
      x.lineTo(j.end.x, j.end.y);
      x.stroke();
    };
    x.lineCap = x.lineJoin = "round";
    line(wide + 2, BLACK);
    line(wide - 0.4, fill);
    x.beginPath();
    x.arc(j.end.x, j.end.y, wide * 0.55, 0, 7);
    ink(x, WHITE, 1.1);
    x.lineCap = "butt";
    return j.end;
  }

  globalThis.RamenInk = { BLACK, WHITE, FONT, createInk, ink, shout, focus, burst, arm, joint };
})();
