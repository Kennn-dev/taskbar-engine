// Diễn biến trên taskbar: tờ giấy bay xuống, nằm chờ, tự gấp, rồi con vật rời đi và tờ mới tới.
// Đơn vị u, taskbar cao 32 u.
(function () {
  "use strict";
  const M = globalThis.OrigamiModels;
  const F = globalThis.OrigamiFold;
  const { clamp, ease, mix } = F;

  const GROUND = 30.5;
  const TALL = 28.5;
  const SHEET = 9.9; // u cho mỗi đơn vị giấy khi tờ còn phẳng
  const FALL = 1.3;
  const HOLD = 0.16; // dừng một nhịp sau mỗi nếp, cho mắt kịp thấy
  const MAX_WALKERS = 4;
  const PICKED = 2.2; // vừa chọn con khác thì chờ chừng này rồi gấp
  const HURRY = 4.5;
  const PLACES = { left: 0.035, center: 0.5, right: 0.8 };
  const EDGE = 26; // đủ chỗ cho dải giấy rộng nhất lúc đang gấp
  const GOLD_EVERY = 100;

  const ready = new Map();
  const built = (m) => {
    if (!ready.has(m.id)) ready.set(m.id, prepare(m));
    return ready.get(m.id);
  };

  function box(shape) {
    let [x0, y0, x1, y1] = [9, 9, -9, -9];
    for (const f of shape) {
      for (const [x, y] of f.pts) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    }
    return { x0, y0, x1, y1 };
  }
  /** Phóng hình cho vừa chiều cao taskbar, chân chạm đất. */
  function fit(shape, most) {
    const b = box(shape);
    const s = Math.min(most, TALL / (b.y1 - b.y0));
    return { s, x: (b.x0 + b.x1) / 2, y: b.y1 };
  }

  function prepare(m) {
    const { phases, facets } = M.compile(m.start(), m.steps);
    const n = phases.length;
    const views = [fit(phases[0].shape(0), SHEET)];
    // Giấy gấp nhỏ dần nên máy nhìn tiến lại gần dần.
    phases.forEach((p, i) => views.push(fit(p.shape(1), mix(SHEET, m.size, (i + 1) / n))));
    const parts = m.leave === "inch" ? phases[n - 1].shape(1) : F.still(facets);
    return { phases, parts, views, blank: F.still(m.start()) };
  }

  /** Cử động của con vật lúc rời đi, `t` giây sau khi đứng dậy. Trả về hình và chỗ của nó. */
  const LEAVE = {
    fly(m, parts, w, dt) {
      const go = ease((w.t - 0.5) / 1.1);
      w.beat += dt * mix(5, 8.4, go);
      // Đập xuống nhanh, nâng lên chậm.
      const b = Math.sin(w.beat + 0.5 * Math.sin(w.beat));
      w.x += w.way * 66 * go * dt;
      w.lift = go * (3 - 2.2 * Math.cos(w.beat + 0.6));
      w.turn = -0.16 * go;
      return m.act(parts, { beat: mix(0.25, 1.05 + 0.95 * b, clamp(w.t / 0.7)), nod: 0.12 * b * go });
    },
    flutter(m, parts, w, dt) {
      const go = ease((w.t - 0.4) / 0.9);
      w.beat += dt * (9 + 4 * Math.sin(w.t * 1.3));
      w.x += w.way * (40 + 22 * Math.sin(w.t * 1.9)) * go * dt;
      w.lift = go * (4.6 + 3.4 * Math.sin(w.t * 2.7) + 1.2 * Math.sin(w.beat));
      w.turn = 0.22 * Math.sin(w.t * 2.1) * go;
      return m.act(parts, { beat: 0.62 - 0.55 * Math.cos(w.beat) });
    },
    hop(m, parts, w, dt) {
      const span = 0.78;
      const at = ((w.t + 0.28) % span) / span;
      const crouch = 0.36;
      const air = at > crouch ? (at - crouch) / (1 - crouch) : -1;
      let ear = 0;
      if (air >= 0) {
        w.x += (w.way * 27 * dt) / (span * (1 - crouch));
        w.lift = 32 * air * (1 - air);
        w.turn = mix(-0.24, 0.2, ease(air));
        // Tai rạp ra sau khi bật lên, dựng ngược khi rơi xuống.
        ear = mix(0.42, -0.24, ease(air));
      } else {
        w.lift = 0;
        w.turn = mix(0.2, -0.24, ease(at / crouch));
        ear = mix(-0.24, 0.42, ease(at / crouch));
      }
      w.ear += (ear - w.ear) * Math.min(1, dt * 9);
      return m.act(parts, { ear, ear2: w.ear });
    },
    waddle(m, parts, w, dt) {
      const go = ease(w.t / 0.6);
      w.beat += dt * 6.4;
      const s = Math.sin(w.beat);
      // Chỉ tiến khi đang đổ người sang chân kia.
      w.x += w.way * 26 * go * Math.abs(Math.cos(w.beat)) * dt;
      w.lift = Math.abs(Math.cos(w.beat)) * 0.8 * go;
      w.turn = 0.1 * s * go;
      return m.act(parts, { nod: -0.16 * s * go, flap: go * (0.45 + 0.35 * Math.sin(w.beat * 2)) });
    },
    inch(m, parts, w, dt) {
      w.beat += dt * 3.8;
      const k = 0.5 - 0.5 * Math.cos(w.beat);
      const shape = m.act(parts, { bend: mix(0.32, 1.02, k), wave: w.beat * 1.5, head: 0.5 - 0.35 * k });
      const b = box(shape);
      // Co thì đầu bám đất, đuôi trượt lên; duỗi thì đuôi bám, đầu vươn tới.
      if (w.long) {
        const grow = (b.x1 - b.x0 - w.long) * w.view.s;
        w.x += (w.way * Math.abs(grow)) / 2;
      }
      w.long = b.x1 - b.x0;
      w.view.x = (b.x0 + b.x1) / 2;
      w.view.y = b.y1;
      return shape;
    },
  };

  function createScene({ width, place = "left", rnd = Math.random, count = 0 }) {
    let opts = { animal: "mix", rest: 20, speed: 5 };
    let sheet = null;
    let walkers = [];
    let bag = [];
    let hurry = false;
    let made = count;
    let way = 1;
    let onDone = () => {};
    const home = width < 2 * EDGE ? width / 2 : Math.min(width - EDGE, Math.max(EDGE, (PLACES[place] ?? PLACES.left) * width));

    const byId = (id) => M.LIST.find((m) => m.id === id);
    /** Rút hết một lượt mọi con vật rồi mới lặp lại. */
    function next(not) {
      if (byId(opts.animal)) return byId(opts.animal);
      if (!bag.length) bag = M.LIST.map((m) => m.id).sort(() => rnd() - 0.5);
      if (bag[0] === not && bag.length > 1) bag.push(bag.shift());
      return byId(bag.shift());
    }

    const tint = () => Math.floor(rnd() * 3);
    const isGold = () => (made + 1) % GOLD_EVERY === 0;
    function bring(wait) {
      way = place === "left" ? 1 : place === "right" ? -1 : -way;
      sheet = { model: next(sheet?.model.id), tint: tint(), gold: isGold(), state: "fall", t: 0, wait, phase: 0, way };
      hurry = false;
    }

    /** Đổi con vật đang định gấp: tờ giấy lật qua, mang màu của con mới. */
    function pick() {
      if (sheet.state !== "rest") return false;
      const list = M.LIST;
      const i = list.indexOf(sheet.turning ?? sheet.model);
      sheet.turning = list[(i + 1) % list.length];
      sheet.flip = 0;
      sheet.t = 0;
      sheet.wait = PICKED;
      return true;
    }

    function click() {
      if (!sheet) return "";
      if (sheet.state === "fold") {
        hurry = true;
        return "hurry";
      }
      return pick() ? "pick" : "";
    }

    function step(dt) {
      if (!sheet) bring(1.2);
      sheet.t += dt;
      if (sheet.state === "fall") {
        if (sheet.t >= FALL) Object.assign(sheet, { state: "rest", t: 0 });
      } else if (sheet.state === "rest") {
        if (sheet.turning) {
          sheet.flip += dt / 0.55;
          if (sheet.flip >= 0.5 && sheet.model !== sheet.turning) {
            sheet.model = sheet.turning;
            sheet.tint = tint();
          }
          if (sheet.flip >= 1) sheet.turning = sheet.flip = undefined;
        } else if (sheet.t >= sheet.wait && walkers.length < MAX_WALKERS) Object.assign(sheet, { state: "fold", t: 0, phase: 0 });
      } else if (sheet.state === "fold") {
        const { phases } = built(sheet.model);
        // `t` đếm theo giây gấp, nên "nhanh hơn" chỉ là cho nó chạy nhanh.
        sheet.t += dt * ((hurry ? HURRY : 1) * mix(0.45, 1.55, (opts.speed - 1) / 9) - 1);
        while (sheet.phase < phases.length && sheet.t >= phases[sheet.phase].time + HOLD) sheet.t -= phases[sheet.phase++].time + HOLD;
        if (sheet.phase >= phases.length) {
          const { views } = built(sheet.model);
          walkers.push({
            model: sheet.model, tint: sheet.tint, gold: sheet.gold, way: sheet.way,
            x: home, lift: 0, turn: 0, beat: 0, ear: 0, t: 0, view: { ...views[views.length - 1] },
          });
          made++;
          sheet.state = "gone";
          sheet.t = 0;
          onDone(made);
        }
      } else if (walkers.every((w) => Math.abs(w.x - home) > 46)) bring(opts.rest);
      for (const w of walkers) {
        w.t += dt;
        w.shape = LEAVE[w.model.leave](w.model, built(w.model).parts, w, dt);
      }
      walkers = walkers.filter((w) => w.x > -45 && w.x < width + 45);
    }

    /** Mọi tờ giấy và con vật đang có, sẵn sàng để vẽ. */
    function items() {
      const out = walkers.filter((w) => w.shape).map((w) => ({ ...w, y: GROUND - w.lift, flip: w.way * w.model.face, fold: false }));
      if (!sheet || sheet.state === "gone") return out;
      const { phases, views, blank } = built(sheet.model);
      const item = { model: sheet.model, tint: sheet.tint, gold: sheet.gold, x: home, y: GROUND, turn: 0, flip: sheet.way * sheet.model.face };
      if (sheet.state === "fold") {
        const p = phases[sheet.phase];
        const t = clamp(sheet.t / p.time);
        const [a, b] = [views[sheet.phase], views[sheet.phase + 1]];
        const e = ease(t);
        item.shape = p.shape(t);
        item.view = { s: mix(a.s, b.s, e), x: mix(a.x, b.x, e), y: mix(a.y, b.y, e) };
      } else {
        let shape = blank; // chưa gấp thì chưa có nếp nào
        if (sheet.state === "fall") {
          // Tờ giấy chao qua chao lại rồi đáp xuống.
          const t = sheet.t / FALL;
          const sway = Math.cos(t * 9) * (1 - t);
          item.x += sway * 9;
          item.y -= (1 - ease(t)) * 40;
          item.turn = sway * 0.35;
          shape = tilted(shape, sway * 0.9);
        } else if (sheet.turning) shape = tilted(shape, sheet.flip * Math.PI, sheet.flip > 0.5);
        item.shape = shape;
        item.view = views[0];
      }
      return [...out, item];
    }

    return {
      step, items, click, home,
      set options(o) {
        const other = o.animal !== opts.animal;
        opts = { ...opts, ...o };
        bag = [];
        // Đổi con vật trong cài đặt thì thấy ngay ở tờ đang chờ.
        if (other && sheet && (sheet.state === "rest" || sheet.state === "fall") && byId(opts.animal)) sheet.model = byId(opts.animal);
      },
      set onDone(fn) { onDone = fn; },
      set made(n) { made = n; },
      get made() { return made; },
      get next() { return sheet?.turning ?? sheet?.model; },
      get state() { return sheet?.state ?? "gone"; },
      get gold() { return !!sheet?.gold; },
      /** Bao lâu nữa mới có gì động (giây); 0 là đang động. */
      get quiet() {
        if (walkers.length || !sheet || sheet.state !== "rest" || sheet.turning) return 0;
        return Math.max(0, sheet.wait - sheet.t);
      },
      get walkers() { return walkers; },
      skip(seconds) { if (sheet) sheet.t += seconds; },
    };
  }

  /** Nghiêng cả tờ quanh trục đứng giữa tờ. */
  function tilted(shape, a, back = false) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    // Quá nửa vòng thì vẽ tiếp từ phía bên kia, để tờ mới mở ra đúng chiều.
    const k = back ? -1 : 1;
    return shape.map((f) => ({ ...f, pts: f.pts.map(([x, y, z = 0]) => [k * (x * c + z * s), y, k * (z * c - x * s)]) }));
  }

  globalThis.OrigamiScene = { createScene, built, box, fit, GROUND, HOLD, FALL };
})();
