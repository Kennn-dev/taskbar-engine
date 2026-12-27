// Người ở ga và những thứ cử động ngoài đoàn tàu. Ai ở đâu, làm gì đều tính từ giờ của chuyến tàu gần nhất.
(function () {
  "use strict";
  const { CREAM, RED, FACE, RAIL, seeded } = globalThis.TrainLand;
  const { KINDS, STAND } = globalThis.TrainTable;
  const TAU = Math.PI * 2;
  const GROUND = 29.5;
  const COATS = ["#c8432f", "#2f7f93", "#e0a03c", "#5b4a78", "#3d6b4f", "#b5637a"];
  const SPEED = 5.2;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = (u) => u * u * (3 - 2 * u);

  /** Khách của một chuyến có dừng: tới ga lúc nào, đứng đâu, lên cửa nào. Cùng chuyến thì luôn cùng một nhóm người. */
  function travellers(one, a) {
    if (!KINDS[one.kind].stops) return [];
    const r = seeded(one.seed);
    const len = KINDS[one.kind].length;
    const doors = KINDS[one.kind].cars
      .filter((c) => c.door)
      .map((c) => a.station + one.dir * (len / 2 - c.at - c.len / 2))
      .filter((x) => x > a.platform.from + 4 && x < a.platform.to - 4);
    if (!doors.length) return [];
    const nearest = (x) => doors.reduce((m, d) => (Math.abs(d - x) < Math.abs(m - x) ? d : m));
    const out = [];
    const boarding = 2 + Math.floor(r() * 3);
    for (let i = 0; i < boarding; i++) {
      const spot = a.platform.from + 10 + ((i + r() * 0.7) / boarding) * (a.platform.to - a.platform.from - 20);
      out.push({ boards: true, spot, door: nearest(spot), from: r() < 0.5 ? a.platform.from - 2 : a.platform.to + 2, come: -118 + i * 13 + r() * 8, go: -STAND + 4 + i * 2.6, coat: COATS[Math.floor(r() * 6)], bag: Math.floor(r() * 4), hat: r() < 0.6, small: r() < 0.2, phase: r() * 9 });
    }
    const leaving = 1 + Math.floor(r() * 3);
    for (let i = 0; i < leaving; i++) {
      const door = doors[Math.floor(r() * doors.length)];
      out.push({ boards: false, door, exit: r() < 0.5 ? a.platform.from - 2 : a.platform.to + 2, go: -STAND + 2 + i * 2.2, coat: COATS[Math.floor(r() * 6)], bag: Math.floor(r() * 4), hat: r() < 0.6, small: false, phase: r() * 9 });
    }
    return out;
  }

  /** Vị trí và tư thế lúc `t`; null là chưa tới, đã lên tàu hoặc đã về. */
  function whereabouts(m, t) {
    const walk = (from, to, start) => {
      const need = Math.abs(to - from) / SPEED;
      const u = (t - start) / Math.max(0.01, need);
      return { x: from + (to - from) * clamp(u, 0, 1), done: u >= 1, dir: Math.sign(to - from) || 1, walking: u > 0 && u < 1 };
    };
    if (m.boards) {
      if (t < m.come) return null;
      if (t < m.go) {
        const w = walk(m.from, m.spot, m.come);
        return { ...w, alpha: clamp((t - m.come) * 2, 0, 1) };
      }
      const w = walk(m.spot, m.door, m.go);
      const inside = t - m.go - Math.abs(m.door - m.spot) / SPEED;
      return inside > 0.7 ? null : { ...w, alpha: clamp(1 - inside / 0.7, 0, 1), up: clamp(inside / 0.7, 0, 1) };
    }
    if (t < m.go) return null;
    const w = walk(m.door, m.exit, m.go);
    return w.done ? null : { ...w, alpha: clamp((t - m.go) * 2, 0, 1) };
  }

  /** Người kiểu áp phích: áo khoác là một mảng, hai chân bước, tay đánh theo. */
  function figure(ctx, p, x, y, s, o) {
    const step = o.walking ? Math.sin(o.time * 9 + o.phase) : 0;
    ctx.save();
    ctx.globalAlpha = o.alpha ?? 1;
    ctx.translate(x, y - (o.up || 0) * 1.4);
    ctx.scale(o.dir * s, s);
    ctx.lineCap = "round";
    const bob = o.walking ? Math.abs(step) * 0.35 : Math.sin(o.time * 1.7 + o.phase) * 0.12;
    ctx.strokeStyle = p.lit("#2a3038");
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(-0.3, -2.8);
    ctx.lineTo(-0.35 - step * 1.3, -0.1 - Math.max(0, -step) * 0.5);
    ctx.moveTo(0.3, -2.8);
    ctx.lineTo(0.35 + step * 1.3, -0.1 - Math.max(0, step) * 0.5);
    ctx.stroke();
    ctx.translate(0, -bob);
    const arm = (sx, sy, ex, ey, hx, hy) => {
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.lineTo(hx, hy);
      ctx.stroke();
    };
    ctx.fillStyle = ctx.strokeStyle = p.lit(o.coat);
    ctx.beginPath();
    ctx.moveTo(-0.9, -6);
    ctx.lineTo(0.9, -6);
    ctx.lineTo(1.35, -2.2);
    ctx.lineTo(-1.35, -2.2);
    ctx.fill();
    ctx.lineWidth = 0.9;
    if (o.arms) o.arms(arm);
    else {
      const hand = [-0.2 - step * 1.1, -3];
      arm(-0.4, -5.6, -0.8, -4.4, ...hand);
      if (o.bag === 1 || o.bag === 2) {
        ctx.fillStyle = p.lit(o.bag === 1 ? "#7a4a2c" : "#23404a");
        ctx.fillRect(0.9, -3, 2.4, 1.9);
        arm(0.4, -5.6, 1.2, -4.4, 2, -3);
      } else if (o.bag === 3) {
        // Ô mở che đầu.
        ctx.fillStyle = p.lit(RED);
        ctx.beginPath();
        ctx.arc(1, -8.2, 2.9, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(0.8, -8.4, 0.4, 4);
        arm(0.4, -5.6, 1.3, -5, 1, -5.8);
      }
    }
    const nod = o.nod || 0;
    ctx.fillStyle = p.lit("#e9b48c");
    ctx.beginPath();
    ctx.arc(0.15 + nod * 0.4, -7 + nod * 0.3, 1.05, 0, TAU);
    ctx.fill();
    ctx.fillStyle = p.lit(o.cap || (o.hat ? "#3b2a26" : "#4a3026"));
    if (o.cap) {
      ctx.fillRect(-1.1 + nod * 0.4, -8.2 + nod * 0.3, 2.3, 1);
      ctx.fillRect(0.6 + nod * 0.4, -7.6 + nod * 0.3, 1.3, 0.4);
    } else if (o.hat) {
      ctx.fillRect(-1.5, -7.9, 3.2, 0.55);
      ctx.fillRect(-0.9, -8.9, 2, 1.1);
    } else {
      ctx.beginPath();
      ctx.arc(-0.05, -7.3, 1.1, Math.PI * 0.75, TAU * 0.96);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Trưởng ga: đi tuần, xem đồng hồ quả quýt, ra đón tàu, giơ hiệu cho tàu chạy, giữ mũ khi tàu nhanh lướt qua. */
  function master(a, near, sec) {
    const home = a.station + 13;
    const one = near.reduce((m, n) => (!m || Math.abs(n.t + 15) < Math.abs(m.t + 15) ? n : m), null);
    // Một vòng tuần 45 giây (chia hết một ngày, nên qua nửa đêm không bị giật).
    const lap = 45;
    const u = ((sec % lap) + lap) % lap;
    const beat = 26;
    const patrol = u < 5 ? 0 : u < 17 ? ease((u - 5) / 12) : u < 27 ? 1 : u < 39 ? 1 - ease((u - 27) / 12) : 0;
    // Sắp có tàu thì đi về chỗ đón, tàu khuất rồi lại đi tuần tiếp.
    const t = one ? one.t : 99;
    const duty = ease(Math.min(clamp((t + 70) / 9, 0, 1), clamp((21 - t) / 9, 0, 1)));
    const x = home - patrol * beat * (1 - duty);
    let act = u > 18 && u < 25 ? "watch" : "idle";
    let walking = (u >= 5 && u < 17) || (u >= 27 && u < 39);
    let dir = u >= 5 && u < 27 ? -1 : 1;
    if (duty > 0 && duty < 1) {
      walking = patrol > 0.03;
      dir = t < 0 ? 1 : -1;
      act = "idle";
    } else if (duty === 1) {
      const stops = KINDS[one.kind].stops;
      walking = false;
      dir = -one.dir;
      act = "stand";
      if (stops && one.t > -5 && one.t < 3) act = "signal";
      else if (stops && one.t >= 3) act = "wave";
      else if (!stops && Math.abs(one.t) < 4) act = "hold";
      if (act === "signal" || act === "wave") dir = one.dir;
    }
    return { x, act, walking, dir };
  }

  function drawMaster(ctx, p, m, time) {
    const lamp = p.lamp > 0.3;
    const arms = {
      watch: (arm) => {
        arm(-0.4, -5.6, -0.9, -4.3, -0.3, -3.2);
        arm(0.4, -5.6, 1.6, -4.9, 1.5, -6);
        ctx.fillStyle = p.lit("#e8b04a");
        ctx.fillRect(1.1, -6.8, 0.9, 0.9);
      },
      signal: (arm) => {
        arm(-0.4, -5.6, -0.9, -4.3, -0.3, -3.2);
        arm(0.4, -5.6, 1.4, -7.4, 1.5, -9.4);
        ctx.fillStyle = lamp ? "#7dffb0" : p.lit("#2fa36b");
        ctx.beginPath();
        ctx.arc(1.6, -10.8, 1.5, 0, TAU);
        ctx.fill();
      },
      wave: (arm) => {
        arm(-0.4, -5.6, -0.9, -4.3, -0.3, -3.2);
        arm(0.4, -5.6, 1.6, -6.8, 1.6 + Math.sin(time * 7) * 0.9, -8.8);
      },
      hold: (arm) => {
        arm(-0.4, -5.6, -1.6, -6.4, -0.9, -7.9);
        arm(0.4, -5.6, 0.9, -4.3, 0.6, -3.2);
      },
      stand: (arm) => {
        arm(-0.4, -5.6, -1, -4.4, -0.7, -3.2);
        arm(0.4, -5.6, 1, -4.4, 0.7, -3.2);
      },
    };
    figure(ctx, p, m.x, GROUND, 1.08, { time, phase: 0, dir: m.dir, walking: m.walking, coat: "#1c3a5e", cap: RED, arms: m.walking ? null : arms[m.act], nod: m.act === "watch" ? 1 : 0 });
  }

  function people(ctx, light, a, near, sec, time) {
    // Sân ga có đèn nên người ở đó sáng hơn cảnh xung quanh.
    const p = { ...light, lit: light.closeUp };
    for (const one of near) {
      for (const m of travellers(one, a)) {
        const w = whereabouts(m, one.t);
        if (!w) continue;
        // Đứng chờ thì thỉnh thoảng ngoảnh về phía tàu sẽ tới.
        const look = !w.walking && Math.sin(time * 0.6 + m.phase * 3) > 0.3 ? -one.dir : w.dir;
        figure(ctx, p, w.x, GROUND + (m.small ? 0.2 : 0), m.small ? 0.72 : 1, { ...m, ...w, dir: look, time });
      }
    }
    drawMaster(ctx, p, master(a, near, sec), time);
  }

  /** Đường chắn hạ xuống trước khi tàu tới, tín hiệu cánh giơ lên khi đường thông. */
  function guard(near) {
    let shut = 0;
    let clear = 0;
    for (const n of near) {
      const stops = KINDS[n.kind].stops;
      const from = stops ? -62 : -26;
      const to = stops ? 22 : 12;
      shut = Math.max(shut, Math.min(clamp((n.t - from) / 4, 0, 1), clamp((to - n.t) / 4, 0, 1)));
      clear = Math.max(clear, stops ? Math.min(clamp((n.t + 9) / 1.2, 0, 1), clamp(14 - n.t, 0, 1)) : Math.min(clamp((n.t + 30) / 1.2, 0, 1), clamp(4 - n.t, 0, 1)));
    }
    return { shut: ease(shut), clear: ease(clear) };
  }

  function posts(ctx, p, a, near, time) {
    const g = guard(near);
    if (a.signal !== null) {
      const x = a.signal;
      ctx.fillStyle = p.lit("#23404a");
      ctx.fillRect(x - 0.5, 9, 1, 19);
      ctx.save();
      ctx.translate(x, 10.6);
      ctx.rotate(g.clear * 0.8);
      ctx.fillStyle = p.lit(RED);
      ctx.fillRect(-8, -1, 8, 2);
      ctx.fillStyle = p.lit(CREAM);
      ctx.fillRect(-6.4, -1, 1.2, 2);
      ctx.restore();
      ctx.fillStyle = g.clear > 0.5 ? "#5fe3a1" : "#ff5a45";
      ctx.beginPath();
      ctx.arc(x + 1.6, 10.6, 1.1, 0, TAU);
      ctx.fill();
    }
    if (a.crossing !== null) {
      const x = a.crossing;
      ctx.fillStyle = p.lit(CREAM);
      ctx.fillRect(x - 1, 22, 2, 9);
      ctx.save();
      ctx.translate(x, 25);
      ctx.rotate(-(1 - g.shut) * 1.35);
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = p.lit(i % 2 ? CREAM : RED);
        ctx.fillRect(i * 2.6, -0.7, 2.6, 1.4);
      }
      ctx.restore();
      for (const side of [0, 1]) {
        const on = g.shut > 0.05 && Math.floor(time * 2.2) % 2 === side;
        ctx.fillStyle = on ? "#ff4a3a" : p.lit("#5a2a28");
        ctx.beginPath();
        ctx.arc(x - 1.5 + side * 3, 20.6, 1.2, 0, TAU);
        ctx.fill();
      }
    }
  }

  /** Bảng giờ: lúc thì chuyến kế tiếp, lúc thì còn bao lâu. */
  const WORDS = {
    vi: { local: "Tàu chợ", express: "Tàu nhanh", sleeper: "Tàu đêm", freight: "Tàu hàng", steam: "Tàu hơi nước", now: "Đang ở ga", left: (n) => `Còn ${n} phút`, soon: "Sắp tới" },
    en: { local: "Local", express: "Express", sleeper: "Night train", freight: "Freight", steam: "Steam train", now: "Boarding", left: (n) => `In ${n} min`, soon: "Arriving" },
  };
  function boardText(next, sec, locale) {
    const words = WORDS[String(locale).startsWith("vi") ? "vi" : "en"];
    const left = next.at - sec;
    const status = left <= STAND && KINDS[next.kind].stops ? words.now : left < 60 ? words.soon : words.left(Math.ceil(left / 60));
    return { time: globalThis.TrainTable.clock(next.minute), text: Math.floor(sec / 5) % 2 ? status : words[next.kind] };
  }

  function board(ctx, p, a, next, sec, locale) {
    if (a.board === null) return;
    const b = boardText(next, sec, locale);
    const w = 79;
    const x = Math.round(clamp(a.board - w / 2, a.river ? 24 : 3, a.width - w - 3));
    ctx.fillStyle = p.lit("#23404a");
    ctx.fillRect(x + 6, 10, 1, 18);
    ctx.fillRect(x + w - 7, 10, 1, 18);
    ctx.fillStyle = "#132a36";
    ctx.fillRect(x, 3, w, 11);
    ctx.fillStyle = p.lit("#e8b04a");
    ctx.fillRect(x, 3, w, 1);
    ctx.textBaseline = "middle";
    ctx.font = `700 8px ${FACE}`;
    ctx.fillStyle = "#ffc95c";
    ctx.fillText(b.time, x + 2.6, 9);
    ctx.fillStyle = "#fff3d6";
    ctx.font = `600 7.6px ${FACE}`;
    ctx.fillText(b.text, x + 29.5, 9, w - 31.5);
  }

  function clockHands(ctx, a, p, sec) {
    const x = a.station;
    const y = 7.7;
    ctx.fillStyle = p.lamp > 0.3 ? "#fff3cf" : p.lit("#fffaf0");
    ctx.beginPath();
    ctx.arc(x, y, 2.9, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#1d2c36";
    ctx.lineCap = "round";
    for (const [turn, len, wide] of [[sec / 43200, 1.5, 0.8], [sec / 3600, 2.3, 0.55]]) {
      ctx.lineWidth = wide;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.sin(turn * TAU) * len, y - Math.cos(turn * TAU) * len);
      ctx.stroke();
    }
  }

  /** Trên trời: ngày có mây, chim và khinh khí cầu; đêm có sao, lâu lâu một sao băng. */
  function heavens(ctx, p, a, time, sec) {
    const w = a.width;
    const night = clamp((p.lamp - 0.6) / 0.4, 0, 1);
    if (night > 0) {
      const r = seeded(99);
      ctx.fillStyle = CREAM;
      for (let i = 0; i < w / 11; i++) {
        const x = r() * w;
        const y = 1.5 + r() * 9;
        ctx.globalAlpha = night * (0.45 + 0.4 * Math.sin(time * (0.6 + r()) + r() * 9));
        ctx.fillRect(x, y, 0.8, 0.8);
      }
      const shot = sec % 97;
      if (shot < 0.9) {
        const x = seeded(Math.floor(sec / 97) + 1)() * w * 0.8 + shot * 34;
        ctx.globalAlpha = night * (1 - shot / 0.9);
        ctx.strokeStyle = CREAM;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(x, 2 + shot * 7);
        ctx.lineTo(x - 9, 2 + shot * 7 - 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = p.cloud;
    ctx.globalAlpha = 1 - night * 0.65;
    const lap = w + 80;
    for (let i = 0; i < Math.max(2, w / 170); i++) {
      const x = ((i * 191 + sec * (0.5 + (i % 3) * 0.22)) % lap) - 40;
      const y = 4.4 + ((i * 37) % 7);
      for (const [dx, dy, l] of [[0, 0, 24], [5, -1.7, 13], [-5, 1.7, 17]]) {
        ctx.beginPath();
        ctx.roundRect(x + dx - l / 2, y + dy - 0.9, l, 1.8, 0.9);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    if (night > 0.2) return;
    birds(ctx, p, w, time, sec);
    if (w > 240) balloon(ctx, p, w, sec);
  }

  function birds(ctx, p, w, time, sec) {
    const at = ((sec * 6) % (w + 260)) - 40;
    ctx.strokeStyle = p.lit("#23404a");
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const x = at - Math.abs(i - 2) * 5 - i;
      const y = 6 + Math.abs(i - 2) * 1.6 + Math.sin(time + i) * 0.5;
      const flap = Math.sin(time * 7 + i * 0.7) * 1.3;
      ctx.moveTo(x - 2, y - flap);
      ctx.quadraticCurveTo(x - 0.8, y - 0.6, x, y);
      ctx.quadraticCurveTo(x + 0.8, y - 0.6, x + 2, y - flap);
    }
    ctx.stroke();
  }

  function balloon(ctx, p, w, sec) {
    const x = w + 10 - ((sec * 1.1) % (w + 40));
    const y = 7.4 + Math.sin(sec / 9) * 1.2;
    [[RED, 4], [CREAM, 2.5], [RED, 1]].forEach(([color, rx]) => {
      ctx.fillStyle = p.lit(color);
      ctx.beginPath();
      ctx.ellipse(x, y, rx, 4.3, 0, 0, TAU);
      ctx.fill();
    });
    ctx.fillStyle = p.lit("#7a4a2c");
    ctx.fillRect(x - 1, y + 5.6, 2, 1.5);
    ctx.fillRect(x - 1, y + 4, 0.3, 1.8);
    ctx.fillRect(x + 0.7, y + 4, 0.3, 1.8);
  }

  /** Thuyền nhỏ chèo qua dưới cầu, mái chèo quạt nước. */
  function boat(ctx, p, a, time, sec) {
    if (!a.river) return;
    const { from, to } = a.river;
    const span = to - from + 16;
    const x = from - 8 + ((sec * 1.7) % (span * 1.8));
    if (x > to + 8) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(from, 24, to - from, 8);
    ctx.clip();
    const row = Math.sin(time * 2.4);
    ctx.fillStyle = p.lit("#7a3b2a");
    ctx.beginPath();
    ctx.moveTo(x - 5, 29.6);
    ctx.lineTo(x + 5.4, 29.6);
    ctx.lineTo(x + 3.6, 31.3);
    ctx.lineTo(x - 3.8, 31.3);
    ctx.fill();
    ctx.fillStyle = p.lit("#e9d9b0");
    ctx.beginPath();
    ctx.arc(x + row * 0.4, 27.4, 0.8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = p.lit("#2f7f93");
    ctx.fillRect(x - 0.8 + row * 0.3, 28, 1.6, 1.7);
    ctx.strokeStyle = p.lit("#e9d9b0");
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(x + 0.4, 28.6);
    ctx.lineTo(x + 2.4 - row * 2.2, 31.4);
    ctx.stroke();
    if (p.lamp > 0.4) {
      ctx.fillStyle = "#ffd98a";
      ctx.fillRect(x + 4, 28.2, 1, 1.2);
    }
    ctx.restore();
  }

  globalThis.TrainFolk = { RAIL, travellers, whereabouts, master, guard, boardText, people, posts, board, clockHands, heavens, boat };
})();
