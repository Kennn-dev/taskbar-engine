// Diễn cảnh xưởng in: chữ trượt vào ô, máy lăn mực, ép giấy, lộ bản in, chú thợ làm việc. Không biết tới host.
(function () {
  "use strict";
  const F = globalThis.PressForme;
  const I = globalThis.PressImp;

  // Các mốc của một lần in, mili giây.
  const INK_END = 900;
  const LAY_FROM = 1000;
  const LAY_END = 1900;
  const PEEL_FROM = 2200;
  const PEEL_END = 3000;
  const READ_END = 4500;
  const AWAY_END = 5100;
  const DROP_MS = 900;
  const PARK = 12; // chỗ đậu của trục lăn, tính từ mép phải khuôn
  const WHEEL_AT = 31;
  const IMP_AT = 50;
  const GROUND = 45;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = (t) => t * t * (3 - 2 * t);
  const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);

  function createShow({ rnd }) {
    let blocks = []; // theo chỉ số chữ: { x, lift, tilt }
    let run = null; // { t, order, locked, won, cheered }
    let act = { name: "none", t: 0 };
    let rest = 1200;
    let clock = 0;
    let turn = 0;
    let lastPark = null;
    let drop = 1;
    let nudge = 0;

    const setAct = (name) => (act = { name, t: 0 });

    /** Ván mới hay đổi kích thước: chữ nằm sẵn ở ô, không bay từ xa tới. */
    function place(L, order) {
      blocks = [];
      order.forEach((k, slot) => (blocks[k] = { x: L.slots[slot], lift: 0, tilt: 0 }));
    }

    function carriageX(L, t) {
      const park = L.bed + L.bedW + PARK;
      const end = L.bed - 2;
      if (t < LAY_FROM) return park + (end - park) * ease(part(t, 0, INK_END));
      if (t < PEEL_FROM) return end + (park - end) * ease(part(t, LAY_FROM, LAY_END));
      if (t < PEEL_END) return park + (end - park) * ease(part(t, PEEL_FROM, PEEL_END));
      return end + (park - end) * ease(part(t, PEEL_END + 150, PEEL_END + 850));
    }

    function step(dt, v) {
      const { L, order, won, drag, picked, hinting, interactive } = v;
      clock += dt;
      let moving = false;
      if (blocks.length !== order.length) place(L, order);
      order.forEach((k, slot) => {
        const b = blocks[k];
        const held = drag && drag.k === k;
        const to = held ? drag.x : L.slots[slot];
        const up = held ? 1 : picked === slot ? 0.7 : 0;
        const was = b.x;
        b.x = held ? to : b.x + (to - b.x) * (1 - Math.exp(-dt / 55));
        if (Math.abs(to - b.x) < 0.12) b.x = to;
        b.lift += (up - b.lift) * (1 - Math.exp(-dt / 45));
        if (Math.abs(up - b.lift) < 0.02) b.lift = up;
        const lean = held && dt > 0 ? clamp(((b.x - was) / dt) * 0.35, -0.12, 0.12) : 0;
        b.tilt += (lean - b.tilt) * (1 - Math.exp(-dt / 70));
        if (Math.abs(b.tilt) < 0.002) b.tilt = 0;
        if (b.x !== to || b.lift !== up || b.tilt !== 0 || held) moving = true;
      });
      if (run) {
        run.t += dt;
        if (run.t >= PEEL_END && !run.told) {
          run.told = true;
          setAct(run.won ? "cheer" : "shrug");
          if (run.won) drop = 0;
        }
        if (run.t >= (run.won ? PEEL_END + 1000 : AWAY_END)) run = null;
        moving = true;
      }
      if (drop < 1 && (!run || run.t >= PEEL_END)) {
        drop = Math.min(1, drop + dt / DROP_MS);
        moving = true;
      }
      const cx = run ? carriageX(L, run.t) : L.bed + L.bedW + PARK;
      if (lastPark !== null && lastPark.w === L.width) turn += (cx - lastPark.cx) / 7.5;
      lastPark = { cx, w: L.width };

      // Chú thợ.
      const cranking = run && (run.t < LAY_END || (run.t >= PEEL_FROM && run.t < PEEL_END));
      if (cranking) setAct("crank");
      else if (act.name === "crank") setAct("none");
      if (act.name !== "none") {
        act.t += dt;
        const long = act.name === "cheer" ? 2300 : act.name === "shrug" ? 1500 : act.name === "blink" ? 170 : I.HABITS[act.name];
        if (act.t >= long && act.name !== "crank") {
          act = { name: "none", t: 0 };
          rest = 2600 + rnd() * 5200;
        }
        moving = true;
      } else if (!drag) {
        rest -= dt;
        if (rest <= 0) setAct(rnd() < 0.5 ? "blink" : pickHabit(won, interactive));
      }
      // Bàn tay chỉ nhích nhẹ khi còn chữ chưa giải và chưa ai đụng vào.
      nudge = hinting && act.name === "point" ? Math.abs(Math.sin(act.t / 160)) : 0;
      const base = won && act.name === "none" ? "read" : won && act.name === "blink" ? "read" : act.name;
      const live = moving;
      const pose = I.pose({
        act: base,
        t: act.t,
        clock: live ? clock : 0,
        watch: drag || picked !== null ? -1 : 0,
        grip: grip(L),
      });
      if (!live) {
        pose.breath = 0;
        pose.tail = 0;
      }
      pose.blink = act.name === "blink" || (base !== "read" && base !== "none" && pose.blink && base !== "crank");
      return { still: !moving, run, cx, turn, drop, nudge, pose, blocks, act: act.name, sway: live ? clock / 1000 : 0 };
    }

    function pickHabit(won, interactive) {
      const list = won ? ["blink"] : interactive ? ["point", "wipe", "tap", "yawn", "scratch"] : ["wipe", "yawn", "scratch"];
      return list[Math.floor(rnd() * list.length)];
    }

    function grip(L) {
      const h = F.handle(L.shop + WHEEL_AT, turn);
      return { x: h.x - (L.shop + IMP_AT), y: h.y - GROUND };
    }

    return {
      step,
      place,
      print(order, locked, won) {
        run = { t: 0, order, locked, won, told: false };
      },
      cancel() {
        run = null;
        drop = 1;
      },
      poke(name) {
        if (!run && act.name !== "cheer") setAct(name);
      },
      get printing() {
        return run !== null;
      },
      /** Bản in đã lộ ra: từ đây mới được hiện chuỗi ngày và ô đúng. */
      get revealed() {
        return !run || run.t >= PEEL_END;
      },
    };
  }

  // ---- Ghép các lớp ------------------------------------------------------------------

  /**
   * `v`: { L, letters, order, locked, won, stock, drag, inkOn } · `art`: { block(k, inked), print(k, kind) } vẽ
   * hình đã dựng sẵn tại (x, y).
   */
  function paint(x, f, v, art) {
    const { L, order } = v;
    const c = F.STOCK[v.stock];
    const run = f.run;
    const poster = v.won && !run;
    if (!poster) {
      const settled = [];
      const lifted = [];
      order.forEach((k, slot) => (f.blocks[k].lift > 0.05 ? lifted : settled).push([k, slot]));
      const one = ([k, slot]) => {
        const b = f.blocks[k];
        let inked = v.locked.includes(slot);
        if (run && run.t < PEEL_END) inked = run.t >= INK_END || b.x > f.cx || v.locked.includes(slot);
        if (b.lift > 0) {
          x.fillStyle = `rgba(0, 0, 0, ${0.38 * b.lift})`;
          x.beginPath();
          x.roundRect(b.x - F.CELL / 2 + 2 + b.lift * 2, 5 + b.lift, F.CELL - 1, 42, 3);
          x.fill();
        }
        art.block(k, inked, b.x, -2.2 * b.lift, b.tilt);
      };
      settled.forEach(one);
      lifted.forEach(one);
      for (const slot of v.locked) if (!run || run.t < 200) lock(x, L.slots[slot]);
    }
    if (run || poster) sheet(x, f, v, art, run);
    F.paintCarriage(x, f.cx, f.turn, !!run && run.t < LAY_FROM - 50);
    F.paintWheel(x, L.shop + WHEEL_AT, f.turn, c, v.ready);
    I.paint(x, L.shop + IMP_AT, GROUND, f.pose, c);
  }

  /** Nêm đồng chèn trên và dưới con chữ đã đúng ô. */
  function lock(x, cx) {
    for (const [y, s] of [[3.2, 1], [44.8, -1]]) {
      x.beginPath();
      x.moveTo(cx - 9, y - s * 1.4);
      x.lineTo(cx + 9, y - s * 1.4);
      x.lineTo(cx + 6.6, y + s * 1.7);
      x.lineTo(cx - 6.6, y + s * 1.7);
      x.closePath();
      x.fillStyle = "#d9a944";
      x.fill();
      x.lineWidth = 0.6;
      x.strokeStyle = "#5e430f";
      x.stroke();
    }
  }

  function sheet(x, f, v, art, run) {
    const { L } = v;
    const t = run ? run.t : Infinity;
    if (t < LAY_FROM) return;
    const l = L.bed + 2.4;
    const r = L.bed + L.bedW - 2.4;
    const top = 2.6;
    const bottom = 45.4;
    const to = t < LAY_END ? clamp(f.cx, l, r) : r;
    const away = run && !run.won ? part(t, READ_END, AWAY_END) : 0;
    if (away >= 1) return;
    const body = () => {
      // Mặt sau tờ giấy: chữ hằn lên mờ mờ. Trục lăn về tới đâu thì mặt in lộ ra tới đó.
      const seen = t >= PEEL_END ? l : t < PEEL_FROM ? r : clamp(f.cx, l, r);
      F.sheetPath(x, l, to, top, bottom);
      x.fillStyle = "#fbf3df";
      x.fill();
      x.save();
      x.clip();
      if (t < PEEL_END) {
        // Nhìn từ mặt sau thì chữ ngược.
        run.order.forEach((k, slot) => {
          x.save();
          x.translate(L.slots[slot], 0);
          x.scale(-1, 1);
          art.print(k, "ghost", 0);
          x.restore();
        });
        // Giấy còn cong ngay sau trục lăn.
        if (t < LAY_END) {
          const g = x.createLinearGradient(to - 16, 0, to, 0);
          g.addColorStop(0, "rgba(90, 70, 40, 0)");
          g.addColorStop(1, "rgba(90, 70, 40, 0.38)");
          x.fillStyle = g;
          x.fillRect(to - 16, 0, 16, 48);
        }
      }
      if (seen < r) {
        x.beginPath();
        x.rect(seen, 0, r - seen + 1, 48);
        x.clip();
        x.fillStyle = "#fbf3df";
        x.fillRect(seen, top, r - seen, bottom - top);
        const order = run ? run.order : v.order;
        const final = run ? run.won : true;
        order.forEach((k, slot) => art.print(k, final ? "final" : run.locked.includes(slot) ? "right" : "wrong", L.slots[slot]));
      }
      x.restore();
      x.lineWidth = 0.7;
      x.strokeStyle = "rgba(60, 42, 24, 0.55)";
      F.sheetPath(x, l, to, top, bottom);
      x.stroke();
    };
    if (away === 0) {
      body();
      return;
    }
    // Tờ hỏng bị kéo lên, giấy lượn sóng: từng dải dọc nhấc lên lệch nhịp nhau.
    const wide = 5;
    for (let sx = l; sx < r; sx += wide) {
      const late = (sx - l) / (r - l);
      const up = ease(clamp(away * 1.7 - late * 0.7, 0, 1)) * 58;
      x.save();
      x.beginPath();
      x.rect(sx, -60, wide + 0.4, 140);
      x.clip();
      x.translate(0, -up - Math.sin(sx / 13 + away * 9) * 2.2 * Math.sin(away * Math.PI));
      body();
      x.restore();
    }
  }

  globalThis.PressShow = { createShow, paint, PRINT_MS: AWAY_END };
})();
