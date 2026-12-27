// Luật chơi của bưu điện ống hơi: viên ống, chỗ rẽ, bàn phân thư, người bẻ ghi. Không biết gì về canvas hay host.
// Đơn vị dài: 1/32 chiều cao taskbar. Thời gian: giây.
(function () {
  "use strict";

  const INTAKE = 98; // khối máy bơm và loa bên trái
  const MOUTH = INTAKE - 14; // tâm viên ống lúc nằm chờ trong nòng
  const JUNCTION = 14; // chỗ rẽ, tính từ mép trái của gian
  const MIN_BAY = 100;
  const MAX_BAY = 170;
  const WANT_BAY = 122;
  const SEND_DELAY = 0.45;
  const BRANCH = 25; // chiều dài ống nhánh
  const CLEAR = 13; // viên ống ở gần chỗ rẽ hơn chừng này thì chưa bẻ ghi được
  const KEEP = 62; // khoảng cách ít nhất giữa hai viên ống trong đường chính
  const QUEUE_STEP = 4;
  const BACK_TO_HELPER = 45; // giây không ai bấm thì người bẻ ghi tự làm
  const KINDS = ["circle", "triangle", "square", "cross", "ring"];

  /** Chia bề ngang thành các gian. Hẹp quá thì báo hệ số thu nhỏ thay vì cắt bớt. */
  function floorPlan(units) {
    const least = INTAKE + MIN_BAY * 2;
    const L = Math.max(units, least);
    const bays = Math.max(2, Math.min(KINDS.length, Math.round((L - INTAKE) / WANT_BAY)));
    const bay = Math.min(MAX_BAY, (L - INTAKE) / bays);
    return {
      shrink: units / L,
      bays,
      bay,
      width: INTAKE + bay * bays,
      from: Array.from({ length: bays }, (_, i) => INTAKE + bay * i),
      junction: Array.from({ length: bays }, (_, i) => INTAKE + bay * i + JUNCTION),
    };
  }

  const JOB = { land: 0.3, hits: [0.65, 1.05], fly: 1.3, done: 1.85 };
  const WRONG = { land: 0.3, hits: [1.2], fly: 1.5, done: 2 };

  function createOffice(plan, { rnd = Math.random, pace = 1 } = {}) {
    let nextId = 1;
    let sinceSend = 0;
    let idle = Infinity; // vừa mở thì người bẻ ghi làm trước
    const recent = [];
    const returns = []; // thư gửi nhầm, đang trên đường quay lại nòng
    const events = [];

    const o = {
      plan,
      pace,
      t: 0,
      open: plan.junction.map(() => false),
      want: plan.junction.map(() => null), // bấm lúc viên ống đang qua: chờ nó qua rồi bẻ
      swing: plan.junction.map(() => 0), // 0 đi thẳng … 1 rẽ xuống, để vẽ ghi quay
      capsules: [],
      loaded: null,
      desks: plan.junction.map(() => ({ job: null, queue: [], sack: 0, cheer: 0, sulk: 0, count: 0 })),
      streak: 0,
      helper: { x: INTAKE + 6, dir: 1, state: "rest", t: 0, target: null, walked: 0 },
      get auto() {
        return idle > BACK_TO_HELPER;
      },
      get speed() {
        return (o.auto ? 78 : 58 * (1 + Math.min(o.streak, 40) * 0.028)) * o.pace;
      },
      toggle,
      step,
      handBack,
      wake,
    };
    o.open[plan.bays - 1] = true; // gian cuối: hết đường, luôn rẽ xuống
    o.swing[plan.bays - 1] = 1;
    load();

    function pickDest() {
      let d;
      do d = Math.floor(rnd() * plan.bays) % plan.bays;
      while (recent.length >= 2 && recent.at(-1) === d && recent.at(-2) === d);
      recent.push(d);
      if (recent.length > 2) recent.shift();
      return d;
    }

    function load() {
      const back = returns[0]?.wait <= 0 ? returns.shift() : null;
      o.loaded = back
        ? { id: nextId++, dest: back.dest, express: false, again: true, t: 0 }
        : { id: nextId++, dest: pickDest(), express: rnd() < 0.09, again: false, t: 0 };
    }

    function busy(i) {
      const x = plan.junction[i];
      return o.capsules.some((c) => (c.on === null ? c.x > x - CLEAR && c.x < x + CLEAR : c.on === i && c.s < CLEAR));
    }

    function flip(i, to) {
      o.open[i] = to;
      o.want[i] = null;
      events.push({ type: "flip", bay: i });
    }

    /** Người chơi bấm vào chỗ rẽ. Trả về false nếu gian này không có ghi. */
    function toggle(i) {
      if (!(i >= 0 && i < plan.bays - 1)) return false;
      wake();
      const to = !(o.want[i] ?? o.open[i]);
      if (busy(i)) o.want[i] = to === o.open[i] ? null : to;
      else flip(i, to);
      return true;
    }

    function wake() {
      if (o.auto) o.streak = 0;
      idle = 0;
    }
    function handBack() {
      idle = Infinity;
      o.streak = 0;
    }

    // ---- Người bẻ ghi: đi bộ tới từng chỗ rẽ cần đổi, nên chậm mà chắc ----

    function nextFix() {
      const c = o.loaded;
      if (!c) return null;
      for (let i = 0; i < plan.bays - 1 && i <= c.dest; i++) if ((o.want[i] ?? o.open[i]) !== (i === c.dest)) return i;
      return null;
    }

    function moveHelper(dt) {
      const h = o.helper;
      h.t += dt;
      const go = (x) => {
        const d = x - h.x;
        if (Math.abs(d) < 0.8) return true;
        h.dir = Math.sign(d);
        const step = Math.min(Math.abs(d), 34 * dt);
        h.x += h.dir * step;
        h.walked += step;
        if (h.state !== "walk") Object.assign(h, { state: "walk", t: 0 });
        return false;
      };
      if (h.state === "pull") {
        if (h.t > 0.35 && h.target !== null && !busy(h.target)) {
          flip(h.target, !o.open[h.target]);
          h.target = null;
        }
        if (h.t > 0.7 && h.target === null) Object.assign(h, { state: "rest", t: 0 });
        return;
      }
      if (!o.auto) {
        if (go(INTAKE + 6) && h.state !== "read") Object.assign(h, { state: "read", t: 0, dir: 1 });
        return;
      }
      const fix = nextFix();
      // Viên ống trước còn chưa qua chỗ rẽ này thì đứng chờ, đừng bẻ dưới bụng nó.
      if (fix === null || o.capsules.some((c) => c.on === null && c.x < plan.junction[fix] + CLEAR)) {
        if (h.state !== "rest") Object.assign(h, { state: "rest", t: 0 });
        return;
      }
      if (go(plan.junction[fix] - 7)) Object.assign(h, { state: "pull", t: 0, target: fix, dir: 1 });
    }

    // ---- Viên ống ----

    function ready() {
      const last = o.capsules.filter((c) => c.on === null).at(-1);
      if (o.auto) return !o.capsules.length && nextFix() === null && o.helper.state === "rest" && sinceSend > 3 / o.pace;
      return (!last || last.x - MOUTH > gap()) && sinceSend > 0.6 && o.desks.every((d) => d.queue.length < 2);
    }
    const gap = () => Math.max(92, plan.bay * 1.25 - o.streak * 1.6);

    function moveCapsules(dt) {
      for (const c of [...o.capsules]) {
        const v = o.speed * (c.express ? 1.45 : 1);
        if (c.on === null) {
          const before = c.x;
          // Thư hỏa tốc bắt kịp viên trước thì chạy theo sau, để người chơi còn kịp bẻ ghi giữa hai viên.
          const ahead = Math.min(...o.capsules.map((e) => (e !== c && e.on === null && e.x > c.x ? e.x : Infinity)));
          c.x = Math.max(c.x, Math.min(c.x + v * dt, ahead - KEEP));
          const i = plan.junction.findIndex((x) => before < x && c.x >= x);
          if (i >= 0 && o.open[i]) Object.assign(c, { on: i, s: c.x - plan.junction[i] });
        } else {
          const d = o.desks[c.on];
          const place = d.queue.indexOf(c);
          if (place < 0) d.queue.push(c);
          const stop = BRANCH - QUEUE_STEP * (Math.max(0, d.queue.indexOf(c)) + (d.job ? 1 : 0));
          c.s = Math.min(Math.max(c.s, stop), c.s + v * 0.9 * dt);
          if (!d.job && d.queue[0] === c && c.s >= BRANCH - 0.01) {
            d.queue.shift();
            o.capsules.splice(o.capsules.indexOf(c), 1);
            land(c, c.on);
          }
        }
      }
    }

    function land(c, i) {
      const d = o.desks[i];
      const right = c.dest === i;
      d.job = { cap: c, right, t: 0, hit: 0 };
      if (right) {
        if (!o.auto) o.streak++;
        const worth = c.express ? 3 : 1;
        d.count += worth;
        events.push({ type: "sorted", bay: i, worth, streak: o.streak, auto: o.auto });
      } else {
        const lost = o.streak;
        o.streak = 0;
        returns.push({ dest: c.dest, wait: 2.6 });
        events.push({ type: "wrong", bay: i, lost });
      }
    }

    function work(dt) {
      o.desks.forEach((d, i) => {
        d.cheer = Math.max(0, d.cheer - dt);
        d.sulk = Math.max(0, d.sulk - dt);
        const j = d.job;
        if (!j) return;
        const plan = j.right ? JOB : WRONG;
        j.t += dt * (o.auto ? 1 : 1.15 * (1 + Math.min(o.streak, 40) * 0.028)); // việc dồn thì tay nhanh hơn
        while (j.hit < plan.hits.length && j.t >= plan.hits[j.hit]) {
          j.hit++;
          events.push({ type: "stamp", bay: i, right: j.right });
        }
        if (j.t < plan.done) return;
        d.job = null;
        if (!j.right) d.sulk = 1.2;
        else if (++d.sack >= 8) {
          d.sack = 0;
          d.cheer = 2;
          events.push({ type: "full", bay: i });
        }
      });
    }

    function step(dt) {
      o.t += dt;
      sinceSend += dt;
      const was = o.auto;
      idle += dt;
      if (!was && o.auto) o.streak = 0;
      for (const r of returns) r.wait -= dt;
      o.want.forEach((w, i) => w !== null && !busy(i) && flip(i, w));
      o.swing = o.swing.map((s, i) => {
        const to = o.open[i] ? 1 : 0;
        return s + Math.sign(to - s) * Math.min(Math.abs(to - s), dt * 7);
      });
      moveHelper(dt);
      moveCapsules(dt);
      work(dt);
      if (o.loaded) {
        o.loaded.t += dt;
        if (o.loaded.t > SEND_DELAY && ready()) {
          const { id, dest, express, again } = o.loaded;
          o.capsules.push({ id, dest, express, again, on: null, x: MOUTH, s: 0 });
          o.loaded = null;
          sinceSend = 0;
          events.push({ type: "send", express });
        }
      } else if (sinceSend > 0.4) load();
      return events.splice(0);
    }

    return o;
  }

  globalThis.PostOffice = { createOffice, floorPlan, KINDS, INTAKE, MOUTH, BRANCH, JOB, WRONG };
})();
