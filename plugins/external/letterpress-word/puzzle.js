// Chữ của ngày, xáo chữ, chấm mỗi lần in và chuỗi ngày: hàm thuần, không biết tới host hay hình.
(function () {
  "use strict";

  const SCHEMA = 1;
  const HISTORY = 7;
  const LANGS = ["vi", "en"];

  /** Số thứ tự của ngày theo giờ địa phương: đổi đúng lúc 0 giờ, không lệch khi đổi giờ mùa hè. */
  function dayOf(ts) {
    const d = new Date(ts);
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
  }

  function randomFrom(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffled(n, rnd) {
    const list = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /** Cùng ngày thì ai cũng gặp cùng một chữ; hết danh sách mới lặp lại. */
  function puzzleOf(day, lang, words) {
    const list = words[lang];
    const round = Math.floor(day / list.length);
    const pick = shuffled(list.length, randomFrom(round * 7919 + (lang === "en" ? 17 : 5)));
    const { word, hint } = list[pick[day - round * list.length]];
    const parts = word.split(" ").map((p) => [...p]);
    return { word, hint, letters: parts.flat(), split: parts.length > 1 ? parts[0].length : 0 };
  }

  /** Thứ tự lúc đầu: `order[ô]` là chỉ số chữ trong lời giải. Không chữ nào đứng sẵn đúng ô nếu xếp được vậy. */
  function scramble(letters, day) {
    const rnd = randomFrom(day * 31 + letters.length);
    let best = null;
    let least = Infinity;
    for (let i = 0; i < 40 && least > 0; i++) {
      const order = shuffled(letters.length, rnd);
      const hits = order.filter((k, slot) => letters[k] === letters[slot]).length;
      if (hits < least) {
        best = order;
        least = hits;
      }
    }
    return best;
  }

  const fresh = () => ({ schemaVersion: SCHEMA, last: 0, streak: 0, best: 0, total: 0, history: [], rounds: {} });

  function newRound(day, lang, words) {
    const p = puzzleOf(day, lang, words);
    return { day, word: p.word, order: scramble(p.letters, day), locked: [], pulls: 0, won: false };
  }

  /** Ván của hôm nay; ván của ngày khác hay của chữ khác thì bỏ, bắt đầu ván mới. */
  function roundOf(state, day, lang, words) {
    const r = state.rounds[lang];
    return r && r.day === day && r.word === puzzleOf(day, lang, words).word ? r : newRound(day, lang, words);
  }

  const count = (n) => (Number.isInteger(n) && n >= 0 ? n : 0);

  function parseRound(r) {
    if (!r || typeof r !== "object" || typeof r.word !== "string" || !Number.isInteger(r.day)) return null;
    const n = [...r.word.replace(" ", "")].length;
    const full = Array.isArray(r.order) && r.order.length === n && [...r.order].sort((a, b) => a - b).every((v, i) => v === i);
    if (!full) return null;
    const locked = Array.isArray(r.locked) ? r.locked.filter((s) => Number.isInteger(s) && s >= 0 && s < n) : [];
    return { day: r.day, word: r.word, order: r.order, locked, pulls: count(r.pulls), won: r.won === true };
  }

  /** Đọc bản lưu. Bản của plugin mới hơn thì không đụng vào (`newer`). */
  function parse(v) {
    if (!v || typeof v !== "object") return { state: fresh() };
    if (v.schemaVersion > SCHEMA) return { state: fresh(), newer: true };
    const state = { ...fresh(), last: count(v.last), streak: count(v.streak), best: count(v.best), total: count(v.total) };
    if (Array.isArray(v.history)) {
      state.history = v.history.filter((h) => h && Number.isInteger(h.day) && Number.isInteger(h.pulls)).slice(-HISTORY);
    }
    for (const lang of LANGS) {
      const r = parseRound(v.rounds?.[lang]);
      if (r) state.rounds[lang] = r;
    }
    return { state };
  }

  /** Chuỗi còn hiện được: đứt khi đã lỡ trọn một ngày. */
  const streakAt = (state, day) => (state.last >= day - 1 ? state.streak : 0);

  /** Lấy chữ ở ô `from` đặt vào ô `to`: hai chữ đổi chỗ. Ô đã khóa thì không đổi. */
  function swap(round, from, to) {
    if (round.won || from === to || round.locked.includes(from) || round.locked.includes(to)) return round;
    const order = [...round.order];
    [order[from], order[to]] = [order[to], order[from]];
    return { ...round, order };
  }

  /** In thử: ô nào đúng thì khóa lại. Đúng hết là xong ván. */
  function pull(state, day, lang, words) {
    const round = roundOf(state, day, lang, words);
    if (round.won) return state;
    const { letters } = puzzleOf(day, lang, words);
    const locked = round.order.flatMap((k, slot) => (letters[k] === letters[slot] ? [slot] : []));
    const won = locked.length === letters.length;
    const pulls = round.pulls + 1;
    const next = { ...state, rounds: { ...state.rounds, [lang]: { ...round, locked, pulls, won } } };
    // Giải thêm ngôn ngữ thứ hai, hay chỉnh lùi đồng hồ, thì không cộng thêm ngày.
    if (!won || day <= state.last) return next;
    const streak = state.last === day - 1 ? state.streak + 1 : 1;
    return {
      ...next,
      last: day,
      streak,
      best: Math.max(state.best, streak),
      total: state.total + 1,
      history: [...state.history, { day, pulls }].slice(-HISTORY),
    };
  }

  function arrange(state, round, lang) {
    return { ...state, rounds: { ...state.rounds, [lang]: round } };
  }

  globalThis.PressPuzzle = { fresh, parse, dayOf, puzzleOf, roundOf, streakAt, swap, pull, arrange, randomFrom };
})();
