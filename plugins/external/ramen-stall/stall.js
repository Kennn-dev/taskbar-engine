// Luật của quán: ai ghé, gọi gì, nấu tới đâu. Hàm thuần theo `dt`, không biết tới host hay hình.
// Bỏ mặc thì ông chủ tự nấu, chậm rãi; người dùng bấm thì nhanh hơn và canh đúng lúc được khen.
(function () {
  "use strict";

  const TOPPINGS = ["egg", "nori", "naruto", "chili"];
  const SEATS = [36, 103, 170];
  const DOOR = -26;

  /** `walk`: u mỗi giây. `eat`: ăn bao lâu. `extra`: gọi thêm mấy món rắc. `often`: hay ghé cỡ nào. */
  const FOLK = {
    salary: { walk: 34, eat: 5200, extra: 2, often: 5 },
    student: { walk: 42, eat: 5600, extra: 2, often: 5 },
    granny: { walk: 11, eat: 1900, extra: 1, often: 4 },
    sumo: { walk: 22, eat: 2600, extra: 3, often: 3 },
    robot: { walk: 26, eat: 4600, extra: 1, often: 3 },
    ghost: { walk: 18, eat: 5000, extra: 1, often: 2 },
    ninja: { walk: Infinity, eat: 1300, extra: 2, often: 2 },
  };
  const WHO = Object.keys(FOLK);

  /** Giờ sôi vừa tới. Sớm hơn thì mì cứng, muộn hơn thì nhũn. */
  const READY_FROM = 3000;
  const READY_TO = 6200;
  // Không ai bấm thì ông chủ tự làm sau chừng này.
  const SELF = { empty: 4200, boil: 8200, top: 3000, ready: 3200 };
  const LISTEN = 1300;
  const LIFT = 800;
  const SLIDE = 620;
  const POOF = 700;
  const HAPPY = 1900;
  /** Khách tới cách nhau bao lâu (ms), theo cài đặt; đang có người chơi thì tới dồn hơn. */
  const PACE = { calm: [45_000, 100_000], normal: [16_000, 42_000], busy: [4000, 12_000] };
  const PLAYING = 45_000;

  function createStall({ rnd, pace = "normal" }) {
    const seats = [null, null, null];
    let next = 1500;
    let quiet = PLAYING;
    let count = 0;
    let last = null;
    /** Tô đang làm: { step, t, seat, need, on, lifted, slip, touched } */
    let job = null;
    let events = [];

    const emit = (type, data) => events.push({ type, ...data });
    const span = ([a, b]) => a + rnd() * (b - a);

    function pick() {
      const here = seats.map((c) => c?.who);
      const list = WHO.filter((w) => !here.includes(w) && w !== last);
      let left = rnd() * list.reduce((sum, w) => sum + FOLK[w].often, 0);
      for (const w of list) if ((left -= FOLK[w].often) < 0) return w;
      return list[0];
    }

    function wish(n) {
      const pool = [...TOPPINGS];
      return Array.from({ length: n }, () => pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    }

    function arrive(who = pick()) {
      const free = [0, 1, 2].filter((s) => !seats[s]);
      if (!free.length) return false;
      const seat = free[Math.floor(rnd() * free.length)];
      const f = FOLK[who];
      last = who;
      count += 1;
      seats[seat] = { who, seat, nth: count, phase: "enter", t: 0, x: f.walk === Infinity ? SEATS[seat] : DOOR, order: wish(1 + Math.floor(rnd() * f.extra)), great: false };
      emit("enter", { who, seat });
      return true;
    }

    const set = (c, phase) => {
      c.phase = phase;
      c.t = 0;
    };

    function stepFolk(dt) {
      for (const c of seats) {
        if (!c) continue;
        const f = FOLK[c.who];
        c.t += dt;
        if (c.phase === "enter") {
          c.x = f.walk === Infinity ? SEATS[c.seat] : Math.min(SEATS[c.seat], c.x + (f.walk * dt) / 1000);
          if (c.x >= SEATS[c.seat] && (f.walk !== Infinity || c.t >= POOF)) {
            set(c, "wait");
            emit("sit", { who: c.who, seat: c.seat });
          }
        } else if (c.phase === "eat" && c.t >= f.eat) {
          set(c, "happy");
          emit("done", { who: c.who, seat: c.seat, great: c.great });
        } else if (c.phase === "happy" && c.t >= HAPPY) {
          set(c, "leave");
          emit("leave", { who: c.who, seat: c.seat });
        } else if (c.phase === "leave") {
          if (f.walk !== Infinity) c.x -= (f.walk * dt) / 1000;
          if (f.walk === Infinity ? c.t >= POOF : c.x <= DOOR) seats[c.seat] = null;
        }
      }
    }

    const go = (step) => {
      job.step = step;
      job.t = 0;
    };

    function drop() {
      go("boil");
      emit("drop");
    }

    function lift(hand) {
      const right = job.t >= READY_FROM && job.t <= READY_TO;
      job.lifted = !hand ? "self" : right ? "right" : job.t < READY_FROM ? "early" : "late";
      go("lift");
      emit("lift", { how: job.lifted });
    }

    function add(kind) {
      job.on.push(kind);
      job.t = 0;
      emit("top", { kind });
      if (job.on.length === job.need.length) go("ready");
    }

    function serve() {
      go("slide");
      emit("slide", { seat: job.seat });
    }

    function stepJob(dt) {
      if (!job) {
        const first = seats.filter((c) => c?.phase === "wait").sort((a, b) => a.nth - b.nth)[0];
        if (!first) return;
        job = { step: "listen", t: 0, seat: first.seat, need: first.order, on: [], lifted: null, slip: 0 };
        emit("order", { seat: first.seat });
        return;
      }
      job.t += dt;
      const { step, t } = job;
      if (step === "listen" && t >= LISTEN) go("empty");
      else if (step === "empty" && t >= SELF.empty) drop();
      else if (step === "boil" && t >= SELF.boil) lift(false);
      else if (step === "lift" && t >= LIFT) go("top");
      else if (step === "top" && t >= SELF.top) add(job.need[job.on.length]);
      else if (step === "ready" && t >= SELF.ready) serve();
      else if (step === "slide" && t >= SLIDE) {
        const c = seats[job.seat];
        c.great = job.lifted === "right" && job.slip === 0;
        set(c, "eat");
        emit("served", { who: c.who, seat: c.seat, great: c.great });
        job = null;
      }
    }

    function step(dt) {
      quiet += dt;
      next -= dt;
      if (next <= 0) {
        arrive();
        next = span(PACE[pace] ?? PACE.normal) * (quiet < PLAYING ? 0.35 : 1);
      }
      stepFolk(dt);
      stepJob(dt);
      const out = events;
      events = [];
      return out;
    }

    /** Người dùng bấm. `what`: "pot", "bowl" hoặc tên món rắc. Trả lại có việc gì xảy ra không. */
    function press(what) {
      quiet = 0;
      // Quán vắng mà có người muốn chơi thì khách tới sớm.
      if (!job && !seats.some(Boolean)) next = Math.min(next, 900);
      if (!job) return false;
      const { step } = job;
      if (what === "pot" && step === "empty") drop();
      else if (what === "pot" && step === "boil") lift(true);
      else if (what === "bowl" && step === "ready") serve();
      else if (TOPPINGS.includes(what) && step === "top") {
        if (job.need.includes(what) && !job.on.includes(what)) add(what);
        else {
          job.slip += 1;
          job.t = 0;
          emit("wrong", { kind: what });
        }
      } else return false;
      return true;
    }

    return {
      seats,
      step,
      press,
      arrive,
      get job() {
        return job;
      },
      set pace(p) {
        if (p === pace) return;
        pace = p;
        next = Math.min(next, span(PACE[pace] ?? PACE.normal));
      },
    };
  }

  const cooked = (t) => (t < READY_FROM ? "early" : t <= READY_TO ? "right" : "late");

  // ---- Sổ của quán ----------------------------------------------------------------------

  const SCHEMA = 1;
  const fresh = () => ({ schemaVersion: SCHEMA, total: 0, great: 0, day: "", today: 0, visits: {} });
  const count = (n) => (Number.isInteger(n) && n >= 0 ? n : 0);

  function dayOf(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  }

  /** Đọc sổ. Sổ của plugin mới hơn thì không đụng vào (`newer`). */
  function parse(v) {
    if (!v || typeof v !== "object") return { state: fresh() };
    if (v.schemaVersion > SCHEMA) return { state: fresh(), newer: true };
    const visits = {};
    for (const w of WHO) if (count(v.visits?.[w])) visits[w] = v.visits[w];
    return { state: { schemaVersion: SCHEMA, total: count(v.total), great: count(v.great), day: typeof v.day === "string" ? v.day : "", today: count(v.today), visits } };
  }

  function record(s, { who, great }, now) {
    const day = dayOf(now);
    return {
      ...s,
      total: s.total + 1,
      great: s.great + (great ? 1 : 0),
      day,
      today: (s.day === day ? s.today : 0) + 1,
      visits: { ...s.visits, [who]: (s.visits[who] ?? 0) + 1 },
    };
  }
  const soldToday = (s, now) => (s.day === dayOf(now) ? s.today : 0);

  globalThis.RamenStall = { createStall, cooked, TOPPINGS, SEATS, FOLK, WHO, READY_FROM, READY_TO, SLIDE, LIFT, POOF, HAPPY, fresh, parse, record, soldToday };
})();
