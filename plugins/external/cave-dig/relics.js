// Vẽ mười hai cổ vật và cắt chúng thành mảnh. Tọa độ theo ô, tâm (0, 0), cùng đường viền với finds.js.
(function () {
  "use strict";
  const { byId, pieces, pieceAt, random } = globalThis.CaveFinds;
  const { limb, curve } = globalThis.CaveFigures;
  const TAU = Math.PI * 2;
  const [BW, BH] = [48, 27];

  const BASE = {
    pot: ["#d88a55", "#8e4524"], axe: ["#aebabb", "#5b6b70"], drum: ["#8fb39b", "#3f6b5c"], mask: ["#e09a63", "#9a4a2a"],
    horse: ["#f6ebcf", "#c2a676"], flute: ["#f3e4bd", "#b8945c"], dagger: ["#93b89c", "#40705c"], ammonite: ["#e3b878", "#8b5a34"],
    trilobite: ["#8d8078", "#3f3632"], fish: ["#e8d2a0", "#ab8550"], mammoth: ["#f4e8c9", "#b89b6b"], sabre: ["#f2e3c0", "#b3905c"],
  };

  function trace(g, pts) {
    g.beginPath();
    pts.forEach(([x, y]) => g.lineTo(x, y));
    g.closePath();
  }
  const dot = (g, x, y, r) => {
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  };
  const ring = (g, x, y, r) => {
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.stroke();
  };
  const line = (g, ...pts) => {
    curve(g, pts, false);
    g.stroke();
  };
  const poly = (g, ...pts) => {
    g.beginPath();
    pts.forEach((p) => g.lineTo(...p));
    g.stroke();
  };

  const DETAIL = {
    pot(g, dark) {
      g.lineWidth = 1.1;
      poly(g, [-7.4, -8.4], [7.4, -8.4]);
      g.lineWidth = 0.6;
      for (let r = 0; r < 4; r++) for (let x = -11; x < 11; x += 1.7) poly(g, [x + (r % 2) * 0.8, 0.6 + r * 2.6], [x + 1.1 + (r % 2) * 0.8, 2.4 + r * 2.6]);
      g.lineWidth = 0.8;
      g.beginPath();
      for (let x = -12; x <= 12; x += 2) g.lineTo(x, x % 4 ? -5.6 : -2.6);
      g.stroke();
      g.fillStyle = dark;
      for (let x = -10; x <= 10; x += 4) dot(g, x, -1.6, 0.55);
    },
    axe(g, dark, light) {
      // Vết ghè: từng vảy đá có một cạnh sáng.
      const r = random(4);
      for (let i = 0; i < 26; i++) {
        const a = r() * TAU;
        const d = 2.5 + r() * 7;
        const [x, y] = [Math.cos(a) * d * 0.8, Math.sin(a) * d + 1];
        g.strokeStyle = i % 2 ? light : dark;
        g.lineWidth = 0.6;
        g.beginPath();
        g.arc(x, y, 1.6 + r() * 1.8, a + 2, a + 4);
        g.stroke();
      }
      g.strokeStyle = "rgba(255,255,255,.55)";
      g.lineWidth = 0.45;
      line(g, [0.4, -9], [0.8, -3], [-0.6, 3], [0.4, 8]);
    },
    drum(g, dark, light) {
      g.lineWidth = 0.55;
      for (const r of [4.4, 5.6, 8.9, 10.2]) ring(g, 0, 0, r);
      g.fillStyle = light;
      g.beginPath();
      for (let i = 0; i < 24; i++) g.lineTo(Math.cos((i / 24) * TAU) * (i % 2 ? 1.3 : 3.9), Math.sin((i / 24) * TAU) * (i % 2 ? 1.3 : 3.9));
      g.fill();
      g.fillStyle = dark;
      for (let i = 0; i < 9; i++) {
        g.save();
        g.rotate((i / 9) * TAU);
        g.translate(0, -7.2);
        limb(g, [[-1.8, 0.2], [0.6, 0], [2.3, -0.3]], [0.5, 1.4, 0.3]);
        limb(g, [[0, 0], [-0.9, -1.2]], [0.8, 0.3]);
        g.restore();
      }
      for (let i = 0; i < 32; i++) dot(g, Math.cos((i / 32) * TAU) * 9.55, Math.sin((i / 32) * TAU) * 9.55, 0.36);
    },
    mask(g, dark, light) {
      g.fillStyle = "#24140d";
      for (const s of [-1, 1]) {
        curve(g, [[s * 1.8, -2.4], [s * 4, -4.4], [s * 6.6, -2.8], [s * 4.2, -1]]);
        g.fill();
      }
      curve(g, [[-3, 5], [0, 3.8], [3, 5], [0, 7.8]]);
      g.fill();
      g.fillStyle = light;
      limb(g, [[0, -4], [0, 1.6]], [1, 2.3]);
      g.lineWidth = 0.7;
      g.strokeStyle = "#7d2a14";
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) poly(g, [s * 3.8, 0.8 + i * 1.5], [s * (8 - i * 0.7), 0 + i * 1.7]);
      line(g, [-6, -7], [0, -8.8], [6, -7]);
      line(g, [-6.4, -5.6], [0, -7.2], [6.4, -5.6]);
    },
    horse(g, dark) {
      g.fillStyle = dark;
      dot(g, -10.4, -7.6, 0.65);
      g.lineWidth = 0.7;
      for (let i = 0; i < 6; i++) poly(g, [-7.6 + i * 1.3, -9.2 + i * 1.05], [-7.9 + i * 1.2, -6.8 + i * 0.95]);
      line(g, [-5, -1], [-2, 1.4], [2, 1]);
      line(g, [6, -2.6], [8.4, 0], [8, 3.4]);
      for (let i = 0; i < 4; i++) {
        poly(g, [-1 + i * 2, -2.4], [0 + i * 2, -0.8]);
        poly(g, [0 + i * 2, -2.4], [-1 + i * 2, -0.8]);
      }
    },
    flute(g, dark) {
      g.fillStyle = "#2b1a10";
      for (const x of [-10, -5, 0, 5, 10]) {
        g.beginPath();
        g.ellipse(x, 0, 1, 1.15, 0, 0, TAU);
        g.fill();
      }
      g.lineWidth = 0.5;
      for (const x of [-15, -14, 14, 15]) poly(g, [x, -2.4], [x + 0.4, 2.4]);
      line(g, [-19, -1.4], [-6, -1.3], [12, -1.1]);
    },
    dagger(g, dark, light) {
      g.strokeStyle = light;
      g.lineWidth = 1;
      poly(g, [-5, 0], [18, 0]);
      g.strokeStyle = dark;
      g.lineWidth = 0.5;
      poly(g, [-4, -1.5], [13, -0.9]);
      poly(g, [-4, 1.5], [13, 0.9]);
      for (let x = -16.5; x < -10; x += 1.5) poly(g, [x, -1.4], [x + 0.7, 1.4]);
      ring(g, -7.4, -4.4, 0.9);
      ring(g, -7.4, 4.4, 0.9);
      ring(g, -7.4, 0, 1.2);
    },
    ammonite(g, dark, light) {
      const coil = (q) => 10.2 * Math.exp((q - 5.7) * 0.17);
      g.lineWidth = 1;
      g.beginPath();
      for (let q = -9; q <= 0.9; q += 0.12) g.lineTo(Math.cos(q) * coil(q + 5) , Math.sin(q) * coil(q + 5));
      g.stroke();
      g.lineWidth = 0.55;
      for (let q = -5.4; q < 0.9; q += 0.2) {
        const [r0, r1] = [coil(q - 1.2), coil(q + 5.4)];
        poly(g, [Math.cos(q) * r0, Math.sin(q) * r0], [Math.cos(q + 0.1) * r1, Math.sin(q + 0.1) * r1]);
      }
      g.fillStyle = light;
      dot(g, 0, 0, 0.9);
    },
    trilobite(g, dark, light) {
      g.lineWidth = 0.8;
      line(g, [-4, -8.6], [-2.6, 0], [-4, 8.6]);
      for (let i = 0; i < 9; i++) {
        const x = -1 + i * 1.75;
        const h = 7.6 - i * 0.72;
        line(g, [x + 0.9, -h], [x - 0.5, 0], [x + 0.9, h]);
      }
      g.strokeStyle = light;
      line(g, [-3, -2.6], [6, -2], [14, -0.6]);
      line(g, [-3, 2.6], [6, 2], [14, 0.6]);
      g.strokeStyle = dark;
      curve(g, [[-12.6, 0], [-9, -3], [-4.6, -2.6], [-4.6, 2.6], [-9, 3]]);
      g.stroke();
      g.fillStyle = light;
      dot(g, -8.4, -5.2, 1.2);
      dot(g, -8.4, 5.2, 1.2);
    },
    fish(g, dark) {
      g.strokeStyle = "#5a3a20";
      g.lineWidth = 1;
      line(g, [-10, 0], [0, -0.6], [15, 0.2]);
      g.lineWidth = 0.6;
      for (let x = -7; x < 14; x += 1.9) {
        const h = 5.6 - Math.max(0, x) * 0.32;
        line(g, [x, -0.4], [x + 1, -h * 0.5], [x + 2.6, -h]);
        line(g, [x, 0], [x + 1, h * 0.5], [x + 2.6, h * 0.9]);
      }
      for (let i = -2; i <= 2; i++) poly(g, [15, 0.1], [18.6, i * 3.2]);
      g.fillStyle = "#3b2413";
      dot(g, -14, -1, 1.2);
      line(g, [-10, -5.4], [-9, 0], [-10.4, 5.4]);
    },
    mammoth(g, dark, light) {
      g.fillStyle = "#3b2413";
      curve(g, [[4.6, -3.4], [7.8, -4.4], [8.6, -1.4], [5.6, -0.6]]);
      g.fill();
      dot(g, -0.6, -2.6, 1.1);
      g.lineWidth = 0.7;
      line(g, [2, -10], [5, -7.4], [11, -7.6]);
      for (let i = 0; i < 5; i++) poly(g, [4.6 + i * 1.3, 3], [4.4 + i * 1.2, 5.6]);
      line(g, [-4.6, 5.6], [-10, 9.4], [-16.6, 6.6], [-19, 1]);
      g.strokeStyle = light;
      line(g, [-6, 7.4], [-11, 10], [-17, 7.6]);
    },
    sabre(g, dark) {
      g.fillStyle = "#3b2413";
      curve(g, [[-6.4, -4.6], [-2.6, -6.4], [-0.6, -3], [-4, -1.4]]);
      g.fill();
      curve(g, [[2, -5], [7.6, -5.4], [8, -1.6], [3, -0.6]]);
      g.fill();
      dot(g, -12.8, -2, 1);
      g.lineWidth = 0.7;
      line(g, [-9, 3.6], [0, 2.4], [8.4, 3.6]);
      for (let i = 0; i < 5; i++) poly(g, [-6 + i * 2, 3], [-5.4 + i * 2, 5.4]);
      line(g, [-2, -10], [5, -8], [12, -4.4]);
    },
  };

  function paint(g, id, worn = true) {
    const { outline } = byId[id];
    const [light, dark] = BASE[id];
    g.save();
    g.lineJoin = g.lineCap = "round";
    trace(g, outline);
    const wash = g.createLinearGradient(-6, -12, 6, 12);
    wash.addColorStop(0, light);
    wash.addColorStop(0.55, light);
    wash.addColorStop(1, dark);
    g.fillStyle = wash;
    g.fill();
    g.save();
    g.clip();
    g.strokeStyle = dark;
    g.fillStyle = dark;
    DETAIL[id](g, dark, id === "drum" || id === "dagger" ? "#d9ecd0" : "#fff6df");
    // Hạt bột màu lốm đốm, như mọi thứ khác trên vách.
    if (worn) {
      const r = random(id.length * 31);
      for (let i = 0; i < 90; i++) {
        g.fillStyle = i % 3 ? "rgba(50,25,12,.2)" : "rgba(255,246,220,.3)";
        dot(g, (r() - 0.5) * 46, (r() - 0.5) * 25, 0.22 + r() * 0.35);
      }
    }
    g.restore();
    trace(g, outline);
    g.strokeStyle = "#241712";
    g.lineWidth = 1.05;
    g.stroke();
    g.restore();
  }

  /** Các mảnh của một cổ vật, mỗi mảnh một canvas ở `k` px mỗi ô. */
  function shards(id, k, makeCanvas) {
    const whole = makeCanvas();
    whole.width = Math.ceil(BW * k);
    whole.height = Math.ceil(BH * k);
    const g = whole.getContext("2d");
    g.setTransform(k, 0, 0, k, whole.width / 2, whole.height / 2);
    paint(g, id);
    const parts = pieces(id);
    const src = g.getImageData(0, 0, whole.width, whole.height);
    const { width: w, height: h } = whole;
    const owner = new Int8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) owner[j * w + i] = pieceAt(parts.seeds, (i + 0.5 - w / 2) / k, (j + 0.5 - h / 2) / k);
    const list = parts.map((_, n) => {
      const c = makeCanvas();
      c.width = w;
      c.height = h;
      const cg = c.getContext("2d");
      const out = cg.createImageData(w, h);
      for (let q = 0; q < owner.length; q++) {
        if (owner[q] !== n) continue;
        // Mép vỡ sẫm màu để thấy đường nứt.
        const crack = (q % w && owner[q - 1] !== n) || (q >= w && owner[q - w] !== n) ? 0.45 : 1;
        const s = q * 4;
        for (let e = 0; e < 3; e++) out.data[s + e] = src.data[s + e] * crack;
        out.data[s + 3] = src.data[s + 3];
      }
      cg.putImageData(out, 0, 0);
      return c;
    });
    return { whole, list, k };
  }

  globalThis.CaveRelics = { paint, shards, trace, BW, BH };
})();
