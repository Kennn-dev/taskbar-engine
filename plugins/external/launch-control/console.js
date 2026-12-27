// Bàn điều khiển năm 1969: thép sơn, công tắc gạt, nút có chữ sáng, đồng hồ số, bộ đếm chuyến.
(function () {
  "use strict";
  const { SH, FONT, createPen, digits, pad, flight, place, ease, clamp } = globalThis.LaunchCharts;
  const { drawCrew } = globalThis.LaunchCrew;
  const { SWITCHES, LIFT, MISSIONS } = globalThis.LaunchMission;

  const H = 32;
  const TAU = Math.PI * 2;
  const SW = 27; // bề ngang một công tắc
  const BUTTON = 42;
  const READ = 47;
  const CABIN = 34;
  const LOG = 50;
  const LEFT = SW * SWITCHES + 4 + BUTTON;
  const MIN_CRT = 150;
  const MAX_CRT = 460;

  // beam: màu lân tinh · tube: mặt kính lúc tắt
  const TUBES = {
    green: { beam: "#6dffa4", tube: "#06170f", lit: "#0b2b1b" },
    amber: { beam: "#ffbe55", tube: "#1a1005", lit: "#33200a" },
    blue: { beam: "#a9e4ff", tube: "#07131c", lit: "#0e2838" },
  };
  const STEEL = "#5b675f";
  const STEEL_HI = "#79867c";
  const STEEL_LO = "#39423c";
  const LABEL = "#f1eedd";

  /** Chia bề ngang. Hẹp thì bỏ bộ đếm, rồi đồng hồ số; hẹp nữa thì thu nhỏ cả bàn. */
  function floorPlan(units) {
    const least = LEFT + MIN_CRT + CABIN;
    const log = units >= least + READ + LOG;
    const read = units >= least + READ;
    const L = clamp(units, least, LEFT + MAX_CRT + READ + CABIN + LOG);
    const crt = L - LEFT - CABIN - (read ? READ : 0) - (log ? LOG : 0);
    let x = LEFT;
    const box = (w) => ({ x: (x += w) - w, w });
    return {
      width: L,
      shrink: Math.min(1, units / L),
      switches: Array.from({ length: SWITCHES }, (_, i) => 3 + SW * (i + 0.5)),
      button: { x: SW * SWITCHES + 5, w: BUTTON - 4 },
      crt: box(crt),
      read: read ? box(READ) : null,
      cabin: box(CABIN),
      log: log ? box(LOG) : null,
    };
  }

  // ---- Lớp tĩnh -------------------------------------------------------------------------

  function plate(g, x, w) {
    const v = g.createLinearGradient(0, 0, 0, H);
    v.addColorStop(0, STEEL_HI);
    v.addColorStop(0.12, STEEL);
    v.addColorStop(0.85, "#505b54");
    v.addColorStop(1, STEEL_LO);
    g.fillStyle = v;
    g.fillRect(x, 0, w, H);
    g.fillStyle = "rgba(255,255,255,.22)";
    g.fillRect(x, 0, 0.7, H);
    g.fillStyle = "rgba(0,0,0,.45)";
    g.fillRect(x + w - 0.8, 0, 0.8, H);
  }
  function screw(g, x, y, a) {
    g.fillStyle = "#2c342f";
    g.beginPath();
    g.arc(x, y, 1.5, 0, TAU);
    g.fill();
    g.fillStyle = "#a5afa6";
    g.beginPath();
    g.arc(x - 0.1, y - 0.15, 1.2, 0, TAU);
    g.fill();
    g.strokeStyle = "#3a433d";
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(x - Math.cos(a), y - Math.sin(a));
    g.lineTo(x + Math.cos(a), y + Math.sin(a));
    g.stroke();
  }
  /** Hốc đèn hình: viền cao su, mặt kính tối. */
  function socket(g, x, y, w, h, r, kit) {
    g.fillStyle = "#1c221e";
    g.beginPath();
    g.roundRect(x - 1.6, y - 1.6, w + 3.2, h + 3.2, r + 1.6);
    g.fill();
    g.strokeStyle = "rgba(255,255,255,.28)";
    g.lineWidth = 0.6;
    g.beginPath();
    g.roundRect(x - 1.3, y - 1.3, w + 2.6, h + 2.6, r + 1.3);
    g.stroke();
    g.fillStyle = kit.tube;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  }

  function drawBack(g, plan, kit, labels) {
    plate(g, 0, SW * SWITCHES + 3);
    plate(g, SW * SWITCHES + 3, BUTTON + 1);
    for (const b of [plan.crt, plan.read, plan.cabin, plan.log]) if (b) plate(g, b.x, b.w);
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    plan.switches.forEach((x, i) => {
      if (i) {
        g.fillStyle = "rgba(0,0,0,.28)";
        g.fillRect(x - SW / 2, 3, 0.6, 26);
      }
      g.fillStyle = LABEL;
      g.font = `600 9.6px ${FONT}`;
      g.fillText(labels[i], x, 30, SW - 2);
      g.fillStyle = "#232a26";
      g.beginPath();
      g.arc(x - 3, 12.4, 5.2, 0, TAU);
      g.fill();
      g.fillStyle = "#b9c0b8";
      g.beginPath();
      for (let k = 0; k < 6; k++) g.lineTo(x - 3 + Math.cos((k * TAU) / 6) * 4.6, 12.4 + Math.sin((k * TAU) / 6) * 4.6);
      g.fill();
      g.fillStyle = "#7c867e";
      g.beginPath();
      g.arc(x - 3, 12.4, 3, 0, TAU);
      g.fill();
    });
    // Khung nút lớn: sọc cảnh báo
    const b = plan.button;
    g.save();
    g.beginPath();
    g.roundRect(b.x, 1.6, b.w, 28.8, 2);
    g.clip();
    g.fillStyle = "#e2b23c";
    g.fillRect(b.x, 0, b.w, H);
    g.fillStyle = "#1f2421";
    for (let k = -2; k < 9; k++) {
      g.beginPath();
      g.moveTo(b.x + k * 7, H);
      g.lineTo(b.x + k * 7 + 3.5, H);
      g.lineTo(b.x + k * 7 + 19.5, 0);
      g.lineTo(b.x + k * 7 + 16, 0);
      g.fill();
    }
    g.restore();
    g.fillStyle = "#1a1f1c";
    g.fillRect(b.x + 2.6, 4.2, b.w - 5.2, 23.6);

    socket(g, plan.crt.x + 4, 2.5, plan.crt.w - 8, SH, 4.5, kit);
    socket(g, plan.cabin.x + 3, 2.5, plan.cabin.w - 6, SH, 7, kit);
    if (plan.read) for (const y of [3, 17.4]) socket(g, plan.read.x + 3, y, plan.read.w - 6, 11.6, 1.5, kit);
    if (plan.log) {
      const x = plan.log.x;
      screw(g, x + 3.6, 3.6, 0.5);
      screw(g, x + plan.log.w - 4, 3.6, 2);
      g.fillStyle = "#171b18";
      g.beginPath();
      g.roundRect(x + 7, 2.6, 36, 15.8, 1.6);
      g.fill();
    }
  }

  // ---- Phần cứng động ---------------------------------------------------------------------

  function lamp(g, x, y, r, color, on) {
    g.fillStyle = "#20261f";
    g.beginPath();
    g.arc(x, y, r + 0.9, 0, TAU);
    g.fill();
    if (on > 0) {
      g.globalAlpha = 0.28 * on;
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, r * 2.3, 0, TAU);
      g.fill();
      g.globalAlpha = 1;
    }
    g.fillStyle = "#3b443d";
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    g.globalAlpha = 0.16 + 0.84 * on;
    g.fillStyle = color;
    g.fill();
    g.globalAlpha = 0.75;
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(x - r * 0.35, y - r * 0.4, r * 0.28, 0, TAU);
    g.fill();
    g.globalAlpha = 1;
  }

  /** Cần gạt: `k` 0 gạt xuống … 1 gạt lên. */
  function bat(g, x, k, hot) {
    const y = 12.4;
    const s = Math.sin((k - 0.5) * 2.2);
    const tip = y - s * 9;
    const wide = 2.3 + (1 - Math.abs(s)) * 0.6;
    g.fillStyle = "rgba(0,0,0,.35)";
    g.beginPath();
    g.ellipse(x + 1.4, (y + tip) / 2 + 2.4, 2.4, Math.abs(tip - y) / 2 + 2, 0, 0, TAU);
    g.fill();
    g.fillStyle = hot ? "#fff3cf" : "#e8ebe4";
    g.beginPath();
    g.moveTo(x - 1.3, y);
    g.lineTo(x - wide, tip);
    g.arc(x, tip, wide, Math.PI, TAU * 1.5, s < 0);
    g.lineTo(x + 1.3, y);
    g.fill();
    g.fillStyle = "#8b958c";
    g.beginPath();
    g.moveTo(x + 0.5, y);
    g.lineTo(x + wide * 0.45, tip);
    g.lineTo(x + wide, tip);
    g.lineTo(x + 1.3, y);
    g.fill();
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(x - 0.7, tip - 0.5, 0.8, 0, TAU);
    g.fill();
  }

  function bigButton(g, b, legend, color, glow, cover, down) {
    const x = b.x + 4;
    const w = b.w - 8;
    const y = 5.8 + down;
    if (glow > 0.3) {
      g.globalAlpha = 0.3 * glow;
      g.fillStyle = color;
      g.fillRect(x - 1.6, 4.4, w + 3.2, 23.2);
      g.globalAlpha = 1;
    }
    g.fillStyle = "#4a4f49";
    g.beginPath();
    g.roundRect(x, y, w, 20.4, 1.6);
    g.fill();
    g.globalAlpha = 0.12 + 0.88 * glow;
    g.fillStyle = color;
    g.fill();
    g.globalAlpha = 1;
    g.fillStyle = "rgba(255,255,255,.25)";
    g.fillRect(x + 1, y + 0.8, w - 2, 1.4);
    g.font = `600 12.4px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    g.fillStyle = glow > 0.45 ? "#17130a" : "#d9d6c4";
    g.fillText(legend, x + w / 2, y + 15, w - 2);
    // Nắp nhựa đỏ, bản lề ở mép trên
    if (cover >= 1) {
      g.fillStyle = "#a3271d";
      g.fillRect(x - 1, 1.6, w + 2, 2.2);
      return;
    }
    const h = 23 * Math.cos((cover * Math.PI) / 2);
    g.fillStyle = "rgba(196,44,30,.62)";
    g.strokeStyle = "#7f1a12";
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(x - 1, 4);
    g.lineTo(x + w + 1, 4);
    g.lineTo(x + w + 1 + cover * 2, 4 + h);
    g.lineTo(x - 1 - cover * 2, 4 + h);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = "rgba(255,255,255,.3)";
    g.fillRect(x + 1.4, 5.4, 2, Math.max(0, h - 3));
  }

  function drums(g, x, n) {
    for (let i = 0; i < 3; i++) {
      const unit = 10 ** (2 - i);
      // Trống lăn: chữ số cuối lăn đều, các trống trên chỉ lăn lúc sang chục
      const v = n / unit;
      const low = (n % unit) / unit;
      const roll = unit === 1 ? v % 1 : Math.max(0, (low - (1 - 1 / unit)) * unit);
      const d = Math.floor(v) % 10;
      const bx = x + 8.4 + i * 11.3;
      g.save();
      g.beginPath();
      g.rect(bx, 3.8, 10.6, 13.4);
      g.clip();
      g.fillStyle = i === 2 ? "#c8321f" : "#efeada";
      g.fillRect(bx, 3.8, 10.6, 13.4);
      g.fillStyle = i === 2 ? "#fff6e2" : "#1c211d";
      g.font = `600 14px ${FONT}`;
      g.textAlign = "center";
      g.textBaseline = "alphabetic";
      g.fillText(String(d), bx + 5.3, 15.4 - roll * 14);
      g.fillText(String((d + 1) % 10), bx + 5.3, 29.4 - roll * 14);
      g.fillStyle = "rgba(0,0,0,.28)";
      g.fillRect(bx, 3.8, 10.6, 2);
      g.fillRect(bx, 15.4, 10.6, 2);
      g.restore();
    }
  }

  // ---- Các đèn hình -------------------------------------------------------------------------

  function inTube(g, x, y, w, h, r, fn) {
    g.save();
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.clip();
    g.translate(x, y);
    fn();
    g.restore();
  }
  function glass(g, w, h) {
    g.fillStyle = "rgba(255,255,255,.07)";
    g.beginPath();
    g.moveTo(w * 0.02 + 3, 0);
    g.lineTo(w * 0.02 + 15, 0);
    g.lineTo(w * 0.02 + 3, h);
    g.lineTo(w * 0.02 - 9, h);
    g.fill();
    g.fillRect(4, 0.7, w - 8, 0.9);
  }

  const MOODS = { check: "sleep", armed: "wait", count: "wait", lift: "push", fly: "float", arrive: "happy", log: "happy" };

  function mainScreen(g, plan, o, kit, view, T) {
    const w = plan.crt.w - 8;
    const t = o.clock;
    inTube(g, plan.crt.x + 4, 2.5, w, SH, 4.5, () => {
      const pen = createPen(g, kit);
      const x = 27;
      const tx = x + 30;
      const room = w - tx - 6;
      if (!o.on[0]) {
        // Chưa có điện: chỉ còn đốm sáng giữa màn hình và lời mời
        const blink = 0.55 + 0.45 * Math.sin(t * 3);
        pen.dot(18, SH / 2, 1, blink);
        pen.text(view.message ?? T.power, 30, 18.6, 14, view.message ? 1 : blink, "left", w - 36);
        return glass(g, w, SH);
      }
      const boot = ease(view.boot);
      if (boot < 1) {
        g.translate(0, (SH / 2) * (1 - boot));
        g.scale(1, Math.max(0.03, boot));
      }
      g.fillStyle = kit.lit;
      g.globalAlpha = 0.5;
      g.fillRect(0, 0, w, SH);
      g.globalAlpha = 1;
      g.strokeStyle = kit.beam;
      g.globalAlpha = 0.09;
      g.lineWidth = 0.4;
      g.beginPath();
      for (let gx = 13; gx < w; gx += 13) {
        g.moveTo(gx, 0);
        g.lineTo(gx, SH);
      }
      g.moveTo(0, SH / 2);
      g.lineTo(w, SH / 2);
      g.stroke();
      g.globalAlpha = 1;

      if (o.phase === "fly" || o.phase === "arrive" || o.phase === "log") {
        flight(pen, o, w, t);
        captions(pen, plan, o, w, view, T);
        return glass(g, w, SH);
      }
      const lift = o.phase === "lift" ? o.t : 0;
      const last = o.phase === "count" ? o.count - o.t : 99;
      pad(pen, x, {
        t,
        power: 1,
        vent: o.lean[1],
        fuel: o.phase === "check" ? view.fuel : 1,
        steer: o.lean[3],
        swing: ease((3 - last) / 1.5) * (lift ? 1 : 1) || (lift ? 1 : 0),
        rise: lift ? 0.95 * lift * lift * (1 + lift * 0.25) : 0,
        fire: lift ? 1 : clamp((1.6 - last) / 0.6, 0, 1) * 0.7,
      });
      if (o.on[3] && o.phase !== "count" && o.phase !== "lift") {
        for (let i = 0; i < 40 * o.lean[3]; i++) {
          const p = place(o.mission.id, i / 40, w);
          if (p.x > tx - 4) pen.dot(p.x, p.y, 0.3, 0.3);
        }
      }
      if (o.phase === "count") {
        const n = Math.max(0, Math.ceil(last));
        const s = String(n);
        const k = last - Math.floor(last);
        const end = digits(pen, `T-${s}`, tx, 5, 17, 1.5, 0.55 + 0.45 * k);
        // Vạch đếm rút ngắn dần
        const bar = Math.max(0, w - end - 14);
        pen.line([end + 4, 22, end + 4 + bar, 22], 0.5, 0.35);
        pen.line([end + 4, 22, end + 4 + bar * (o.t / o.count), 22], 1.6);
        pen.text(last < 1.7 ? T.ignite : last < 3.2 ? T.arms : T.count, end + 4, 16.6, 14, 1, "left", bar);
      } else if (o.phase === "lift") {
        pen.text(T.liftoff, tx + 8, 19.4, 19 , Math.min(1, lift * 3), "left", room - 8);
      } else {
        const wrong = o.wrong.t < 1.4;
        pen.text(`${T.flight}: ${T.missions[o.mission.id]}`, tx, 11, 10.6, 0.8, "left", room);
        const line = view.message ?? (o.phase === "armed" ? T.press : wrong ? T.notYet : T.steps[o.next]);
        const a = wrong ? (Math.sin(t * 24) > 0 ? 1 : 0.25) : 0.72 + 0.28 * Math.sin(t * 5);
        pen.text(line, tx, 24, 13, a, "left", room);
      }
      glass(g, w, SH);
    });
  }

  function boxed(pen, s, cx, y, size, w) {
    const { g } = pen;
    g.font = `600 ${size}px ${FONT}`;
    const half = Math.min(w - 12, g.measureText(s).width) / 2 + 4;
    const x = clamp(cx, half + 3, w - half - 3);
    const top = y - size * 0.92;
    const bottom = y + size * 0.28;
    pen.mask([x - half, top, x + half, top, x + half, bottom, x - half, bottom]);
    pen.line([x - half, top, x + half, top, x + half, bottom, x - half, bottom, x - half, top], 0.7);
    pen.text(s, x, y, size, 1, "center", half * 2 - 6);
  }

  function captions(pen, plan, o, w, view, T) {
    if (o.phase === "log") {
      const name = T.missions[o.mission.id];
      return boxed(pen, o.mine ? `${name}: ${o.score}%${view.record ? ` · ${T.record}` : ""}` : `${T.rehearsed}: ${name}`, w / 2, 18.4, 13.5, w);
    }
    if (o.phase === "arrive") {
      if (o.t < 7) boxed(pen, T.arrive[o.mission.id], w * 0.36, 18, 12, w * 0.68);
      return;
    }
    const p = place(o.mission.id, o.t / o.mission.fly, w);
    const y = p.y > 13 ? 11 : 23.4;
    const since = o.burnedAt.length ? o.t - o.burnedAt.at(-1) : 99;
    if (o.cue && o.mine) boxed(pen, T.cues[o.cue.act], p.x < w / 2 ? p.x + 62 : p.x - 62, y, 12, w);
    else if (o.mine && since < 1.7) {
      const e = o.errors.at(-1);
      boxed(pen, Math.abs(e) < 0.17 ? T.perfect : e >= 1 ? T.missed : e < 0 ? T.early : T.late, p.x < w / 2 ? p.x + 58 : p.x - 58, y, 12, w);
    } else if (!o.mine && o.t < 5) boxed(pen, T.rehearsal, w * 0.62, 23, 11, w);
  }

  /** Đồng hồ số: giờ bay ở trên, độ xa ở dưới. */
  const FAR = { orbit: 210, flyby: 384400, station: 402, comet: 91200, splash: 187, landing: 384400 };
  function readouts(g, b, o, kit) {
    const w = b.w - 6;
    const pen = createPen(g, kit);
    const flying = ["fly", "arrive", "log"].includes(o.phase);
    const T = o.phase === "count" ? `-${String(Math.ceil(o.count - o.t)).padStart(3, "0")}` : flying ? `+${String(Math.floor(Math.min(o.mission.fly, o.phase === "fly" ? o.t : 99) + LIFT)).padStart(3, "0")}` : o.phase === "lift" ? `+${String(Math.floor(o.t)).padStart(3, "0")}` : "----";
    const u = o.phase === "fly" ? o.t / o.mission.fly : flying ? 1 : 0;
    const far = FAR[o.mission.id];
    const km = o.phase === "lift" ? Math.floor(o.t * o.t * 0.4) : Math.floor(far * (["splash", "flyby"].includes(o.mission.id) ? Math.sin(u * Math.PI) : u));
    [T, o.on[0] ? String(km) : "--"].forEach((s, i) => {
      inTube(g, b.x + 3, i ? 17.4 : 3, w, 11.6, 1.5, () => {
        if (!o.on[0]) return;
        const h = s.length > 5 ? 6.5 : 7.6;
        const step = 8.4 * (h / 10);
        digits(pen, s, w - 3.4 - s.length * step + 1, (11.6 - h) / 2, h, 0.95);
      });
    });
  }

  function cabin(g, b, o, kit) {
    const w = b.w - 6;
    inTube(g, b.x + 3, 2.5, w, SH, 7, () => {
      if (!o.on[0]) return;
      const t = o.clock;
      g.fillStyle = kit.lit;
      g.globalAlpha = 0.7;
      g.fillRect(0, 0, w, SH);
      g.globalAlpha = 1;
      const pen = createPen(g, kit);
      const mood = o.phase === "check" && o.on.filter(Boolean).length > 2 ? "wait" : o.phase === "fly" && o.t < o.mission.burns[0].at ? "push" : MOODS[o.phase];
      pen.at(w / 2, SH / 2 + 0.6, 0, () => drawCrew(pen, o.mission.crew, mood, t));
      // Vạch quét trôi chậm của máy truyền hình
      const y = (t * 7) % (SH + 8) - 4;
      g.fillStyle = kit.beam;
      g.globalAlpha = 0.1;
      g.fillRect(0, y, w, 3.4);
      g.globalAlpha = 1;
      glass(g, w, SH);
    });
  }

  const RED = "#ff4a33";
  const AMBER = "#ffb52e";
  const GREEN = "#58e07d";
  const WHITE = "#ffeec2";

  function drawFront(g, plan, o, kit, view, T) {
    const t = o.clock;
    const pulse = 0.5 + 0.5 * Math.sin(t * 7);
    plan.switches.forEach((x, i) => {
      const wrong = o.wrong.i === i && o.wrong.t < 0.9;
      // Gạt nhầm: cần nhích lên rồi bật về
      const lean = wrong && o.wrong.t < 0.25 ? Math.sin((o.wrong.t / 0.25) * Math.PI) * 0.45 : o.lean[i];
      const next = o.next === i;
      lamp(g, x + 7.6, 6.6, 2.5, wrong ? RED : o.on[i] ? GREEN : AMBER, wrong ? (Math.sin(t * 30) > 0 ? 1 : 0.2) : o.on[i] ? 1 : next ? pulse : 0);
      bat(g, x - 3, lean, next || view.hover === i);
    });
    const cue = o.mine ? o.cue : null;
    const [legend, color, glow] = cue
      ? [T.acts[cue.act], AMBER, Math.abs(cue.in) < 0.35 ? 1 : 0.35 + 0.65 * pulse]
      : o.phase === "armed"
        ? [T.acts.launch, RED, 0.35 + 0.65 * pulse]
        : o.phase === "count"
          ? [String(Math.max(0, Math.ceil(o.count - o.t))), RED, 1]
          : o.phase === "lift" || o.phase === "fly"
            ? [T.acts.fly, GREEN, 0.5]
            : o.phase === "check"
              ? [T.acts.locked, WHITE, 0]
              : [T.acts.done, GREEN, 0.9];
    bigButton(g, plan.button, legend, color, glow, o.cover, view.down > 0 ? 1.2 : 0);
    mainScreen(g, plan, o, kit, view, T);
    if (plan.read) readouts(g, plan.read, o, kit);
    cabin(g, plan.cabin, o, kit);
    if (plan.log) {
      drums(g, plan.log.x, view.drum);
      const step = (plan.log.w - 9) / MISSIONS.length;
      MISSIONS.forEach((m, i) => {
        const now = i === o.index;
        lamp(g, plan.log.x + 4.5 + step * (i + 0.5), 25, 2.2, now ? AMBER : GREEN, now ? (o.phase === "check" ? 0.4 + 0.6 * pulse : 1) : view.done[i] ? 0.9 : 0);
      });
    }
  }

  globalThis.LaunchConsole = { H, TUBES, floorPlan, drawBack, drawFront };
})();
