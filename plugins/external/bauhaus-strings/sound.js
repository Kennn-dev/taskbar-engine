// Cao độ và tiếng đàn. Thuần tính toán: không biết host, không biết canvas.
(function () {
  "use strict";
  const RATE = 44100;
  const LENGTH = 2.6; // giây

  /** `root`: nốt MIDI của dây trầm nhất; `steps`: các bậc trong một quãng tám (nửa cung). */
  const TUNINGS = {
    major5: { root: 48, steps: [0, 2, 4, 7, 9] },
    minor5: { root: 45, steps: [0, 3, 5, 7, 10] },
    // Hò Xự Xang Xê Cống = Sol La Đô Rê Mi.
    tranh: { root: 43, steps: [0, 2, 5, 7, 9] },
    hirajoshi: { root: 45, steps: [0, 2, 3, 7, 8] },
    whole: { root: 48, steps: [0, 2, 4, 6, 8, 10] },
    major: { root: 48, steps: [0, 2, 4, 5, 7, 9, 11] },
  };

  const tuningOf = (name) => (Object.hasOwn(TUNINGS, name) ? TUNINGS[name] : TUNINGS.major5);

  function midiOf(name, index, transpose) {
    const t = tuningOf(name);
    const n = t.steps.length;
    return t.root + 12 * Math.floor(index / n) + t.steps[index % n] + (Number(transpose) || 0);
  }
  const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
  const isRoot = (name, index) => index % tuningOf(name).steps.length === 0;

  /** Nhiễu cố định: cùng một dây luôn ra cùng một tiếng. */
  function noise(seed) {
    let s = seed >>> 0 || 1;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 2147483648 - 1;
    };
  }

  /** Karplus–Strong: một vòng nhiễu chạy quanh "dây", mỗi vòng mất bớt tiếng cao. */
  function pluck(freq, { soft, damp, ring }) {
    const out = new Float32Array(Math.round(RATE * LENGTH));
    const period = RATE / freq;
    // Bộ lọc trung bình trễ `damp` mẫu, phần lẻ còn lại do bộ lọc thông tất bù cho đúng cao độ.
    let size = Math.floor(period - damp - 0.1);
    const frac = period - damp - size;
    const c = (1 - frac) / (1 + frac);
    const line = new Float32Array(size);
    const rnd = noise(Math.round(freq * 100));
    let lp = 0;
    for (let i = 0; i < size; i++) line[i] = lp += (rnd() - lp) * (1 - soft);
    // Gảy ở khoảng 1/5 dây: bớt các bồi âm có nút tại đó.
    const pick = Math.max(1, Math.round(size / 5));
    const start = line.slice();
    let mean = 0;
    for (let i = 0; i < size; i++) mean += line[i] = start[i] - start[(i + size - pick) % size];
    for (let i = 0; i < size; i++) line[i] -= mean / size;

    const keep = 10 ** (-3 / (freq * ring)); // còn -60 dB sau `ring` giây
    let prev = 0;
    let apIn = 0;
    let apOut = 0;
    for (let i = 0, p = 0; i < out.length; i++) {
      const x = line[p];
      out[i] = x;
      const y = keep * ((1 - damp) * x + damp * prev);
      prev = x;
      apOut = c * y + apIn - c * apOut;
      apIn = y;
      line[p] = apOut;
      if (++p === size) p = 0;
    }
    return out;
  }

  /** Hộp nhạc: vài bồi âm lệch như thanh kim loại nhỏ. */
  function chime(freq) {
    const out = new Float32Array(Math.round(RATE * LENGTH));
    for (const [ratio, gain, ring] of [[1, 1, 2.2], [2.76, 0.32, 0.7], [5.4, 0.16, 0.25], [8.9, 0.07, 0.1]]) {
      if (freq * ratio > RATE / 2.2) continue;
      const w = (2 * Math.PI * freq * ratio) / RATE;
      const k = 10 ** (-3 / (RATE * ring));
      for (let i = 0, a = gain; i < out.length && a > 1e-4; i++, a *= k) out[i] += a * Math.sin(w * i);
    }
    return out;
  }

  /** Vuốt hai đầu để không nghe tiếng "tách", rồi mới cân âm lượng: tiếng cao tắt nhanh, đỉnh nằm ngay đầu. */
  function finish(s) {
    const head = Math.round(RATE * 0.0015);
    const tail = Math.round(RATE * 0.25);
    let peak = 0;
    for (let i = 0; i < s.length; i++) {
      s[i] *= Math.min(1, i / head, (s.length - 1 - i) / tail);
      peak = Math.max(peak, Math.abs(s[i]));
    }
    const g = peak > 0 ? 0.8 / peak : 0;
    for (let i = 0; i < s.length; i++) s[i] *= g;
    return s;
  }

  function synth(freq, timbre) {
    if (timbre === "box") return finish(chime(freq * 2));
    // Dây trầm ngân lâu hơn dây cao.
    const ring = Math.min(6, 900 / freq + 1);
    return finish(
      timbre === "steel"
        ? pluck(freq, { soft: 0.15, damp: 0.25, ring: ring * 1.6 })
        : pluck(freq, { soft: 0.72, damp: 0.5, ring }),
    );
  }

  /** Giữ sẵn tiếng đã dựng: mỗi dây chỉ dựng một lần cho mỗi cách lên dây. */
  function createVoices() {
    const cache = new Map();
    return {
      get(midi, timbre) {
        const key = `${timbre}:${midi}`;
        let s = cache.get(key);
        if (!s) {
          if (cache.size >= 24) cache.delete(cache.keys().next().value);
          cache.set(key, (s = synth(hz(midi), timbre)));
        }
        return s;
      },
    };
  }

  globalThis.StringSound = { RATE, TUNINGS, midiOf, hz, isRoot, synth, createVoices };
})();
