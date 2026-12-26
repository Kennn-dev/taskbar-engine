// Các loại trứng và luật đẻ, nhặt, sưu tập: hàm thuần, không biết tới host hay hình.
(function () {
  "use strict";

  const SCHEMA = 1;
  const MINUTE = 60_000;
  /** Nhiều nhất chừng này quả chờ nhặt; đủ rồi thì gà thôi đẻ. */
  const MAX = 6;
  /** Quả đầu tiên ra sớm, để người mới thấy ngay trò chơi là gì. */
  const FIRST = 40_000;
  const PACE = { slow: 20 * MINUTE, normal: 10 * MINUTE, quick: 4 * MINUTE };
  const COMMON = 10;
  const FANCY = 4;
  const RARE = 1;
  /** Loại chưa có dễ ra hơn một chút, để vài quả cuối không phải chờ quá lâu. */
  const UNSEEN = 1.6;

  const KINDS = [
    { id: "white", weight: COMMON, name: { vi: "Trứng trắng", en: "White egg" } },
    { id: "brown", weight: COMMON, name: { vi: "Trứng nâu", en: "Brown egg" } },
    { id: "butter", weight: COMMON, name: { vi: "Trứng bơ", en: "Butter egg" } },
    { id: "sky", weight: COMMON, name: { vi: "Trứng da trời", en: "Sky egg" } },
    { id: "mint", weight: COMMON, name: { vi: "Trứng bạc hà", en: "Mint egg" } },
    { id: "pink", weight: COMMON, name: { vi: "Trứng hồng", en: "Pink egg" } },
    { id: "speckled", weight: COMMON, name: { vi: "Trứng cút", en: "Quail egg" } },
    { id: "slate", weight: COMMON, name: { vi: "Trứng cuội", en: "Pebble egg" } },
    { id: "stripes", weight: FANCY, name: { vi: "Trứng sọc", en: "Striped egg" } },
    { id: "dots", weight: FANCY, name: { vi: "Trứng chấm bi", en: "Dotty egg" } },
    { id: "zigzag", weight: FANCY, name: { vi: "Trứng răng cưa", en: "Zigzag egg" } },
    { id: "choco", weight: FANCY, name: { vi: "Trứng sô-cô-la", en: "Choco egg" } },
    { id: "heart", weight: FANCY, name: { vi: "Trứng trái tim", en: "Heart egg" } },
    { id: "flower", weight: FANCY, name: { vi: "Trứng hoa", en: "Flower egg" } },
    { id: "checks", weight: FANCY, name: { vi: "Trứng bàn cờ", en: "Checker egg" } },
    { id: "swirl", weight: FANCY, name: { vi: "Trứng kẹo xoáy", en: "Swirl egg" } },
    { id: "gold", weight: RARE, name: { vi: "Trứng vàng", en: "Golden egg" } },
    { id: "melon", weight: RARE, name: { vi: "Trứng dưa hấu", en: "Melon egg" } },
    { id: "ladybug", weight: RARE, name: { vi: "Trứng bọ rùa", en: "Ladybug egg" } },
    { id: "planet", weight: RARE, name: { vi: "Trứng hành tinh", en: "Planet egg" } },
    { id: "ball", weight: RARE, name: { vi: "Trứng bóng đá", en: "Football egg" } },
    { id: "rainbow", weight: RARE, name: { vi: "Trứng cầu vồng", en: "Rainbow egg" } },
    // Hai loại chỉ đẻ vào giờ của nó.
    { id: "moon", weight: FANCY, from: 22, to: 4, name: { vi: "Trứng trăng", en: "Moon egg" }, hint: { vi: "Đêm khuya…", en: "Late at night…" } },
    { id: "sunrise", weight: FANCY, from: 5, to: 8, name: { vi: "Trứng bình minh", en: "Sunrise egg" }, hint: { vi: "Sáng sớm…", en: "At daybreak…" } },
  ];
  const BY_ID = new Map(KINDS.map((k) => [k.id, k]));

  const fresh = () => ({ schemaVersion: SCHEMA, eggs: [], next: 0, serial: 1, found: {}, last: [] });

  const whole = (n) => Number.isInteger(n) && n >= 0;

  /** Đọc bản lưu; phần hỏng thì bỏ, bộ sưu tập còn đọc được thì giữ. Bản mới hơn thì không đụng vào. */
  function parse(v) {
    if (!v || typeof v !== "object") return { state: fresh() };
    if (v.schemaVersion > SCHEMA) return { state: fresh(), newer: true };
    const eggs = (Array.isArray(v.eggs) ? v.eggs : []).filter((e) => e && whole(e.id) && whole(e.slot) && e.slot < MAX && BY_ID.has(e.kind));
    // Loại lạ (của bản khác) vẫn giữ nguyên trong bộ sưu tập, chỉ là không hiện.
    const found = Object.fromEntries(Object.entries(v.found && typeof v.found === "object" ? v.found : {}).filter(([, n]) => whole(n) && n > 0));
    return {
      state: {
        schemaVersion: SCHEMA,
        eggs: eggs.slice(0, MAX).map(({ id, kind, slot }) => ({ id, kind, slot })),
        next: Number.isFinite(v.next) && v.next > 0 ? v.next : 0,
        serial: Math.max(whole(v.serial) ? v.serial : 1, ...eggs.map((e) => e.id + 1)),
        found,
        last: (Array.isArray(v.last) ? v.last : []).filter((k) => BY_ID.has(k)).slice(0, 3),
      },
    };
  }

  function inSeason(kind, hour) {
    if (kind.from === undefined) return true;
    return kind.from <= kind.to ? hour >= kind.from && hour < kind.to : hour >= kind.from || hour < kind.to;
  }

  function choose(found, hour, rnd) {
    const pool = KINDS.filter((k) => inSeason(k, hour)).map((k) => [k.id, k.weight * (found[k.id] ? 1 : UNSEEN)]);
    let at = rnd() * pool.reduce((sum, [, w]) => sum + w, 0);
    for (const [id, w] of pool) if ((at -= w) < 0) return id;
    return pool.at(-1)[0];
  }

  const pause = (cfg, rnd) => (PACE[cfg.pace] ?? PACE.normal) * (0.6 + rnd() * 0.8);

  /** Đẻ cho tới `now`. `laid`: các quả vừa thêm. */
  function advance(state, now, cfg, rnd) {
    let { next, serial } = state;
    const eggs = [...state.eggs];
    const laid = [];
    const longest = (PACE[cfg.pace] ?? PACE.normal) * 1.4;
    // `next` bằng 0 là đồng hồ đẻ đang đứng: chưa nuôi lần nào, hoặc đã đầy chỗ.
    if (!next && eggs.length < MAX) next = now + (serial === 1 ? FIRST : pause(cfg, rnd));
    // Đồng hồ máy bị chỉnh lùi hay đổi sang nhịp nhanh hơn: đừng bắt chờ lâu hơn một lượt.
    next = Math.min(next, now + longest);
    while (next && next <= now && eggs.length < MAX) {
      const free = Array.from({ length: MAX }, (_, i) => i).filter((i) => !eggs.some((e) => e.slot === i));
      const egg = { id: serial++, kind: choose(state.found, cfg.hourOf(next), rnd), slot: free[Math.floor(rnd() * free.length)] };
      eggs.push(egg);
      laid.push(egg);
      next += pause(cfg, rnd);
    }
    if (eggs.length >= MAX) next = 0;
    if (!laid.length && next === state.next) return { state, laid };
    return { state: { ...state, eggs, next, serial }, laid };
  }

  /** Nhặt một quả. `isNew`: lần đầu có loại này. */
  function pick(state, id) {
    const egg = state.eggs.find((e) => e.id === id);
    if (!egg) return { state, picked: null };
    const n = state.found[egg.kind] || 0;
    return {
      state: { ...state, eggs: state.eggs.filter((e) => e !== egg), found: { ...state.found, [egg.kind]: n + 1 }, last: [egg.kind, ...state.last].slice(0, 3) },
      picked: { ...egg, isNew: n === 0 },
    };
  }

  const kindsFound = (state) => KINDS.filter((k) => state.found[k.id]).length;

  globalThis.HenEggs = { KINDS, BY_ID, MAX, MINUTE, fresh, parse, advance, pick, choose, kindsFound };
})();
