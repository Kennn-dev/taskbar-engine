import { beforeAll, expect, it } from "vitest";

let P, WORDS;
beforeAll(async () => {
  await import("../external/letterpress-word/words.js");
  await import("../external/letterpress-word/puzzle.js");
  P = globalThis.PressPuzzle;
  WORDS = globalThis.PressWords;
});

const DAY = 20_800;
const roundTrip = (s) => P.parse(JSON.parse(JSON.stringify(s))).state;

/** Xếp đúng rồi in, như người chơi. */
function solve(state, day, lang = "vi") {
  let r = P.roundOf(state, day, lang, WORDS);
  const { letters } = P.puzzleOf(day, lang, WORDS);
  letters.forEach((c, slot) => {
    if (letters[r.order[slot]] === c) return;
    const from = r.order.findIndex((k, s) => s > slot && letters[k] === c);
    r = P.swap(r, from, slot);
  });
  return P.pull(P.arrange(state, r, lang), day, lang, WORDS);
}

it("has words that fit the bed and have only one answer in the list", () => {
  for (const lang of ["vi", "en"]) {
    expect(WORDS[lang].length).toBeGreaterThan(140);
    const seen = new Set();
    for (const { word, hint } of WORDS[lang]) {
      const letters = [...word.replace(" ", "")];
      expect(letters.length, word).toBeGreaterThanOrEqual(4);
      expect(letters.length, word).toBeLessThanOrEqual(7);
      expect(word.split(" ").length, word).toBeLessThanOrEqual(2);
      expect(hint.length, word).toBeGreaterThan(0);
      const key = letters.sort().join("");
      expect(seen.has(key), word).toBe(false);
      seen.add(key);
    }
  }
});

it("gives everyone the same word on a day and repeats none until the list runs out", () => {
  const n = WORDS.vi.length;
  const start = Math.ceil(DAY / n) * n;
  const words = Array.from({ length: n }, (_, i) => P.puzzleOf(start + i, "vi", WORDS).word);
  expect(new Set(words).size).toBe(n);
  expect(P.puzzleOf(DAY, "vi", WORDS)).toEqual(P.puzzleOf(DAY, "vi", WORDS));
});

it("never starts solved, and keeps the same blocks", () => {
  for (const lang of ["vi", "en"]) {
    for (let d = DAY; d < DAY + 400; d++) {
      const { letters } = P.puzzleOf(d, lang, WORDS);
      const { order } = P.roundOf(P.fresh(), d, lang, WORDS);
      expect([...order].sort((a, b) => a - b)).toEqual(letters.map((_, i) => i));
      expect(order.filter((k, s) => letters[k] === letters[s]).length).toBeLessThanOrEqual(1);
    }
  }
});

it("locks the right blocks after a wrong pull, and they stay put", () => {
  const { letters } = P.puzzleOf(DAY, "vi", WORDS);
  let r = P.roundOf(P.fresh(), DAY, "vi", WORDS);
  const from = r.order.findIndex((k) => letters[k] === letters[0]);
  r = P.swap(r, from, 0);
  const s = P.pull(P.arrange(P.fresh(), r, "vi"), DAY, "vi", WORDS);
  const after = s.rounds.vi;
  expect(after).toMatchObject({ pulls: 1, won: false });
  expect(after.locked).toContain(0);
  expect(P.swap(after, 0, 2)).toBe(after);
  expect(s.streak).toBe(0);
});

it("counts repeated letters as interchangeable", () => {
  const words = { vi: [{ word: "ANNA", hint: "x" }], en: [] };
  const round = { ...P.roundOf(P.fresh(), 5, "vi", words), order: [3, 2, 1, 0] };
  expect(P.pull(P.arrange(P.fresh(), round, "vi"), 5, "vi", words).rounds.vi.won).toBe(true);
});

it("builds the streak day by day, shows it until a whole day is missed, then starts again", () => {
  let s = P.fresh();
  for (let d = DAY; d < DAY + 9; d++) s = roundTrip(solve(s, d));
  expect(s).toMatchObject({ streak: 9, best: 9, total: 9 });
  expect(s.history).toHaveLength(7);
  expect(P.streakAt(s, DAY + 9)).toBe(9);
  expect(P.streakAt(s, DAY + 10)).toBe(0);
  s = solve(s, DAY + 10);
  expect(s).toMatchObject({ streak: 1, best: 9, total: 10 });
});

it("does not count a day twice: second language, extra pulls, or a clock set back and forth", () => {
  let s = solve(P.fresh(), DAY);
  expect(P.pull(s, DAY, "vi", WORDS)).toBe(s);
  s = roundTrip(solve(s, DAY, "en"));
  expect(s).toMatchObject({ streak: 1, total: 1 });
  s = roundTrip(solve(s, DAY - 3));
  expect(s).toMatchObject({ streak: 1, total: 1, last: DAY });
  s = solve(s, DAY + 1);
  expect(s).toMatchObject({ streak: 2, total: 2 });
});

it("changes word at local midnight", () => {
  const late = new Date(2026, 11, 27, 23, 59, 59).getTime();
  expect(P.dayOf(late + 1000)).toBe(P.dayOf(late) + 1);
  expect(P.dayOf(new Date(2026, 11, 27, 0, 0, 0).getTime())).toBe(P.dayOf(late));
});

it("survives a broken or foreign save", () => {
  for (const bad of [null, 5, "x", {}, { rounds: 3 }, { streak: -2, last: "a", history: [1, null], rounds: { vi: { word: "ABCD", day: 1, order: [0, 0, 1, 2] } } }]) {
    const { state } = P.parse(bad);
    expect(state).toEqual(P.fresh());
  }
  expect(P.parse({ schemaVersion: 99 }).newer).toBe(true);
  // Danh sách chữ đổi ở bản sau: ván cũ không khớp thì ra ván mới, không lỗi.
  const s = P.parse({ rounds: { vi: { word: "ABCD", day: DAY, order: [3, 2, 1, 0] } } }).state;
  expect(P.roundOf(s, DAY, "vi", WORDS).word).toBe(P.puzzleOf(DAY, "vi", WORDS).word);
});
