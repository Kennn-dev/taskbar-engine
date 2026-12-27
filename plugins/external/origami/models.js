// Cách gấp từng con vật: các bước gấp, rồi cách nó rời đi bằng chính các nếp gấp của mình.
(function () {
  "use strict";
  const F = globalThis.OrigamiFold;
  const { sheet, fold, during, still, hinge, lineOf, clamp, ease, mix, at, mul, spin } = F;
  const D = Math.SQRT2; // nửa đường chéo tờ giấy
  const TURN = Math.PI / 4;

  /** Chạy hết các bước để có hình của mọi giai đoạn; làm một lần cho mỗi con vật. */
  function compile(start, steps) {
    let facets = start;
    const phases = [];
    for (const step of steps) {
      if (step.custom) {
        phases.push({ time: step.time, note: step.note, shape: step.custom, from: null, to: null });
        if (step.gives) facets = step.gives();
        continue;
      }
      if (step.turn) {
        const before = facets;
        const c = step.about ?? [0, 0];
        facets = facets.map((f) => ({ ...f, m: mul(spin(step.turn, c), f.m) }));
        phases.push({
          time: step.time ?? 0.6,
          shape: (t) => still(before.map((f) => ({ ...f, m: mul(spin(step.turn * ease(t), c), f.m) }))),
        });
        continue;
      }
      const done = fold(facets, step);
      facets = done.after;
      phases.push({ time: step.time ?? (step.undo ? 1.3 : 1), shape: (t) => during(done, step, t) });
    }
    return { phases, facets };
  }

  /** Cử động một nhóm mảnh của con vật đã gấp xong. */
  function pose(parts, moves) {
    return parts.map((f) => {
      let pts = f.pts;
      let z = f.z;
      let up = f.up;
      for (const m of moves) {
        if (!f.tags.includes(m.tag) || (m.not && f.tags.includes(m.not)) || (m.need && !f.tags.includes(m.need))) continue;
        if (m.line) {
          pts = pts.map((q) => hinge(q, m.line, m.angle, m.dir));
          if (Math.cos(m.angle) < 0) up = !up;
          z = m.dir * 500 + z * (Math.cos(m.angle) < 0 ? -1 : 1);
        } else {
          const r = spin(m.angle, m.pivot);
          pts = pts.map((q) => [...at(r, q), q[2] || 0]);
        }
      }
      return { pts, up, z };
    });
  }

  // ---- Hạc -------------------------------------------------------------------------------
  // Gấp chụm thành hình vuông nhỏ rồi mở cánh hoa (petal fold) hai mặt. Vị trí mọi đỉnh tính
  // bằng công thức kín nên trong lúc gấp không mảnh nào bị kéo giãn.

  const A = Math.SQRT1_2;
  const Q = D - 1; // khoảng từ tâm tới nếp ngang của cánh hoa
  const PAPER = {
    C: [0, 0], K1: [0, D], K2: [-D, 0], K3: [0, -D], K4: [D, 0],
    Ma: [-A, A], Mb: [A, A], Mc: [A, -A], Md: [-A, -A],
    Pa: [-Q, Q], Pb: [Q, Q], Pc: [Q, -Q], Pd: [-Q, -Q],
  };
  /** Mảnh theo tên đỉnh, kèm thứ tự lớp trước và sau khi mở cánh hoa. */
  const CRANE = [
    ["Pa Ma K1", 7.9, 9, "wing1"], ["Pb Mb K1", 7.9, 9, "wing1"], ["Pa Pb K1", 8, 8, "wing1"], ["C Pa Pb", 8, 5, "body"],
    ["Pa Ma K2", 4, 6, "neck"], ["Pb Mb K4", 4, 6, "tail"], ["C Pa K2", 4, 4, "neck"], ["C Pb K4", 4, 4, "tail"],
    ["C Pd K2", -4, -4, "neck"], ["C Pc K4", -4, -4, "tail"], ["Pd Md K2", -4, -6, "neck"], ["Pc Mc K4", -4, -6, "tail"],
    ["C Pd Pc", -8, -5, "body"], ["Pd Pc K3", -8, -8, "wing2"], ["Pd Md K3", -7.9, -9, "wing2"], ["Pc Mc K3", -7.9, -9, "wing2"],
  ].map(([v, z0, z1, tag]) => ({ v: v.split(" "), z0, z1, tag }));

  /** Đỉnh khi gấp chụm: `c` từ 0 (tờ phẳng, nhìn từ trên xuống) tới 1 (hình vuông nhỏ). */
  function gather(c) {
    const phi = (c * Math.PI) / 2;
    const psi = 2 * Math.atan(Math.sin(phi));
    const tilt = (1 - c) * (Math.PI / 2);
    // Trong không gian: x ngang, h cao xuống, d về phía người xem. Rồi ngả máy nhìn.
    const see = ([x, h, d]) => [x, h * Math.cos(tilt) + d * Math.sin(tilt), d * Math.cos(tilt) - h * Math.sin(tilt)];
    const front = (r, x) => see([x, r * Math.sin(phi), r * Math.cos(phi)]);
    const back = (r, x) => see([x, r * Math.sin(phi), -r * Math.cos(phi)]);
    const side = (s) => see([s * D * Math.cos(psi), D * Math.sin(psi), 0]);
    return {
      C: see([0, 0, 0]), K1: front(D, 0), K3: back(D, 0), K2: side(-1), K4: side(1),
      Ma: front(A, -A), Mb: front(A, A), Mc: back(A, A), Md: back(A, -A),
      Pa: front(Q, -Q), Pb: front(Q, Q), Pc: back(Q, Q), Pd: back(Q, -Q),
    };
  }
  /** Đỉnh khi mở cánh hoa mặt trước (t1) và mặt sau (t2). */
  function petal(t1, t2) {
    const v = gather(1);
    const lift = (t, dir, k, m1, m2) => {
      const a = t * Math.PI;
      const c = Math.cos(a / 2);
      const m = (2 * c) / (1 + (c * c) / (Q * Q));
      const x = (m * c) / Q;
      v[k] = [0, Q + Math.cos(a), dir * Math.sin(a)];
      v[m1] = [-x, Q + m * c, dir * m * Math.sin(a / 2)];
      v[m2] = [x, Q + m * c, dir * m * Math.sin(a / 2)];
    };
    lift(t1, 1, "K1", "Ma", "Mb");
    lift(t2, -1, "K3", "Md", "Mc");
    return v;
  }
  const signed = (p) => (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]);
  function craneShape(v, layer) {
    return CRANE.map((f) => {
      const pts = f.v.map((n) => v[n]);
      const up = signed(pts) * signed(f.v.map((n) => PAPER[n])) >= 0;
      const deep = pts.reduce((s, p) => s + (p[2] || 0), 0) / 3;
      return { pts, up, z: deep * 100 + layer(f) };
    });
  }
  /** Đổi các tam giác đã gấp phẳng thành mảnh cho bộ máy gấp thường. */
  function birdBase() {
    const v = petal(1, 1);
    return CRANE.map((f) => {
      const p = f.v.map((n) => PAPER[n]);
      const q = f.v.map((n) => v[n]);
      const s = signed(p);
      const col = (i) => {
        const [a, b, c] = q.map((r) => r[i]);
        const ax = ((b - a) * (p[2][1] - p[0][1]) - (c - a) * (p[1][1] - p[0][1])) / s;
        const ay = ((c - a) * (p[1][0] - p[0][0]) - (b - a) * (p[2][0] - p[0][0])) / s;
        return [ax, ay, a - ax * p[0][0] - ay * p[0][1]];
      };
      const [x, y] = [col(0), col(1)];
      const m = [x[0], y[0], x[1], y[1], x[2], y[2]];
      return { p, m, up: signed(q) * s >= 0, z: f.z1, tags: [f.tag] };
    });
  }
  /** Nếp đi qua `o` để một mũi giấy đang chĩa về hướng `from` quay sang hướng `to`: đường phân giác. */
  function towards(o, from, to) {
    const x = from[0] + to[0];
    const y = from[1] + to[1];
    const n = Math.hypot(x, y);
    return [o, [o[0] + x / n, o[1] + y / n]];
  }
  // Gấp thon: mép dưới hai bên vào giữa, cả chồng lớp trước rồi cả chồng lớp sau.
  const THIN = Math.tan(Math.PI / 16);
  const thin = (s, dir) => ({
    line: [[0, D], [-s * THIN * D, 0]], side: [-s, Q], dir, who: (f) => f.z * dir > 0, time: 0.6, into: dir > 0 ? "over" : "under",
  });
  const NECK = [-0.72, -0.69];
  const TAIL = [0.88, -0.47];
  const WAIST = [0, 0.5];
  const HEAD = [WAIST[0] + NECK[0] * 0.62, WAIST[1] + NECK[1] * 0.62];
  const crane = {
    id: "crane",
    size: 21,
    face: -1,
    start: () => sheet(true, TURN),
    steps: [
      { line: [[-D, 0], [D, 0]], side: [0, 1], undo: true },
      { line: [[0, -D], [0, D]], side: [1, 0], undo: true },
      { time: 1.7, custom: (t) => craneShape(gather(ease(t)), (f) => f.z0) },
      { time: 1.3, custom: (t) => craneShape(petal(ease(t), 0), (f) => mix(f.z0, f.z1, f.z0 > 0 && t > 0.5 ? 1 : 0)) },
      { time: 1.1, custom: (t) => craneShape(petal(1, ease(t)), (f) => (f.z0 > 0 || t > 0.5 ? f.z1 : f.z0)), gives: birdBase },
      thin(1, 1), thin(-1, 1), thin(1, -1), thin(-1, -1),
      { line: towards(WAIST, [0, 1], NECK), side: [0, 1.2], who: (f) => f.tags.includes("neck"), swing: WAIST, into: "in", time: 0.9, tag: "nape" },
      { line: towards(WAIST, [0, 1], TAIL), side: [0, 1.2], who: (f) => f.tags.includes("tail"), swing: WAIST, into: "in", time: 0.9 },
      { line: towards(HEAD, NECK, [-0.85, 0.5]), side: [-2, -0.6], who: (f) => f.tags.includes("nape"), swing: HEAD, into: "in", time: 0.7, tag: "head" },
    ],
    leave: "fly",
    act(parts, s) {
      const l = lineOf([[-1, 0.36], [1, 0.36]], [0, -1]);
      const beat = s.beat; // 0: cánh dựng, lớn dần: cánh hạ xuống
      return pose(parts, [
        { tag: "wing1", line: l, angle: beat, dir: 1 },
        { tag: "wing2", line: l, angle: beat * 0.92, dir: -1 },
        { tag: "head", pivot: HEAD, angle: s.nod },
      ]);
    },
  };

  // ---- Bướm -------------------------------------------------------------------------------

  const wingLine = (s) => [[s * 0.05, 1], [s * 0.05, -1]];
  const wingBack = (s) => [[s * -0.0, 0.62], [s * -0.27, -0.4]];
  const butterfly = {
    id: "butterfly",
    size: 20,
    face: 1,
    start: () => sheet(false, TURN),
    steps: [
      { line: [[0, -D], [0, D]], side: [1, 0], undo: true },
      { line: [[-D, 0], [D, 0]], side: [0, -1] },
      { line: [[-1, 0.6], [1, 0.6]], side: [0, 1], time: 1.1, tag: "tip" },
      { line: wingLine(1), side: [1, 0], tag: "right", time: 0.8 },
      { line: wingBack(1), side: [-1, 0.2], who: (f) => f.tags.includes("right"), time: 0.8, tag: "right2" },
      { line: wingLine(-1), side: [-1, 0], who: (f) => !f.tags.includes("right"), tag: "left", time: 0.8 },
      { line: wingBack(-1), side: [1, 0.2], who: (f) => f.tags.includes("left"), time: 0.8, tag: "left2" },
    ],
    leave: "flutter",
    act(parts, s) {
      return pose(parts, [
        { tag: "right2", line: lineOf(wingBack(1), [1, 0]), angle: s.beat, dir: 1 },
        { tag: "left2", line: lineOf(wingBack(-1), [-1, 0]), angle: s.beat, dir: 1 },
      ]);
    },
  };

  // ---- Thỏ ----------------------------------------------------------------------------------

  const T8 = Math.tan(Math.PI / 8);
  const EAR = [-0.5, 0];
  const EAR2 = at(spin(-TURN / 2), EAR);
  const rabbit = {
    id: "rabbit",
    size: 17,
    face: -1,
    start: () => sheet(false, TURN),
    steps: [
      { line: [[-D, 0], [D, 0]], side: [0, 1], undo: true },
      { line: [[-D, 0], [0, -D * T8]], side: [0, -D], time: 0.9 },
      { line: [[-D, 0], [0, D * T8]], side: [0, D], time: 0.9 },
      { line: [[0.62, -1], [0.62, 1]], side: [D, 0], time: 0.8, tag: "tail" },
      { line: [[0.36, -1], [0.36, 1]], side: [0, 0], who: (f) => f.tags.includes("tail"), time: 0.7 },
      { line: [[-2, 0], [2, 0]], side: [0, -1], dir: -1, time: 1.1, tag: "far" },
      { line: towards(EAR, [-1, 0], [0.8, -0.6]), side: [-2, 0], swing: EAR, into: "over", time: 0.9, tag: "ear" },
      { turn: -TURN / 2, time: 0.5 },
    ],
    leave: "hop",
    // Hai lớp giấy ở mũi thành hai tai: tai trong bật trễ hơn tai ngoài một chút.
    act: (parts, s) =>
      pose(parts, [
        { tag: "ear", not: "far", pivot: EAR2, angle: s.ear },
        { tag: "ear", need: "far", pivot: EAR2, angle: s.ear2 },
      ]),
  };

  // ---- Chim cánh cụt --------------------------------------------------------------------------

  const NOSE = [0, -0.92];
  const penguin = {
    id: "penguin",
    size: 17,
    face: 1,
    start: () => sheet(false, TURN),
    steps: [
      { line: [[0, -D], [0, D]], side: [1, 0], undo: true },
      { line: [[0, -D], [0.96, 0.6]], side: [D, 0], time: 0.9, tag: "flip" },
      { line: [[0, -D], [-0.96, 0.6]], side: [-D, 0], time: 0.9, tag: "flip" },
      { line: [[-1, 0.8], [1, 0.8]], side: [0, D], dir: -1, time: 0.8 },
      { line: [[0, -2], [0, 2]], side: [1, 0], dir: -1, time: 1.1, tag: "far" },
      { line: towards(NOSE, [0, -1], [0.97, 0.22]), side: [0, -2], swing: NOSE, into: "over", time: 0.8, tag: "head" },
    ],
    leave: "waddle",
    act: (parts, s) =>
      pose(parts, [
        { tag: "head", pivot: NOSE, angle: s.nod },
        // Hai vạt áo hé ra khỏi thân như đôi cánh cụt.
        { tag: "flip", not: "head", line: lineOf([[0, -D], [-0.96, 0.6]], [-D, 0]), angle: -s.flap, dir: 1 },
      ]),
  };

  // ---- Sâu đo ------------------------------------------------------------------------------------
  // Dải giấy gấp quạt: mỗi đốt là một mặt phẳng cứng, sâu đi bằng cách co rồi duỗi các nếp.

  const JOINTS = 8;
  const JOINT = 0.2;
  const HALF = 0.25;
  /** `bend(i)` là góc dốc của đốt thứ i, `eye` là độ cao máy nhìn (90° là nhìn thẳng mặt giấy). */
  function strip(bend, eye, head = 0) {
    const se = Math.sin(eye);
    const ce = Math.cos(eye);
    const see = (x, h, v) => [x, HALF + v * se - h * ce, v * ce + h * se];
    const out = [];
    let x = -1;
    let h = 0;
    for (let i = 0; i <= JOINTS; i++) {
      const last = i === JOINTS;
      const a = last ? head : (i % 2 ? -1 : 1) * bend(i);
      const w = last ? 0.4 : JOINT;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const pt = (d, v) => see(x + d * c, h + d * s, v);
      out.push({
        pts: last ? [pt(0, -HALF), pt(w - HALF, -HALF), pt(w, 0), pt(w - HALF, HALF), pt(0, HALF)] : [pt(0, -HALF), pt(w, -HALF), pt(w, HALF), pt(0, HALF)],
        up: true,
        z: i, // đốt gần đầu nằm trên
      });
      x += w * c;
      h += w * s;
    }
    return out;
  }
  const LOOK = 0.62;
  const caterpillar = {
    id: "caterpillar",
    size: 24,
    face: 1,
    start: () => sheet(false),
    steps: [
      { line: [[-1, -0.5], [1, -0.5]], side: [0, -1], time: 0.8 },
      { line: [[-1, 0.5], [1, 0.5]], side: [0, 1], time: 0.8 },
      { line: [[-1, 0], [1, 0]], side: [0, -1], dir: -1, time: 0.9 },
      { line: [[1 - HALF, 0], [1, HALF]], side: [1, 0], time: 0.6 },
      { line: [[1 - HALF, 2 * HALF], [1, HALF]], side: [1, 0.5], time: 0.6 },
      { time: 1.8, custom: (t) => strip((i) => 0.85 * ease(t * 2.2 - i * 0.13), mix(Math.PI / 2, LOOK, ease(t * 1.4)), 0.35 * ease(t * 2 - 1)) },
    ],
    leave: "inch",
    act: (parts, s) => strip((i) => clamp(s.bend + 0.28 * Math.sin(s.wave - i * 0.8), 0.12, 1.25), LOOK, s.head),
  };

  globalThis.OrigamiModels = { compile, pose, crane, butterfly, rabbit, penguin, caterpillar, gather, petal, PAPER, CRANE, LIST: [crane, rabbit, butterfly, penguin, caterpillar] };
})();
