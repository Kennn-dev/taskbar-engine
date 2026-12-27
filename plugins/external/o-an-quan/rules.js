// Luật ô ăn quan. Thuần logic: không biết gì về hình, giờ hay host.
//
// Mười hai ô thành một vòng: 0–4 là hàng dưới (bạn, trái sang phải), 5 là ô quan bên phải,
// 6–10 là hàng trên (máy, phải sang trái), 11 là ô quan bên trái. `dir` 1 đi theo chiều tăng.
(function () {
  "use strict";
  const N = 12;
  const QUAN_WORTH = 10;
  const YOUNG = 5; // ô quan còn ít hơn chừng này dân là "quan non"
  // Cuối ván hai bên giỏi có thể đi vòng mãi. Cùng một thế lặp tới lần này thì thu quân, đếm điểm.
  const REPEATS = 3;
  // Hai chặn an toàn: bốc lại quá nhiều lần thì hết lượt, ván quá dài thì ai giữ dân nấy.
  const MAX_SCOOPS = 80;
  const MAX_TURNS = 200;

  const isQuan = (i) => i === 5 || i === 11;
  const wrap = (i) => ((i % N) + N) % N;
  const homeOf = (side) => (side === 0 ? [0, 1, 2, 3, 4] : [6, 7, 8, 9, 10]);
  const sum = (list) => list.reduce((a, b) => a + b, 0);

  function fresh(first = 0) {
    const dan = Array.from({ length: N }, (_, i) => (isQuan(i) ? 0 : 5));
    return { dan, quan: [1, 1], got: [{ dan: 0, quan: 0 }, { dan: 0, quan: 0 }], owe: [0, 0], turn: first, turns: 0, over: false, seen: [] };
  }

  const clone = (s) => ({ ...s, dan: s.dan.slice(), quan: s.quan.slice(), got: s.got.map((g) => ({ ...g })), owe: s.owe.slice() });
  /** `quan` xếp theo [phải, trái]. */
  const quanAt = (s, i) => (i === 5 ? s.quan[0] : i === 11 ? s.quan[1] : 0);
  const filled = (s, i) => s.dan[i] > 0 || quanAt(s, i) > 0;

  /** Điểm khi đếm: trả nợ rồi, quan tính mười. */
  const score = (s, side) => s.got[side].dan + s.got[side].quan * QUAN_WORTH - s.owe[side] + s.owe[1 - side];

  function moves(s) {
    if (s.over) return [];
    return homeOf(s.turn).filter((i) => s.dan[i] > 0).flatMap((cell) => [{ cell, dir: 1 }, { cell, dir: -1 }]);
  }

  /**
   * Đi một nước. Trả về bàn cờ sau nước đi và từng bước để diễn lại:
   * `scoop` bốc cả ô, `drop` thả một dân, `eat` ăn một ô, `feed` rải lại năm ô nhà,
   * `sweep` thu dân cuối ván, `end` hết ván. Nước sai thì trả `null`.
   * `trial`: chỉ tính thử, không ghi thế cờ vào sổ đếm lặp.
   */
  function play(before, move, { young = false, trial = false } = {}) {
    if (!moves(before).some((m) => m.cell === move.cell && m.dir === move.dir)) return null;
    const s = clone(before);
    const { dir } = move;
    const me = s.turn;
    const steps = [];
    let at = move.cell;
    for (let scoops = 0; scoops < MAX_SCOOPS; scoops++) {
      let hand = s.dan[at];
      s.dan[at] = 0;
      steps.push({ type: "scoop", cell: at, count: hand });
      while (hand-- > 0) {
        at = wrap(at + dir);
        s.dan[at]++;
        steps.push({ type: "drop", cell: at, left: hand });
      }
      const next = wrap(at + dir);
      if (isQuan(next) && filled(s, next)) break;
      if (filled(s, next)) {
        at = next;
        continue;
      }
      eat(s, me, at, dir, young, steps);
      break;
    }
    s.turn = 1 - me;
    s.turns++;
    settle(s, steps);
    if (!trial && !s.over) {
      const key = [s.turn, score(s, 0), score(s, 1), ...s.dan].join();
      s.seen = [...before.seen, key];
      if (s.seen.filter((k) => k === key).length >= REPEATS) finish(s, steps, true);
    }
    return { state: s, steps };
  }

  /** Cách một ô trống thì ăn ô kế; sau đó lại trống rồi có quân thì ăn tiếp. */
  function eat(s, me, from, dir, young, steps) {
    for (let gap = wrap(from + dir); ; gap = wrap(gap + 2 * dir)) {
      const prey = wrap(gap + dir);
      if (filled(s, gap) || !filled(s, prey)) return;
      const quan = quanAt(s, prey);
      if (young && quan && s.dan[prey] < YOUNG) return;
      steps.push({ type: "eat", cell: prey, gap, dan: s.dan[prey], quan, side: me });
      s.got[me].dan += s.dan[prey];
      s.got[me].quan += quan;
      s.dan[prey] = 0;
      if (quan) s.quan[prey === 5 ? 0 : 1] = 0;
    }
  }

  /** Việc phải làm trước lượt mới: hết quan thì thu quân, hết dân ở nhà thì rải lại năm viên. */
  function settle(s, steps) {
    if ((!filled(s, 5) && !filled(s, 11)) || s.turns >= MAX_TURNS) return finish(s, steps);
    const home = homeOf(s.turn);
    if (home.some((i) => s.dan[i] > 0)) return;
    const me = s.got[s.turn];
    const you = s.got[1 - s.turn];
    const borrow = Math.max(0, home.length - me.dan);
    // Cả hai gộp lại cũng không đủ năm dân: không đi tiếp được nữa.
    if (borrow > you.dan) return finish(s, steps);
    me.dan -= home.length - borrow;
    you.dan -= borrow;
    s.owe[s.turn] += borrow;
    for (const i of home) s.dan[i] = 1;
    steps.push({ type: "feed", side: s.turn, borrow });
  }

  function finish(s, steps, repeated = false) {
    for (const side of [0, 1]) {
      const cells = homeOf(side).filter((i) => s.dan[i] > 0);
      if (!cells.length) continue;
      steps.push({ type: "sweep", side, cells });
      s.got[side].dan += sum(cells.map((i) => s.dan[i]));
      for (const i of cells) s.dan[i] = 0;
    }
    s.over = true;
    s.seen = [];
    steps.push({ type: "end", repeated });
  }

  /** 0: bạn thắng, 1: máy thắng, -1: hòa. */
  function winner(s) {
    const d = score(s, 0) - score(s, 1);
    return d > 0 ? 0 : d < 0 ? 1 : -1;
  }

  const count = (n) => Number.isInteger(n) && n >= 0 && n <= 50;
  const flag = (n) => n === 0 || n === 1;

  /** Bàn cờ đọc từ bản lưu: thiếu quân, thừa quân hay sai kiểu thì bỏ, chơi ván mới. */
  function revive(v) {
    if (!v || typeof v !== "object" || !Array.isArray(v.dan) || v.dan.length !== N || !v.dan.every(count)) return null;
    if (!Array.isArray(v.quan) || v.quan.length !== 2 || !v.quan.every(flag)) return null;
    if (!Array.isArray(v.got) || v.got.length !== 2 || !v.got.every((g) => g && count(g.dan) && count(g.quan))) return null;
    if (!Array.isArray(v.owe) || v.owe.length !== 2 || !v.owe.every(count)) return null;
    if (!flag(v.turn) || !Number.isInteger(v.turns) || v.turns < 0 || typeof v.over !== "boolean") return null;
    const seen = Array.isArray(v.seen) ? v.seen.filter((k) => typeof k === "string").slice(-MAX_TURNS) : [];
    const s = clone({ seen, dan: v.dan, quan: v.quan, got: v.got.map(({ dan, quan }) => ({ dan, quan })), owe: v.owe, turn: v.turn, turns: v.turns, over: v.over });
    if (sum(s.dan) + s.got[0].dan + s.got[1].dan !== 50) return null;
    if (s.quan[0] + s.quan[1] + s.got[0].quan + s.got[1].quan !== 2) return null;
    if (!s.over && moves(s).length === 0) return null;
    return s;
  }

  globalThis.QuanRules = { N, QUAN_WORTH, isQuan, homeOf, quanAt, fresh, moves, play, score, winner, revive };
})();
