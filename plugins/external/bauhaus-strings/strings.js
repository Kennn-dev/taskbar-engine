// Dây đàn: vị trí, rung, và cách chuột kéo, quét. Không biết host, không biết canvas.
(function () {
  "use strict";
  const TAU = Math.PI * 2;
  const MODES = 5;
  /** Hai dây gần nhau nhất (CSS px): hẹp hơn thì khó bấm trúng. */
  const MIN_GAP = 12;
  const MAX_GAP = 64;
  /** Biên độ dưới mức này (CSS px) thì mắt không thấy: coi như đã yên. */
  const STILL = 0.12;

  function createStrings(onPluck) {
    let H = 32;
    let gap = 20;
    let list = [];
    let held = null; // { i, dx, u }
    let sweeping = false;
    let from = null; // vị trí chuột lần trước

    /** Dây nghiêng: đầu trên lệch phải. */
    const lean = () => H * 0.3;
    const xAt = (s, y) => s.x + lean() * (0.5 - y / H);
    const reach = () => Math.min(gap * 0.75, 13);
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

    function layout(x0, x1, height, want) {
      H = height;
      const room = Math.max(0, x1 - x0 - lean() - 8);
      const n = clamp(Math.min(want, Math.floor(room / MIN_GAP) + 1), 1, 20);
      gap = n > 1 ? Math.min(MAX_GAP, room / (n - 1)) : MAX_GAP;
      const start = (x0 + x1) / 2 - ((n - 1) * gap) / 2;
      const old = list;
      list = Array.from({ length: n }, (_, i) => ({ i, x: start + i * gap, amp: 0, u: 0.5, dir: 1, t: 0, ...pick(old[i]) }));
      held = null;
    }
    // Đổi kích thước lúc dây đang ngân thì dây ngân tiếp.
    const pick = (s) => (s ? { amp: s.amp, u: s.u, dir: s.dir, t: s.t } : {});

    const high = (s) => (list.length > 1 ? s.i / (list.length - 1) : 0.5);
    /** Tần số nhìn thấy: chậm hơn âm thật nhiều để mắt theo kịp. */
    const omega = (s) => TAU * (6.5 + 6 * high(s));
    const decay = (s) => 1.5 + 1.6 * high(s);

    function strike(i, u, bend, loud) {
      const s = list[i];
      if (!s) return;
      s.amp = Math.abs(bend);
      s.dir = Math.sign(bend) || 1;
      s.u = clamp(u, 0.12, 0.88);
      s.t = 0;
      if (loud > 0) onPluck(i, clamp(loud, 0, 1));
    }

    /** Độ lệch ngang của dây ở vị trí u (0 = đầu trên, 1 = đầu dưới). */
    function offset(s, u) {
      if (held && held.i === s.i) {
        return held.dx * (u < held.u ? u / held.u : (1 - u) / (1 - held.u));
      }
      if (s.amp === 0) return 0;
      // Chuỗi Fourier của dây bị kéo thành hình tam giác rồi thả ra.
      const p = s.u;
      let d = 0;
      for (let n = 1; n <= MODES; n++) {
        const a = (2 * Math.sin(n * Math.PI * p)) / (n * n * Math.PI * Math.PI * p * (1 - p));
        d += a * Math.sin(n * Math.PI * u) * Math.cos(n * omega(s) * s.t) * Math.exp(-decay(s) * (1 + (n - 1) * 0.9) * s.t);
      }
      return d * s.amp * s.dir;
    }
    /** Nửa bề rộng vệt mờ mà dây quét qua. */
    const blur = (s) => (held && held.i === s.i ? 0 : s.amp * 0.8 * Math.exp(-decay(s) * s.t));

    function step(dt) {
      for (const s of list) {
        if (s.amp === 0) continue;
        s.t += dt;
        if (s.amp * Math.exp(-decay(s) * s.t) < STILL) s.amp = 0;
      }
    }

    function nearest(x, y) {
      let best = null;
      for (const s of list) {
        const d = Math.abs(xAt(s, y) - x);
        if (d <= Math.max(gap / 2, 8) && (!best || d < best.d)) best = { s, d };
      }
      return best?.s ?? null;
    }
    const uOf = (y) => clamp(y / H, 0.12, 0.88);

    function down(x, y) {
      from = { x, y };
      const s = nearest(x, y);
      sweeping = !s;
      held = s ? { i: s.i, dx: 0, u: uOf(y), x0: x } : null;
      return Boolean(s);
    }

    /** `hoverLoud`: chuột chưa bấm mà đi qua dây thì có kêu không. */
    function move(x, y, pressed, hoverLoud) {
      const prev = from;
      from = { x, y };
      if (held) {
        held.dx = x - held.x0;
        held.u = uOf(y);
        if (Math.abs(held.dx) < reach()) return;
        // Kéo quá tay: dây tuột khỏi ngón, chuyển sang quét.
        const h = held;
        held = null;
        sweeping = true;
        strike(h.i, h.u, Math.sign(h.dx) * reach(), 1);
        cross(x, x, y, y, h.i, 0);
        return;
      }
      if (!prev) return;
      cross(prev.x, x, prev.y, y, -1, pressed && sweeping ? 1 : hoverLoud ? 0.8 : 0);
    }

    /** Gảy mọi dây nằm giữa hai vị trí chuột, theo đúng thứ tự chuột đi qua. */
    function cross(xa, xb, ya, yb, skip, loud) {
      const dir = Math.sign(xb - xa);
      if (!dir) return;
      const hit = list.filter((s) => s.i !== skip && (xa - xAt(s, ya)) * dir < 0 && (xb - xAt(s, yb)) * dir >= 0);
      if (dir < 0) hit.reverse();
      const force = clamp(Math.abs(xb - xa) / 24, 0.25, 1);
      for (const s of hit) {
        if (loud > 0) strike(s.i, uOf(yb), dir * reach() * (0.45 + 0.5 * force), loud * (0.45 + 0.55 * force));
        // Lướt qua không bấm: chỉ khẽ rung, không cắt ngang dây đang ngân mạnh.
        else if (blur(s) < 1.5) strike(s.i, uOf(yb), dir * 1.8, 0);
      }
    }

    function up() {
      const h = held;
      held = null;
      sweeping = false;
      if (!h) return;
      const bend = Math.abs(h.dx) < 3 ? (h.dx < 0 ? -1 : 1) * reach() * 0.55 : h.dx;
      strike(h.i, h.u, bend, 0.4 + (0.6 * Math.abs(bend)) / reach());
    }
    function leave() {
      from = null;
    }
    /** Bỏ hết mọi thứ đang giữ, không gảy. */
    function cancel() {
      held = null;
      sweeping = false;
      from = null;
    }

    return {
      layout, strike, offset, blur, step, down, move, up, leave, cancel, xAt, high, reach,
      get list() { return list; },
      get gap() { return gap; },
      get height() { return H; },
      get busy() { return held !== null || list.some((s) => s.amp > 0); },
      get holding() { return held !== null; },
    };
  }

  /** Câu nhạc vũ công tự chơi: đi quanh thang âm từng bước nhỏ, kết ở nốt chủ. → [{ at, i }] */
  function phrase(count, perOctave, random = Math.random) {
    const rhythms = [
      [0, 0.3, 0.6, 0.75, 0.9, 1.2, 1.5, 1.8],
      [0, 0.2, 0.4, 0.8, 1.0, 1.2, 1.6, 2.0],
      [0, 0.4, 0.6, 0.8, 1.2, 1.4, 1.6, 2.1],
    ];
    const beat = rhythms[Math.floor(random() * rhythms.length)];
    const homes = [];
    for (let i = 0; i < count; i += perOctave) homes.push(i);
    const home = homes[Math.min(homes.length - 1, 1)];
    let i = Math.min(count - 1, home + 2);
    return beat.map((at, k) => {
      if (k === beat.length - 1) return { at, i: home };
      const note = { at, i };
      const jump = [-2, -1, -1, 1, 1, 2, 3][Math.floor(random() * 7)];
      i += i + jump < 0 || i + jump >= count ? -jump : jump;
      i = Math.min(count - 1, Math.max(0, i));
      return note;
    });
  }

  globalThis.StringBoard = { createStrings, phrase, MIN_GAP };
})();
