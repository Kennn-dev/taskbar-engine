// Luật ô ăn quan (rules.js) và đối thủ máy (rival.js).
import { expect, it } from "vitest";
import "../external/o-an-quan/rules.js";
import "../external/o-an-quan/rival.js";

const { fresh, moves, play, score, winner, revive, homeOf } = globalThis.QuanRules;
const { createMind } = globalThis.QuanRival;

/** Bàn cờ dựng tay; quân còn thiếu coi như bạn đã ăn. */
function board(dan, { quan = [1, 1], turn = 0, got = [0, 0] } = {}) {
  return { ...fresh(turn), dan, quan, got: [{ dan: got[0], quan: 0 }, { dan: got[1], quan: 0 }] };
}
const types = (r) => r.steps.map((s) => s.type);
const total = (s) => s.dan.reduce((a, b) => a + b, 0) + s.got[0].dan + s.got[1].dan;
function choose(state, level, rules, random) {
  const mind = createMind(state, level, rules, random);
  for (;;) {
    const m = mind.step();
    if (m) return m;
  }
}
function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

it("starts with five dân in ten squares and one quan at each end", () => {
  const s = fresh();
  expect(s.dan).toEqual([5, 5, 5, 5, 5, 0, 5, 5, 5, 5, 5, 0]);
  expect(moves(s)).toHaveLength(10);
  expect(total(s)).toBe(50);
});

it("sows one by one and picks up the next square when it has stones", () => {
  const r = play(board([2, 0, 0, 3, 0, 0, 0, 0, 0, 1, 0, 0]), { cell: 0, dir: 1 });
  // Rải vào 1, 2; ô 3 có quân nên bốc tiếp, rải 4, 5, 6; rồi 7 và 8 trống: mất lượt.
  expect(r.steps.map((s) => [s.type, s.cell])).toEqual([["scoop", 0], ["drop", 1], ["drop", 2], ["scoop", 3], ["drop", 4], ["drop", 5], ["drop", 6]]);
  expect(r.state.turn).toBe(1);
});

it("eats the square after one empty square, and keeps eating across single gaps", () => {
  const r = play(board([1, 0, 0, 4, 2, 0, 7, 0, 0, 1, 0, 0]), { cell: 0, dir: 1 });
  expect(r.steps.filter((s) => s.type === "eat").map((s) => s.cell)).toEqual([3]);
  expect(r.state.got[0].dan).toBe(4);
  const run = play(board([1, 0, 0, 3, 0, 2, 0, 6, 0, 0, 1, 0], { quan: [1, 1] }), { cell: 0, dir: 1 });
  expect(run.steps.filter((s) => s.type === "eat").map((s) => [s.cell, s.dan, s.quan])).toEqual([[3, 3, 0], [5, 2, 1], [7, 6, 0]]);
  expect(score(run.state, 0)).toBe(21);
});

it("loses the turn at a filled quan square, also one that only holds dân", () => {
  for (const quan of [[1, 1], [0, 1]]) {
    const r = play(board([0, 0, 0, 1, 0, 3, 4, 0, 0, 0, 0, 0], { quan }), { cell: 3, dir: 1 });
    expect(types(r).filter((x) => x !== "feed")).toEqual(["scoop", "drop"]);
  }
});

it("spares a young quan only when that rule is on", () => {
  const s = board([0, 0, 1, 0, 0, 2, 4, 0, 0, 0, 0, 0]);
  expect(play(s, { cell: 2, dir: 1 }).state.got[0]).toEqual({ dan: 2, quan: 1 });
  expect(play(s, { cell: 2, dir: 1 }, { young: true }).state.got[0]).toEqual({ dan: 0, quan: 0 });
});

it("refills an empty home row from won stones, borrows what is missing and pays it back in the score", () => {
  const s = board([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0], { got: [40, 2] });
  const r = play(s, { cell: 3, dir: 1 });
  expect(r.steps.at(-1)).toEqual({ type: "feed", side: 1, borrow: 3 });
  expect(homeOf(1).map((i) => r.state.dan[i])).toEqual([1, 1, 1, 1, 1]);
  expect(r.state.got.map((g) => g.dan)).toEqual([37, 0]);
  expect([score(r.state, 0), score(r.state, 1)]).toEqual([40, -3]);
});

it("ends when both quan squares are empty and gives each side the stones left at home", () => {
  const r = play(board([0, 0, 1, 0, 0, 5, 3, 0, 0, 0, 2, 0], { quan: [1, 0], got: [20, 19] }), { cell: 2, dir: 1 });
  expect(types(r)).toEqual(["scoop", "drop", "eat", "sweep", "sweep", "end"]);
  expect(r.state.over).toBe(true);
  expect(score(r.state, 0)).toBe(20 + 5 + 10 + 1);
  expect(score(r.state, 1)).toBe(19 + 5);
  expect(winner(r.state)).toBe(0);
  expect(moves(r.state)).toEqual([]);
});

it("ends a game that goes round in circles", () => {
  const rnd = seeded(11);
  for (let g = 0; g < 4; g++) {
    let t = fresh(g % 2);
    while (!t.over) t = play(t, choose(t, "hard", { young: true }, rnd), { young: true }).state;
    expect(t.turns).toBeLessThan(80);
  }
}, 60_000);

it("refuses wrong moves", () => {
  const s = fresh();
  expect(play(s, { cell: 5, dir: 1 })).toBeNull();
  expect(play(s, { cell: 7, dir: 1 })).toBeNull();
  expect(play(s, { cell: 0, dir: 2 })).toBeNull();
});

it("never loses a stone and always finishes, whatever is played", () => {
  const rnd = seeded(7);
  let longest = 0;
  for (let g = 0; g < 1500; g++) {
    let s = fresh(g % 2);
    while (!s.over) {
      const list = moves(s);
      expect(list.length).toBeGreaterThan(0);
      s = play(s, list[Math.floor(rnd() * list.length)], { young: g % 3 === 0 }).state;
      if (total(s) !== 50) throw new Error("mất quân");
    }
    longest = Math.max(longest, s.turns);
    expect(score(s, 0) + score(s, 1)).toBe(70 - s.dan.reduce((a, b) => a + b, 0) - 10 * (s.quan[0] + s.quan[1]));
  }
  expect(longest).toBeLessThan(200);
});

it("plays better at each level", () => {
  const rnd = seeded(3);
  const duel = (a, b, games) => {
    let wins = 0;
    for (let g = 0; g < games; g++) {
      let s = fresh(g % 2);
      while (!s.over) s = play(s, choose(s, s.turn === 0 ? a : b, {}, rnd)).state;
      wins += winner(s) === 0 ? 1 : winner(s) === -1 ? 0.5 : 0;
    }
    return wins / games;
  };
  expect(duel("medium", "easy", 60)).toBeGreaterThan(0.65);
  expect(duel("hard", "medium", 16)).toBeGreaterThan(0.65);
}, 60_000);

it("revives a saved game and rejects a broken one", () => {
  const s = play(fresh(), { cell: 2, dir: 1 }).state;
  expect(revive(JSON.parse(JSON.stringify(s)))).toEqual(s);
  for (const bad of [null, 3, {}, { ...s, dan: [1] }, { ...s, turn: 4 }, { ...s, dan: s.dan.map(() => 5) }, { ...s, quan: [1, 9] }, { ...s, got: null }]) expect(revive(bad)).toBeNull();
});
