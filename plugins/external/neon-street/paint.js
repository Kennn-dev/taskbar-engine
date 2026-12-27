// Vẽ con phố lên canvas. Quầng sáng (đắt) chỉ tính một lần rồi chép lại; mỗi khung chỉ có hình đặc và nét thẳng.
(function () {
  "use strict";
  const PALETTES = {
    miami: { tubes: ["#ff3fc8", "#2fe9ff", "#ffe45c"], sun: ["#ffe14d", "#ff2f8e"], sky: ["#12082e", "#3d1160"], wall: ["#1c0f3f", "#241250", "#170b36"], road: "#0c0620", skin: "#ffd9ec" },
    sunset: { tubes: ["#ff5a3c", "#ffc04a", "#ff7ec2"], sun: ["#fff07a", "#ff4b2e"], sky: ["#1c0820", "#64173a"], wall: ["#2c0e2c", "#361235", "#220a24"], road: "#12060f", skin: "#ffe6c9" },
    arcade: { tubes: ["#7dff5a", "#b06bff", "#4df3e0"], sun: ["#e8ff7a", "#8b3dff"], sky: ["#060a24", "#23105a"], wall: ["#0f1338", "#171548", "#0b0e2c"], road: "#050718", skin: "#e4ffe0" },
  };
  const TAU = Math.PI * 2;
  const CURB = 27;
  const SIGN_FONT = "italic 700 7.4px 'Segoe UI', 'Be Vietnam Pro', Arial, sans-serif";
  const lerp = (a, b, t) => a + (b - a) * t;

  /** Khớp giữa của tay hay chân hai đoạn dài `len`, gập về phía `bend`. */
  function joint(ax, ay, bx, by, len, bend) {
    const dx = bx - ax;
    const dy = by - ay;
    const d = Math.max(0.01, Math.hypot(dx, dy));
    const h = Math.sqrt(Math.max(0, len * len - (d * d) / 4));
    return [ax + dx / 2 + (dy / d) * h * bend, ay + dy / 2 - (dx / d) * h * bend];
  }

  // Tư thế: hông (x, y), hai tay, hai chân, đầu; gốc ở mặt đất giữa hai chân, y âm là lên cao.
  const STAND = [0, -4.7, -1.5, -5, 1.5, -5, -0.9, 0, 0.9, 0, 0];
  const MOVES = [
    [-0.9, -4.1, -3.2, -10.6, 2.8, -6.2, -1.9, 0, 1.4, 0, -0.7],
    [0.9, -4.4, -2.8, -6.2, 3.2, -10.6, -1.4, 0, 2, 0, 0.7],
    [0, -3.7, -3.4, -8.6, 3.4, -8.6, -2.1, 0, 2.1, 0, 0],
    [0.4, -4.8, -1.6, -11.6, 1.8, -11.6, -0.8, 0, 1.9, -1.9, 0.3],
    [-0.4, -4.8, -3.6, -7.4, 0.6, -6, -1.9, -1.9, 0.8, 0, -0.3],
  ];

  function createPainter(makeCanvas) {
    let k = 1;
    let pal = PALETTES.miami;
    let word = "";
    let art = null;

    const wordWidth = (ctx) => {
      if (!word) return 0;
      ctx.font = SIGN_FONT;
      const m = ctx.measureText(word);
      return Math.ceil((m && m.width) || word.length * 5) + 2;
    };

    /** Tấm vẽ sẵn, lề 3 để chứa quầng sáng. */
    function plate(w, h, paint) {
      const c = makeCanvas();
      c.width = Math.max(1, Math.ceil((w + 6) * k));
      c.height = Math.max(1, Math.ceil((h + 6) * k));
      const g = c.getContext("2d");
      g.setTransform(k, 0, 0, k, 3 * k, 3 * k);
      g.lineCap = g.lineJoin = "round";
      paint(g);
      return { c, w: c.width / k, h: c.height / k };
    }
    const stamp = (ctx, p, x, y) => ctx.drawImage(p.c, x - 3, y - 3, p.w, p.h);

    function tube(g, path, color) {
      g.strokeStyle = color;
      g.shadowColor = color;
      g.shadowBlur = 3 * k;
      g.lineWidth = 1.15;
      g.stroke(path);
      g.shadowBlur = 0;
      g.globalAlpha = 0.6;
      g.strokeStyle = "#ffffff";
      g.lineWidth = 0.4;
      g.stroke(path);
      g.globalAlpha = 1;
    }

    function bake(ctx) {
      art = { signs: {}, word: null };
      for (const [name, sign] of Object.entries(globalThis.NeonSigns.SIGNS)) {
        const tubes = sign.tubes.map((t) => ({ ...t, path: new Path2D(t.d) }));
        const off = plate(16, 16, (g) => {
          g.strokeStyle = "rgba(190,170,230,0.17)";
          g.lineWidth = 0.9;
          for (const t of tubes) g.stroke(t.path);
        });
        const lit = [];
        for (let f = 0; f < sign.frames; f++) {
          lit.push(plate(16, 16, (g) => {
            for (const t of tubes) if (!t.on || t.on.includes(f)) tube(g, t.path, pal.tubes[t.hue]);
          }));
        }
        art.signs[name] = { off, lit };
      }
      if (word) {
        const w = wordWidth(ctx);
        const letters = (glow) => (g) => {
          g.font = SIGN_FONT;
          g.textBaseline = "alphabetic";
          g.fillStyle = glow ? "#ffffff" : "rgba(200,180,235,0.25)";
          if (glow) {
            g.shadowColor = pal.tubes[0];
            g.shadowBlur = 3.2 * k;
            g.fillText(word, 0, 8);
          }
          g.fillText(word, 0, 8);
        };
        art.word = { w, off: plate(w, 10, letters(false)), lit: plate(w, 10, letters(true)) };
      }
      art.sun = plate(30, 15, (g) => {
        const fill = g.createLinearGradient(0, 0, 0, 15);
        fill.addColorStop(0, pal.sun[0]);
        fill.addColorStop(1, pal.sun[1]);
        g.fillStyle = fill;
        g.beginPath();
        g.arc(15, 15, 14, Math.PI, 0);
        g.fill();
      });
    }

    function configure(ctx, s) {
      const next = PALETTES[s && s.palette] || PALETTES.miami;
      const text = s && typeof s.sign === "string" ? s.sign.trim().slice(0, 12) : "NEON";
      if (next !== pal || text !== word) art = null;
      pal = next;
      word = text;
    }
    function scale(v) {
      if (v !== k) art = null;
      k = v;
    }

    function sky(ctx, s, m) {
      const g = ctx.createLinearGradient(0, 0, 0, CURB);
      g.addColorStop(0, pal.sky[0]);
      g.addColorStop(1, pal.sky[1]);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s.width, CURB);
      ctx.fillStyle = "#ffffff";
      for (const st of s.stars) {
        ctx.globalAlpha = 0.25 + 0.2 * Math.sin(s.time * 1.3 + st.phase) + m.shimmer * 0.5;
        ctx.fillRect(st.x, st.y, 0.8, 0.8);
      }
      ctx.globalAlpha = 1;
    }

    function sun(ctx, s, m) {
      const thump = m.playing && m.sinceBeat < 0.4 ? (1 - m.sinceBeat / 0.4) * m.power : 0;
      const top = CURB - 5 - s.sun * 18 - thump * 0.8;
      ctx.save();
      // Các khe ngang trôi xuống: cắt mặt trời thành dải, khe càng xuống càng rộng.
      ctx.beginPath();
      const slide = (s.time * 0.8) % 3;
      let y = top - 3;
      for (let i = 0; i < 9; i++) {
        const cut = top + 3 + i * 3 + slide;
        const gap = Math.max(0, (cut - top - 3) * 0.085);
        ctx.rect(s.sunX - 18, y, 36, Math.max(0, cut - y));
        y = cut + gap;
      }
      ctx.clip();
      stamp(ctx, art.sun, s.sunX - 15, top);
      ctx.restore();
    }

    const hueOf = (b, i) => pal.tubes[(b.hue + i) % 3];

    function windows(ctx, s, b, f, i, x, y) {
      const n = Math.floor((f.w - 3) / 3.6);
      const start = x + (f.w - (n * 3.6 - 1.4)) / 2;
      for (let c = 0; c < n; c++) {
        // Băm từ (nhà, tầng, cột, lượt): không phải nhớ trạng thái từng cửa sổ.
        const v = Math.sin(b.seed + i * 57.3 + c * 131.7 + s.windows * (((c + i) % 3) + 1) * 12.9) * 43758.5;
        const lit = v - Math.floor(v);
        ctx.globalAlpha = lit > 0.42 ? 0.9 : 0.16;
        ctx.fillStyle = lit > 0.75 ? pal.tubes[2] : pal.skin;
        ctx.fillRect(start + c * 3.6, y + f.h * 0.3, 2.2, f.h * 0.46);
      }
      ctx.globalAlpha = 1;
    }

    function building(ctx, s, b, m) {
      ctx.lineWidth = 0.7;
      b.floors.forEach((f, i) => {
        const x = b.x + (b.w - f.w) / 2 + f.shift;
        const y = s.floorTop(b, i);
        // Khe giữa hai tầng lộ ra dải đèn khi tầng nảy lên.
        if (f.lift > 0.15) {
          ctx.fillStyle = hueOf(b, 1);
          ctx.fillRect(x + 1.5, y + f.h, f.w - 3, f.lift);
        }
        ctx.fillStyle = pal.wall[(b.hue + i) % 3];
        ctx.fillRect(x, y, f.w, f.h);
        ctx.strokeStyle = hueOf(b, 0);
        ctx.globalAlpha = 0.85;
        ctx.strokeRect(x + 0.35, y + 0.35, f.w - 0.7, f.h - 0.7);
        ctx.globalAlpha = 1;
        if (b.kind !== "sign" && !(b.kind === "arcade" && i === 0)) windows(ctx, s, b, f, i, x, y);
      });
      const last = b.floors.length - 1;
      const top = last >= 0 ? s.floorTop(b, last) : CURB;
      const roof = { x: b.x + (last >= 0 ? b.floors[last].shift : 0), y: top };
      if (ROOFS[b.kind]) ROOFS[b.kind](ctx, s, b, m, roof);
    }

    const beacon = (ctx, x, y, glow) => {
      ctx.fillStyle = pal.tubes[0];
      ctx.globalAlpha = 0.25 + glow * 0.75;
      ctx.beginPath();
      ctx.arc(x, y, 0.9 + glow * 0.7, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    };
    const blink = (s, b, m) => Math.max(m.shimmer, !m.playing && (s.time * 0.6 + b.seed * 0.13) % 1 < 0.2 ? 0.8 : 0);

    const ROOFS = {
      tower(ctx, s, b, m, r) {
        const x = r.x + b.w * 0.5;
        const tip = Math.max(1.6, r.y - 5);
        ctx.strokeStyle = hueOf(b, 0);
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(x, r.y);
        ctx.lineTo(x + s.lean * 0.5, tip);
        ctx.moveTo(x - 1.8, r.y - 2);
        ctx.lineTo(x + 1.8, r.y - 2);
        ctx.stroke();
        beacon(ctx, x + s.lean * 0.5, tip, blink(s, b, m));
      },
      steps(ctx, s, b, m, r) {
        const x = r.x + b.w / 2;
        ctx.fillStyle = hueOf(b, 1);
        ctx.beginPath();
        ctx.moveTo(x - 2.4, r.y);
        ctx.lineTo(x + s.lean * 0.4, r.y - 4.4);
        ctx.lineTo(x + 2.4, r.y);
        ctx.fill();
      },
      slant(ctx, s, b, m, r) {
        ctx.fillStyle = pal.wall[(b.hue + 1) % 3];
        ctx.strokeStyle = hueOf(b, 0);
        ctx.beginPath();
        const [a, z] = b.side > 0 ? [0.35, b.w - 0.35] : [b.w - 0.35, 0.35];
        ctx.moveTo(r.x + a, r.y);
        ctx.lineTo(r.x + a, r.y - 5.4);
        ctx.lineTo(r.x + z, r.y);
        ctx.fill();
        ctx.stroke();
        // Đĩa vệ tinh quay qua quay lại trên mái.
        const dx = r.x + (b.side > 0 ? 3.6 : b.w - 3.6);
        const turn = Math.sin(s.time * 0.8 + b.seed) * 0.5 + s.lean * 0.3 - 0.9;
        ctx.strokeStyle = pal.tubes[1];
        ctx.beginPath();
        ctx.arc(dx + 3 * b.side, r.y - 4.2, 1.9, turn + 0.4, turn + 0.4 + Math.PI);
        ctx.stroke();
      },
      arcade(ctx, s, b, m, r) {
        // Mái vòm có các nan đèn chạy đuổi.
        const x = r.x + b.w / 2;
        ctx.fillStyle = pal.wall[b.hue];
        ctx.beginPath();
        ctx.ellipse(x, r.y, b.w / 2 - 1, 7, 0, Math.PI, 0);
        ctx.fill();
        const run = m.playing ? m.beats : Math.floor(s.time * 1.5);
        for (let i = 0; i < 4; i++) {
          ctx.strokeStyle = pal.tubes[(i + run) % 3];
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.ellipse(x, r.y, (b.w / 2 - 1) * (1 - i * 0.25), 7 - i * 0.6, 0, Math.PI, 0);
          ctx.stroke();
        }
        // Hai người chơi máy sau ô kính, tay giật cần theo nhịp.
        const f = b.floors[0];
        const y = s.floorTop(b, 0);
        ctx.fillStyle = pal.tubes[1];
        ctx.globalAlpha = 0.28 + 0.4 * (m.sinceBeat < 0.2 ? 1 : 0);
        ctx.fillRect(b.x + 2, y + 1, f.w - 4, f.h - 1.6);
        ctx.globalAlpha = 1;
        ctx.fillStyle = pal.road;
        for (const at of [0.3, 0.66]) {
          const hx = b.x + f.w * at + (run % 2 ? 0.5 : -0.3);
          ctx.fillRect(hx - 0.8, y + 1.6, 1.7, 1.5);
          ctx.fillRect(b.x + f.w * at - 1.1, y + 3, 2.2, f.h - 3.4);
          ctx.fillRect(b.x + f.w * at + 0.6, y + 3 + (run % 2) * 0.6, 2, 0.7);
        }
      },
      sign(ctx, s, b, m, r) {
        const art1 = art.signs[b.sign];
        const f = b.floors[0];
        // Cửa hàng bên dưới: mái hiên sọc và cửa kính.
        ctx.fillStyle = pal.skin;
        ctx.globalAlpha = 0.75;
        ctx.fillRect(r.x + 2, r.y + 2.8, f.w - 8, f.h - 3.4);
        ctx.globalAlpha = 1;
        for (let i = 0; i * 2 < f.w - 1; i++) {
          ctx.fillStyle = i % 2 ? pal.skin : hueOf(b, 0);
          ctx.fillRect(r.x + 0.5 + i * 2, r.y + 0.3, 2, 1.9);
        }
        const x = r.x + (b.w - 16) / 2;
        const y = r.y - 16.2;
        stamp(ctx, art1.off, x, y);
        const flick = s.flicker.left > 0 && s.houses[s.flicker.house] === b && Math.sin(s.flicker.left * 70) > 0;
        const frame = m.playing ? m.beats : Math.floor(s.time / 1.4 + b.seed);
        ctx.globalAlpha = flick ? 0.15 : m.playing ? 0.88 + 0.12 * Math.max(0, 1 - m.sinceBeat * 3) : 0.85;
        stamp(ctx, art1.lit[frame % art1.lit.length], x, y);
        ctx.globalAlpha = 1;
      },
      cinema(ctx, s, b, m, r) {
        // Hộp biển trên nóc, viền bóng đèn chạy quanh.
        const h = 10.6;
        const y = r.y - h - 0.6;
        const x = r.x + 1;
        const w = b.w - 2;
        ctx.fillStyle = pal.road;
        ctx.fillRect(x, y, w, h);
        const run = Math.floor(s.time * (m.playing ? 9 : 3));
        const n = Math.floor(w / 2.4);
        for (let i = 0; i <= n; i++) {
          for (const row of [0, 1]) {
            const on = (i + (row ? -run : run) + 3000) % 3 === 0;
            ctx.globalAlpha = on ? 1 : 0.3;
            ctx.fillStyle = pal.tubes[2];
            ctx.fillRect(x + (i * (w - 1)) / n, y + row * (h - 1), 1, 1);
          }
        }
        ctx.globalAlpha = 1;
        if (!art.word) return;
        const tx = x + (w - art.word.w) / 2 + 1;
        stamp(ctx, art.word.off, tx, y + 0.9);
        const flick = s.flicker.left > 0 && s.houses[s.flicker.house] === b && Math.sin(s.flicker.left * 60) > 0;
        ctx.globalAlpha = flick ? 0.2 : m.playing ? 0.85 + 0.15 * Math.max(0, 1 - m.sinceBeat * 3) : 0.95;
        stamp(ctx, art.word.lit, tx, y + 0.9);
        ctx.globalAlpha = 1;
      },
      palm(ctx, s, b, m) {
        // Thân cọ hai đoạn, mỗi tàu lá một khớp, lá ngoài đu trễ hơn thân.
        const sway = s.lean * (m.playing ? 1.7 : 1) + Math.sin(s.time * 1.1 + b.seed) * 0.5;
        const x = b.x + b.w / 2;
        const tx = x + sway;
        const ty = 8.6;
        ctx.strokeStyle = pal.tubes[2];
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(x - 1, CURB);
        ctx.quadraticCurveTo(x - 1.6, 17, tx, ty);
        ctx.stroke();
        ctx.strokeStyle = pal.tubes[1];
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = -Math.PI * (0.02 + i * 0.192) + Math.sin(s.time * 1.7 + i) * 0.06 + sway * 0.05;
          const mx = tx + Math.cos(a) * 4;
          const my = ty + Math.sin(a) * 4;
          const drop = m.playing && m.sinceBeat < 0.35 ? Math.sin((m.sinceBeat / 0.35) * Math.PI) * 1.4 : 0;
          ctx.moveTo(tx, ty);
          ctx.quadraticCurveTo(mx, my, mx + Math.cos(a) * 3, my + 2.6 - drop);
        }
        ctx.stroke();
      },
    };

    function person(ctx, x, y, dir, p, color, extra, knee = 1) {
      const [hx, hy, lx, ly, rx, ry, fx, fy, gx, gy, tilt] = p;
      const sx = hx + tilt * 0.8;
      const sy = hy - 3.5;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(dir, 1);
      const limb = (ax, ay, bx, by, len, bend) => {
        const [jx, jy] = joint(ax, ay, bx, by, len, bend);
        ctx.moveTo(ax, ay);
        ctx.lineTo(jx, jy);
        ctx.lineTo(bx, by);
      };
      const lines = () => {
        ctx.beginPath();
        limb(hx, hy, fx, fy, 2.5, knee);
        limb(hx, hy, gx, gy, 2.5, -1);
        ctx.moveTo(hx, hy);
        ctx.lineTo(sx, sy);
        limb(sx, sy, lx, ly, 1.9, -1);
        limb(sx, sy, rx, ry, 1.9, 1);
        ctx.stroke();
      };
      ctx.strokeStyle = pal.road;
      ctx.lineWidth = 2.5;
      lines();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      lines();
      ctx.fillStyle = pal.skin;
      ctx.beginPath();
      ctx.arc(sx + tilt * 0.4, sy - 1.9, 1.45, 0, TAU);
      ctx.fill();
      if (extra) extra(sx + tilt * 0.4, sy - 1.9);
      ctx.restore();
    }

    function dancing(m, offset, t) {
      const at = (n) => MOVES[(((n * 3 + offset) % MOVES.length) + MOVES.length) % MOVES.length];
      const a = at(m.beats - 1);
      const b = at(m.beats);
      const u = Math.min(1, m.sinceBeat / 0.16);
      const e = u * u * (3 - 2 * u);
      const dip = Math.sin(Math.min(1, t) * Math.PI) * 0.4;
      return a.map((v, i) => lerp(v, b[i], e) + (i === 1 ? dip : 0));
    }

    function people(ctx, s, m) {
      const ground = CURB + 1.4;
      for (const who of s.people) {
        const color = pal.tubes[who.hue];
        const t = s.time + who.phase;
        if (who.kind === "skater") {
          const push = Math.sin(t * 3.4);
          const pose = m.playing && m.energy > 0.45
            ? [0.3, -4 + Math.sin(t * 6) * 0.3, -3, -8.6 + push * 2, 3, -8.6 - push * 2, -2.6 - push * 0.5, -0.9 - Math.max(0, push), 2, -0.9, 0.7]
            : [0.2, -5, -2.6, -6.4 + push * 0.6, 2.4, -6.8 - push * 0.6, -1.6 - Math.max(0, push) * 1.8, -0.9 - Math.max(0, push) * 0.9, 1.7, -0.9, 0.8];
          person(ctx, who.x, ground, who.dir, pose, color, (hx, hy) => {
            // Băng đô, và bốn bánh của giày trượt.
            ctx.fillStyle = pal.tubes[0];
            ctx.fillRect(hx - 1.5, hy - 0.9, 3, 0.8);
            ctx.fillStyle = pal.tubes[1];
            for (const [wx, wy] of [[pose[6], pose[7]], [pose[8], pose[9]]]) {
              ctx.fillRect(wx - 1, wy + 0.1, 0.8, 0.8);
              ctx.fillRect(wx + 0.4, wy + 0.1, 0.8, 0.8);
            }
          }, -1);
          continue;
        }
        if (who.kind === "boombox") {
          boombox(ctx, who.x + 5, ground, m);
          // Đứng cạnh đài: có nhạc thì gật đầu và vỗ tay, không thì khoanh tay nhịp chân.
          const nod = m.playing ? Math.max(0, 1 - m.sinceBeat * 4) : 0;
          const tap = m.playing ? nod : Math.max(0, Math.sin(t * 2.2)) * 0.5;
          const apart = m.playing ? Math.min(1, m.sinceBeat * 4) * 1.3 : 0;
          person(ctx, who.x, ground, 1, [-0.3, -4.7 + nod * 0.5, 0.9 - apart * 0.4, -7 - apart * 0.4, 1.4 + apart, -7 - apart * 0.4, -1, 0, 1.1, -tap, nod * 0.9], color, (hx, hy) => {
            ctx.fillStyle = color;
            ctx.fillRect(hx - 1.5, hy - 1.7, 3, 1);
            ctx.fillRect(hx + 1, hy - 1.1, 1.4, 0.6);
          });
          continue;
        }
        const idle = Math.sin(t * 1.4);
        const pose = m.playing ? dancing(m, who.hue + Math.floor(who.phase), m.sinceBeat * 3) : STAND.map((v, i) => v + (i === 0 ? idle * 0.4 : i === 10 ? idle * 0.5 : i === 4 ? Math.max(0, Math.sin(t * 0.5)) * 1.2 : i === 5 ? -Math.max(0, Math.sin(t * 0.5)) * 3.6 : 0));
        person(ctx, who.x, ground, 1, pose, color, (hx, hy) => {
          // Tóc bồng thập niên 80, đuôi tóc hất theo người.
          ctx.fillStyle = pal.tubes[(who.hue + 1) % 3];
          ctx.beginPath();
          ctx.arc(hx - 0.3, hy - 0.5, 1.7, Math.PI * 0.8, TAU * 0.98);
          ctx.fill();
        });
      }
    }

    function boombox(ctx, x, y, m) {
      const puff = m.playing ? Math.max(0, 1 - m.sinceBeat * 5) * m.power : 0;
      ctx.fillStyle = pal.wall[1];
      ctx.strokeStyle = pal.tubes[2];
      ctx.lineWidth = 0.6;
      ctx.fillRect(x - 3, y - 3.4, 6.4, 3.4);
      ctx.strokeRect(x - 3, y - 3.4, 6.4, 3.4);
      ctx.fillStyle = pal.tubes[0];
      for (const dx of [-1.4, 1.8]) {
        ctx.beginPath();
        ctx.arc(x + dx, y - 1.6, 0.8 + puff * 0.7, 0, TAU);
        ctx.fill();
      }
    }

    function wheel(ctx, x, y, r, roll, color) {
      ctx.fillStyle = "#05020c";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.arc(x, y, r - 0.3, 0, TAU);
      ctx.moveTo(x - Math.cos(roll) * r, y - Math.sin(roll) * r);
      ctx.lineTo(x + Math.cos(roll) * r, y + Math.sin(roll) * r);
      ctx.stroke();
    }

    // Thân xe hướng sang phải; [thân, kính], gốc ở mặt đường giữa hai bánh.
    const BODIES = {
      coupe: { axle: 6.2, r: 1.8, shell: "M-11 -2 L-10.6 -4.6 L-5 -5.4 L4 -4.6 L11 -2.8 L11 -1.4 L-11 -1.4 Z M-7 -5.2 L-3.4 -7.6 L1 -7.6 L5 -4.6 Z", glass: "M-3 -7 L.6 -7 L3.4 -5 L-4.6 -5.2 Z" },
      open: { axle: 6.2, r: 1.8, shell: "M-11 -2 L-10.8 -4.8 L-4 -5 L3.4 -4.8 L10.6 -4 L11 -1.4 L-11 -1.4 Z", glass: "M3 -4.8 L1.6 -7.6 L2.2 -7.6 L4 -4.8 Z" },
      van: { axle: 5.6, r: 1.7, shell: "M-10 -1.4 L-10 -9.6 L4.6 -9.6 L8 -6 L10.4 -5.4 L10.4 -1.4 Z", glass: "M3.4 -8.8 L4.4 -8.8 L7 -6 L3.4 -6 Z" },
      bike: { axle: 4, r: 2, shell: "M-5.6 -4.4 L-1 -3.8 L1.6 -5 L4 -4.6 L5 -3 L1.6 -1.6 L-2.4 -1.6 Z", glass: "M2.6 -5 L3.6 -6.4 L4.2 -4.8 Z" },
    };
    const shapes = {};
    const shape = (kind) => (shapes[kind] ??= { shell: new Path2D(BODIES[kind].shell), glass: new Path2D(BODIES[kind].glass) });

    function car(ctx, c, s, m) {
      const b = BODIES[c.kind];
      const color = pal.tubes[c.hue];
      const road = 31.4;
      ctx.save();
      ctx.translate(c.x, road);
      ctx.scale(c.dir, 1);
      const nose = b.axle + 5;
      // Đèn pha rọi trên đường.
      ctx.fillStyle = pal.tubes[2];
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.moveTo(nose, -3.4 - c.front.y);
      ctx.lineTo(nose + 17, -5.4 - c.front.y * 2);
      ctx.lineTo(nose + 17, 0.4);
      ctx.lineTo(nose, -2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.save();
      // Thân nằm trên hai giảm xóc: hai đầu lên xuống khác nhau còn bánh vẫn bám đường.
      ctx.transform(1, (c.rear.y - c.front.y) / (b.axle * 2), 0, 1, 0, -(c.front.y + c.rear.y) / 2);
      if (c.kind === "open") riders(ctx, c, s, m);
      if (c.kind === "bike") rider(ctx, c, s);
      ctx.fillStyle = pal.wall[1];
      ctx.fill(shape(c.kind).shell);
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.8;
      ctx.stroke(shape(c.kind).shell);
      ctx.fillStyle = pal.tubes[1];
      ctx.globalAlpha = 0.75;
      ctx.fill(shape(c.kind).glass);
      ctx.globalAlpha = 1;
      if (c.kind === "van") {
        // Loa to ở hông xe, màng loa thụt ra vào.
        const puff = m.playing ? Math.max(0, 1 - m.sinceBeat * 5) : 0;
        for (const [sx, r] of [[-6.6, 1.9], [-1.6, 1.9]]) {
          ctx.strokeStyle = pal.tubes[0];
          ctx.beginPath();
          ctx.arc(sx, -5.4, r + puff * 0.8, 0, TAU);
          ctx.stroke();
          ctx.fillStyle = pal.tubes[2];
          ctx.beginPath();
          ctx.arc(sx, -5.4, 0.7 + puff * 0.6, 0, TAU);
          ctx.fill();
        }
      }
      ctx.fillStyle = "#ff3048";
      ctx.fillRect(-b.axle - (c.kind === "bike" ? 2 : 4.8), -4.2, 1, 1.2);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(nose - (c.kind === "bike" ? 4.4 : 1), -3.8, 1.2, 1);
      ctx.restore();
      wheel(ctx, -b.axle, -b.r, b.r, c.roll, color);
      wheel(ctx, b.axle, -b.r, b.r, c.roll, color);
      ctx.restore();
    }

    function riders(ctx, c, s, m) {
      const up = m.playing ? 1 : 0;
      const wave = Math.sin(s.time * 7 + c.speed);
      ctx.lineWidth = 1;
      [[-3.4, 0], [0, 1]].forEach(([x, i]) => {
        const nod = m.playing ? Math.max(0, 1 - m.sinceBeat * 4) * 0.6 : 0;
        ctx.strokeStyle = pal.tubes[i];
        ctx.beginPath();
        ctx.moveTo(x, -4);
        ctx.lineTo(x, -6.4);
        // Người ngồi sau giơ tay khi có nhạc, người lái giữ vô lăng.
        if (i === 0 && up) {
          ctx.moveTo(x, -6);
          ctx.lineTo(x - 1.6 + wave * 0.5, -8);
          ctx.lineTo(x - 1 + wave, -10);
        }
        ctx.stroke();
        ctx.fillStyle = pal.skin;
        ctx.beginPath();
        ctx.arc(x + nod, -7.8 + nod * 0.5, 1.3, 0, TAU);
        ctx.fill();
        // Khăn và tóc bay về sau.
        ctx.strokeStyle = pal.tubes[2 - i];
        ctx.beginPath();
        ctx.moveTo(x - 0.8, -8.2);
        ctx.quadraticCurveTo(x - 2.4, -8.8 + wave * 0.7, x - 4, -8 - wave * 0.8);
        ctx.stroke();
      });
    }

    function rider(ctx, c, s) {
      ctx.strokeStyle = pal.tubes[(c.hue + 1) % 3];
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-2.6, -4.4);
      ctx.lineTo(-0.6, -7.6);
      ctx.lineTo(3, -5.4);
      ctx.moveTo(-2.6, -4.4);
      ctx.lineTo(0.2, -3);
      ctx.stroke();
      ctx.fillStyle = pal.skin;
      ctx.beginPath();
      ctx.arc(0.4, -8.8, 1.5, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = pal.tubes[0];
      ctx.lineWidth = 0.9;
      const w = Math.sin(s.time * 9);
      ctx.beginPath();
      ctx.moveTo(-0.6, -7.8);
      ctx.quadraticCurveTo(-3, -8.6 + w, -5.4, -7.6 - w);
      ctx.stroke();
    }

    function road(ctx, s, canvas) {
      ctx.fillStyle = pal.road;
      ctx.fillRect(0, CURB, s.width, 5);
      // Mặt đường ướt: lật ngược phần phố ngay phía trên, mờ đi.
      ctx.globalAlpha = 0.34;
      ctx.save();
      ctx.scale(1, -1);
      ctx.drawImage(canvas, 0, Math.round(17 * k), canvas.width, Math.round(10 * k), 0, -32, s.width, 5);
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.fillStyle = pal.tubes[0];
      ctx.fillRect(0, CURB, s.width, 0.8);
      ctx.fillStyle = pal.tubes[1];
      ctx.globalAlpha = 0.45;
      for (let x = 3; x < s.width; x += 12) ctx.fillRect(x, 29.8, 5, 0.6);
      ctx.globalAlpha = 1;
    }

    /** Hai đầu dải mờ dần để phố không bị cắt đứng. */
    function fade(ctx, s) {
      const e = Math.min(14, s.width / 6);
      ctx.globalCompositeOperation = "destination-out";
      for (const [from, to] of [[0, e], [s.width, s.width - e]]) {
        const g = ctx.createLinearGradient(from, 0, to, 0);
        g.addColorStop(0, "rgba(0,0,0,1)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(Math.min(from, to), 0, e, 32);
      }
      ctx.globalCompositeOperation = "source-over";
    }

    function draw(ctx, canvas, s, m, backdrop) {
      if (!art) bake(ctx);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.lineCap = ctx.lineJoin = "round";
      if (backdrop) sky(ctx, s, m);
      sun(ctx, s, m);
      for (const b of s.houses) building(ctx, s, b, m);
      road(ctx, s, canvas);
      people(ctx, s, m);
      for (const c of s.cars) car(ctx, c, s, m);
      fade(ctx, s);
    }

    return { draw, configure, scale, wordWidth };
  }

  globalThis.NeonPaint = { createPainter, PALETTES };
})();
