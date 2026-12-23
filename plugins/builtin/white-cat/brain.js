// "Bộ não" của mèo: chỉ có logic, không đụng DOM, nên test được bằng vitest.
// Đơn vị dài là "ô" (một ô = một pixel của hình mèo), thời gian là mili giây.
(function () {
  "use strict";

  const CAT_W = 26;
  const YARN = 8;

  /** Mức tối thiểu coi là tiếng nói (thang của tín hiệu `mic`, ~ -45 dB). */
  const VOICE_MIN = 0.35;
  /** Tiếng nói phải to hơn tiếng ồn nền chừng này. */
  const VOICE_OVER_NOISE = 0.12;
  /** Im lặng quá chừng này thì coi như hết câu. */
  const PHRASE_GAP = 500;

  const CLICK_MS = 1200;
  const LOOK_AFTER_MOVE = 4000;
  const NEAR_X = 45;
  const NEAR_Y = 24;
  const IDLE_SLEEP = 5 * 60 * 1000;
  /** Bị đánh thức trong giờ ngủ thì thức thêm chừng này. */
  const STAY_AWAKE = 20 * 1000;
  /** Vuốt ve: mỗi lượt rê dài ít nhất chừng này ô, đổi chiều đủ số lần thì mèo lim dim. */
  const STROKE = 4;
  const STROKES = 2;
  const STROKE_GAP = 1200;
  const PET_MS = 1500;

  /** Cuộn len rơi (ô/giây²) và tốc độ ném tối đa (ô/giây). */
  const GRAVITY = 260;
  const MAX_THROW = 90;

  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

  /**
   * Nghe theo câu: bắt đầu khi tiếng nói vượt tiếng ồn nền, kết thúc sau PHRASE_GAP im lặng.
   * Tiếng ồn nền được ước lượng: tụt nhanh theo mức thấp nhất, lên rất chậm.
   */
  function createVoice() {
    let noise = 0.2;
    let quiet = Infinity;
    let talking = 0;
    return {
      step(dt, mic) {
        const level = mic && mic.active && Number.isFinite(mic.level) ? clamp(mic.level, 0, 1) : null;
        if (level === null) {
          quiet = Infinity;
          talking = 0;
          return { speaking: false, mouth: "shut" };
        }
        noise = level < noise ? Math.max(level, noise - dt * 0.001) : Math.min(level, 0.6, noise + dt * 0.00002);
        const gate = Math.max(VOICE_MIN, noise + VOICE_OVER_NOISE);
        const loud = level > gate;
        quiet = loud ? 0 : quiet + dt;
        const speaking = quiet < PHRASE_GAP;
        talking = speaking ? talking + dt : 0;
        let mouth = "shut";
        // Nói đều đều thì miệng vẫn mấp máy, không há cứng.
        if (loud) mouth = level > gate + 0.15 && Math.floor(talking / 160) % 2 === 0 ? "wide" : "open";
        return { speaking, mouth };
      },
    };
  }

  /** `hour` có nằm trong giờ ngủ [from, to) không; qua nửa đêm được; from = to là tắt. */
  function inSleepHours(hour, from, to) {
    if (hour === null || from === to) return false;
    return from < to ? hour >= from && hour < to : hour >= from || hour < to;
  }

  const ACTIVITY = {
    calm: { rest: 14000, speed: 8, weights: { walk: 5, play: 2, spin: 1 } },
    normal: { rest: 7000, speed: 11, weights: { walk: 5, play: 4, spin: 1 } },
    playful: { rest: 3000, speed: 15, weights: { walk: 4, play: 6, spin: 2 } },
  };

  function createBrain({ width = 200, rand = Math.random } = {}) {
    let W = width;
    let cfg = { activity: "normal", sleepFrom: 23, sleepTo: 7, micReaction: true };
    const voice = createVoice();
    const cat = { x: 0, facing: 1 };
    // y: độ cao so với mặt đất; vy: tốc độ đi lên; held: người dùng đang kéo.
    const yarn = { x: 0, y: 0, v: 0, vy: 0, roll: 0, held: false };
    let ceiling = 0;
    let clock = 0;
    let act = { kind: "sit", left: 2000 };
    let clicked = 0;
    let cursor = null;
    let sinceMove = 0;
    let awake = 0;

    const act_ = () => ACTIVITY[cfg.activity] || ACTIVITY.normal;
    const maxX = () => Math.max(0, W - CAT_W);
    const hasYarn = () => W >= CAT_W + YARN + 14;
    const yarnMax = () => Math.max(0, W - YARN);

    cat.x = Math.round(maxX() * 0.3);
    yarn.x = Math.min(yarnMax(), cat.x + CAT_W + 6);

    const rest = () => ({ kind: "sit", left: act_().rest * (0.5 + rand()) });

    function pick() {
      const w = act_().weights;
      const options = Object.keys(w).filter((k) => k !== "play" || hasYarn());
      let r = rand() * options.reduce((s, k) => s + w[k], 0);
      const kind = options.find((k) => (r -= w[k]) < 0) || "walk";
      if (kind === "play") return { kind, bats: 3 + Math.floor(rand() * 3), bat: 0 };
      if (kind === "spin") return { kind, left: 4 * 110 * 3 };
      return { kind, to: Math.round(rand() * maxX()) };
    }

    /** Đi về phía `to`; trả `true` khi tới nơi. */
    function goTo(to, speed, dt) {
      to = clamp(to, 0, maxX());
      const d = to - cat.x;
      const stepLen = (speed * dt) / 1000;
      if (Math.abs(d) <= stepLen) {
        cat.x = to;
        return true;
      }
      cat.facing = d > 0 ? 1 : -1;
      cat.x += cat.facing * stepLen;
      return false;
    }

    let heldX = 0;
    // turn: điểm bắt đầu lượt rê hiện tại; dir: chiều của lượt đó; count: số lần đổi chiều.
    const hand = { turn: 0, dir: 0, count: 0, at: 0, on: false };
    let petted = 0;

    function feelHand(x, y) {
      const over = x >= cat.x && x <= cat.x + CAT_W && y >= -2 && y <= 16;
      if (!over || !hand.on || clock - hand.at > STROKE_GAP) {
        Object.assign(hand, { on: over, turn: x, dir: 0, count: 0, at: clock });
        return;
      }
      const d = x - hand.turn;
      const dir = Math.sign(d);
      if (dir === hand.dir) {
        // Vẫn đi cùng chiều: điểm xa nhất là chỗ có thể quay đầu.
        hand.turn = x;
        return;
      }
      if (Math.abs(d) < STROKE) return;
      if (hand.dir !== 0) hand.count++;
      Object.assign(hand, { turn: x, dir, at: clock });
      if (hand.count >= STROKES) petted = PET_MS;
    }

    function fall(dt) {
      if (yarn.y <= 0 && yarn.vy <= 0) return;
      yarn.vy -= (GRAVITY * dt) / 1000;
      yarn.y = Math.min(ceiling, yarn.y + (yarn.vy * dt) / 1000);
      if (yarn.y > 0) return;
      yarn.y = 0;
      yarn.vy = yarn.vy < -25 ? -yarn.vy * 0.45 : 0;
    }

    function rollYarn(dt) {
      if (yarn.held) {
        // Đo tốc độ tay để lúc thả thì cuộn len văng theo.
        if (dt > 0) {
          const v = ((yarn.x - heldX) * 1000) / dt;
          yarn.v = clamp((yarn.v + v) / 2, -MAX_THROW, MAX_THROW);
          yarn.roll += yarn.x - heldX;
          heldX = yarn.x;
        }
        return;
      }
      fall(dt);
      if (yarn.v === 0) return;
      yarn.x += (yarn.v * dt) / 1000;
      yarn.roll += (yarn.v * dt) / 1000;
      if (yarn.x < 0 || yarn.x > yarnMax()) {
        yarn.x = clamp(yarn.x, 0, yarnMax());
        yarn.v = -yarn.v * 0.7;
      }
      yarn.v *= Math.exp(-dt / 900);
      if (Math.abs(yarn.v) < 1.5) yarn.v = 0;
    }

    const pose = (over) => ({ pose: "sit", frame: 0, eyes: "open", mouth: "shut", look: 0, paw: 0, hop: 0, ...over });
    const walking = (speed) => pose({ pose: "walk", frame: Math.floor((clock * speed) / 2600) % 4 });
    const wag = () => Math.floor(clock / 700) % 2;
    const blink = () => (clock % 3700 < 140 ? "shut" : "open");

    /** Người dùng đang cầm cuộn len: mèo chạy theo, với tay hoặc nhảy lên bắt. */
    function chaseHand(dt) {
      const side = yarn.x + YARN / 2 >= cat.x + CAT_W / 2 ? 1 : -1;
      const speed = act_().speed * 2.5;
      if (!goTo(side > 0 ? yarn.x - 19 : yarn.x + YARN - 7, speed, dt)) return walking(speed);
      cat.facing = side;
      const beat = Math.floor(clock / 220) % 2;
      if (yarn.y > 5) return pose({ eyes: "open", look: side, hop: beat * 3 });
      return pose({ frame: wag(), eyes: "happy", look: side, paw: 1 + beat });
    }

    function play(dt) {
      if (act.bat > 0) {
        // Đang vươn chân khều: giữa nhịp thì cuộn len văng ra.
        act.bat -= dt;
        if (!act.hit && act.bat < 220) {
          act.hit = true;
          yarn.v = cat.facing * (22 + rand() * 26);
          act.bats--;
        }
        if (act.bat <= 0 && act.bats <= 0) act = rest();
        return pose({ frame: wag(), eyes: "happy", look: 1 * cat.facing, paw: act.hit ? 1 : 2 });
      }
      const centre = cat.x + CAT_W / 2;
      // Đứng phía còn chỗ để cuộn len không kẹt vào mép.
      let side = yarn.x + YARN / 2 >= centre ? 1 : -1;
      if (yarn.x < CAT_W - 5) side = -1;
      else if (yarn.x > W - CAT_W - 3) side = 1;
      const spot = side > 0 ? yarn.x - 19 : yarn.x + YARN - 7;
      const speed = act_().speed * 1.8;
      if (goTo(spot, speed, dt)) {
        cat.facing = side;
        if (Math.abs(yarn.v) < 6 && yarn.y === 0) {
          act.bat = 420;
          act.hit = false;
        }
        return pose({ frame: wag(), look: side });
      }
      return walking(speed);
    }

    function wander(dt) {
      if (act.kind === "play" && !hasYarn()) act = rest();
      if (act.kind === "play") return play(dt);
      if (act.kind === "walk") {
        if (goTo(act.to, act_().speed, dt)) act = rest();
        return walking(act_().speed);
      }
      act.left -= dt;
      const left = act.left;
      if (act.kind === "spin") {
        const beat = Math.floor(Math.max(0, left) / 110) % 4;
        if (left <= 0) act = rest();
        if (beat === 1) return pose({ eyes: "happy" });
        if (beat === 3) return pose({ pose: "back" });
        return { ...pose({ pose: "walk", eyes: "happy" }), facing: beat === 0 ? 1 : -1 };
      }
      if (left <= 0) act = pick();
      return pose({ frame: wag(), eyes: blink() });
    }

    function cursorNear() {
      return (
        cursor !== null &&
        sinceMove < LOOK_AFTER_MOVE &&
        Math.abs(cursor.x - (cat.x + CAT_W / 2)) < NEAR_X &&
        cursor.y > -NEAR_Y
      );
    }

    return {
      configure(next) {
        cfg = { ...cfg, ...next };
      },
      /** `ceil`: cuộn len được nhấc cao tối đa bao nhiêu ô mà không bị cắt. */
      resize(width, ceil = 0) {
        W = width;
        ceiling = Math.max(0, ceil);
        yarn.y = clamp(yarn.y, 0, ceiling);
        cat.x = clamp(cat.x, 0, maxX());
        yarn.x = clamp(yarn.x, 0, yarnMax());
        if (act.kind === "walk") act.to = clamp(act.to, 0, maxX());
      },
      /** Chuột vừa di chuyển; toạ độ theo ô, y = 0 là đầu mèo, âm là phía trên. */
      moveCursor(x, y) {
        cursor = { x, y };
        sinceMove = 0;
        feelHand(x, y);
      },
      clickCat() {
        clicked = CLICK_MS;
        awake = STAY_AWAKE;
      },
      clickYarn() {
        if (!hasYarn()) return;
        awake = STAY_AWAKE;
        yarn.v = (yarn.x + YARN / 2 >= W / 2 ? -1 : 1) * (35 + rand() * 15);
        act = { kind: "play", bats: 3, bat: 0, byUser: true };
      },
      grabYarn() {
        if (!hasYarn()) return;
        Object.assign(yarn, { held: true, v: 0, vy: 0 });
        heldX = yarn.x;
      },
      /** Kéo cuộn len tới (x, y) theo ô; luôn bị giữ trong vùng của mèo. */
      dragYarn(x, y) {
        if (!yarn.held || !Number.isFinite(x) || !Number.isFinite(y)) return;
        yarn.x = clamp(x, 0, yarnMax());
        yarn.y = clamp(y, 0, ceiling);
      },
      dropYarn() {
        if (!yarn.held) return;
        yarn.held = false;
        awake = STAY_AWAKE;
        act = { kind: "play", bats: 3, bat: 0, byUser: true };
      },
      step(dt, { mic = null, hour = null } = {}) {
        clock += dt;
        sinceMove += dt;
        clicked = Math.max(0, clicked - dt);
        awake = Math.max(0, awake - dt);
        petted = Math.max(0, petted - dt);
        rollYarn(dt);
        const v = voice.step(dt, cfg.micReaction ? mic : null);
        const near = cursorNear();
        if (near || v.speaking) awake = STAY_AWAKE;

        let state;
        let f;
        if (clicked > 0) {
          state = "clicked";
          const t = (CLICK_MS - clicked) % 600;
          f = pose({ eyes: "happy", hop: Math.round(5 * Math.sin((Math.PI * t) / 600)) });
        } else if (v.speaking) {
          state = "meow";
          f = pose({ frame: wag(), mouth: v.mouth });
        } else if (yarn.held) {
          state = "play";
          awake = STAY_AWAKE;
          f = chaseHand(dt);
        } else if (petted > 0) {
          state = "pet";
          awake = STAY_AWAKE;
          f = pose({ frame: wag(), eyes: "shut", heart: Math.floor(clock / 350) % 2 });
        } else if (act.kind === "play" && act.byUser) {
          // Người dùng vừa ném len: chuột còn ở gần, nhưng chơi thì vui hơn nhìn.
          state = "play";
          f = wander(dt);
        } else if (near) {
          state = "look";
          const d = cursor.x - (cat.x + CAT_W / 2);
          f = pose({ frame: wag(), eyes: blink(), look: Math.abs(d) < 6 ? 0 : Math.sign(d) });
        } else if (awake === 0 && (sinceMove > IDLE_SLEEP || inSleepHours(hour, cfg.sleepFrom, cfg.sleepTo))) {
          state = "sleep";
          act = rest();
          f = pose({ pose: "sleep", frame: Math.floor(clock / 1200) % 2, eyes: "shut" });
        } else {
          state = act.kind;
          f = wander(dt);
        }
        return {
          state,
          x: Math.round(cat.x),
          facing: cat.facing,
          ...f,
          yarn: hasYarn()
            ? { x: Math.round(yarn.x), y: Math.round(yarn.y), frame: Math.floor(yarn.roll / 3), held: yarn.held }
            : null,
        };
      },
    };
  }

  globalThis.MeoBrain = { createBrain, createVoice, inSleepHours, PHRASE_GAP };
})();
