// Chín hố golf, theo đơn vị bản vẽ: sân cao 32 đơn vị (bằng taskbar), dài `L` đơn vị tuỳ chỗ có.
// Toạ độ ngang ghi theo tỉ lệ của `L`, còn cỡ của vật cản thì cố định, nên sân nào cũng đánh được.
(function () {
  "use strict";

  const H = 32;
  /** Vách ngoài dày chừng này; bóng lăn trong khoảng từ RIM tới H - RIM. */
  const RIM = 2;
  const MIN_L = 220;
  const MAX_L = 620;

  const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

  // Mỗi hố nhận hàm `at(tỉ lệ)` và trả về phần khác nhau giữa các hố.
  const HOLES = [
    // 1. Hai vách so le: đánh dội hoặc đi hai nhát.
    (at) => ({
      par: 2, start: [at(0.07), 16], cup: [at(0.92), 16],
      walls: [rect(at(0.36), RIM, 3, 15), rect(at(0.64), 15, 3, 15)],
    }),
    // 2. Bẫy cát giữa sân, lối sạch hẹp ở trên.
    (at) => ({
      par: 2, start: [at(0.07), 23], cup: [at(0.91), 23],
      sand: [{ x: at(0.47), y: 21, rx: at(0.15), ry: 9 }],
      walls: [[[at(0.72), H - RIM], [at(0.76), 20], [at(0.76) + 3, 20], [at(0.76) + 3, H - RIM]]],
    }),
    // 3. Cánh quạt trong khe.
    (at) => ({
      par: 2, start: [at(0.07), 16], cup: [at(0.91), 10],
      walls: [rect(at(0.5) - 2, RIM, 4, 7), rect(at(0.5) - 2, 23, 4, 7), rect(at(0.76), RIM, 3, 11)],
      rotors: [{ x: at(0.5), y: 16, r: 6.2, arms: 2, spin: 1.5, phase: 0.4 }],
    }),
    // 4. Hồ nước, chỉ có một cây cầu.
    (at) => ({
      par: 3, start: [at(0.07), 8], cup: [at(0.92), 23],
      water: [{ x: at(0.38), y: RIM, w: at(0.16), h: 9 }, { x: at(0.38), y: 21, w: at(0.16), h: 9 }],
      walls: [rect(at(0.76), 9, 3, 21)],
    }),
    // 5. Dốc nghiêng đẩy bóng về phía mương.
    (at) => ({
      par: 3, start: [at(0.07), 20], cup: [at(0.91), 9],
      slopes: [{ x: at(0.27), y: RIM, w: at(0.34), h: 22, ax: 0, ay: 66 }],
      water: [{ x: at(0.27), y: 24, w: at(0.34), h: 6 }],
      walls: [rect(at(0.76), RIM, 3, 13)],
    }),
    // 6. Trụ nảy.
    (at) => ({
      par: 3, start: [at(0.07), 16], cup: [at(0.92), 16],
      bumpers: [
        { x: at(0.38), y: 9, r: 3.6 }, { x: at(0.46), y: 22, r: 3.6 }, { x: at(0.54), y: 10, r: 3.6 },
        { x: at(0.62), y: 23, r: 3.6 }, { x: at(0.82), y: 16, r: 3.6 },
      ],
    }),
    // 7. Tường kín: chui ống. Ống dưới đưa ngược về đầu sân.
    (at) => ({
      par: 3, start: [at(0.09), 16], cup: [at(0.91), 8],
      walls: [rect(at(0.5), RIM, 4, 28), rect(at(0.74), RIM, 3, 13)],
      pipes: [
        { x: at(0.43), y: 8, out: [at(0.5) + 9, 24], dir: 0 },
        { x: at(0.43), y: 24, out: [at(0.09), 6], dir: 0 },
      ],
    }),
    // 8. Ba cửa trượt.
    (at) => ({
      par: 3, start: [at(0.07), 16], cup: [at(0.92), 16],
      gates: [
        { x: at(0.33), w: 3, h: 17, mid: 16, amp: 5.5, speed: 1.1, phase: 0 },
        { x: at(0.53), w: 3, h: 17, mid: 16, amp: 5.5, speed: 1.5, phase: 2 },
        { x: at(0.73), w: 3, h: 17, mid: 16, amp: 5.5, speed: 1.9, phase: 4 },
      ],
    }),
    // 9. Tổng hợp: lên dốc, cánh quạt, cầu, cửa trượt.
    (at) => ({
      par: 4, start: [at(0.06), 16], cup: [at(0.94), 22],
      slopes: [{ x: at(0.14), y: RIM, w: at(0.12), h: 28, ax: -70, ay: 0 }],
      walls: [rect(at(0.38) - 2, RIM, 4, 7), rect(at(0.38) - 2, 23, 4, 7)],
      rotors: [{ x: at(0.38), y: 16, r: 6.2, arms: 2, spin: -1.3, phase: 0 }],
      water: [{ x: at(0.55), y: RIM, w: at(0.1), h: 9 }, { x: at(0.55), y: 21, w: at(0.1), h: 9 }],
      sand: [{ x: at(0.77), y: 9, rx: at(0.045), ry: 6 }],
      gates: [{ x: at(0.85), w: 3, h: 17, mid: 16, amp: 5.5, speed: 1.3, phase: 1 }],
    }),
  ];

  const COUNT = HOLES.length;
  const clampLength = (n) => Math.min(MAX_L, Math.max(MIN_L, n));

  /** Lật sân theo chiều dọc (bản vẽ sửa đổi B, D, F…). */
  function mirror(c) {
    const y = (v) => H - v;
    const box = (b) => ({ ...b, y: H - b.y - b.h });
    const dot = (d) => ({ ...d, y: y(d.y) });
    return {
      ...c,
      start: [c.start[0], y(c.start[1])],
      cup: [c.cup[0], y(c.cup[1])],
      walls: c.walls.map((p) => p.map(([a, b]) => [a, y(b)])),
      sand: c.sand.map(dot),
      water: c.water.map(box),
      slopes: c.slopes.map((s) => ({ ...box(s), ay: -s.ay })),
      bumpers: c.bumpers.map(dot),
      rotors: c.rotors.map(dot),
      gates: c.gates.map((g) => ({ ...g, mid: y(g.mid) })),
      pipes: c.pipes.map((p) => ({ ...dot(p), out: [p.out[0], y(p.out[1])], dir: -p.dir })),
    };
  }

  /** Sân của hố `index` (0–8), dài `length` đơn vị. */
  function build(index, length, flipped) {
    const L = clampLength(length);
    const c = { L, index, walls: [], sand: [], water: [], slopes: [], bumpers: [], rotors: [], gates: [], pipes: [], ...HOLES[index]((f) => f * L) };
    return flipped ? mirror(c) : c;
  }

  const moving = (c) => c.rotors.length + c.gates.length > 0;
  const gateY = (g, t) => g.mid - g.h / 2 + Math.sin(t * g.speed + g.phase) * g.amp;
  const rotorAngle = (r, t) => r.phase + t * r.spin;

  globalThis.GolfCourse = { H, RIM, COUNT, MIN_L, MAX_L, build, moving, gateY, rotorAngle, clampLength };
})();
