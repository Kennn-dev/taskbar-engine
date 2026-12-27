// Cả dây chuyền: xếp các bộ phận dọc taskbar, chuyền bi từ bộ phận này sang bộ phận kế, rồi lên dây lại.
(function () {
  "use strict";
  const { KIND_LIST, KINDS, make } = globalThis.ChainParts;
  const { ease } = globalThis.ChainPhysics;

  /** Bước tính cố định: hình nhanh hay chậm thì cú va vẫn như nhau. */
  const STEP = 1 / 480;
  const REST_AFTER = 2.6; // chuông reo xong bao lâu thì lên dây lại
  const REWIND = 1.5;
  const WAVE = 0.12; // bộ phận bên trái lên dây trễ hơn bên phải
  const STUCK = 7; // một bộ phận chạy lâu hơn chừng này là kẹt
  const MAX_PUFFS = 90;
  const DEFAULT_ORDER = ["domino", "loop", "cradle", "sling", "screw", "lift", "domino", "cradle", "loop", "lift", "sling", "screw"];
  /** Khay hệ thống và đồng hồ chiếm khoảng này ở mép phải. */
  const TRAY = 0.17;
  const EDGE = 0.012;

  const known = (list) => (Array.isArray(list) ? list.filter((t) => KIND_LIST.includes(t)) : []);
  /** Bản lưu thiếu hay hỏng thì lấy thứ tự mặc định cho phần còn thiếu. */
  function fullOrder(saved) {
    const got = known(saved).slice(0, DEFAULT_ORDER.length);
    return [...got, ...DEFAULT_ORDER.slice(got.length)];
  }

  const WIDTH = Object.fromEntries([...KIND_LIST, "start", "finish"].map((t) => [t, make(t, { count: 0 }).w]));

  function createMachine({ width, order, parts = 6, place = "around", count = 0, rnd = Math.random, steam = 0.6 }) {
    const line = []; // { part, x (đang vẽ), to (chỗ đúng) }
    const puffs = [];
    const sparks = [];
    let kinds = fullOrder(order);
    let used = 0;
    let state = "ready"; // ready → run → ring → rewind → ready
    let clock = 0;
    let active = -1;
    let since = 0;
    let rest = 0;
    let runs = count;
    let onDone = () => {};

    function env(unit) {
      return {
        rnd,
        count: runs,
        out(v, rot) {
          const i = line.indexOf(unit) + 1;
          if (!line[i]) return;
          active = i;
          since = 0;
          line[i].part.enter(v, rot);
        },
        puff(x, y, n, side = 0) {
          for (let i = 0; i < Math.round(n * steam * 1.7) && puffs.length < MAX_PUFFS; i++) {
            puffs.push({
              x: unit.x + x + (rnd() - 0.5) * 2, y, vx: (rnd() - 0.5) * 16 + side * rnd(), vy: -8 - rnd() * 22,
              r: 1 + rnd() * 1.2, age: 0, life: 0.6 + rnd() * 0.7,
            });
          }
        },
        clank: (x, y, size = 1) => sparks.push({ x: unit.x + x, y, size, age: 0, turn: rnd() * 3 }),
        done() {
          state = "ring";
          rest = 0;
          runs++;
          onDone(runs);
        },
      };
    }

    function add(type, w) {
      const unit = { x: 0, to: 0 };
      unit.part = make(type, env(unit), w);
      return unit;
    }

    /** Có bao nhiêu bộ phận vừa chỗ. Hẹp quá không tách hai bên được thì đứng liền một khối. */
    function lay(whole = place === "around") {
      const pipe = whole ? 60 : 0;
      const room = whole ? width * (1 - TRAY - EDGE) : width * 0.98;
      let n = 0;
      let sum = WIDTH.start + WIDTH.finish;
      while (n < Math.min(parts, kinds.length) && sum + pipe + WIDTH[kinds[n]] <= room) sum += WIDTH[kinds[n++]];
      return whole && n < 2 ? lay(false) : { n, sum, whole, room };
    }

    function build() {
      line.length = 0;
      puffs.length = 0;
      sparks.length = 0;
      const { n, sum, whole, room } = lay();
      used = n;
      line.push(add("start"));
      kinds.slice(0, n).forEach((t) => line.push(add(t)));
      line.push(add("finish"));
      if (whole) line.splice(1 + Math.ceil(n / 2), 0, add("tube", Math.max(40, room - sum)));
      state = "ready";
      active = -1;
      arrange();
      for (const u of line) u.x = u.to;
    }

    function arrange() {
      const total = line.reduce((s, u) => s + u.part.w, 0);
      const free = Math.max(0, width - total);
      let x = { around: width * EDGE, left: width * EDGE, center: free / 2, right: width * (1 - TRAY) - total }[place] ?? 0;
      x = Math.min(free, Math.max(0, x));
      for (const u of line) {
        u.to = x;
        x += u.part.w;
      }
    }

    const movable = () => line.filter((u) => KINDS[u.part.type]);

    function sim(dt) {
      for (const u of line) {
        if (u.back !== undefined) {
          u.back += dt / REWIND;
          if (u.back > 0) u.part.rewind(Math.min(1, u.back));
          if (u.back >= 1) u.back = undefined;
        }
        u.part.step(dt);
        if (state === "ring" || state === "rewind") u.part.sweep?.(dt);
      }
    }

    let left = 0;
    function step(seconds) {
      left += Math.min(0.1, seconds);
      while (left >= STEP) {
        left -= STEP;
        clock += STEP;
        sim(STEP);
        if (state === "run") {
          since += STEP;
          const u = line[active];
          if (u && u.part.type !== "tube" && since > STUCK) {
            since = STUCK - 1.5;
            u.part.nudge?.();
          }
        } else if (state === "ring") {
          rest += STEP;
          if (rest > REST_AFTER) {
            state = "rewind";
            line.forEach((v, i) => {
              v.back = (-(line.length - 1 - i) * WAVE) / REWIND;
            });
            rest = 0;
          }
        } else if (state === "rewind") {
          rest += STEP;
          if (rest > REWIND + line.length * WAVE + 0.9) {
            state = "ready";
            active = -1;
            for (const v of line) v.back = undefined;
          }
        }
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const q = puffs[i];
        q.age += seconds;
        if (q.age > q.life) puffs.splice(i, 1);
        q.x += q.vx * seconds;
        q.y += q.vy * seconds;
        q.vx *= Math.exp(-2.4 * seconds);
        q.vy *= Math.exp(-1.6 * seconds);
        q.r += 3.4 * seconds;
      }
      for (let i = sparks.length - 1; i >= 0; i--) if ((sparks[i].age += seconds) > 0.22) sparks.splice(i, 1);
      for (const u of line) {
        if (u.held) continue;
        u.x += (u.to - u.x) * Math.min(1, seconds * 13);
        if (Math.abs(u.to - u.x) < 0.05) u.x = u.to;
      }
    }

    function pull() {
      if (state !== "ready" || line.some((u) => u.held)) return false;
      for (const u of line) u.x = u.to;
      state = "run";
      active = 0;
      since = 0;
      line[0].part.pull();
      return true;
    }

    /** Ghi lại thứ tự đang xếp vào `kinds` (phần chưa dùng giữ nguyên). */
    const keep = () => (kinds = [...movable().map((u) => u.part.type), ...kinds.slice(used)]);

    /** Kéo một bộ phận: nó theo tay, các bộ phận khác dạt ra nhường chỗ. */
    function drag(unit, x) {
      if (state !== "ready") return false;
      unit.held = true;
      unit.x = Math.min(width - unit.part.w, Math.max(0, x));
      let moved = false;
      // Đổi chỗ khi mép đi trước vượt qua tâm bộ phận bên cạnh; rê nhanh thì vượt nhiều cái một lúc.
      for (let n = 0; n < line.length; n++) {
        const here = line.indexOf(unit);
        const spots = line.map((u, i) => (KINDS[u.part.type] ? i : -1)).filter((i) => i >= 0);
        const at = spots.indexOf(here);
        const passed = (i, right) => {
          const other = line[i];
          if (!other) return false;
          const c = other.to + other.part.w / 2;
          return right ? unit.x + unit.part.w > c : unit.x < c;
        };
        const next = passed(spots[at + 1], true) ? spots[at + 1] : passed(spots[at - 1], false) ? spots[at - 1] : -1;
        if (next < 0) break;
        line[here] = line[next];
        line[next] = unit;
        arrange();
        moved = true;
      }
      return moved;
    }

    function drop(unit) {
      unit.held = false;
      keep();
    }

    /** Thay bộ phận bằng loại kế tiếp còn vừa chỗ; hơi nước che lúc đổi. */
    function swap(unit) {
      if (state !== "ready") return false;
      const { room } = lay();
      const others = line.reduce((s, u) => s + (u === unit || u.part.type === "tube" ? 0 : u.part.w), 0);
      const pipe = line.find((u) => u.part.type === "tube");
      const i = KIND_LIST.indexOf(unit.part.type);
      for (let n = 1; n < KIND_LIST.length; n++) {
        const type = KIND_LIST[(i + n) % KIND_LIST.length];
        const space = room - others - (pipe ? 40 : 0);
        if (WIDTH[type] > space) continue;
        unit.part = make(type, env(unit));
        if (pipe) pipe.part = make("tube", env(pipe), Math.max(40, room - others - WIDTH[type]));
        arrange();
        for (let k = 0; k < 5; k++) env(unit).puff((unit.part.w * (k + 0.5)) / 5, 20, 4);
        keep();
        return true;
      }
      return false;
    }

    build();

    return {
      line, puffs, sparks, step, pull, drag, drop, swap, movable,
      get state() { return state; },
      get order() { return kinds.slice(); },
      get runs() { return runs; },
      get moving() {
        return state !== "ready" || puffs.length > 0 || sparks.length > 0 || line.some((u) => u.held || u.x !== u.to);
      },
      get clock() { return clock; },
      get active() { return active; },
      set steam(v) { steam = v; },
      set onDone(fn) { onDone = fn; },
      setRuns(n) {
        runs = n;
        const end = line[line.length - 1].part;
        end.count = end.wheel = n;
      },
      /** Hơi rỉ nhẹ lúc nghỉ, cho thấy nồi hơi vẫn nóng. */
      breathe() {
        const u = line[Math.floor(rnd() * line.length)];
        env(u).puff(u.part.w * rnd(), 24, 2);
      },
    };
  }

  globalThis.ChainMachine = { createMachine, fullOrder, DEFAULT_ORDER, WIDTH, ease };
})();
