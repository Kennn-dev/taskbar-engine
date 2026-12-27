// Bộ máy gấp giấy. Tờ giấy là một danh sách mảnh phẳng; mỗi lần gấp cắt các mảnh theo một đường
// rồi lật phần bên kia đường đó qua nếp. Mỗi mảnh giữ nguyên kích thước, nên sau mỗi bước nếp hằn
// nằm đúng chỗ như trên giấy thật. Chỉ lúc đang gấp lộn (`swing`) hình mới là phỏng theo. Trục y hướng xuống, trục z hướng về người xem.
(function () {
  "use strict";

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
  const mix = (a, b, t) => a + (b - a) * t;

  // Phép dời hình [a, b, c, d, e, f]: x' = ax + cy + e, y' = bx + dy + f.
  const ID = [1, 0, 0, 1, 0, 0];
  const at = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
  const mul = (m, n) => [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ];
  const spin = (a, p = [0, 0]) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [c, s, -s, c, p[0] - c * p[0] + s * p[1], p[1] - s * p[0] - c * p[1]];
  };
  /** Đường thẳng qua hai điểm, `side` cho biết phía nào được lật. */
  function lineOf([p, q], side) {
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const u = [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
    let n = [-u[1], u[0]];
    if (side && (side[0] - p[0]) * n[0] + (side[1] - p[1]) * n[1] < 0) n = [-n[0], -n[1]];
    return { p, u, n };
  }
  const away = (l, q) => (q[0] - l.p[0]) * l.n[0] + (q[1] - l.p[1]) * l.n[1];
  /** Đối xứng qua đường thẳng. */
  function mirror(l) {
    const [x, y] = l.n;
    const d = l.p[0] * x + l.p[1] * y;
    return [1 - 2 * x * x, -2 * x * y, -2 * x * y, 1 - 2 * y * y, 2 * d * x, 2 * d * y];
  }
  const middle = (pts) => pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]);

  /** Cắt đa giác lồi theo đường thẳng. Trả về [phần đứng yên, phần được lật]. */
  function cut(poly, value) {
    const keep = [];
    const move = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const va = value(a);
      const vb = value(b);
      if (va <= 1e-6) keep.push(a);
      if (va >= -1e-6) move.push(a);
      if ((va > 1e-6 && vb < -1e-6) || (va < -1e-6 && vb > 1e-6)) {
        const t = va / (va - vb);
        const c = [mix(a[0], b[0], t), mix(a[1], b[1], t)];
        keep.push(c);
        move.push(c);
      }
    });
    const area = (q) => Math.abs(q.reduce((s, p, i) => s + p[0] * q[(i + 1) % q.length][1] - p[1] * q[(i + 1) % q.length][0], 0)) / 2;
    return [keep.length > 2 && area(keep) > 1e-6 ? keep : null, move.length > 2 && area(move) > 1e-6 ? move : null];
  }

  /** Tờ giấy vuông cạnh 2, mặt màu quay về người xem khi `up`. */
  const sheet = (up = true, turn = 0) => [{ p: [[-1, -1], [1, -1], [1, 1], [-1, 1]], m: spin(turn), up, z: 0, tags: [] }];

  /**
   * Một bước gấp: `line` là nếp, `side` là một điểm bên phần được lật.
   * - `dir` 1: lật về phía người xem, -1: lật ra sau.
   * - `who`: chỉ lật những mảnh này (mặc định: mọi lớp).
   * - `swing`: gấp lộn (đầu, đuôi): phần được lật xoay trong mặt phẳng thay vì lật qua người xem.
   * - `undo`: gấp rồi mở ra, chỉ để lại nếp hằn.
   * - `into`: thứ tự lớp sau khi gấp, "over" (trên cùng), "under" (dưới cùng) hoặc "in" (kẹp giữa).
   */
  function fold(facets, step) {
    const l = lineOf(step.line, step.side);
    const flip = mirror(l);
    const out = [];
    for (const f of facets) {
      const mid = middle(f.p.map((q) => at(f.m, q)));
      const [keep, move] = !step.who || step.who(f, mid) ? cut(f.p, (q) => away(l, at(f.m, q))) : [f.p, null];
      if (keep) out.push({ ...f, p: keep, moves: false });
      if (move) out.push({ ...f, p: move, moves: true, tags: step.tag ? [...f.tags, step.tag] : f.tags });
    }
    const zs = out.map((f) => f.z);
    const top = Math.max(...zs);
    const low = Math.min(...zs);
    const into = step.into ?? (step.dir === -1 ? "under" : "over");
    const after = out.map(({ moves, ...f }) => {
      if (!moves || step.undo) return f;
      // Lật cả chồng thì lớp trên cùng thành lớp dưới cùng.
      const z = into === "over" ? 2 * top + 1 - f.z : into === "under" ? 2 * low - 1 - f.z : -f.z;
      return { ...f, m: mul(flip, f.m), up: !f.up, z };
    });
    return { line: l, before: out, after };
  }

  /** Xoay một điểm quanh nếp gấp một góc `a`, ra khỏi mặt phẳng về phía `dir`. */
  function hinge(q, l, a, dir) {
    const w = away(l, q);
    const c = w * (Math.cos(a) - 1);
    return [q[0] + l.n[0] * c, q[1] + l.n[1] * c, (q[2] || 0) + dir * w * Math.sin(a)];
  }

  /** Hình giữa chừng của một bước gấp, `t` từ 0 tới 1. */
  function during(done, step, t) {
    const l = done.line;
    const k = step.undo ? Math.sin(clamp(t) * Math.PI) * 0.86 : ease(t);
    const a = k * Math.PI;
    const dir = step.dir ?? 1;
    return done.before.map((f, i) => {
      const flat = f.p.map((q) => at(f.m, q));
      if (!f.moves) return { pts: flat, up: f.up, z: f.z };
      if (step.swing) {
        // Gấp lộn: mỗi điểm giữ khoảng cách tới chốt, góc so với nếp đổi dấu dần.
        const o = step.swing;
        const base = Math.atan2(l.u[1], l.u[0]);
        const pts = flat.map((q) => {
          const r = Math.hypot(q[0] - o[0], q[1] - o[1]);
          let g = Math.atan2(q[1] - o[1], q[0] - o[0]) - base;
          g = Math.atan2(Math.sin(g), Math.cos(g));
          if (Math.abs(g) > Math.PI / 2) g -= Math.sign(g) * Math.PI;
          const s = Math.cos(Math.atan2(q[1] - o[1], q[0] - o[0]) - base) < 0 ? -1 : 1;
          const h = base + g * (1 - 2 * k);
          return [o[0] + s * r * Math.cos(h), o[1] + s * r * Math.sin(h), Math.sin(a) * 0.12 * (f.z >= 0 ? 1 : -1)];
        });
        return { pts, up: k < 0.5 ? f.up : !f.up, z: k < 0.5 ? f.z : done.after[i].z };
      }
      const z = dir * (1000 - dir * f.z) * (k > 0 ? 1 : 0) || f.z;
      return { pts: flat.map((q) => hinge(q, l, a, dir)), up: k < 0.5 ? f.up : !f.up, z: k > 0.5 ? dir * 1000 - f.z : z };
    });
  }

  /** Mảnh đứng yên của một trạng thái đã gấp xong. */
  const still = (facets) => facets.map((f) => ({ pts: f.p.map((q) => at(f.m, q)), up: f.up, z: f.z, tags: f.tags }));

  globalThis.OrigamiFold = { ID, at, mul, spin, lineOf, away, mirror, middle, cut, sheet, fold, during, hinge, still, clamp, ease, mix };
})();
