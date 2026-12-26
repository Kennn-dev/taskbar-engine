// Cơ cấu của máy hát: cần kim, tay đổi đĩa, tốc độ mâm, kim đồng hồ. Không biết gì về host hay canvas.
// Mặt máy nhìn từ trên xuống, gốc ở tâm mâm, đơn vị là 1/32 chiều cao taskbar. Thời gian tính bằng ms.
(function () {
  "use strict";

  /** Trục cần kim và chiều dài cần. Góc tính từ hướng "thẳng ra trước", tăng dần vào tâm đĩa. */
  const PIVOT = { x: 54, y: -26 };
  const LENGTH = 60;
  const RECORD_R = 40;
  const LABEL_R = 14;

  /** Bao lâu không có tiếng thì coi như hết nhạc. */
  const QUIET = 4000;
  /** Tên bài đổi vài lần liên tiếp (app gửi tên rồi mới gửi ca sĩ): chờ yên rồi mới đổi đĩa. */
  const SETTLE = 350;
  const MAX_STEP = 100;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const towards = (v, to, by) => (Math.abs(to - v) <= by ? to : v + Math.sign(to - v) * by);

  const tip = (angle) => ({ x: PIVOT.x - Math.sin(angle) * LENGTH, y: PIVOT.y + Math.cos(angle) * LENGTH });
  const tipRadius = (angle) => Math.hypot(tip(angle).x, tip(angle).y);

  /** Góc để đầu kim nằm trên rãnh có bán kính `r`. */
  function angleAt(r) {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (tipRadius(mid) > r) lo = mid;
      else hi = mid;
    }
    return lo;
  }
  const ARM = { rest: 0, start: angleAt(RECORD_R - 2), end: angleAt(LABEL_R + 3) };
  const needleAngle = (progress) => ARM.start + (ARM.end - ARM.start) * clamp(progress, 0, 1);

  const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const seconds = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);

  function readMedia(p) {
    if (!p || typeof p !== "object" || p.supported !== true) return null;
    const status = p.status === "playing" || p.status === "paused" ? p.status : "stopped";
    const on = status !== "stopped";
    return {
      status,
      title: on ? text(p.title) : null,
      artist: on ? text(p.artist) : null,
      album: on ? text(p.album) : null,
      cover: on && typeof p.cover === "string" && p.cover.startsWith("data:image/") ? p.cover : null,
      position: on ? seconds(p.position) : null,
      duration: on && seconds(p.duration) > 0 ? p.duration : null,
      updatedAt: seconds(p.updatedAt),
      can: { play: on && p.canToggle === true, next: on && p.canNext === true, prev: on && p.canPrevious === true },
    };
  }

  /** Âm trầm bên trái, âm cao bên phải: hai kim có việc riêng, không nhảy y hệt nhau. */
  function meterTarget(a) {
    const level = a && Number.isFinite(a.level) ? clamp(a.level, 0, 1) : 0;
    const bands = a && Array.isArray(a.bands) ? a.bands.filter(Number.isFinite) : [];
    const half = bands.length >> 1;
    if (!half) return [level, level];
    const mean = (list) => clamp(list.reduce((s, v) => s + v, 0) / list.length, 0, 1);
    return [level * 0.45 + mean(bands.slice(0, half)) * 0.65, level * 0.45 + mean(bands.slice(half)) * 0.65].map((v) =>
      clamp(v, 0, 1),
    );
  }

  function createDeck() {
    let media = null;
    let mediaSince = 0;
    let audio = null;
    let heardAt = -Infinity;
    let clock = 0;
    let wall = 0;
    let playedFor = 0;
    let loaded = "";

    const state = {
      /** 0: nằm trên giá, 1: sát nhãn đĩa. */
      arm: 0,
      lift: 0,
      /** 0: đĩa nằm trong bìa, 1: đĩa trên mâm. */
      slide: 1,
      speed: 0,
      angle: 0,
      /** Tên và ảnh của chiếc đĩa đang nằm trên máy, chưa chắc là bài đang phát. */
      title: null,
      cover: null,
      status: "stopped",
      keys: { prev: 0, play: 0, next: 0 },
      refused: 0,
      meters: [0, 0],
      meterV: [0, 0],
    };

    const keyOf = (m) => (m && m.status !== "stopped" ? `${m.title}\n${m.artist}` : "");

    /** Không đọc được bài đang phát thì nghe tiếng của máy: có tiếng là đĩa quay. */
    const byEar = () => media === null && clock - heardAt < QUIET;
    const playing = () => (media ? media.status === "playing" : byEar());

    function progress(at) {
      if (media && media.position !== null && media.duration !== null) {
        const gone = media.status === "playing" && media.updatedAt ? Math.max(0, at - media.updatedAt) / 1000 : 0;
        return clamp((media.position + gone) / media.duration, 0, 1);
      }
      // Không biết bài dài bao lâu: kim cứ chậm dần về phía nhãn, không bao giờ chạm.
      const s = playedFor / 1000;
      return (s / (s + 240)) * 0.95;
    }

    const toArm = (angle) => angle / ARM.end;

    function stepRecord(dt) {
      const key = keyOf(media);
      // Hết nhạc thì để nguyên đĩa trên mâm.
      const change = key !== "" && key !== loaded && clock - mediaSince >= SETTLE;
      if (key !== "" && key === loaded) state.cover = media.cover;
      if (change) {
        if (state.arm > 0) return false;
        if (state.slide > 0) {
          state.slide = towards(state.slide, 0, dt / 700);
          return false;
        }
        loaded = key;
        playedFor = 0;
        state.title = media.title;
        state.cover = media.cover;
      }
      state.slide = towards(state.slide, 1, dt / 800);
      return state.slide === 1;
    }

    function stepArm(dt, ready) {
      const key = keyOf(media);
      const over = (key !== "" && key === loaded) || byEar();
      const wanted = ready && over ? toArm(needleAngle(progress(wall))) : 0;
      const far = Math.abs(wanted - state.arm) > 0.012;
      const down = wanted > 0 ? playing() && !far : !far;
      if (far) {
        state.lift = towards(state.lift, 1, dt / 260);
        if (state.lift === 1) state.arm = towards(state.arm, wanted, dt / 1500);
      } else {
        // Đang phát: kim đi theo rãnh, rất chậm. Tạm dừng: kim treo yên tại chỗ.
        if (playing() || wanted === 0) state.arm = wanted;
        state.lift = towards(state.lift, down ? 0 : 1, dt / (down ? 500 : 260));
      }
    }

    function stepMeters(dt) {
      const target = meterTarget(audio);
      const s = dt / 1000;
      for (const i of [0, 1]) {
        // Kim có quán tính: vọt quá một chút rồi về, như đồng hồ VU thật.
        state.meterV[i] += ((target[i] - state.meters[i]) * 190 - state.meterV[i] * 17) * s;
        state.meters[i] = clamp(state.meters[i] + state.meterV[i] * s, 0, 1.04);
        if (target[i] < 0.004 && state.meters[i] < 0.004 && Math.abs(state.meterV[i]) < 0.05) {
          state.meters[i] = 0;
          state.meterV[i] = 0;
        }
      }
    }

    return {
      state,
      progress,
      setMedia(p) {
        const before = keyOf(media);
        media = readMedia(p);
        if (keyOf(media) !== before) mediaSince = clock;
        state.status = media ? media.status : "stopped";
      },
      setAudio(p) {
        audio = p && typeof p === "object" ? p : null;
        if (audio && audio.level > 0.02) heardAt = clock;
      },
      /** Bấm một phím hoặc mặt đĩa. Trả về việc cần nhờ host làm, hoặc `null` nếu lúc này không làm được. */
      press(part) {
        const key = part === "record" ? "play" : part;
        state.keys[key] = 1;
        if (media && media.can[key]) return { play: "toggle", next: "next", prev: "previous" }[key];
        this.refuse();
        return null;
      },
      refuse() {
        state.refused = 1;
      },
      can: (part) => Boolean(media && media.can[part === "record" ? "play" : part]),
      playing,
      /** Bài mà app nhạc đang mở, hoặc `null`. */
      song: () => (media && media.status !== "stopped" ? media : null),
      step(ms, at) {
        const dt = clamp(ms, 0, MAX_STEP);
        clock += dt;
        wall = at;
        if (audio && audio.level > 0.02) heardAt = clock;
        const ready = stepRecord(dt);
        const spin = playing() && state.slide === 1;
        if (spin) playedFor += dt;
        state.speed = towards(state.speed, spin ? 1 : 0, dt / (spin ? 900 : 1600));
        // 33⅓ vòng/phút.
        state.angle = (state.angle + state.speed * dt * ((Math.PI * 2 * 33.333) / 60000)) % (Math.PI * 2);
        stepArm(dt, ready);
        stepMeters(dt);
        for (const k of Object.keys(state.keys)) state.keys[k] = towards(state.keys[k], 0, dt / 220);
        state.refused = towards(state.refused, 0, dt / 1200);
      },
      /** Còn gì đang chuyển động không. Không thì khỏi vẽ. */
      busy() {
        const key = keyOf(media);
        return (
          playing() ||
          (key !== "" && key !== loaded) ||
          state.speed > 0 ||
          state.slide < 1 ||
          (state.arm > 0 && key === "") ||
          (state.lift > 0 && state.lift < 1) ||
          (state.arm > 0 && Math.abs(state.arm - toArm(needleAngle(progress(wall)))) > 0.012) ||
          state.refused > 0 ||
          Object.values(state.keys).some((v) => v > 0) ||
          state.meters.some((v) => v > 0) ||
          Boolean(audio && audio.level > 0)
        );
      },
    };
  }

  globalThis.VinylDeck = { createDeck, readMedia, meterTarget, needleAngle, tipRadius, tip, ARM, PIVOT, LENGTH, RECORD_R, LABEL_R };
})();
