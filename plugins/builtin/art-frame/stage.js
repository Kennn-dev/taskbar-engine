// Phần tính toán: khung nào đang hiện, hình to bao nhiêu, đứng ở đâu. Không đụng DOM.
(function () {
  "use strict";
  /** Ảnh thấp hơn chừng này (pixel) thì coi là hình pixel khi để "Tự chọn". */
  const PIXEL_ART_MAX = 64;
  /** Khung vuông lớn hơn mức này thì không đoán là sprite sheet. */
  const SHEET_MAX = 256;
  /** GIF ghi thời lượng quá ngắn thì trình duyệt nào cũng chạy ở 100 ms. */
  const MIN_FRAME_MS = 20;
  const DEFAULT_FRAME_MS = 100;

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const num = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d);

  /** Số khung trong một ảnh tĩnh. `asked`: 0 là tự đoán. */
  function sheetFrames(w, h, asked) {
    const n = Math.floor(num(asked, 0));
    if (n >= 1) return Math.min(n, w);
    const guess = w / h;
    return h <= SHEET_MAX && Number.isInteger(guess) && guess >= 3 && guess <= 64 ? guess : 1;
  }

  const frameMs = (ms) => (ms > 0 ? (ms < MIN_FRAME_MS ? DEFAULT_FRAME_MS : ms) : DEFAULT_FRAME_MS);

  /** Khung đang hiện sau `t` ms (chạy lặp), và còn bao lâu nữa thì đổi. */
  function frameAt(durations, t) {
    const total = durations.reduce((a, b) => a + b, 0);
    if (durations.length < 2 || !(total > 0)) return { index: 0, left: Infinity };
    let at = t % total;
    for (let i = 0; i < durations.length; i++) {
      if (at < durations[i]) return { index: i, left: durations[i] - at };
      at -= durations[i];
    }
    return { index: 0, left: durations[0] };
  }

  /**
   * Cỡ vẽ (pixel màn hình) của khung `w`×`h`. Hình pixel chỉ phóng theo số nguyên để mọi ô
   * bằng nhau; không vừa cỡ gốc thì đành thu nhỏ mịn.
   */
  function fit(w, h, { target, maxW, maxH, look }) {
    const k = Math.min(Math.max(1, target) / h, maxW / w, maxH / h);
    const pixel = look === "pixel" || (look !== "smooth" && h <= PIXEL_ART_MAX);
    const scale = pixel && k >= 1 ? Math.floor(k) : k;
    return {
      w: Math.max(1, Math.round(w * scale)),
      h: Math.max(1, Math.round(h * scale)),
      sharp: pixel && k >= 1,
    };
  }

  /** Vị trí ngang: `x` từ mép trái khung, `dir` là hướng đang đi. */
  function createWalker() {
    let along = null; // quãng đã đi, pixel màn hình
    return {
      reset: () => (along = null),
      /** `room`: bề rộng khung, `w`: bề rộng hình, `at`: chỗ đứng 0–1, `v`: pixel/giây. */
      step(dt, { move, room, w, at, v }) {
        const free = Math.max(0, room - w);
        const home = clamp(at, 0, 1) * free;
        if (move === "cross") {
          const lap = room + w;
          if (along === null) along = home + w;
          along = (along + (v * dt) / 1000) % lap;
          return { x: along - w, dir: 1 };
        }
        if (move === "patrol" && free > 0) {
          if (along === null) along = home;
          along = (along + (v * dt) / 1000) % (2 * free);
          return along <= free ? { x: along, dir: 1 } : { x: 2 * free - along, dir: -1 };
        }
        along = null;
        return { x: home, dir: 0 };
      },
    };
  }

  /** Có cần lật hình không. `dir` 0 là đứng yên: giữ như ảnh gốc. */
  const flipped = (facing, dir) => (facing === "right" && dir < 0) || (facing === "left" && dir > 0);

  globalThis.ArtStage = { sheetFrames, frameMs, frameAt, fit, createWalker, flipped, clamp, num };
})();
