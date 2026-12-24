// Mô phỏng tuyết: hạt rơi và lớp tuyết đọng. Không biết gì về host hay canvas.
// Đơn vị: pixel CSS, gốc ở góc trên-trái của taskbar; thời gian tính bằng ms.
(function () {
  "use strict";

  const DEFAULTS = { density: 80, speed: 5, drift: 5, settle: true, depth: 20, brush: true, gusts: true };
  /** `density` là số hạt trên chừng này pixel chiều ngang. */
  const DENSITY_WIDTH = 1920;
  /** Máy ngủ dậy hay timer bị bóp: không nhảy cóc. */
  const MAX_STEP = 100;
  /** Bề rộng một cột của lớp tuyết. */
  const COL = 3;
  /** Một hạt chạm đáy thì trải ra mỗi bên chừng này cột. */
  const SPREAD = 4;
  /** Lượng tuyết mỗi hạt góp vào, so với độ dày tối đa. Mặc định thì dày dần trong 1–2 phút. */
  const GAIN = 0.04;
  const WIND_RADIUS = 90;
  const MAX_WIND = 160;
  /** Hạt trôi ra ngoài mép chừng này thì vòng sang mép kia. */
  const MARGIN = 8;
  /** Chuột gạt sạch tuyết trong khoảng này quanh đường đi, thoải dần ra mép. */
  const BRUSH = 16;
  /** Hai lần thấy chuột cách nhau lâu hơn (ms) thì không coi là một đường gạt. */
  const BRUSH_GAP = 150;
  const MAX_PUFFS = 80;
  const GRAVITY = 160;

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const number = (v, fallback, lo, hi) => (typeof v === "number" && Number.isFinite(v) ? clamp(v, lo, hi) : fallback);

  function createSnow(random = Math.random) {
    let cfg = { ...DEFAULTS };
    let width = 0;
    let height = 0;
    let bed = new Float32Array(0);
    let spare = new Float32Array(0);
    const flakes = [];
    /** Tuyết bị chuột hất tung lên: bay lên rồi rơi xuống, không đọng thêm. */
    const puffs = [];
    let clock = 0;
    let seen = null; // lần cuối chuột ở ngang tầm lớp tuyết: { x, at }
    let gust = nextGust(6_000, 15_000);
    const waves = [260, 97, 41].map((length) => ({ length, phase: random() * Math.PI * 2 }));

    const between = (lo, hi) => lo + random() * (hi - lo);

    function nextGust(lo, hi) {
      const start = clock + lo + random() * (hi - lo);
      const force = (50 + random() * 60) * (random() < 0.5 ? -1 : 1);
      return { start, length: 4_000 + random() * 3_000, force };
    }

    /** Tốc độ gió lúc này (px/giây): nổi lên từ từ rồi lặng dần, giữa hai cơn thì bằng 0. */
    function breeze() {
      if (!cfg.gusts || clock < gust.start) return 0;
      const part = (clock - gust.start) / gust.length;
      if (part >= 1) {
        gust = nextGust(20_000, 60_000);
        return 0;
      }
      return gust.force * Math.sin(part * Math.PI) ** 2;
    }

    /** Độ dày tối đa ở một cột: gợn thoai thoải để không thành một dải phẳng. */
    function limit(i) {
      const x = i * COL;
      const [a, b, c] = waves.map((w) => Math.sin((x / w.length) * Math.PI * 2 + w.phase));
      return ((height * cfg.depth) / 100) * (0.76 + 0.13 * a + 0.08 * b + 0.03 * c);
    }

    function place(f, y) {
      const near = random(); // 0: xa, nhỏ, chậm · 1: gần, to, nhanh
      f.near = near;
      f.r = 0.7 + near * 1.1;
      f.x = random() * width;
      f.y = y ?? -f.r;
      f.swing = random() * Math.PI * 2;
      f.wind = 0;
      return f;
    }

    function fitCount() {
      const n = width > 0 ? Math.max(1, Math.round((cfg.density * width) / DENSITY_WIDTH)) : 0;
      while (flakes.length < n) flakes.push(place({}, random() * height));
      flakes.length = n;
    }

    function heightAt(x) {
      if (bed.length === 0) return 0;
      const at = clamp(x / COL, 0, bed.length - 1);
      const i = Math.floor(at);
      const next = bed[Math.min(i + 1, bed.length - 1)];
      return bed[i] + (next - bed[i]) * (at - i);
    }

    function land(x) {
      const mid = Math.round(x / COL);
      for (let k = -SPREAD; k <= SPREAD; k++) {
        const i = mid + k;
        if (i < 0 || i >= bed.length) continue;
        const max = limit(i);
        const share = (1 + Math.cos((k / (SPREAD + 1)) * Math.PI)) / 2;
        // Càng gần đầy càng thêm ít, nên lớp tuyết dừng lại êm ở độ dày tối đa.
        bed[i] += Math.max(0, max - bed[i]) * GAIN * share;
      }
    }

    /** San phẳng chỗ lồi, và hạ dần phần cao hơn mức cho phép (vừa giảm độ dày hoặc tắt đọng). */
    function settleBed(dt) {
      const even = Math.min(0.45, dt * 0.002);
      const sink = 1 - Math.exp(-dt / 500);
      const n = bed.length;
      for (let i = 0; i < n; i++) {
        const h = bed[i];
        const around = (bed[Math.max(0, i - 1)] + bed[Math.min(n - 1, i + 1)]) / 2;
        const max = cfg.settle ? limit(i) : 0;
        let next = h + (around - h) * even;
        if (next > max) next = h > max ? next - (next - max) * sink : max;
        spare[i] = next < 0.02 && !cfg.settle ? 0 : next;
      }
      [bed, spare] = [spare, bed];
    }

    function sweep(from, to, y) {
      if (y > height + 2) return;
      const lo = Math.min(from, to);
      const hi = Math.max(from, to);
      let lifted = 0;
      const first = Math.max(0, Math.ceil((lo - BRUSH) / COL));
      const last = Math.min(bed.length - 1, Math.floor((hi + BRUSH) / COL));
      for (let i = first; i <= last; i++) {
        const x = i * COL;
        // Chuột phải chạm vào tuyết mới gạt; phần đã gạt lõm xuống thì xét theo độ dày tối đa.
        if (y < height - limit(i) - 2) continue;
        const away = Math.max(0, lo - x, x - hi) / BRUSH;
        const taken = bed[i] * 0.8 * (1 - away * away);
        bed[i] -= taken;
        lifted += taken * COL;
      }
      const way = Math.sign(to - from);
      const n = Math.min(MAX_PUFFS - puffs.length, Math.round(lifted / 12));
      for (let k = 0; k < n; k++) {
        const x = clamp(between(lo, hi), 0, width);
        puffs.push({ x, y: height - 1, vx: way * between(10, 90), vy: -between(35, 95), r: between(0.7, 1.5) });
      }
    }

    function movePuffs(s) {
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.vy += GRAVITY * s;
        p.x += p.vx * s;
        p.y += p.vy * s;
        if (p.vy > 0 && p.y >= height - heightAt(p.x)) puffs.splice(i, 1);
      }
    }

    return {
      flakes,
      puffs,
      COL,
      heightAt,

      resize(w, h) {
        if (!(w > 0) || !(h > 0)) return;
        const kx = width > 0 ? w / width : 1;
        const ky = height > 0 ? h / height : 1;
        width = w;
        height = h;
        for (const f of flakes) {
          f.x *= kx;
          f.y *= ky;
        }
        fitCount();
        const n = Math.ceil(w / COL) + 1;
        // Chỉ cấp thêm: thu nhỏ rồi mở lại thì tuyết chỗ cũ vẫn còn.
        if (n > bed.length) {
          const old = bed;
          bed = new Float32Array(n);
          bed.set(old);
          spare = new Float32Array(n);
        }
      },

      configure(s) {
        const v = s || {};
        cfg = {
          density: number(v.density, DEFAULTS.density, 1, 1000),
          speed: number(v.speed, DEFAULTS.speed, 1, 10),
          drift: number(v.drift, DEFAULTS.drift, 0, 10),
          depth: number(v.depth, DEFAULTS.depth, 0, 100),
          settle: v.settle !== false,
          brush: v.brush !== false,
          gusts: v.gusts !== false,
        };
        fitCount();
      },

      /** Chuột vừa đi qua: gạt lớp tuyết đọng, và cuốn theo hạt ở gần, càng gần càng mạnh. */
      moveCursor({ x, y, vx }) {
        if (![x, y, vx].every(Number.isFinite)) return;
        // Chuột còn ở trên cao thì chưa bắt đầu đường gạt: lao chéo xuống chỉ gạt từ chỗ chạm.
        const low = y >= height - (height * cfg.depth) / 100 - 2;
        const from = low && seen && clock - seen.at <= BRUSH_GAP ? seen.x : x;
        seen = low ? { x, at: clock } : null;
        if (cfg.brush && Math.abs(x - from) >= 1) sweep(from, x, y);
        if (cfg.drift === 0) return;
        const target = clamp(vx * 0.05 * cfg.drift, -MAX_WIND, MAX_WIND);
        for (const f of flakes) {
          const d = Math.hypot(f.x - x, f.y - y);
          if (d < WIND_RADIUS) f.wind += (target - f.wind) * (1 - d / WIND_RADIUS) * 0.5;
        }
      },

      /** Quên chỗ chuột vừa ở, để lần thấy sau không bị coi là một đường gạt liền. */
      forgetCursor() {
        seen = null;
      },

      step(ms) {
        const dt = clamp(ms, 0, MAX_STEP);
        const s = dt / 1000;
        const calm = Math.exp(-dt / 700);
        clock += dt;
        const blow = breeze();
        settleBed(dt);
        movePuffs(s);
        for (const f of flakes) {
          f.swing += s * (0.8 + f.near);
          f.x += (Math.sin(f.swing) * 5 + f.wind + blow * (0.7 + 0.6 * f.near)) * s;
          f.y += (2.4 + f.near * 3.2) * cfg.speed * s;
          f.wind *= calm;
          if (f.x < -MARGIN) f.x += width + 2 * MARGIN;
          else if (f.x > width + MARGIN) f.x -= width + 2 * MARGIN;
          if (cfg.settle && f.y >= height - heightAt(f.x)) {
            land(f.x);
            place(f);
          } else if (f.y > height + f.r) {
            place(f);
          }
        }
      },
    };
  }

  globalThis.SnowSim = { createSnow };
})();
