// Cây mọc và bị tỉa thế nào. Hàm thuần: nhận cây và giờ, trả cây mới. Không biết host hay canvas.
// Đơn vị: tranh luôn cao 32 ô. Góc và toạ độ theo màn hình (y hướng xuống).
(function () {
  "use strict";

  const SCHEMA = 1;
  const DAY = 86_400_000;
  /** Gốc cây trong chậu. */
  const ROOT = { x: 25, y: 25.5 };
  /** Tán nằm trong khoảng này, chừa mép tranh. */
  const TOP = 5;
  const LOW = 25;
  /** Số đốt mọc thêm mỗi ngày, và nhiều nhất bao nhiêu đốt. */
  const PER_DAY = 6;
  const MAX = 260;
  /** Tính từng nhịp nhỏ, để tắt máy một tuần hay mở suốt tuần cho ra cùng một cây. */
  const TICK = 1 / 8;
  /** Đốt mới dài ra trong chừng này ngày. */
  const RIPEN = 0.7;
  /** Tắt lâu hơn chừng này thì chỉ tính tới đây. */
  const LONGEST = 400;
  const AXIS = [70, 6, 3]; // số đốt dài nhất của thân, cành, nhánh
  const STEP = [3.4, 2.7, 1.9];

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const round = (v) => Math.round(v * 100) / 100;

  /** Số ngẫu nhiên có trạng thái nằm ngay trong cây, nên lưu rồi đọc lại vẫn ra tiếp đúng dãy cũ. */
  function roll(tree) {
    tree.rng = (tree.rng + 0x6d2b79f5) >>> 0;
    let t = Math.imul(tree.rng ^ (tree.rng >>> 15), 1 | tree.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Nút: { i: số hiệu, p: số hiệu nút cha (−1: gốc), x, y: đầu ngọn, o: bậc 0 thân / 1 cành / 2 nhánh,
  //        n: thứ tự trên trục, s: phía (−1 trên, 1 dưới), b: ngày mọc, cut?: ngày bị cắt ngay sau nút,
  //        w?: từng gánh bao nhiêu đốt, để thân đã to thì cắt cành không teo lại }

  function newTree({ seed, now }) {
    const tree = { v: SCHEMA, seed: seed >>> 0, rng: seed >>> 0, born: now, at: now, age: 0, owed: 0, next: 0, nodes: [] };
    tree.lean = round(roll(tree) * 6.28);
    // Cây con có sẵn vài đốt để ngày đầu đã ra dáng.
    for (let i = 0; i < 6; i++) extend(tree, 0, 230, -2);
    for (let i = 0; i < 9; i++) grow(tree, 230, -2 + i * 0.12);
    return tree;
  }

  const find = (tree, id) => tree.nodes.find((n) => n.i === id);

  /** Thân lượn quanh đường này: vươn khỏi chậu rồi nằm ngang như cây trên vách đá. */
  const course = (tree, x) => 15.5 + 4.2 * Math.sin((x - ROOT.x) / 21 + tree.lean) - 2.2 * Math.sin((x - ROOT.x) / 9 + tree.lean * 2);

  function heading(tree, from, order, side, first) {
    const wob = roll(tree) - 0.5;
    if (order === 0) {
      const k = from.n;
      // Gốc xoắn chữ S trước khi ngả sang phải.
      if (k < 3) return [-1.75, -2.15, -1.2][k] + wob * 0.3;
      return Math.atan2(course(tree, from.x + 7) - from.y, 7) * 0.75 + (from.a ?? 0) * 0.25 + wob * 0.5;
    }
    const base = from.a ?? 0;
    let a = first ? base + side * (order === 1 ? 1.0 : 0.75) + wob * 0.5 : base * 0.62 + side * 0.1 + wob * 0.55;
    // Tới gần mép tranh thì nằm ngang ra.
    if (from.y < TOP + 4) a = Math.max(a, (TOP + 2 - from.y) * -0.12);
    if (from.y > LOW - 4) a = Math.min(a, (LOW - 2 - from.y) * 0.12);
    return a;
  }

  function attach(tree, parent, order, side, first, day) {
    const from = parent
      ? { x: parent.x, y: parent.y, n: parent.n + 1, a: angleOf(tree, parent) }
      : { ...ROOT, n: 0 };
    const a = heading(tree, from, order, side, first);
    const len = STEP[order] * (0.82 + roll(tree) * 0.36) * (order === 0 && from.n < 3 ? 0.85 : 1);
    tree.nodes.push({
      i: tree.next++, p: parent ? parent.i : -1,
      x: round(from.x + Math.cos(a) * len), y: round(clamp(from.y + Math.sin(a) * len, TOP, LOW)),
      o: order, n: first ? 0 : from.n, s: side, b: round(day),
    });
    return true;
  }

  function angleOf(tree, node) {
    const p = node.p < 0 ? ROOT : find(tree, node.p);
    return p ? Math.atan2(node.y - p.y, node.x - p.x) : 0;
  }

  /** Các chỗ có thể mọc ở một bậc: ngọn của trục, hoặc mầm bên. */
  function buds(tree, order, reach, day) {
    const kids = new Map();
    for (const n of tree.nodes) (kids.get(n.p) ?? kids.set(n.p, []).get(n.p)).push(n);
    const list = [];
    if (order === 0 && !tree.nodes.length) return [{ parent: null, side: 0, first: true }];
    for (const n of tree.nodes) {
      const own = kids.get(n.i) ?? [];
      // Vết cắt nghỉ một ngày rồi mới đâm chồi.
      if (n.cut !== undefined && day - n.cut < 1) continue;
      if (n.o === order && !own.some((k) => k.o === order && k.n === n.n + 1) && n.n + 1 < AXIS[order] && (order > 0 || n.x < ROOT.x + reach)) {
        list.push({ parent: n, side: n.s, first: false, weight: n.cut === undefined ? 1 : 2.5 });
      }
      if (order > 0 && n.o === order - 1) {
        const mine = own.filter((k) => k.o === order);
        // Mầm bên: cứ vài đốt một cành, so le hai phía; quanh vết cắt thì dày gấp đôi.
        const spaced = order === 1 ? n.n >= 3 && n.n % 3 === 0 : n.n % 2 === 1 || n.n >= 3;
        const room = n.cut === undefined ? (spaced ? 1 : 0) : 2;
        if (mine.length < room) {
          const side = mine.length ? -mine[0].s : order === 1 ? (Math.floor(n.n / 3) % 2 ? -1 : 1) : roll(tree) < 0.5 ? -1 : 1;
          const fits = side < 0 ? n.y > TOP + 4 : n.y < LOW - 3;
          list.push({ parent: n, side: fits ? side : -side, first: true, weight: n.cut === undefined ? 1 : 3 });
        }
      }
    }
    return list;
  }

  function extend(tree, order, reach, day) {
    const list = buds(tree, order, reach, day);
    if (!list.length) return false;
    let at = roll(tree) * list.reduce((sum, b) => sum + (b.weight ?? 1), 0);
    const b = list.find((x) => (at -= x.weight ?? 1) <= 0) ?? list.at(-1);
    if (order === 0 && b.parent?.cut !== undefined) delete b.parent.cut;
    return attach(tree, b.parent, order, b.side, b.first, day);
  }

  function grow(tree, reach, day) {
    if (tree.nodes.length >= MAX) return false;
    const r = roll(tree);
    const first = !tree.nodes.length || r < 0.27 ? 0 : r < 0.62 ? 1 : 2;
    return [first, 1, 2, 0].some((order) => extend(tree, order, reach, day));
  }

  const copy = (tree) => ({ ...tree, nodes: tree.nodes.map((n) => ({ ...n })) });

  /**
   * Cho cây lớn tới `now`. `pace`: số ngày của cây trong một ngày thật; `reach`: thân được vươn bao xa.
   * Đồng hồ máy bị chỉnh lùi thì cây không lớn, nhưng tính tiếp từ giờ mới.
   */
  function advance(tree, now, { pace = 1, reach = 230 } = {}) {
    const days = clamp((now - tree.at) / DAY, 0, LONGEST) * pace;
    const next = copy(tree);
    next.at = now;
    if (days <= 0) return { tree: next, grew: 0 };
    const goal = next.age + Math.min(days, LONGEST);
    let grew = 0;
    let t = (Math.floor(next.age / TICK) + 1) * TICK;
    for (; t <= goal; t += TICK) {
      next.owed += PER_DAY * TICK;
      while (next.owed >= 1) {
        next.owed -= 1;
        if (grow(next, reach, t)) grew++;
      }
    }
    next.owed = round(next.owed);
    next.age = goal;
    return { tree: next, grew };
  }

  /** Mỗi nút gánh bao nhiêu đốt (kể cả chính nó), tính cả lúc sum sê nhất trước đây. */
  function loads(tree) {
    const load = new Map(tree.nodes.map((n) => [n.i, 1]));
    for (let i = tree.nodes.length - 1; i >= 0; i--) {
      const n = tree.nodes[i];
      load.set(n.i, Math.max(load.get(n.i), n.w ?? 0));
      if (n.p >= 0) load.set(n.p, load.get(n.p) + load.get(n.i));
    }
    return load;
  }

  /** Nút `id` và mọi thứ mọc trên nó. */
  function limb(tree, id) {
    const taken = new Set([id]);
    // Cha luôn đứng trước con trong danh sách.
    for (const n of tree.nodes) if (taken.has(n.p)) taken.add(n.i);
    return taken;
  }

  /** Cắt tại `id`. Cắt sát gốc thì chậu trống và một mầm mới mọc lên. */
  function prune(tree, id, { now, seed }) {
    const node = find(tree, id);
    if (!node) return { tree, removed: 0 };
    if (node.p < 0) return { tree: newTree({ seed, now }), removed: tree.nodes.length, fresh: true };
    const gone = limb(tree, id);
    const next = copy(tree);
    const load = loads(next);
    for (let n = find(next, node.p); n; n = find(next, n.p)) n.w = load.get(n.i);
    next.nodes = next.nodes.filter((n) => !gone.has(n.i));
    find(next, node.p).cut = round(next.age);
    return { tree: next, removed: gone.size };
  }

  /** Cắt chừng này phần cây trở lên thì phải hỏi lại. */
  const isBig = (tree, id) => {
    const node = find(tree, id);
    return !!node && (node.p < 0 || (tree.nodes.length > 8 && limb(tree, id).size > tree.nodes.length * 0.2));
  };

  /** Đốt này đã dài ra bao nhiêu (0–1). */
  const ripe = (tree, n) => {
    const u = clamp((tree.age - n.b) / RIPEN, 0, 1);
    return 0.12 + 0.88 * u * (2 - u);
  };

  const extent = (tree) => tree.nodes.reduce((m, n) => Math.max(m, n.x), ROOT.x);

  const num = (v) => typeof v === "number" && Number.isFinite(v);

  /** Đọc bản lưu. `newer`: do bản plugin mới hơn ghi; `broken`: không hiểu được. */
  function parse(v) {
    if (v === undefined || v === null) return { tree: null };
    if (typeof v === "object" && num(v.v) && v.v > SCHEMA) return { tree: null, newer: true };
    const heads = ["seed", "rng", "born", "at", "age", "owed", "next", "lean"];
    if (typeof v !== "object" || v.v !== SCHEMA || !heads.every((k) => num(v[k])) || !Array.isArray(v.nodes) || !v.nodes.length || v.nodes.length > MAX * 2) return { tree: null, broken: true };
    const seen = new Set([-1]);
    for (const n of v.nodes) {
      if (!n || !["i", "p", "x", "y", "n", "s", "b"].every((k) => num(n[k])) || ![0, 1, 2].includes(n.o) || !seen.has(n.p) || seen.has(n.i) || n.i >= v.next || (n.w !== undefined && !num(n.w)) || (n.cut !== undefined && !num(n.cut))) return { tree: null, broken: true };
      seen.add(n.i);
    }
    return { tree: v };
  }

  globalThis.BonsaiGrow = { newTree, advance, prune, limb, loads, isBig, ripe, extent, parse, ROOT, MAX, DAY, SCHEMA };
})();
