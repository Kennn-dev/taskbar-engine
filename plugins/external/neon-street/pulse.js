// Nghe nhạc: đổi tín hiệu `audio` (thang dB, 0–1) thành nhịp trống, tiếng gõ, tiếng cao và độ sôi động.
// Chỉ so mỗi dải với mức nền gần đây của chính nó, nên vặn loa to hay nhỏ thì phố vẫn nhảy như nhau.
(function () {
  "use strict";
  /** Dải trống trầm (~20–130 Hz), tiếng giữa (~250 Hz – 2 kHz), tiếng cao (từ ~5 kHz). */
  const LOW = [0, 9];
  const MID = [12, 22];
  const HIGH = [26, 32];
  const MIN_GAP = 0.25;
  /** Vượt nền ít hơn mức này (~4 dB) thì không tính, ở độ nhạy mặc định. */
  const FLOOR = 0.06;
  /** Nhạc không có trống thì phố tự giữ nhịp chậm này. */
  const SLOW_BEAT = 0.62;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mean = (a, [from, to]) => {
    let sum = 0;
    for (let i = from; i < to; i++) sum += Number.isFinite(a[i]) ? a[i] : 0;
    return sum / (to - from);
  };
  const follower = () => ({ base: 0, peak: 0, since: 9 });

  function createPulse() {
    let low = follower();
    let mid = follower();
    let high = follower();
    let gain = 1;
    let heard = null;
    const p = {
      /** Có nhạc hay không, và sôi động tới đâu (0–1, đổi chậm). */
      playing: false,
      energy: 0,
      /** Số nhịp đã đếm và số giây từ nhịp gần nhất. */
      beats: 0,
      sinceBeat: 9,
      power: 0,
      /** Số tiếng gõ đã đếm; `shimmer` là tiếng cao, 0–1, tắt nhanh. */
      claps: 0,
      shimmer: 0,
      hear,
      step,
      configure,
      quiet,
    };

    function configure(s) {
      const v = Number(s && s.sensitivity);
      gain = clamp(Number.isFinite(v) ? v : 5, 1, 10) / 5;
    }

    function quiet() {
      heard = null;
      p.playing = false;
      p.shimmer = 0;
      low = follower();
      mid = follower();
      high = follower();
    }

    function hear(payload) {
      const bands = payload && Array.isArray(payload.bands) ? payload.bands : null;
      if (!bands || bands.length < 32 || !(payload.level > 0)) return quiet();
      heard = { low: mean(bands, LOW), mid: mean(bands, MID), high: mean(bands, HIGH), level: clamp(payload.level, 0, 1) };
    }

    /**
     * Độ mạnh của tiếng vừa bật lên (0 là không có). Một tiếng phải vượt mức nền, và phải to
     * gần bằng những tiếng mạnh gần đây: nhờ vậy nốt bass xen giữa không bị nhầm thành trống.
     */
    function onset(f, value, dt) {
      const over = value - f.base;
      f.base += over * Math.min(1, dt * (over > 0 ? 3 : 8));
      f.peak *= Math.exp(-dt * 0.35);
      f.since += dt;
      const strong = Math.max(FLOOR / gain, f.peak * 0.6);
      f.peak = Math.max(f.peak, over);
      if (over < strong || f.since < MIN_GAP) return 0;
      f.since = 0;
      return clamp(over / Math.max(0.12, f.peak), 0.5, 1);
    }

    function beat(power) {
      p.beats++;
      p.sinceBeat = 0;
      p.power = power;
    }

    function step(dt) {
      p.sinceBeat += dt;
      p.shimmer *= Math.exp(-dt * 7);
      if (!heard) {
        p.energy *= Math.exp(-dt * 0.9);
        return;
      }
      if (!p.playing) {
        // Khung đầu tiên là mức nền, không phải một cú trống.
        p.playing = true;
        low.base = heard.low;
        mid.base = heard.mid;
        high.base = heard.high;
      }
      const kick = onset(low, heard.low, dt);
      const clap = onset(mid, heard.mid, dt);
      const tick = onset(high, heard.high, dt);
      if (kick) beat(kick);
      else if (p.sinceBeat > SLOW_BEAT * 2 || (p.slow && p.sinceBeat > SLOW_BEAT)) {
        beat(0.45);
        p.slow = true;
      }
      if (kick) p.slow = false;
      if (clap) p.claps++;
      if (tick) p.shimmer = Math.max(p.shimmer, tick);
      const target = clamp(0.35 + (heard.level - 0.35) * 0.9 * gain, 0.25, 1);
      p.energy += (target - p.energy) * Math.min(1, dt * 1.2);
    }

    return p;
  }

  globalThis.NeonPulse = { createPulse };
})();
