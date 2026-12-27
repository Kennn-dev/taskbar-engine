// Đàn kiến: hang, đường đi và công việc của từng con. Không biết gì về host hay canvas.
// Đơn vị "ô" = 1/32 chiều cao taskbar, gốc ở góc trên-trái tờ giấy. Thời gian tính bằng ms.
//
// Kiến bám trên hai đường liền: A (mép giấy bên trái, vách trái cửa hang, rồi sàn) và B (mép giấy bên
// phải, vách phải, rồi trần). Hai đường gặp nhau ở chỗ đang đào. Nhờ vậy con vào đi sàn, con ra đi trần,
// và bàn chân luôn đặt đúng trên vách.
(function () {
  "use strict";

  const H = 32;
  const MAX_STEP = 100;
  /** Lề trái của giấy vở, chỗ ghi chú. Hẹp quá thì bỏ lề. */
  const MARGIN = 46;
  const TOP = 1.2;
  const HALF = 7.2;
  const MAX_CRUMBS = 8;
  const MAX_FOOD = 22;
  /** Mỗi lần gặm được chừng này ô. */
  const BITE = 0.4;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function random(seed) {
    let s = seed >>> 0 || 1;
    return () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      s >>>= 0;
      return s / 4294967296;
    };
  }

  /** CPU → độ tất bật. Đầu thấp được kéo lên vì máy thường chỉ bận 5–30%. */
  const activityOf = (cpu) => clamp(0.06 + 0.94 * Math.pow(clamp(cpu, 0, 1), 0.7), 0, 1);

  /** Đường gấp khúc có đo chiều dài. */
  function curve(points) {
    let pts = points;
    for (let k = 0; k < 2; k++) {
      const out = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const [a, b] = [pts[i], pts[i + 1]];
        out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
      }
      out.push(pts[pts.length - 1]);
      pts = out;
    }
    const at = [0];
    for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const length = at[at.length - 1];
    function point(d) {
      const v = clamp(d, 0, length);
      let lo = 0;
      let hi = at.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (at[mid] <= v) lo = mid;
        else hi = mid;
      }
      const t = at[hi] > at[lo] ? (v - at[lo]) / (at[hi] - at[lo]) : 0;
      return { x: lerp(pts[lo][0], pts[hi][0], t), y: lerp(pts[lo][1], pts[hi][1], t) };
    }
    return {
      pts,
      length,
      point,
      /** Chỗ trên đường có hoành độ gần `x` nhất, chỉ tính phần thỏa `where`. */
      find(x, where) {
        let best = 0;
        let gap = Infinity;
        for (let i = 0; i < pts.length; i++) {
          if (!where(pts[i])) continue;
          const g = Math.abs(pts[i][0] - x);
          if (g < gap) {
            gap = g;
            best = at[i];
          }
        }
        return best;
      },
    };
  }

  function createColony(seed) {
    let rnd = random(seed || 1);
    let width = 0;
    let load = null;
    let own = 0;
    let A = null;
    let B = null;
    let rooms = [];
    const world = {
      page: 1,
      seed: seed || 1,
      dug: 0,
      mound: 0,
      margin: 0,
      door: 0,
      food: 6,
      wantFood: 9,
      queen: 0,
      store: 0,
      revision: 0,
    };
    const ants = [];
    const crumbs = [];
    const dust = [];

    // ---- hang ----

    const middle = (x) => 17.2 + 2.1 * Math.sin(x / 41 + (world.seed % 17)) + 1.1 * Math.sin(x / 17 + (world.seed % 5));
    function bulge(x) {
      let b = 0;
      for (const r of rooms) {
        const d = Math.abs(x - r) / 27;
        if (d < 1) b = Math.max(b, Math.pow(Math.cos((d * Math.PI) / 2), 0.8));
      }
      return b;
    }
    const floor = (x) => Math.min(H - 2.2, middle(x) + HALF + bulge(x) * 5);
    const ceil = (x) => Math.max(4.4, middle(x) - HALF - bulge(x) * 4);

    const full = () => width - 12;
    const least = () => Math.min(full(), world.door + 26);

    /** Đống đất cạnh cửa hang, cao dần theo số lần đổ. */
    const moundX = () => world.door + 22;
    const moundAt = (x) => {
      const d = (x - moundX()) / 13;
      return Math.abs(d) < 1 ? Math.min(5, world.mound * 0.045) * Math.pow(Math.cos((d * Math.PI) / 2), 1.3) : 0;
    };

    function dig() {
      const { door, dug } = world;
      const a = [[1, TOP], [door - 8, TOP], [door - 6, TOP + 1.5]];
      const f0 = floor(door);
      a.push([door - 6.5, f0 - 5], [door - 5, f0 - 1.5]);
      for (let x = door; x < dug - 5; x += 4) a.push([x, floor(x)]);
      const m = middle(dug);
      a.push([dug - 4, lerp(floor(dug), m, 0.1)], [dug - 0.8, lerp(floor(dug), m, 0.5)], [dug, m]);
      const b = [[width - 1, TOP]];
      for (let x = width - 6; x > door + 9; x -= 4) b.push([x, TOP - moundAt(x)]);
      b.push([door + 6.5, TOP + 1], [door + 6.5, ceil(door + 8) - 1.5]);
      for (let x = door + 10; x < dug - 5; x += 4) b.push([x, ceil(x)]);
      b.push([dug - 4, lerp(ceil(dug), m, 0.1)], [dug - 0.8, lerp(ceil(dug), m, 0.5)], [dug, m]);
      A = curve(a);
      B = curve(b);
      world.revision++;
    }

    const path = (ant) => (ant.on === "A" ? A : B);
    const inside = (p) => p[1] > 6;
    const onFloor = (x) => A.find(clamp(x, world.door, world.dug - 3), (p) => p[1] > 14 && inside(p));
    const onCeiling = (x) => B.find(clamp(x, world.door + 12, world.dug - 3), (p) => p[0] > world.door + 8 && p[1] > 3.5);
    const onEdge = (c, x) => c.find(x, (p) => p[1] <= TOP + 0.3);

    // ---- đàn ----

    function newAnt(on, x) {
      return {
        on,
        d: on === "A" ? onFloor(x) : onCeiling(x),
        dir: rnd() < 0.5 ? 1 : -1,
        face: 1,
        phase: rnd() * 9,
        pace: 0.8 + rnd() * 0.4,
        speed: 0,
        size: 1.16 + rnd() * 0.16,
        carry: null,
        task: "wander",
        step: 0,
        wait: rnd() * 3000,
        pose: "stand",
        goal: null,
        fall: null,
        greet: 0,
        wave: rnd() * 9,
      };
    }

    const wanted = () => clamp(Math.round((world.dug - world.door) / 30), 3, 14);

    function layout(fraction) {
      world.margin = width >= 190 ? MARGIN : 0;
      world.door = world.margin + 17;
      world.store = world.door + 54;
      world.queen = world.door + 134;
      rooms = [world.store, world.queen];
      for (let x = world.queen + 104; x < width - 40; x += 92 + ((world.seed * 7 + x) % 31)) rooms.push(x);
      // Trang mới đã có sẵn một nửa hang: mở lên là thấy cả đàn, không phải chờ cả buổi.
      const half = lerp(world.door, full(), 0.5);
      const start = Math.max(Math.min(world.queen + 34, lerp(least(), full(), 0.55)), half);
      world.dug = fraction === null ? start : clamp(lerp(world.door, full(), fraction), least(), full());
      dig();
    }
    const fraction = () => (world.dug - world.door) / Math.max(1, full() - world.door);

    function settle() {
      ants.length = 0;
      crumbs.length = 0;
      dust.length = 0;
      for (let i = 0; i < wanted(); i++) {
        ants.push(newAnt(i % 3 ? "A" : "B", lerp(world.door + 14, world.dug - 8, (i + rnd()) / wanted())));
      }
    }

    // ---- việc ----

    /** Bao nhiêu con đang thức. Máy rảnh thì phần lớn ngủ trong buồng. */
    const awake = () => Math.max(2, Math.round(ants.length * lerp(0.3, 1, clamp(colony.activity * 1.35, 0, 1))));

    function give(ant, task) {
      ant.task = task;
      ant.step = 0;
      ant.goal = null;
      ant.wait = 0;
      ant.pose = "stand";
    }

    function pick(ant) {
      const act = colony.activity;
      const working = ants.filter((a) => a !== ant && a.task !== "rest").length;
      if (working >= awake() && !ant.carry) return give(ant, "rest");
      const diggers = ants.filter((a) => a.task === "dig").length;
      const foragers = ants.filter((a) => a.task === "forage").length;
      const r = rnd();
      if (diggers < 1 + act * ants.length * 0.55 && r < 0.55 + act * 0.3) return give(ant, "dig");
      if (foragers < 1 + act * 3 && r < 0.85) return give(ant, "forage");
      give(ant, "wander");
    }

    function free(ant) {
      return !ant.carry && !ant.fall && (ant.task === "rest" || ant.task === "wander" || (ant.task === "dig" && ant.step === 0));
    }

    function assignCrumbs() {
      for (const k of crumbs) {
        if (k.y < k.to || (k.by && k.by.task === "fetch" && k.by.crumb === k)) continue;
        k.by = null;
        let best = null;
        let gap = Infinity;
        for (const a of ants) {
          if (!free(a) || a.task === "fetch") continue;
          const g = Math.abs(pose(a).x - k.x) + (a.on === "B" ? 12 : 0);
          if (g < gap) [best, gap] = [a, g];
        }
        if (!best) return;
        give(best, "fetch");
        best.crumb = k;
        k.by = best;
      }
    }

    const at = (on, d) => ({ on, d });
    const pause = (ant, ms, how) => {
      ant.wait = ms * lerp(1.5, 0.45, colony.activity) * (0.7 + rnd() * 0.6);
      ant.pose = how || "stand";
    };

    /** Ăn bớt hay thêm một mẩu trong kho, tiến dần về lượng mong muốn. */
    function putFood() {
      world.food = Math.min(MAX_FOOD, world.food + 1);
      if (world.food > world.wantFood + 1) world.food -= 2;
      world.revision++;
    }

    /** Tới chỗ rồi thì làm gì tiếp. Mỗi việc là một chuỗi bước. */
    const TASKS = {
      dig(ant) {
        switch (ant.step++) {
          case 0:
            ant.goal = { on: "A", d: null }; // chỗ đang đào, luôn dời
            break;
          case 1:
            pause(ant, 2600, "dig");
            break;
          case 2:
            ant.carry = "soil";
            bite();
            ant.goal = at("B", onEdge(B, moundX() - 4 + rnd() * 10));
            break;
          case 3:
            ant.carry = null;
            world.mound = Math.min(110, world.mound + 1);
            dig();
            puff(pose(ant), 3);
            pause(ant, 400);
            break;
          case 4:
            ant.goal = at("A", onFloor(world.door + 14 + rnd() * 40));
            break;
          default:
            pick(ant);
        }
      },
      forage(ant) {
        switch (ant.step++) {
          case 0:
            ant.goal = at("A", onEdge(A, 5 + rnd() * Math.max(1, world.door - 22)));
            break;
          case 1:
            pause(ant, 1800, "sniff");
            break;
          case 2:
            ant.carry = "food";
            ant.goal = at("A", onFloor(world.store - 9 + rnd() * 6));
            break;
          case 3:
            ant.carry = null;
            putFood();
            pause(ant, 500);
            break;
          default:
            pick(ant);
        }
      },
      fetch(ant) {
        const k = ant.crumb;
        switch (ant.step++) {
          case 0:
            ant.goal = at("A", onFloor(k.x));
            break;
          case 1:
            pause(ant, 500, "sniff");
            break;
          case 2: {
            const i = crumbs.indexOf(k);
            if (i < 0) return pick(ant);
            crumbs.splice(i, 1);
            ant.carry = "food";
            ant.goal = at("A", onFloor(world.store - 9 + rnd() * 6));
            break;
          }
          case 3:
            ant.carry = null;
            putFood();
            pause(ant, 400);
            break;
          default:
            pick(ant);
        }
      },
      wander(ant) {
        switch (ant.step++) {
          case 0:
          case 2: {
            const x = lerp(world.door + 12, world.dug - 8, rnd());
            ant.goal = rnd() < 0.7 ? at("A", onFloor(x)) : at("B", onCeiling(x));
            break;
          }
          case 1:
          case 3:
            pause(ant, 2200, rnd() < 0.5 ? "groom" : "sniff");
            break;
          default:
            pick(ant);
        }
      },
      rest(ant) {
        switch (ant.step++) {
          case 0: {
            ant.goal = quietSpot(ant);
            break;
          }
          case 1:
            ant.wait = 6000 + rnd() * 9000;
            ant.pose = "sleep";
            break;
          default: {
            // Còn đủ con thức thì ngủ tiếp tại chỗ.
            const up = ants.filter((a) => a.task !== "rest").length;
            if (up < awake()) pick(ant);
            else ant.step = 1;
          }
        }
      },
    };

    /** Chỗ ngủ: trong hang, xa mọi con khác, xa kiến chúa và kho bánh, để không nằm chồng lên nhau. */
    function quietSpot(ant) {
      let best = null;
      let room = -1;
      for (let i = 0; i < 10; i++) {
        const x = lerp(world.door + 14, world.dug - 12, rnd());
        const on = rnd() < 0.55 ? "A" : "B";
        let near = on === "A" ? Math.min(Math.abs(x - world.queen) - 14, Math.abs(x - world.store) - 10) : 99;
        for (const o of ants) {
          if (o === ant || (o.goal ? o.goal.on : o.on) !== on) continue;
          const p = o.goal && o.goal.d !== null ? (on === "A" ? A : B).point(o.goal.d) : pose(o);
          near = Math.min(near, Math.abs(p.x - x));
        }
        if (near > room) [best, room] = [at(on, on === "A" ? onFloor(x) : onCeiling(x)), near];
      }
      return best;
    }

    function bite() {
      if (world.dug >= full()) return;
      world.dug = Math.min(full(), world.dug + BITE);
      dig();
    }

    function puff(p, n) {
      for (let i = 0; i < n && dust.length < 24; i++) {
        dust.push({ x: p.x, y: p.y, vx: (rnd() - 0.6) * 14, vy: -6 - rnd() * 10, life: 1 });
      }
    }

    // ---- đi ----

    /** Chỗ con kiến đang bám, hướng tới trước (`fx, fy`) và hướng lên lưng (`nx, ny`). */
    function pose(ant) {
      if (ant.fall) {
        const { from, to, t } = ant.fall;
        const e = t * t;
        const turn = Math.PI * Math.min(1, t * 1.15) * from.sign;
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        return {
          x: lerp(from.x, to.x, e),
          y: lerp(from.y, to.y, e),
          fx: from.fx * c - from.fy * s,
          fy: from.fx * s + from.fy * c,
          nx: from.nx * c - from.ny * s,
          ny: from.nx * s + from.ny * c,
        };
      }
      const line = path(ant);
      const p = line.point(ant.d);
      const a = line.point(ant.d - 3.5);
      const b = line.point(ant.d + 3.5);
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const [tx, ty] = [(b.x - a.x) / l, (b.y - a.y) / l];
      const side = ant.on === "A" ? 1 : -1;
      return { x: p.x, y: p.y, fx: tx, fy: ty, nx: ty * side, ny: -tx * side };
    }

    function letGo(ant) {
      const p = pose(ant);
      const d = onFloor(p.x);
      const to = A.point(d);
      ant.fall = { from: { ...p, sign: ant.dir }, to, d, t: 0 };
    }

    const goalOf = (ant) => (ant.goal.d === null ? A.length - 6 : ant.goal.d);

    /** @returns `true` khi đã tới nơi. */
    function walk(ant, dt) {
      const goal = ant.goal;
      let to;
      if (goal.on === ant.on) to = goalOf(ant);
      else if (ant.on === "A") to = A.length;
      else {
        // Từ trần xuống sàn: buông chân rơi xuống, đúng kiểu kiến.
        const p = B.point(ant.d);
        if (p.y > 3.5 && p.x > world.door + 14) {
          letGo(ant);
          return false;
        }
        to = B.length;
      }
      const left = to - ant.d;
      if (Math.abs(left) < 0.3) {
        if (goal.on === ant.on) return true;
        ant.on = ant.on === "A" ? "B" : "A";
        ant.d = path(ant).length;
        ant.dir = -1;
        ant.face = -ant.face;
        return false;
      }
      ant.dir = Math.sign(left);
      const top = lerp(7, 44, colony.activity) * ant.pace * (ant.carry ? 0.82 : 1) * (ant.task === "fetch" ? 1.5 : 1);
      let v = top;
      for (const o of ants) {
        if (o === ant || o.on !== ant.on || o.fall || o.task === "rest") continue;
        const ahead = (o.d - ant.d) * ant.dir;
        if (ahead <= 0 || ahead > 20) continue;
        if (o.dir === ant.dir && (o.goal || o.pose === "dig")) v = Math.min(v, ahead < 15 ? top * 0.12 : top * 0.6);
        else if (o.dir !== ant.dir && ahead < 17 && ant.greet <= 0 && o.greet <= 0 && colony.activity < 0.7 && o.goal) {
          // Gặp nhau thì dừng chạm râu một chút rồi đi tiếp.
          ant.greet = o.greet = 6000;
          ant.wait = o.wait = 450 + rnd() * 350;
          ant.pose = o.pose = "greet";
          return false;
        }
      }
      // Quay đầu xong mới bước.
      if (ant.face * ant.dir < 0.5) v = 0;
      ant.speed += (v - ant.speed) * Math.min(1, dt / 160);
      const go = Math.min(Math.abs(left), (ant.speed * dt) / 1000);
      ant.d += go * ant.dir;
      ant.phase += go / stride(ant);
      return false;
    }

    /** Bước dài hơn khi chạy. */
    const stride = (ant) => 5.4 + clamp(ant.speed / 44, 0, 1) * 3.4;

    function stepAnt(ant, dt) {
      ant.wave += (dt / 1000) * (3 + colony.activity * 9);
      ant.greet -= dt;
      ant.face = clamp(ant.face + Math.sign(ant.dir - ant.face) * Math.min(Math.abs(ant.dir - ant.face), dt / 130), -1, 1);
      if (ant.fall) {
        ant.fall.t += dt / 300;
        if (ant.fall.t < 1) return;
        ant.on = "A";
        ant.d = ant.fall.d;
        // Lộn nửa vòng: đang quay trái thì chạm đất quay phải.
        ant.dir = -ant.dir;
        ant.face = ant.dir;
        ant.fall = null;
        ant.speed = 0;
        return;
      }
      if (ant.wait > 0) {
        // Máy bận lên thì con đang ngủ cũng dậy sớm.
        ant.wait -= dt * (ant.pose === "sleep" ? 1 + colony.activity * 5 : 1);
        ant.speed = 0;
        if (ant.pose === "dig" && rnd() < dt / 260) puff(A.point(A.length), 1);
        if (ant.wait > 0) return;
        ant.pose = "stand";
        if (ant.goal) return;
      }
      if (ant.goal && !walk(ant, dt)) return;
      if (ant.goal) {
        ant.goal = null;
        ant.speed = 0;
      }
      TASKS[ant.task](ant);
    }

    function newPage() {
      world.page++;
      world.seed = (Math.imul(world.seed, 48271) + world.page) >>> 0 || 1;
      world.mound = 0;
      layout(null);
      settle();
      colony.onPage?.();
    }

    const colony = {
      H,
      world,
      ants,
      crumbs,
      dust,
      activity: 0.3,
      onPage: null,
      pose,
      stride,
      path,
      curves: () => ({ A, B }),
      load: () => load,

      resize(w) {
        if (w === width) return;
        const before = width ? fraction() : null;
        width = Math.max(56, w);
        layout(before);
        settle();
      },
      setLoad(p) {
        const ok = p && typeof p === "object" && p.supported === true && Number.isFinite(p.cpu);
        const first = ok && load === null;
        load = ok ? { cpu: clamp(p.cpu, 0, 1), memory: Number.isFinite(p.memory) ? clamp(p.memory, 0, 1) : null } : null;
        world.wantFood = load && load.memory !== null ? Math.round(3 + load.memory * (MAX_FOOD - 4)) : 9;
        // Lần đầu biết thì kho có sẵn chừng đó; về sau kiến tự tha thêm hoặc ăn bớt.
        if (first) {
          world.food = world.wantFood;
          world.revision++;
        }
      },
      /** Thả một mẩu bánh xuống hang ở hoành độ `x`. */
      drop(x) {
        if (crumbs.length >= MAX_CRUMBS) return false;
        const at = clamp(x, world.door + 6, world.dug - 7);
        crumbs.push({ x: at, y: ceil(at) + 1, to: A.point(onFloor(at)).y - 1.3, v: 0, by: null, turn: rnd() * 6 });
        return true;
      },
      save: () => ({ v: 1, page: world.page, dug: fraction(), seed: world.seed, mound: world.mound }),
      restore(s) {
        if (!s || typeof s !== "object" || s.v !== 1) return;
        const ok = Number.isInteger(s.page) && s.page >= 1 && Number.isFinite(s.dug) && Number.isInteger(s.seed) && s.seed > 0;
        if (!ok) return;
        world.page = s.page;
        world.seed = s.seed;
        world.mound = Number.isFinite(s.mound) ? clamp(s.mound, 0, 110) : 0;
        if (!width) return;
        layout(clamp(s.dug, 0, 1));
        settle();
      },
      step(ms) {
        const dt = clamp(ms, 0, MAX_STEP);
        own += dt / 1000;
        // Không biết máy bận tới đâu: đàn có nhịp riêng, lúc thong thả lúc hơi vội.
        const target = load ? activityOf(load.cpu) : 0.3 + 0.13 * Math.sin(own / 19) + 0.06 * Math.sin(own / 7);
        colony.activity += (target - colony.activity) * Math.min(1, dt / 1800);
        for (const k of crumbs) {
          if (k.y >= k.to) continue;
          k.v += dt * 0.12;
          k.y = Math.min(k.to, k.y + (k.v * dt) / 1000);
        }
        assignCrumbs();
        for (const a of ants) stepAnt(a, dt);
        for (let i = dust.length - 1; i >= 0; i--) {
          const p = dust[i];
          p.life -= dt / 600;
          p.vy += dt * 0.07;
          p.x += (p.vx * dt) / 1000;
          p.y += (p.vy * dt) / 1000;
          if (p.life <= 0) dust.splice(i, 1);
        }
        if (ants.length < wanted()) ants.push(newAnt("A", world.queen < world.dug - 10 ? world.queen : world.door + 12));
        if (world.dug >= full()) newPage();
      },
    };
    return colony;
  }

  globalThis.AntColony = { createColony, activityOf, H, MARGIN };
})();
