// Đối thủ máy. Nghĩ từng chút một: mỗi lần gọi `step` xét xong một nước, để không nhịp vẽ nào bị nghẽn.
(function () {
  "use strict";
  const { moves, play, score } = globalThis.QuanRules;

  // Dễ: hay đi bừa. Vừa: tham ăn trước mắt. Khó: tính trước năm nước.
  const LEVELS = { easy: { depth: 1, slip: 0.55 }, medium: { depth: 2, slip: 0.1 }, hard: { depth: 5, slip: 0 } };

  /** Lợi thế của `side`: điểm đã ăn, cộng chút giá trị cho dân đang nằm ở nhà. */
  function worth(s, side) {
    const d = score(s, side) - score(s, 1 - side);
    if (s.over) return d * 10 + Math.sign(d) * 500;
    const sum = (a) => a.reduce((x, i) => x + s.dan[i], 0);
    const home = sum([0, 1, 2, 3, 4]) - sum([6, 7, 8, 9, 10]);
    return d * 10 + (side === 0 ? home : -home);
  }

  /** Negamax cắt tỉa alpha-beta. */
  function search(s, depth, alpha, beta, rules) {
    if (depth === 0 || s.over) return worth(s, s.turn);
    let best = -Infinity;
    for (const m of moves(s)) {
      const v = -search(play(s, m, rules).state, depth - 1, -beta, -alpha, rules);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }

  function createMind(state, level, options, random = Math.random) {
    const rules = { ...options, trial: true };
    const { depth, slip } = LEVELS[level] ?? LEVELS.medium;
    const list = moves(state);
    const wild = random() < slip;
    const scored = [];
    return {
      /** Trả về nước đi khi đã nghĩ xong, chưa thì `null`. */
      step() {
        if (wild) return list[Math.floor(random() * list.length)];
        if (scored.length < list.length) {
          const m = list[scored.length];
          const top = Math.max(-Infinity, ...scored.map((x) => x.v));
          // Mở cửa sổ thêm một chút để những nước ngang nhau vẫn được so đúng.
          const v = -search(play(state, m, rules).state, depth - 1, -Infinity, -(top - 1), rules);
          scored.push({ m, v });
          return null;
        }
        const top = Math.max(...scored.map((x) => x.v));
        const same = scored.filter((x) => x.v === top);
        return same[Math.floor(random() * same.length)].m;
      },
    };
  }

  globalThis.QuanRival = { LEVELS, createMind };
})();
