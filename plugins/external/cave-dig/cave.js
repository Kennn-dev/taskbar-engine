// Vách hang, các tầng đất và cả khung hình. Đất tính theo từng điểm ảnh từ lưới đào: mép vỡ lởm chởm,
// có bóng đổ xuống vách. Phần không đổi vẽ sẵn một lần; đào tới đâu tính lại tới đó.
(function () {
  "use strict";
  const { random, pieces, byId, FINDS } = globalThis.CaveFinds;
  const { H, BARE } = globalThis.CaveDig;
  const Fig = globalThis.CaveFigures;
  const { PAINT, limb, hand } = Fig;
  const { paint, shards, trace } = globalThis.CaveRelics;
  const TAU = Math.PI * 2;

  /** Ngăn bảo tàng bên trái, phiến đá ghép bên phải. */
  const NICHE = 27;
  const SLAB = 52;
  const FONT = '"Segoe UI", system-ui, sans-serif';

  function createCave(makeCanvas) {
    const layer = () => {
      const c = makeCanvas();
      return { c, g: c.getContext("2d") };
    };
    const wall = layer();
    const dirt = layer();
    const front = layer();
    let W = 0;
    let k = 1;
    let digW = 0;
    let tex = null; // màu đất, từng điểm ảnh
    let grit = null; // nhiễu cho mép vỡ
    let img = null;
    let inks = {};
    let shardSet = null;
    let icons = {};

    /** Màu bột: có hạt, để hở lấm tấm vách đá phía sau. Hạt nằm yên trên đá khi hình cử động. */
    function ink(name) {
      const color = PAINT[name] || name;
      if (inks[color]) return inks[color];
      const c = makeCanvas();
      c.width = c.height = 96;
      const g = c.getContext("2d");
      const d = g.createImageData(96, 96);
      const r = random(77);
      const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
      for (let i = 0; i < 96 * 96; i++) {
        const n = r();
        const tone = 0.86 + r() * 0.28;
        for (let e = 0; e < 3; e++) d.data[i * 4 + e] = Math.min(255, rgb[e] * tone);
        d.data[i * 4 + 3] = n < 0.07 ? 110 : n < 0.24 ? 200 : 250;
      }
      g.putImageData(d, 0, 0);
      const p = wall.g.createPattern(c, "repeat");
      if (p?.setTransform && typeof DOMMatrix !== "undefined") p.setTransform(new DOMMatrix().scale(1 / k));
      return (inks[color] = p || color);
    }

    function size(l, w, h) {
      l.c.width = Math.max(1, Math.round(w));
      l.c.height = Math.max(1, Math.round(h));
    }

    function layout(width, scale) {
      if (width === W && scale === k) return;
      W = width;
      k = scale;
      digW = Math.max(40, W - NICHE - SLAB);
      inks = {};
      icons = {};
      shardSet = null;
      paintWall();
      paintDirt();
      paintFront();
    }

    function blotch(g, r, n, colors, w, big) {
      for (let i = 0; i < n; i++) {
        g.fillStyle = colors[Math.floor(r() * colors.length)];
        g.beginPath();
        g.ellipse(r() * w, r() * H, big * (0.4 + r()), big * (0.15 + r() * 0.4), r() * 3, 0, TAU);
        g.fill();
      }
    }

    function paintWall() {
      size(wall, digW * k, H * k);
      const g = wall.g;
      g.setTransform(k, 0, 0, k, 0, 0);
      const r = random(11);
      g.fillStyle = "#dcbb86";
      g.fillRect(0, 0, digW, H);
      blotch(g, r, digW / 3, ["rgba(240,218,170,.5)", "rgba(196,142,82,.28)", "rgba(176,110,60,.18)", "rgba(250,234,196,.4)"], digW, 13);
      g.strokeStyle = "rgba(110,66,36,.35)";
      g.lineWidth = 0.5;
      for (let i = 0; i < digW / 26; i++) {
        let [x, y] = [r() * digW, r() * H];
        g.beginPath();
        g.moveTo(x, y);
        for (let s = 0; s < 5; s++) g.lineTo((x += 2 + r() * 5), (y += (r() - 0.5) * 5));
        g.stroke();
      }
      for (let i = 0; i < digW * 5; i++) {
        g.fillStyle = r() < 0.5 ? "rgba(90,50,26,.22)" : "rgba(255,244,214,.4)";
        g.fillRect(r() * digW, r() * H, 0.5, 0.5);
      }
      // Tranh cũ đã phai: bàn tay, hàng chấm, đường zích zắc.
      for (let x = 16; x < digW - 10; x += 34 + r() * 26) {
        g.save();
        g.translate(x, 11 + r() * 9);
        g.globalAlpha = 0.5;
        const what = r();
        if (what < 0.5) {
          g.rotate((r() - 0.5) * 0.7);
          hand(g, ink, r() < 0.6 ? "red" : "black", 1.05, r() < 0.65);
        } else if (what < 0.75) {
          g.fillStyle = ink("red");
          for (let i = 0; i < 9; i++) {
            g.beginPath();
            g.arc((i % 5) * 3, Math.floor(i / 5) * 3.4, 0.95, 0, TAU);
            g.fill();
          }
        } else {
          g.strokeStyle = ink("black");
          g.lineWidth = 0.9;
          g.beginPath();
          for (let i = 0; i < 8; i++) g.lineTo(i * 2.4, i % 2 ? 3 : -1);
          g.stroke();
        }
        g.restore();
      }
      // Nền đá dưới chân các hình vẽ.
      g.fillStyle = "rgba(120,66,34,.35)";
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= digW; x += 4) g.lineTo(x, 30.2 + Math.sin(x * 0.21) * 0.5);
      g.lineTo(digW, H);
      g.fill();
    }

    /** Màu của từng tầng đất, vẽ một lần rồi đọc ra điểm ảnh. */
    function paintDirt() {
      size(dirt, digW * k, H * k);
      const g = dirt.g;
      g.setTransform(k, 0, 0, k, 0, 0);
      const r = random(23);
      const wave = (x, b) => b + Math.sin(x * 0.045 + b) * 1.5 + Math.sin(x * 0.13 + b * 2) * 0.7;
      const band = (top, color) => {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(0, H);
        for (let x = 0; x <= digW + 3; x += 3) g.lineTo(x, wave(x, top));
        g.lineTo(digW, H);
        g.fill();
      };
      g.fillStyle = "#4a3022";
      g.fillRect(0, 0, digW, H);
      band(5.5, "#7e4526");
      band(11, "#a4512a");
      band(17, "#744028");
      band(21.5, "#4b2e23");
      band(27.5, "#33221c");
      blotch(g, r, digW / 2, ["rgba(255,210,150,.07)", "rgba(20,8,4,.12)"], digW, 9);
      // Đường ngăn tầng: chấm than và gạch đất son.
      [[11, "#e0a35a"], [21.5, "#c98a4c"]].forEach(([y, color], n) => {
        g.fillStyle = color;
        for (let x = 2; x < digW; x += n ? 3.4 : 2.6) {
          g.globalAlpha = 0.35 + r() * 0.4;
          g.beginPath();
          g.ellipse(x, wave(x, y), n ? 1 : 0.6, 0.5, 0, 0, TAU);
          g.fill();
        }
      });
      g.globalAlpha = 1;
      // Đá cuội, vỏ ốc, rễ cây.
      for (let i = 0; i < digW / 7; i++) {
        const [x, y, s] = [r() * digW, 7 + r() * 23, 0.7 + r() * 1.7];
        g.fillStyle = ["#b99a74", "#8d7a68", "#c9ad80", "#5f4c40"][Math.floor(r() * 4)];
        g.beginPath();
        g.ellipse(x, y, s, s * 0.7, r() * 3, 0, TAU);
        g.fill();
        g.fillStyle = "rgba(20,8,4,.35)";
        g.beginPath();
        g.ellipse(x + 0.2, y + s * 0.4, s * 0.8, s * 0.3, 0, 0, TAU);
        g.fill();
      }
      g.fillStyle = "#2c1b13";
      for (let x = 8; x < digW; x += 14 + r() * 26) {
        const s = r() - 0.5;
        limb(g, [[x, 1], [x + s * 4, 4.5], [x + s * 3 + 1, 8], [x + s * 9, 11]], [1.1, 0.8, 0.5, 0.2]);
        limb(g, [[x + s * 4, 4.5], [x + s * 4 - 3, 7]], [0.6, 0.2]);
      }
      const [w, h] = [dirt.c.width, dirt.c.height];
      tex = g.getImageData(0, 0, w, h).data.slice();
      grit = new Float32Array(w * h);
      const r2 = random(41);
      const cells = Array.from({ length: 4096 }, r2);
      const soft = (x, y) => {
        const [i, j] = [Math.floor(x), Math.floor(y)];
        const [u, v] = [x - i, y - j];
        const at = (a, b) => cells[((b & 63) * 64 + (a & 63)) & 4095];
        return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
      };
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) grit[j * w + i] = soft((i / k) * 0.42, (j / k) * 0.42) * 0.6 + soft((i / k) * 1.15 + 9, (j / k) * 1.15) * 0.3 + r2() * 0.1 - 0.5;
      img = g.createImageData(w, h);
    }

    /** Tính lại đất từ cột x0 tới x1 (ô). `fall(x)`: đất mới đổ tới độ cao nào (0 đáy, 1 đầy). */
    function soil(site, x0 = 0, x1 = digW, fall = null) {
      const [w, h] = [dirt.c.width, dirt.c.height];
      const { cols } = site;
      const sx = cols / w;
      const sy = H / h;
      const from = Math.max(0, Math.floor((x0 * w) / digW));
      const to = Math.min(w, Math.ceil((x1 * w) / digW));
      const n = to - from;
      if (n <= 0) return;
      const row = new Float32Array(n * h);
      for (let j = 0; j < h; j++) {
        const v = Math.min(H - 1.001, Math.max(0, (j + 0.5) * sy - 0.5));
        const j0 = Math.floor(v);
        const fv = v - j0;
        for (let i = 0; i < n; i++) {
          const u = Math.min(cols - 1.001, Math.max(0, (from + i + 0.5) * sx - 0.5));
          const i0 = Math.floor(u);
          const fu = u - i0;
          const a = j0 * cols + i0;
          const s = site.soil;
          let z = (s[a] * (1 - fu) + s[a + 1] * fu) * (1 - fv) + (s[a + cols] * (1 - fu) + s[a + cols + 1] * fu) * fv;
          if (fall && 1 - j / h > fall(((from + i) * digW) / w)) z = 0;
          row[j * n + i] = z <= 0.02 ? -1 : z + grit[j * w + from + i] * (z > 0.97 ? 0.12 : 0.5);
        }
      }
      const e = Math.max(1, Math.round(k * 0.8));
      const d = img.data;
      for (let j = 0; j < h; j++)
        for (let i = 0; i < n; i++) {
          const q = j * n + i;
          const p = (j * w + from + i) * 4;
          const z = row[q];
          const up = j >= e && i >= e ? row[q - e * n - e] : z;
          // Mép đất chuyển dần trong khoảng một điểm ảnh cho khỏi răng cưa.
          const cover = Math.max(0, Math.min(1, (z - BARE) * 5 + 0.5));
          const far = j >= e * 2 && i >= e * 2 ? row[q - 2 * e * n - 2 * e] : -1;
          const shade = Math.max(0, Math.min(1, (up - BARE) * 4 + 0.5)) * 0.58 + Math.max(0, Math.min(1, (far - BARE) * 4 + 0.5)) * 0.2;
          const alpha = cover + shade * (1 - cover);
          if (alpha <= 0) {
            d[p + 3] = 0;
            continue;
          }
          const down = j + e < h && i + e < n ? row[q + e * n + e] : z;
          // Chỗ trống bên trên-trái thì mép bắt sáng, bên dưới-phải thì mép tối.
          const tilt = Math.max(-0.45, Math.min(0.6, (Math.max(0, z) - Math.max(0, up)) * 1.1 + (Math.max(0, z) - Math.max(0, down)) * -0.7));
          const m = ((0.6 + 0.4 * Math.max(0, Math.min(1, z))) * (1 + tilt) * cover) / alpha;
          const o = 1 - cover / alpha;
          d[p] = tex[p] * m + 40 * o;
          d[p + 1] = tex[p + 1] * m + 16 * o;
          d[p + 2] = tex[p + 2] * m + 8 * o;
          d[p + 3] = alpha * 255;
        }
      dirt.g.putImageData(img, 0, 0, from, 0, n, h);
    }

    function paintFront() {
      size(front, W * k, H * k);
      const g = front.g;
      g.setTransform(k, 0, 0, k, 0, 0);
      const r = random(5);
      // Ngăn đá bên trái và phiến đá bên phải: cùng một khối đá sẫm, viền đẽo.
      const block = (x, w, fill) => {
        g.fillStyle = fill;
        g.beginPath();
        const edge = [];
        for (let y = 0; y <= H; y += 4) edge.push([x + (r() - 0.5) * 1.6, y]);
        for (let y = H; y >= 0; y -= 4) edge.push([x + w + (r() - 0.5) * 1.6, y]);
        trace(g, edge);
        g.fill();
        g.save();
        g.clip();
        for (let i = 0; i < w * 6; i++) {
          g.fillStyle = r() < 0.5 ? "rgba(0,0,0,.16)" : "rgba(255,236,200,.14)";
          g.fillRect(x + r() * w, r() * H, 0.4 + r(), 0.4 + r() * 0.5);
        }
        g.restore();
      };
      block(0, NICHE, "#8a5a38");
      block(W - SLAB, SLAB, "#c7a070");
      g.fillStyle = "rgba(255,236,200,.35)";
      for (let y = 1; y < H; y += 1.2) g.fillRect(W - SLAB - 0.4 + r() * 0.5, y, 0.8, 0.9);
      // Hốc tối trong ngăn.
      g.fillStyle = "#2a1710";
      Fig.curve(g, [[3, 27.5], [2.6, 12], [6, 4], [13.5, 2.4], [21, 4], [24.4, 12], [24, 27.5], [13, 28.4]]);
      g.fill();
      g.fillStyle = "#b07a4c";
      g.fillRect(3, 22.6, 21, 1.5);
      // Mặt phiến đá quét vôi cho sáng.
      g.fillStyle = "#ead6ab";
      Fig.curve(g, [[W - 49, 5], [W - 26, 2.2], [W - 4, 4.4], [W - 2.6, 16], [W - 4, 28], [W - 26, 30], [W - 49, 28], [W - 50.4, 16]]);
      g.fill();
      for (let i = 0; i < 240; i++) {
        g.fillStyle = r() < 0.5 ? "rgba(150,96,50,.2)" : "rgba(255,250,232,.5)";
        g.fillRect(W - 48 + r() * 44, 4 + r() * 24, 0.5, 0.5);
      }
    }

    /** Cả dải có mép đá lởm chởm ở hai đầu và trên đỉnh, thay vì hình chữ nhật. */
    function chew(g) {
      g.globalCompositeOperation = "destination-out";
      g.fillStyle = "#000";
      const r = random(8);
      g.beginPath();
      g.moveTo(0, 0);
      for (let x = 0; x <= W; x += 3) g.lineTo(x, r() * 0.9);
      g.lineTo(W, 0);
      for (let y = 0; y <= H; y += 2.5) g.lineTo(W - r() * 1.5 - (y < 4 ? 4 - y : 0) * 0.6, y);
      g.lineTo(W + 1, H);
      g.lineTo(W + 1, -1);
      g.lineTo(-1, -1);
      g.lineTo(-1, H);
      for (let y = H; y >= 0; y -= 2.5) g.lineTo(r() * 1.5 + (y < 4 ? 4 - y : 0) * 0.6, y);
      g.closePath();
      g.fill();
      g.globalCompositeOperation = "source-over";
    }

    const slab = () => ({ x: W - SLAB / 2, y: 16.2 });

    function shard(id) {
      if (!shardSet || shardSet.id !== id) shardSet = { id, ...shards(id, Math.max(2, k * 1.5), makeCanvas) };
      return shardSet;
    }

    /** Mảnh thứ i đặt tâm ở (x, y). */
    function piece(g, id, i, x, y, turn, lift = 0) {
      const s = shard(id);
      const p = pieces(id)[i];
      const [w, h] = [s.whole.width / s.k, s.whole.height / s.k];
      g.save();
      g.translate(x, y - lift);
      g.rotate(turn);
      if (lift > 0) {
        g.save();
        g.globalAlpha *= 0.4;
        g.filter = "brightness(0)";
        g.drawImage(s.list[i], -w / 2 - p.cx + 0.9, -h / 2 - p.cy + 1.3 + lift * 0.5, w, h);
        g.restore();
      }
      g.drawImage(s.list[i], -w / 2 - p.cx, -h / 2 - p.cy, w, h);
      g.restore();
    }

    function whole(g, id, x, y, scale = 1, turn = 0, known = true) {
      const key = `${id}${known}`;
      if (!icons[key]) {
        const c = makeCanvas();
        const q = Math.max(2, k * 1.5);
        c.width = Math.ceil(48 * q);
        c.height = Math.ceil(27 * q);
        const cg = c.getContext("2d");
        cg.setTransform(q, 0, 0, q, c.width / 2, c.height / 2);
        if (known) paint(cg, id);
        else {
          trace(cg, byId[id].outline);
          cg.fillStyle = "rgba(20,8,4,.35)";
          cg.fill();
          cg.strokeStyle = "rgba(240,214,166,.6)";
          cg.lineWidth = 1;
          cg.setLineDash([2.4, 1.8]);
          cg.stroke();
        }
        icons[key] = c;
      }
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.drawImage(icons[key], -24 * scale, -13.5 * scale, 48 * scale, 27 * scale);
      g.restore();
    }

    /** Bảng chữ quanh (x, y); có `beside` thì đứng cạnh một vật rộng chừng đó, không che nó. */
    function plate(g, text, x, y, size, beside = 0) {
      g.font = `600 ${size}px ${FONT}`;
      const w = g.measureText(text).width + 8;
      const h = size * 1.5;
      if (beside) x += (x + beside / 2 + w < W ? 1 : -1) * (beside + w) / 2;
      const left = Math.max(1, Math.min(W - w - 1, x - w / 2));
      const top = Math.max(1, Math.min(H - h - 0.5, y - h / 2));
      g.fillStyle = "#24140ef2";
      g.beginPath();
      if (g.roundRect) g.roundRect(left, top, w, h, 2.5);
      else g.rect(left, top, w, h);
      g.fill();
      g.fillStyle = "#f7e8c6";
      g.textBaseline = "middle";
      g.fillText(text, left + 4, top + h / 2 + 0.4);
    }

    // ---- Bảo tàng ------------------------------------------------------------------

    /** Các ngăn của một trang: { id, x, scale }. */
    function shelf(page) {
      const room = W - NICHE;
      const per = Math.max(1, Math.min(FINDS.length, Math.floor(room / 30)));
      const wide = room / per;
      const pages = Math.ceil(FINDS.length / per);
      const list = FINDS.slice(page * per, page * per + per).map((f, i) => {
        const xs = f.outline.map((p) => p[0]);
        const half = Math.max(...xs, -Math.min(...xs));
        return { id: f.id, x: NICHE + wide * (i + 0.5), w: wide, scale: Math.min(0.86, (wide - 4) / (half * 2)) };
      });
      return { list, pages };
    }

    function museum(g, s) {
      g.fillStyle = "#6b4229";
      g.fillRect(NICHE - 1, 0, W, H);
      const { list } = shelf(s.page);
      for (const it of list) {
        const near = s.hover === it.id;
        g.fillStyle = near ? "#4a2a1a" : "#33190f";
        const [l, r] = [it.x - it.w / 2 + 1.2, it.x + it.w / 2 - 1.2];
        Fig.curve(g, [[l, 28], [l, 10], [l + 4, 3], [it.x, 1.6], [r - 4, 3], [r, 10], [r, 28], [it.x, 29]]);
        g.fill();
        const own = s.museum[it.id];
        whole(g, it.id, it.x, 15.6, it.scale * (near && own ? 1.08 : 1), near && own ? Math.sin(s.t * 3) * 0.05 : 0, !!own);
        g.fillStyle = "#b07a4c";
        g.fillRect(l, 28.2, r - l, 1.6);
        if (own?.fine) {
          // Bàn tay đỏ: đào lên không mẻ miếng nào.
          g.save();
          g.translate(r - 3.6, 7.6);
          hand(g, ink, "#d8552c", 0.68);
          g.restore();
        }
      }
    }

    // ---- Cả khung hình -------------------------------------------------------------

    function frame(g, s) {
      const { site } = s;
      const id = site.find;
      g.setTransform(s.scale, 0, 0, s.scale, 0, 0);
      g.save();
      g.translate(NICHE, 0);
      g.beginPath();
      g.rect(-1, 0, digW + 2, H);
      g.clip();
      g.drawImage(wall.c, 0, 0, digW, H);
      const parts = pieces(id);
      if (s.phase !== "fill" || s.t0 > 1.2) site.frags.forEach((f, i) => f.state === 0 && piece(g, id, i, f.x, f.y, f.turn));
      for (const a of s.actors) if (a.mode !== "haul" && a.mode !== "cheer") Fig.draw(g, a, ink);
      for (const q of s.shafts) Fig.spear(g, q.x, q.y, Math.atan2(q.vy, q.vx), ink);
      g.drawImage(dirt.c, 0, 0, digW, H);
      g.restore();

      g.drawImage(front.c, 0, 0, W, H);
      const at = slab();

      // Trên phiến đá: nét than của hình cần ghép, rồi các mảnh đã khớp.
      if (!s.cargo && s.phase !== "fill") {
        g.save();
        g.translate(at.x, at.y);
        trace(g, byId[id].outline);
        g.strokeStyle = "rgba(60,30,16,.62)";
        g.lineWidth = 0.8;
        g.setLineDash([2, 1.5]);
        g.stroke();
        g.setLineDash([]);
        g.restore();
        site.frags.forEach((f, i) => f.state === 2 && piece(g, id, i, at.x + parts[i].cx, at.y + parts[i].cy, 0));
        if (s.whole > 0) whole(g, id, at.x, at.y - Math.sin(Math.min(1, s.whole) * Math.PI) * 2, 1 + Math.sin(Math.min(1, s.whole) * Math.PI) * 0.1);
      }

      // Ngăn bảo tàng: món mới nhất và số món đã có.
      const have = FINDS.filter((f) => s.museum[f.id]).length;
      if (s.latest) whole(g, s.latest, 13.4, 14.6, 0.44);
      g.fillStyle = ink("white");
      if (!s.latest) {
        g.save();
        g.translate(13.4, 15);
        g.globalAlpha = 0.75;
        hand(g, ink, "ochre", 1.25);
        g.restore();
      }
      if (s.nicheHot) {
        g.strokeStyle = "#f3c069";
        g.lineWidth = 1;
        Fig.curve(g, [[3, 27.5], [2.6, 12], [6, 4], [13.5, 2.4], [21, 4], [24.4, 12], [24, 27.5], [13, 28.4]]);
        g.stroke();
      }
      // Mỗi món một vạch than, như người xưa đếm.
      for (let i = 0; i < 12; i++) {
        g.fillStyle = i < have ? "#f7dfae" : "rgba(247,223,174,.22)";
        g.fillRect(3.4 + i * 1.72, 25.2, 0.95, 2.6);
      }

      // Người khiêng và cổ vật đi trước mọi lớp đất.
      const haulers = s.actors.filter((a) => a.mode === "haul" || a.mode === "cheer");
      g.save();
      g.translate(NICHE, 0);
      if (s.cargo) {
        whole(g, id, s.cargo.x, s.cargo.y - 5, 0.62, s.cargo.tilt);
      }
      for (const a of haulers) Fig.draw(g, a, ink);
      g.restore();

      // Mảnh đã long ra: nổi trên mặt đất, mảnh đang cầm thì nhấc cao.
      site.frags.forEach((f, i) => {
        if (f.state !== 1) return;
        const held = s.held === i;
        const wob = held ? Math.sin(s.t * 6) * 0.05 : Math.sin(s.t * 2.2 + i * 2) * 0.06;
        piece(g, id, i, NICHE + f.x, f.y, f.turn + wob, held ? 1.6 : 0.7 + Math.sin(s.t * 2.2 + i) * 0.35 + (f.pop || 0) * 5);
      });

      for (const p of s.dust) {
        g.globalAlpha = Math.min(1, p.left * 3);
        g.fillStyle = p.color;
        g.beginPath();
        g.arc(NICHE + p.x, p.y, p.r, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
      for (const h of s.hands) {
        g.save();
        g.translate(h.x, h.y);
        g.rotate(h.turn);
        const u = Math.min(1, h.t * 5);
        g.globalAlpha = Math.min(1, h.left);
        hand(g, ink, "red", h.size * (1.5 - u * 0.5));
        g.restore();
      }
      if (s.open) museum(g, s);
      chew(g);
      if (s.tool) tool(g, s.tool);
      if (s.note) plate(g, s.note.text, s.note.x, s.note.y, s.noteSize, s.note.beside);
    }

    /** Chổi lông (lông trễ theo hướng quét) hoặc búa đá. */
    function tool(g, q) {
      g.save();
      g.translate(q.x, q.y);
      if (q.hit > 0) {
        g.rotate(-0.9 + (1 - q.hit) * 1.2);
        g.fillStyle = "#6d4022";
        limb(g, [[0, 0], [8.5, -6.5]], [1.7, 1.3]);
        g.fillStyle = "#a9b3b0";
        limb(g, [[-1.8, 2], [1.6, -2.4]], [1.2, 3.8]);
        g.strokeStyle = "#241712";
        g.lineWidth = 0.6;
        Fig.curve(g, [[-0.8, -0.8], [0.6, -1.8], [2, -0.4], [0.6, 0.8]]);
        g.stroke();
      } else {
        const b = q.bend;
        g.fillStyle = "#241712";
        limb(g, [[2.6, -3.4], [9.4, -11.6]], [3.2, 2.2]);
        g.fillStyle = "#c98a34";
        limb(g, [[2.6, -3.4], [9.2, -11.4]], [2.1, 1.2]);
        for (let i = -3; i <= 3; i++) {
          const root = [2 + i * 0.42, -2.9 + i * 0.36];
          const tip = [i * 0.62 - b * 2.6, 0.8 + i * 0.5 - Math.abs(b) * 0.8];
          g.fillStyle = i % 2 ? "#f7e8c6" : "#5d2f1b";
          limb(g, [root, [(root[0] + tip[0]) / 2 - b * 0.4, (root[1] + tip[1]) / 2 + 0.3], tip], [0.95, 0.9, 0.35]);
        }
      }
      g.restore();
    }

    return { layout, soil, frame, slab, shelf, plate, get digW() { return digW; }, NICHE, SLAB };
  }

  globalThis.CaveScene = { createCave, NICHE, SLAB };
})();
