// Đạo diễn: chọn cảnh nào chiếu tiếp và thú đứng ở đâu. Chỉ có logic, không đụng DOM.
// Đơn vị dài là "ô" (một ô = một pixel của hình). Mỗi cảnh là 96 khung, mỗi khung 92 ô ngang.
(function () {
  "use strict";

  const SCENES = globalThis.PetScenes;

  const FRAME_W = 92;
  const FRAMES = 96;
  const FRAME_MS = 70;
  /** Lúc ngủ chiếu chậm một nửa: đỡ tốn máy, nhìn cũng êm hơn. */
  const SLEEP_MS = 140;
  /** Thú không đứng sát mép dải hơn chừng này. */
  const MARGIN = 18;
  /** Khung mà cái chăn đã che kín, sắp hé mắt. */
  const PEEK = 74;
  /** Lâu lâu trở mình hay nói mớ: xác suất sau mỗi vòng ngủ. */
  const STIR = 0.02;

  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

  /** Tâm ngang của thú trong khung `f` của cảnh. */
  function feet(track, f, flip) {
    const i = Math.min(11, Math.floor(f / 8));
    const span = i === 11 ? 7 : 8;
    const x = track[i] + ((track[i + 1] - track[i]) * (f - i * 8)) / span;
    return flip ? FRAME_W - x : x;
  }

  function createDirector({ rand = Math.random, width = 240 } = {}) {
    let W = width;
    let petX = null;
    let cur = null;
    let queue = [];
    let calm = false;

    /** Chỗ đặt khung hình sao cho thú đứng nguyên chỗ cũ và không ra khỏi dải. */
    function place(track, from, to, flips) {
      let fallback = null;
      for (const flip of flips) {
        let lo = Infinity;
        let hi = -Infinity;
        for (let f = from; f < to; f++) {
          const x = feet(track, f, flip);
          lo = Math.min(lo, x);
          hi = Math.max(hi, x);
        }
        const left = petX - feet(track, from, flip);
        if (left + lo >= MARGIN && left + hi <= W - MARGIN) return { left, flip, fits: true };
        fallback ??= { left: hi - lo > W - 2 * MARGIN ? (W - lo - hi) / 2 : clamp(left, MARGIN - lo, W - MARGIN - hi), flip, fits: false };
      }
      return fallback;
    }

    /** `loop`: tới cuối đoạn thì quay lại; `hold`: đứng lại ở khung cuối. */
    function start({ species, scene, from = 0, to = FRAMES, loop = null, hold = false, ms = FRAME_MS, event = false }) {
      if (petX === null) petX = W / 2;
      const { x } = SCENES[species][scene];
      cur = { species, scene, from, to, loop, hold, ms, event, t: 0, track: x, ...place(x, from, to, [false, true]) };
    }

    const one = (v, name, more) => ({ species: v.species, scene: `${v.stage}-${name}`, ...more });

    function sleeping(v, awakeNow) {
      const name = v.growing ? "grow" : "sleep";
      const loop = SCENES[v.species][`${v.stage}-${name}`].loop;
      return one(v, name, { from: awakeNow ? 0 : loop[0], to: loop[1], loop, ms: awakeNow ? FRAME_MS : SLEEP_MS });
    }

    /** Có đi hết cảnh này mà không ra khỏi dải không. */
    function fits(species, scene) {
      return place(SCENES[species][scene].x, 0, FRAMES, [false, true]).fits;
    }

    function pickAwake(v) {
      const needs = [];
      if (v.sick) return one(v, "sick");
      if (v.food <= 1) needs.push("hungry");
      if (v.fun <= 1) needs.push("sad");
      if (v.poops > 0 && v.stage === "teen") needs.push("dirty");
      const r = rand();
      if (needs.length && r < (v.food === 0 ? 0.8 : 0.5)) return one(v, needs[Math.floor(rand() * needs.length)]);
      if (calm || needs.length) return one(v, "idle");
      const has = (n) => SCENES[v.species][`${v.stage}-${n}`] && fits(v.species, `${v.stage}-${n}`);
      if (r > 0.93 && has("special")) return one(v, "special");
      if (r > 0.68 && has("walk")) {
        // Đi về bên nào cũng được thì chọn ngẫu nhiên.
        return one(v, "walk", { either: true });
      }
      return one(v, "idle");
    }

    function next(v) {
      if (queue.length) return queue.shift();
      if (v.phase === "egg") return { species: v.species, scene: v.cracked ? "egg-crack" : "egg" };
      if (v.phase === "dead") return one(v, "death", { from: FRAMES - 1, hold: true });
      if (v.asleep) return sleeping(v, cur !== null && cur.species === v.species && !cur.scene.startsWith("egg"));
      return pickAwake(v);
    }

    function go(v) {
      if (cur) petX = clamp(cur.left + feet(cur.track, frameOf(cur), cur.flip), Math.min(MARGIN, W / 2), Math.max(W - MARGIN, W / 2));
      const s = next(v);
      start(s);
      if (s.either && rand() < 0.5) {
        const other = place(cur.track, cur.from, cur.to, [!cur.flip]);
        if (other.fits) Object.assign(cur, other);
      }
    }

    const frameOf = (c) => Math.min(c.to - 1, c.from + Math.floor(c.t / c.ms));

    /** Cảnh đang chiếu có còn đúng với thú không (đi ngủ, thức dậy, trứng mới, đã chết…). */
    function stale(v) {
      if (cur.event && !cur.hold) return false;
      if (cur.species !== v.species) return true;
      if (cur.scene.endsWith("-dirty") && !v.poops) return true;
      if (cur.loop) return !v.asleep || cur.scene !== `${v.stage}-${v.growing ? "grow" : "sleep"}`;
      if (cur.hold) return v.phase !== "dead";
      return v.phase === "dead" || (v.phase === "egg") !== cur.scene.startsWith("egg");
    }

    return {
      resize(w) {
        if (petX !== null) petX = (petX / W) * w;
        const at = cur && frameOf(cur);
        W = w;
        if (!cur) return;
        // Giữ nguyên khung đang chiếu, chỉ dời chỗ.
        Object.assign(cur, place(cur.track, cur.from, cur.to, [cur.flip]));
        petX = cur.left + feet(cur.track, at, cur.flip);
      },
      /** Bảng đang mở: đứng yên để bấm cho dễ. */
      settle(on) {
        calm = on;
        if (on && cur && /-(walk|special)$/.test(cur.scene)) cur.cut = true;
      },
      /** Chuyện vừa xảy ra: chiếu ngay. */
      happen(event, v) {
        const e = { event: true };
        const scene = {
          hatched: () => ({ species: v.species, scene: "hatch", ...e }),
          grown: () => ({ species: v.species, scene: `${event.from}-grow`, from: PEEK, ...e }),
          died: () => one(v, "death", { hold: true, ...e }),
          fed: () => one(v, "eat", e),
          stroked: () => one(v, "pet", e),
          cured: () => one(v, "pet", e),
          // Chỉ đoạn trứng đang lắc.
          nudged: () => ({ species: v.species, ...(v.cracked ? { scene: "egg-crack", from: 6, to: 20 } : { scene: "egg", from: 30, to: 44 }), ...e }),
        }[event.type];
        if (!scene) return;
        queue = [scene()];
        if (cur) cur.cut = true;
      },
      step(dt, v) {
        if (!cur) go(v);
        else {
          cur.t += dt;
          const over = cur.t >= (cur.to - cur.from) * cur.ms;
          if (cur.cut || stale(v) || (over && !cur.hold && !cur.loop)) go(v);
          else if (over && cur.loop) {
            if (rand() < STIR && cur.scene.endsWith("-sleep")) {
              // Trở mình: chiếu nốt cảnh rồi ngủ lại từ đầu đoạn.
              Object.assign(cur, { from: cur.to, to: FRAMES, loop: null, t: 0, ms: FRAME_MS, event: true });
            } else Object.assign(cur, { from: cur.loop[0], to: cur.loop[1], t: 0, ms: SLEEP_MS });
          }
        }
        const frame = frameOf(cur);
        return {
          species: cur.species,
          scene: cur.scene,
          frame,
          left: Math.round(cur.left),
          flip: cur.flip,
          x: cur.left + feet(cur.track, frame, cur.flip),
          /** Đứng hình: không cần vẽ lại liên tục. */
          still: cur.hold && frame === cur.to - 1,
          delay: cur.ms,
        };
      },
    };
  }

  globalThis.PetShow = { createDirector, FRAME_W, FRAMES, FRAME_MS };
})();
