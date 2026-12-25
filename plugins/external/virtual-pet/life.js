// Luật sống của thú: chỉ số, ốm, lớn lên, chết. Chỉ có logic, không đụng DOM hay đồng hồ:
// bên gọi đưa giờ hiện tại vào. Thú sống theo giờ thật, kể cả khi app tắt.
(function () {
  "use strict";

  const MIN = 60_000;
  const H = 60 * MIN;
  const DAY = 24 * H;
  const VERSION = 1;

  const SPECIES = ["monster", "food", "sea", "dog", "cat", "chicken"];
  const STAGES = ["egg", "baby", "kid", "teen", "adult", "old"];

  const FULL = 4;
  const MAX_POOPS = 4;
  /** Giờ thức để mất một tim no, một tim vui, thêm một bãi. */
  const HUNGER = 6 * H;
  const BOREDOM = 8 * H;
  const POOP = 8 * H;
  /** Hết tim no, hoặc ốm không chữa, liền chừng này (giờ thật) thì chết. */
  const LIMIT = 5 * DAY;
  const CRITICAL = LIMIT - DAY;

  const HATCH = H;
  /** Ngày tuổi bắt đầu mỗi mốc và ngày chết già, kèm độ xê dịch (ngày). */
  const DUE = { baby: [HATCH / DAY, 0], kid: [7, 1], teen: [25, 2], adult: [50, 3], old: [80, 3], end: [90, 3] };
  /** Ít ngày tốt quá thì già sớm. */
  const DUE_SHORT = { old: [62, 2], end: [70, 3] };
  const GOOD_CARE = 0.7;

  const STEP = 5 * MIN;

  /** Số 0..1 cố định theo (seed, n): máy nào, lần nào tính cũng ra như nhau. */
  function chance(seed, n) {
    let x = (seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
  }

  function dueAge(pet, what) {
    const [day, spread] = (pet.short && DUE_SHORT[what]) || DUE[what];
    return (day + (chance(pet.seed, Object.keys(DUE).indexOf(what)) * 2 - 1) * spread) * DAY;
  }

  function newPet({ species, seed, now }) {
    return {
      v: VERSION,
      species: SPECIES.includes(species) ? species : SPECIES[Math.floor(chance(seed, 99) * SPECIES.length)],
      seed: seed >>> 0,
      born: now,
      at: now, // đã tính tới giờ này
      age: 0,
      stage: "egg",
      food: FULL,
      fun: FULL,
      poops: 0,
      poopIn: POOP,
      hungryFor: 0,
      sickFor: null, // null: khỏe
      days: 0,
      goodDays: 0,
      badDay: false,
      short: false,
      form: 0, // mẫu trưởng thành; giờ mỗi loài mới có một
      asleep: false,
      dead: null, // { at, cause }
    };
  }

  function asleepAt(ts, cfg) {
    const { sleepFrom: from, sleepTo: to } = cfg;
    if (from === to) return false;
    const h = cfg.hourOf(ts);
    return from < to ? h >= from && h < to : h >= from || h < to;
  }

  /** Đi tiếp `dt` (tối đa một STEP) từ `p.at`. Sửa thẳng `p`. */
  function step(p, dt, cfg, events) {
    const slept = asleepAt(p.at, cfg);
    p.at += dt;
    p.age += dt;
    const asleep = asleepAt(p.at, cfg);
    const wokeUp = p.asleep && !asleep;
    p.asleep = asleep;

    if (p.stage === "egg") {
      if (p.age < dueAge(p, "baby")) return;
      p.stage = "baby";
      events.push({ type: "hatched" });
      return;
    }

    if (!slept) {
      p.food = Math.max(0, p.food - dt / HUNGER);
      p.fun = Math.max(0, p.fun - dt / BOREDOM);
      p.poopIn -= dt;
      if (p.poopIn <= 0) {
        p.poopIn += POOP;
        p.poops = Math.min(MAX_POOPS, p.poops + 1);
        if (p.poops === MAX_POOPS && p.sickFor === null) {
          p.sickFor = 0;
          events.push({ type: "sick" });
        }
      }
    }
    p.hungryFor = p.food > 0 ? 0 : p.hungryFor + dt;
    if (p.sickFor !== null) p.sickFor += dt;
    if (p.food <= 0 || p.fun <= 0 || p.sickFor !== null) p.badDay = true;

    // Ngày tuổi vừa tròn.
    if (Math.floor(p.age / DAY) > Math.floor((p.age - dt) / DAY)) {
      p.days++;
      if (!p.badDay) p.goodDays++;
      p.badDay = false;
    }

    const cause =
      p.hungryFor >= LIMIT ? "hunger" : p.sickFor !== null && p.sickFor >= LIMIT ? "sickness" : p.stage === "old" && p.age >= dueAge(p, "end") ? "age" : null;
    if (cause) {
      p.dead = { at: p.at, cause };
      events.push({ type: "died" });
      return;
    }

    // Thú đổi dạng trong lúc ngủ: chỉ thấy khi nó dậy.
    const next = STAGES[STAGES.indexOf(p.stage) + 1];
    if (next && p.age >= dueAge(p, next) && (wokeUp || cfg.sleepFrom === cfg.sleepTo)) {
      events.push({ type: "grown", from: p.stage, to: next });
      p.stage = next;
      if (next === "adult") p.short = p.goodDays < GOOD_CARE * p.days;
    }
  }

  /** Tính thú tới giờ `now`. Không sửa `pet`; trả bản mới và những chuyện đã xảy ra. */
  function advance(pet, now, cfg) {
    // Chết vì đồng hồ nhảy tới rồi được chỉnh lại: quay về con trước cú nhảy.
    if (pet.dead && pet.before && now < pet.at) pet = pet.before;
    if (pet.dead) return { pet, events: [] };
    const p = { ...pet };
    const events = [];
    if (now < p.at) {
      // Đồng hồ máy bị chỉnh lùi: sống tiếp từ giờ mới, nhớ mốc xa nhất đã sống qua.
      p.seen = Math.max(p.at, p.seen ?? 0);
      p.at = now;
    } else if (p.seen <= now) {
      // Đồng hồ được trả về giờ đúng: khoảng lệch không phải là thời gian đã sống.
      if (now - p.at > H) p.at = p.seen;
      delete p.seen;
    }
    const from = p.at;
    while (p.at < now && !p.dead) {
      // Bước theo mốc cố định của đồng hồ, nên tính một lần hay nhiều lần đều như nhau.
      step(p, Math.min(STEP - (p.at % STEP), now - p.at), cfg, events);
    }
    if (p.dead && now - from > DAY) p.before = pet;
    return { pet: p, events };
  }

  const alive = (p) => !p.dead && p.stage !== "egg";
  const no = (pet) => ({ pet, ok: false });
  const yes = (pet, patch) => ({ pet: { ...pet, ...patch }, ok: true });

  /** Còn thiếu ít nhất nửa tim thì mới nhận. */
  const wants = (v) => v <= FULL - 0.5;
  const feed = (p) => (alive(p) && wants(p.food) ? yes(p, { food: Math.min(FULL, p.food + 1), hungryFor: 0 }) : no(p));
  const stroke = (p) => (alive(p) && wants(p.fun) ? yes(p, { fun: Math.min(FULL, p.fun + 1) }) : no(p));
  const clean = (p) => (alive(p) && p.poops > 0 ? yes(p, { poops: p.poops - 1 }) : no(p));
  const cure = (p) => (alive(p) && p.sickFor !== null ? yes(p, { sickFor: null }) : no(p));

  const hearts = (v) => Math.max(0, Math.ceil(v - 1e-6));

  /** Những gì cần để vẽ. Không có ngày tuổi hay mốc kế tiếp để lộ ra ngoài. */
  function view(p, cfg) {
    const phase = p.dead ? "dead" : p.stage === "egg" ? "egg" : "alive";
    const next = STAGES[STAGES.indexOf(p.stage) + 1];
    const untilWake = p.asleep ? ((cfg.sleepTo - cfg.hourOf(p.at) + 24) % 24) * H : 0;
    return {
      phase,
      species: p.species,
      stage: p.stage,
      asleep: phase === "alive" && p.asleep,
      growing: phase === "alive" && p.asleep && !!next && p.age + untilWake >= dueAge(p, next),
      cracked: phase === "egg" && p.age > HATCH * 0.6,
      food: hearts(p.food),
      fun: hearts(p.fun),
      poops: p.poops,
      sick: p.sickFor !== null,
      critical: phase === "alive" && (p.hungryFor >= CRITICAL || (p.sickFor ?? 0) >= CRITICAL),
    };
  }

  const num = (v, lo = 0, hi = Number.MAX_SAFE_INTEGER) => Number.isFinite(v) && v >= lo && v <= hi;

  /**
   * Đọc dữ liệu đã lưu. `newer`: do bản plugin mới hơn ghi, không được ghi đè.
   * `broken`: không dùng được.
   */
  function parse(raw) {
    if (raw === undefined) return { pet: null };
    if (raw && Number.isInteger(raw.v) && raw.v > VERSION) return { pet: null, newer: true };
    const ok =
      raw !== null &&
      typeof raw === "object" &&
      raw.v === VERSION &&
      SPECIES.includes(raw.species) &&
      STAGES.includes(raw.stage) &&
      num(raw.seed) && num(raw.born) && num(raw.at) && num(raw.age) &&
      num(raw.food, 0, FULL) && num(raw.fun, 0, FULL) &&
      Number.isInteger(raw.poops) && num(raw.poops, 0, MAX_POOPS) &&
      num(raw.poopIn, 0, POOP) && num(raw.hungryFor) &&
      (raw.sickFor === null || num(raw.sickFor)) &&
      num(raw.days) && num(raw.goodDays) && num(raw.form) &&
      [raw.badDay, raw.short, raw.asleep].every((b) => typeof b === "boolean") &&
      (raw.dead === null || (typeof raw.dead === "object" && num(raw.dead.at)));
    if (!ok) return { pet: null, broken: true };
    // Phần thêm, có thể thiếu; sai thì bỏ chứ không bỏ cả con.
    const { seen, name, before, ...pet } = raw;
    if (num(seen)) pet.seen = seen;
    if (typeof name === "string") pet.name = name;
    if (pet.dead && before && !before.dead) {
      const old = parse(before).pet;
      if (old) pet.before = old;
    }
    return { pet };
  }

  globalThis.PetLife = { SPECIES, STAGES, FULL, newPet, advance, feed, stroke, clean, cure, view, parse };
})();
