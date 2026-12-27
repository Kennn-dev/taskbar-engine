// Mực nổi trên mặt nước. Mỗi giọt là một vùng có viền: giọt mới đẩy các giọt cũ dạt ra mà diện tích
// không đổi, còn dòng nước (lưới vận tốc nhỏ) cuốn các viền theo tay chải. Không DOM, không đồng hồ.
(function () {
  "use strict";

  const D = 28; // bề sâu mặt nước, ô
  const CELL = 2;
  const MAX_DROPS = 70;
  const MAX_POINTS = 9000;
  const LONG = 1.5;
  const SHORT = 0.42;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  /** Dòng nước trong khay dài L: lưới ô 2, tường bốn phía. */
  function createFlow(L) {
    const nx = Math.max(4, Math.ceil(L / CELL));
    const ny = D / CELL;
    const n = nx * ny;
    let u = new Float32Array(n);
    let v = new Float32Array(n);
    let u2 = new Float32Array(n);
    let v2 = new Float32Array(n);
    const p = new Float32Array(n);
    const div = new Float32Array(n);
    let speed = 0;
    let clock = 0;
    let drift = 0;

    function sample(f, x, y) {
      const gx = clamp(x / CELL - 0.5, 0, nx - 1.001);
      const gy = clamp(y / CELL - 0.5, 0, ny - 1.001);
      const i = Math.floor(gx);
      const j = Math.floor(gy);
      const a = gx - i;
      const b = gy - j;
      const k = j * nx + i;
      return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + nx] * (1 - a) + f[k + nx + 1] * a) * b;
    }

    /** Đẩy nước ở quanh (x, y) theo vận tốc (vx, vy). */
    function push(x, y, vx, vy, radius = 3) {
      const r = radius * 2;
      for (let j = Math.max(0, Math.floor((y - r) / CELL)); j <= Math.min(ny - 1, (y + r) / CELL); j++)
        for (let i = Math.max(0, Math.floor((x - r) / CELL)); i <= Math.min(nx - 1, (x + r) / CELL); i++) {
          const dx = (i + 0.5) * CELL - x;
          const dy = (j + 0.5) * CELL - y;
          const w = Math.exp(-(dx * dx + dy * dy) / (radius * radius));
          const k = j * nx + i;
          u[k] += (vx - u[k]) * w;
          v[k] += (vy - v[k]) * w;
        }
      speed = Math.max(speed, Math.hypot(vx, vy));
    }

    /** Nước không nén được: khử chỗ dồn và chỗ hụt. */
    function project() {
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const k = j * nx + i;
          div[k] = 0.5 * ((i < nx - 1 ? u[k + 1] : -u[k]) - (i ? u[k - 1] : -u[k]) + (j < ny - 1 ? v[k + nx] : -v[k]) - (j ? v[k - nx] : -v[k]));
          p[k] = 0;
        }
      for (let it = 0; it < 14; it++)
        for (let j = 0; j < ny; j++)
          for (let i = 0; i < nx; i++) {
            const k = j * nx + i;
            p[k] = ((i ? p[k - 1] : p[k]) + (i < nx - 1 ? p[k + 1] : p[k]) + (j ? p[k - nx] : p[k]) + (j < ny - 1 ? p[k + nx] : p[k]) - div[k]) / 4;
          }
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const k = j * nx + i;
          u[k] -= 0.5 * ((i < nx - 1 ? p[k + 1] : p[k]) - (i ? p[k - 1] : p[k]));
          v[k] -= 0.5 * ((j < ny - 1 ? p[k + nx] : p[k]) - (j ? p[k - nx] : p[k]));
        }
    }

    function step(dt) {
      clock += dt * (0.4 + drift * 0.6);
      if (speed < 0.12) {
        if (speed) {
          u.fill(0);
          v.fill(0);
          speed = 0;
        }
        return;
      }
      const damp = Math.exp(-dt * 1.15);
      let top = 0;
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const k = j * nx + i;
          const x = (i + 0.5) * CELL - u[k] * dt;
          const y = (j + 0.5) * CELL - v[k] * dt;
          u2[k] = sample(u, x, y) * damp;
          v2[k] = sample(v, x, y) * damp;
        }
      [u, u2, v, v2] = [u2, u, v2, v];
      project();
      for (let k = 0; k < n; k++) top = Math.max(top, Math.abs(u[k]) + Math.abs(v[k]));
      speed = top;
    }

    /** Vận tốc tại một điểm: tay chải cộng dòng chảy lững lờ (tính thẳng bằng công thức, chạm tường thì bằng 0). */
    function at(x, y, out) {
      let a = 0;
      let b = 0;
      if (speed) {
        a = sample(u, x, y);
        b = sample(v, x, y);
      }
      if (drift > 0) {
        const s = Math.PI / D;
        const wy = Math.sin(s * clamp(y, 0, D));
        const cy = s * Math.cos(s * clamp(y, 0, D));
        const f = drift * 2.4;
        const q1 = x * 0.055 + clock * 0.31;
        const q2 = x * 0.13 - clock * 0.23;
        a += f * cy * (4 * Math.sin(q1) + 2.2 * Math.sin(q2));
        b -= f * wy * (4 * 0.055 * Math.cos(q1) + 2.2 * 0.13 * Math.cos(q2));
      }
      out[0] = a;
      out[1] = b;
    }

    return {
      push, step, at, nx, ny,
      set drift(k) { drift = k; },
      get speed() { return speed; },
      get divergence() {
        let sum = 0;
        for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
          const k = j * nx + i;
          sum += Math.abs(u[k + 1] - u[k - 1] + v[k + nx] - v[k - nx]);
        }
        return sum / n;
      },
    };
  }

  /** Giọt loang thêm `area`/π: mọi điểm khác dạt ra vừa đủ chỗ. */
  function swell(drops, x, y, area) {
    for (const d of drops)
      for (let i = 0; i < d.p.length; i += 2) {
        const dx = d.p[i] - x;
        const dy = d.p[i + 1] - y;
        const k = Math.sqrt(1 + area / Math.max(1e-4, dx * dx + dy * dy));
        d.p[i] = x + dx * k;
        d.p[i + 1] = y + dy * k;
      }
  }

  function area(p) {
    let s = 0;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) s += p[j] * p[i + 1] - p[i] * p[j + 1];
    return Math.abs(s / 2);
  }

  function createWater(L) {
    let flow = createFlow(L);
    let drops = [];
    let growing = [];
    let count = 0;
    const vel = [0, 0];

    /** Nhỏ một giọt bán kính cuối `r`; `ink` là số thứ tự màu, -1 là nước trong. */
    function drip(x, y, r, ink) {
      const cx = clamp(x, 0.5, L - 0.5);
      const cy = clamp(y, 0.5, D - 0.5);
      const r0 = 0.5;
      const n = 20;
      swell(drops, cx, cy, r0 * r0);
      const p = [];
      for (let i = 0; i < n; i++) p.push(cx + Math.cos((i / n) * Math.PI * 2) * r0, cy + Math.sin((i / n) * Math.PI * 2) * r0);
      drops.push({ ink, p });
      growing.push({ x: cx, y: cy, left: r * r - r0 * r0, r2: r * r });
      if (drops.length > MAX_DROPS) drops.shift();
    }

    function resample(d, k) {
      const { p } = d;
      const out = [];
      const [long, short] = [LONG * k, SHORT * k];
      let [px, py] = [p[p.length - 2], p[p.length - 1]];
      for (let i = 0; i < p.length; i += 2) {
        const [x, y] = [p[i], p[i + 1]];
        const len = Math.hypot(x - px, y - py);
        if (len < short) continue;
        const cuts = Math.min(24, Math.floor(len / long));
        for (let c = 1; c <= cuts; c++) out.push(px + ((x - px) * c) / (cuts + 1), py + ((y - py) * c) / (cuts + 1));
        out.push(x, y);
        px = x;
        py = y;
      }
      d.p = out;
    }

    function step(dt) {
      flow.step(dt);
      for (const g of growing) {
        flow.at(g.x, g.y, vel);
        g.x = clamp(g.x + vel[0] * dt, 0.5, L - 0.5);
        g.y = clamp(g.y + vel[1] * dt, 0.5, D - 0.5);
        const add = Math.min(g.left, Math.max(g.left * 5, g.r2 * 0.25) * dt);
        g.left -= add;
        swell(drops, g.x, g.y, add);
      }
      growing = growing.filter((g) => g.left > 1e-3);
      count = 0;
      for (const d of drops) {
        const { p } = d;
        for (let i = 0; i < p.length; i += 2) {
          const [x, y] = [p[i], p[i + 1]];
          // Ngoài khay thì đứng yên: phần đó đã bị thành khay che.
          if (x < -2 || x > L + 2 || y < -2 || y > D + 2) continue;
          flow.at(x, y, vel);
          // Nước chỉ trôi lững lờ thì một lần tính là đủ mịn.
          if (flow.speed) flow.at(x + vel[0] * dt * 0.5, y + vel[1] * dt * 0.5, vel);
          p[i] = x + vel[0] * dt;
          p[i + 1] = y + vel[1] * dt;
        }
        count += p.length / 2;
      }
      // Càng nhiều điểm thì nét càng được phép thô hơn, để máy không mệt dần theo tay chải.
      const k = count > MAX_POINTS * 0.5 ? Math.min(6, 1 + ((count - MAX_POINTS * 0.5) / MAX_POINTS) * 4) : 1;
      for (const d of drops) resample(d, k);
      drops = drops.filter((d) => {
        if (d.p.length < 6) return false;
        for (let i = 0; i < d.p.length; i += 2) if (d.p[i] > 0 && d.p[i] < L && d.p[i + 1] > 0 && d.p[i + 1] < D) return true;
        // Viền nằm ngoài hết nhưng vẫn có thể trùm cả khay.
        return area(d.p) > L * D;
      });
      return growing.length > 0 || flow.speed > 0;
    }

    /** Chải: `teeth` răng dàn ngang hướng kéo. */
    function comb(x, y, vx, vy, teeth = 1, power = 1) {
      const len = Math.hypot(vx, vy);
      if (len < 0.01) return;
      const k = (Math.min(len, 160) / len) * power;
      const gap = 7;
      for (let i = 0; i < teeth; i++) {
        const o = (i - (teeth - 1) / 2) * gap;
        const [tx, ty] = [x - (vy / len) * o, y + (vx / len) * o];
        if (ty > -2 && ty < D + 2) flow.push(tx, ty, vx * k, vy * k, teeth > 1 ? 1.9 : 2.7);
      }
    }

    function pack() {
      return drops.map((d) => {
        const c = { p: d.p.slice() };
        resample(c, Math.max(2, (count * 2) / 3000));
        return [d.ink, c.p.map((q) => Math.round(q * 10))];
      }).filter(([, p]) => p.length >= 6);
    }

    function unpack(v, inks) {
      if (!Array.isArray(v)) return false;
      const ok = v.length <= MAX_DROPS && v.every((d) => Array.isArray(d) && Number.isInteger(d[0]) && d[0] >= -1 && d[0] < inks && Array.isArray(d[1]) && d[1].length >= 6 && d[1].length % 2 === 0 && d[1].length < 20000 && d[1].every((q) => typeof q === "number" && Number.isFinite(q)));
      if (ok) drops = v.map(([ink, p]) => ({ ink, p: p.map((q) => q / 10) }));
      return ok;
    }

    return {
      drip, step, comb, pack, unpack,
      clear() {
        drops = [];
        growing = [];
      },
      /** Khay đổi bề dài: mực giữ nguyên chỗ, phần dư ra ngoài thì trôi mất. */
      resize(next) {
        L = next;
        flow = createFlow(L);
      },
      set drift(k) { flow.drift = k; },
      get drops() { return drops; },
      get busy() { return growing.length > 0 || flow.speed > 0; },
      get points() { return count; },
      get flow() { return flow; },
      get length() { return L; },
    };
  }

  globalThis.MarbleInk = { createWater, createFlow, area, D, MAX_DROPS, MAX_POINTS };
})();
