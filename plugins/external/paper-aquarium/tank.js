// Bể cá: nết từng loài, mồi, bong bóng. Không biết gì về host hay canvas.
// Đơn vị: bể luôn cao 32 ô, rộng bao nhiêu tùy taskbar. y hướng xuống.
(function () {
  "use strict";

  const H = 32;
  /** Mặt nước và mặt cát. */
  const SURFACE = 5;
  const SAND = 27.5;
  /** Số đốt sống; mỗi đốt có hướng riêng nên khi quay, đầu đi trước, đuôi theo sau. */
  const NODES = 8;
  /** Đốt nằm đúng ở toạ độ của cá, cũng là trục quay. */
  const PIVOT = 2;

  const FOOD_MAX = 24;
  const FOOD_REST = 25_000;
  /** Ăn chừng này miếng thì no; mỗi miếng tiêu trong chừng này giây. */
  const FULL = 4;
  const DIGEST = 14;

  /**
   * len: dài thân; cruise/dash: tốc độ (ô/giây); low..high: tầng nước quen;
   * eager: thấy mồi trong tầm nào thì tới; wait: ngẩn ra bao lâu trước khi tới.
   */
  const KINDS = {
    gold: { len: 13, cruise: 7, dash: 26, low: 10, high: 23, eager: 400, wait: 0.15, beat: 7 },
    clown: { len: 10, cruise: 6, dash: 30, low: 15, high: 25, eager: 70, wait: 0.3, beat: 11 },
    angel: { len: 9, cruise: 4, dash: 13, low: 14, high: 19, eager: 160, wait: 1.2, beat: 4.5 },
    cat: { len: 14, cruise: 4, dash: 12, low: 25.4, high: 25.6, eager: 260, wait: 0.8, beat: 6 },
    puffer: { len: 9, cruise: 3.5, dash: 15, low: 11, high: 22, eager: 140, wait: 0.7, beat: 9 },
    neon: { len: 6, cruise: 9, dash: 36, low: 9, high: 21, eager: 60, wait: 0.4, beat: 13 },
  };
  /** Thêm cá lớn theo thứ tự này. */
  const ORDER = ["gold", "clown", "puffer", "angel", "cat", "gold", "angel", "clown"];
  const SCHOOL = 7;
  /** Mỗi con cá lớn cần chừng này bề ngang. */
  const ROOM = 34;

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const toward = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));

  function createTank(random = Math.random) {
    const between = (a, b) => a + random() * (b - a);

    let W = 300;
    let cfg = { fish: 6, school: true };
    let asleep = false;
    let time = 0;
    let bubbleIn = 2;
    const fish = [];
    const food = [];
    const bubbles = [];
    /** Điểm cả đàn cá nhỏ bám theo. */
    const shoal = { x: 60, y: 14, tx: 200, ty: 14, left: 0 };
    const boat = { x: 60, dir: 1, shake: 0 };
    const cursor = { x: 0, y: 0, speed: 0, on: false };

    const homeOf = (nth) => clamp(W * (nth ? 0.78 : 0.3), 16, Math.max(16, W - 16));

    function make(kind, nth) {
      const k = KINDS[kind];
      const right = random() < 0.5;
      const f = {
        kind, nth, k,
        x: between(12, Math.max(13, W - 12)), y: between(k.low, k.high),
        v: 0, vy: 0, pitch: 0,
        yaw: Array(NODES).fill(right ? 0 : Math.PI),
        facing: right ? 1 : -1,
        phase: between(0, 6), size: between(0.92, 1.08),
        tx: 0, ty: 0, left: 0, mode: "swim",
        eaten: 0, chew: 0, notice: 0, puff: 0, scared: 0, blink: between(1, 6),
        orbit: between(0, 6.28), reach: between(3, 11),
      };
      // Cả đàn nhỏ vào bể cùng một chỗ.
      if (kind === "neon") f.x = clamp(shoal.x + between(-12, 12), 6, Math.max(6, W - 6));
      f.tx = f.x;
      f.ty = f.y;
      return f;
    }

    function populate() {
      const want = [];
      const n = clamp(Math.floor(W / ROOM), 1, clamp(Math.round(cfg.fish), 1, ORDER.length));
      const seen = {};
      for (const kind of ORDER.slice(0, n)) want.push([kind, (seen[kind] = (seen[kind] ?? -1) + 1)]);
      if (cfg.school && W >= 90) for (let i = 0; i < SCHOOL; i++) want.push(["neon", i]);
      // Con nào đang có thì giữ nguyên chỗ, chỉ thêm bớt phần chênh.
      const old = fish.splice(0);
      for (const [kind, nth] of want) fish.push(old.find((f) => f.kind === kind && f.nth === nth) ?? make(kind, nth));
    }

    // ---- Nết từng loài: chọn đích kế tiếp ----------------------------------------

    function wander(f) {
      const { k } = f;
      f.mode = "swim";
      if (f.kind === "clown") {
        // Quanh quẩn trước hải quỳ, thỉnh thoảng đi tuần một vòng ngắn.
        const patrol = random() < 0.2;
        const home = homeOf(f.nth);
        f.tx = home + between(-1, 1) * (patrol ? 34 : 9);
        f.ty = patrol ? between(k.low, k.high) : between(19, k.high);
        f.left = patrol ? 5 : between(0.8, 3);
      } else if (f.kind === "cat") {
        // Rà đáy từng quãng ngắn rồi nằm im.
        f.tx = f.x + between(-60, 60);
        f.ty = between(k.low, k.high);
        f.left = between(5, 14);
      } else if (f.kind === "angel") {
        f.tx = between(14, W - 14);
        f.ty = between(k.low, k.high);
        f.left = between(9, 18);
        // Đôi cá thần tiên hay đi cùng nhau.
        const mate = fish.find((o) => o !== f && o.kind === "angel");
        if (mate && random() < 0.65) f.tx = mate.tx + between(-14, 14);
      } else if (f.kind === "puffer") {
        f.tx = f.x + between(-45, 45);
        f.ty = between(k.low, k.high);
        f.left = between(4, 9);
      } else {
        f.tx = between(10, W - 10);
        f.ty = between(k.low, k.high);
        f.left = between(4, 10);
      }
      f.tx = clamp(f.tx, 10, Math.max(10, W - 10));
    }

    function stepShoal(dt) {
      shoal.left -= dt;
      if (shoal.left <= 0) {
        shoal.tx = between(16, Math.max(17, W - 16));
        shoal.ty = between(9, 20);
        shoal.left = between(5, 12);
      }
      const v = asleep ? 1.5 : 8;
      shoal.x = toward(shoal.x, shoal.tx, v * dt);
      shoal.y = toward(shoal.y, shoal.ty, 2 * dt);
    }

    /** Miếng mồi đáng tới nhất với con này. */
    function craving(f) {
      if (f.eaten >= FULL) return null;
      let best = null;
      let near = f.k.eager * (asleep ? 0.25 : 1);
      for (const p of food) {
        const onSand = p.rest > 0;
        // Cá lau đáy chỉ nhặt mồi đã chạm cát (hoặc sắp chạm); con khác không mò xuống đáy.
        if (f.kind === "cat" ? p.y < 20 : onSand && f.kind !== "gold") continue;
        const d = Math.hypot(p.x - f.x, p.y - f.y) + (p.by && p.by !== f ? 18 : 0);
        if (d < near) {
          near = d;
          best = p;
        }
      }
      return best;
    }

    const noseOf = (f) => (f.k.len * f.size * (PIVOT + 0.6)) / NODES;

    function flee(f, power) {
      f.mode = "flee";
      f.scared = power;
      const away = f.x >= cursor.x ? 1 : -1;
      f.tx = clamp(f.x + away * between(30, 55), 8, Math.max(8, W - 8));
      // Bị dồn vào góc thì vọt qua đầu bên kia.
      if (Math.abs(f.tx - f.x) < 12) f.tx = clamp(f.x - away * 60, 8, Math.max(8, W - 8));
      f.ty = f.kind === "cat" ? f.y : clamp(f.y + (f.y >= cursor.y ? 5 : -5), 8, 24);
      f.left = 1.4;
    }

    function feelCursor(f) {
      if (!cursor.on || f.mode === "flee") return;
      const d = Math.hypot(cursor.x - f.x, cursor.y - f.y);
      if (f.kind === "gold") {
        // Quen người: thấy tay là lại gần xin ăn.
        if (d < 60 && f.mode !== "food" && f.eaten < FULL && !asleep) {
          f.mode = "beg";
          f.tx = clamp(cursor.x - f.facing * noseOf(f), 8, Math.max(8, W - 8));
          f.ty = clamp(cursor.y, 9, 23);
          f.left = 0.6;
        }
        return;
      }
      if (f.kind === "puffer") {
        if (d < 11 && cursor.speed > 250) startle(f);
        return;
      }
      const nerve = { neon: 17, angel: 9, clown: 8, cat: 7 }[f.kind];
      if (d < nerve && cursor.speed > (f.kind === "neon" ? 60 : 260)) flee(f, 1);
    }

    function startle(f) {
      f.scared = 3.2;
      f.mode = "swim";
      f.tx = f.x;
      f.left = 3;
    }

    function choose(f, dt) {
      f.left -= dt;
      if (f.mode === "flee" && f.left > 0) return;
      const p = craving(f);
      if (p) {
        f.notice += dt;
        if (f.notice >= f.k.wait * (asleep ? 3 : 1)) {
          p.by = f;
          f.mode = "food";
          f.prey = p;
          f.left = 0.5;
          return;
        }
      } else f.notice = 0;
      if (f.mode === "food") f.left = 0;
      f.prey = null;
      if (f.kind === "neon") {
        // Mỗi con một chỗ quanh tâm đàn, chỗ đó xoay chậm nên đàn không bao giờ cứng đờ.
        f.orbit += dt * 0.35;
        f.mode = "swim";
        f.tx = clamp(shoal.x + Math.cos(f.orbit) * f.reach * 1.25, 6, Math.max(6, W - 6));
        f.ty = clamp(shoal.y + Math.sin(f.orbit * 1.3) * f.reach * 0.45, 8, 23);
        return;
      }
      if (f.left <= 0) wander(f);
    }

    function move(f, dt) {
      const { k } = f;
      const eating = f.mode === "food";
      let speed = eating || f.mode === "flee" ? k.dash : f.mode === "beg" ? k.cruise * 2 : k.cruise;
      if (asleep && !eating && f.mode !== "flee") speed *= 0.2;
      speed *= 1 - f.puff * 0.7;
      let { tx, ty } = f;
      let dx = tx - f.x;
      let face = f.facing;
      if (eating) {
        // Miệng phải chạm mồi, nên đứng lùi lại một quãng bằng cái đầu.
        const gap = f.prey.x - f.x;
        const nose = noseOf(f);
        if (gap * face < -1) face = Math.sign(gap);
        dx = gap - face * nose;
        ty = f.prey.y;
      } else if (Math.abs(dx) > 4) face = Math.sign(dx);
      f.facing = face;
      const ahead = dx * face;
      // Đích ở ngay sau lưng thì bơi lùi một chút thay vì quay cả người.
      const want = clamp(ahead * 2.2, -4, speed);
      f.v = toward(f.v, want, (f.mode === "flee" ? 160 : eating ? 70 : 18) * dt);

      const goal = face > 0 ? 0 : Math.PI;
      const rate = (f.mode === "flee" || eating ? 9 : 4.5) * (k.len > 12 ? 0.85 : 1);
      f.yaw[0] = toward(f.yaw[0], goal, rate * dt);
      const lag = 1 - Math.exp(-dt * (f.mode === "flee" ? 34 : 20));
      for (let i = 1; i < NODES; i++) f.yaw[i] += (f.yaw[i - 1] - f.yaw[i]) * lag;

      const c = Math.cos(f.yaw[0]);
      f.x += f.v * c * dt;
      // Lệch cao độ nhiều thì chúi hay ngóc đầu; đứng tại chỗ thì nhích bằng vây.
      const rise = clamp((ty - f.y) * 1.6, -1, 1) * Math.min(Math.abs(ty - f.y) * 1.6, Math.max(3, speed * 0.5));
      f.vy = toward(f.vy, rise, 40 * dt);
      f.y += f.vy * dt;
      f.x = clamp(f.x, 5, Math.max(5, W - 5));
      f.y = clamp(f.y, SURFACE + 2.5, f.kind === "cat" ? 25.8 : SAND - 2);
      const tilt = f.kind === "cat" ? 0 : clamp(f.vy / (Math.abs(f.v) + 7), -0.6, 0.6);
      f.pitch += (tilt - f.pitch) * Math.min(1, dt * 7);
      // Quẫy theo tốc độ: đứng yên vẫn phe phẩy.
      f.phase += dt * k.beat * (0.35 + Math.abs(f.v) / k.cruise * 0.55) * (asleep && !eating ? 0.5 : 1);
    }

    function eat(f) {
      const p = f.prey;
      if (f.mode !== "food" || !food.includes(p)) return;
      const nose = f.x + Math.cos(f.yaw[0]) * noseOf(f);
      if (Math.hypot(p.x - nose, p.y - f.y) > 2.2) return;
      food.splice(food.indexOf(p), 1);
      f.eaten++;
      f.chew = 0.7;
      f.prey = null;
      f.left = 0;
      f.notice = f.k.wait * 0.6;
    }

    /** Hai con cùng cỡ chồng lên nhau thì nhích mỗi con một chút theo chiều dọc. */
    function spread(dt) {
      for (let i = 0; i < fish.length; i++) {
        for (let j = i + 1; j < fish.length; j++) {
          const [a, b] = [fish[i], fish[j]];
          if (a.kind === "cat" || b.kind === "cat") continue;
          const near = (a.k.len + b.k.len) * 0.45;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          if (Math.abs(dx) > near || Math.abs(dy) > near * 0.6) continue;
          const push = (dy >= 0 ? 1 : -1) * 3 * dt * (a.kind === "neon" && b.kind === "neon" ? 0.6 : 1);
          a.y -= push;
          b.y += push;
        }
      }
    }

    function stepFood(dt) {
      for (let i = food.length - 1; i >= 0; i--) {
        const p = food[i];
        p.age += dt;
        if (p.y < SAND) {
          // Mảnh giấy chao qua chao lại khi chìm, rơi nhanh lúc nghiêng.
          const s = Math.sin(p.age * 2.6 + p.turn);
          p.x += s * 3.2 * dt;
          p.y = Math.min(SAND, p.y + (2.2 + Math.abs(Math.cos(p.age * 2.6 + p.turn)) * 1.8) * dt);
        } else {
          p.rest += dt * 1000;
          if (p.rest > FOOD_REST) food.splice(i, 1);
        }
        p.by = null;
      }
    }

    function stepBubbles(dt) {
      bubbleIn -= dt;
      if (bubbleIn <= 0) {
        const f = fish[Math.floor(random() * fish.length)];
        if (f && f.kind !== "neon") blow(f, 1 + Math.floor(random() * 3));
        bubbleIn = between(2.5, 6);
      }
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.wait -= dt;
        if (b.wait > 0) continue;
        b.y -= (5 + b.r * 2) * dt;
        b.x += Math.sin(time * 4 + b.turn) * 2 * dt;
        if (b.y < SURFACE + 1) bubbles.splice(i, 1);
      }
    }

    function blow(f, n) {
      for (let i = 0; i < n && bubbles.length < 20; i++) {
        bubbles.push({ x: f.x + Math.cos(f.yaw[0]) * noseOf(f), y: f.y - 1, r: between(0.5, 1.15), turn: between(0, 6), wait: i * 0.25 });
      }
    }

    function step(ms) {
      const dt = clamp(ms / 1000, 0, 0.1);
      time += dt;
      cursor.speed *= Math.exp(-dt * 6);
      stepShoal(dt);
      stepFood(dt);
      for (const f of fish) {
        f.chew = Math.max(0, f.chew - dt);
        f.eaten = Math.max(0, f.eaten - dt / DIGEST);
        f.scared = Math.max(0, f.scared - dt);
        f.blink = f.blink <= 0 ? between(3, 9) : f.blink - dt;
        if (f.kind === "puffer") {
          // Phồng nhanh, xì hơi chậm.
          const goal = f.scared > 0 ? 1 : 0;
          f.puff = toward(f.puff, goal, dt * (goal ? 5 : 0.7));
        }
        feelCursor(f);
        choose(f, dt);
        move(f, dt);
        eat(f);
      }
      spread(dt);
      stepBubbles(dt);
      boat.shake = Math.max(0, boat.shake - dt);
      boat.x += boat.dir * (asleep ? 0.6 : 1.6) * dt;
      if (boat.x > W - 14) boat.dir = -1;
      if (boat.x < 14) boat.dir = 1;
    }

    return {
      H, SURFACE, SAND, NODES, PIVOT, FULL,
      fish, food, bubbles, boat, step, homeOf,
      get width() { return W; },
      get time() { return time; },
      get asleep() { return asleep; },
      resize(w) {
        const next = Math.max(20, w);
        if (next === W && fish.length) return;
        const ratio = next / W;
        W = next;
        for (const f of fish) {
          f.x = clamp(f.x * ratio, 5, W - 5);
          f.left = 0;
        }
        for (const p of food) p.x *= ratio;
        boat.x = clamp(boat.x * ratio, Math.min(14, W / 2), Math.max(W / 2, W - 14));
        shoal.x *= ratio;
        shoal.left = 0;
        populate();
      },
      configure(next) {
        cfg = { ...cfg, ...next };
        populate();
      },
      sleep(on) { asleep = !!on; },
      /** Rắc một nhúm mồi từ mặt nước. */
      feed(x, n = 4) {
        const at = clamp(x, 4, Math.max(4, W - 4));
        for (let i = 0; i < n; i++) {
          if (food.length >= FOOD_MAX) food.shift();
          food.push({ x: clamp(at + between(-5, 5), 3, W - 3), y: SURFACE + between(0, 1.5), turn: between(0, 6.28), age: 0, rest: 0, tone: Math.floor(random() * 3), by: null });
        }
      },
      feedFromBoat() {
        boat.shake = 0.8;
        this.feed(boat.x, 5);
      },
      /** Bấm trúng cá nóc thì nó phồng lên. Trả về `true` nếu trúng. */
      poke(x, y) {
        const f = fish.find((o) => o.kind === "puffer" && Math.hypot(o.x - x, o.y - y) < 6);
        if (!f) return false;
        startle(f);
        blow(f, 3);
        return true;
      },
      /** Toạ độ chuột theo ô; `speed` theo ô/giây. */
      moveCursor(x, y, speed) {
        cursor.on = y > 0 && y < H && x > -10 && x < W + 10;
        cursor.x = x;
        cursor.y = y;
        cursor.speed = Math.max(cursor.speed, speed);
      },
      forgetCursor() { cursor.on = false; cursor.speed = 0; },
    };
  }

  globalThis.PaperTank = { createTank, KINDS, ORDER, SCHOOL };
})();
