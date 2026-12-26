// Luật đào: lưới đất, độ cứng theo tầng, mảnh vỡ lộ dần, ghép lại, bảo tàng. Không DOM, không đồng hồ.
(function () {
  "use strict";
  const { FINDS, byId, random, pieces } = globalThis.CaveFinds;

  const VERSION = 1;
  /** Mặt cắt cao 32 ô; lưới đất 1 ô mỗi mắt. */
  const H = 32;
  const TOP = 2;
  const MIN_COLS = 70;
  const MAX_COLS = 460;
  /** Càng sâu càng cứng: đất mặt, đất sét, đất nện. */
  const LAYERS = [{ to: 11, soft: 1 }, { to: 21, soft: 0.6 }, { to: H, soft: 0.34 }];
  const SOIL = { soft: 1.9, normal: 1, hard: 0.6 };
  /** Lộ chừng này phần thì mảnh long ra. */
  const FREE_AT = 0.86;
  const BARE = 0.42;
  const SNAP = 6;
  const BRUSH = 4.6;
  const PICK = 4.2;

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const softness = (y) => LAYERS.find((l) => y < l.to)?.soft ?? 0.34;

  /** Cổ vật chưa có ra trước; đủ cả rồi thì món ít nhất, tránh lặp món vừa xong. */
  function nextFind(museum, r, lastId) {
    const count = (f) => museum[f.id]?.n ?? 0;
    const pool = FINDS.filter((f) => f.id !== lastId);
    const least = Math.min(...pool.map(count));
    const open = pool.filter((f) => count(f) === least);
    return open[Math.floor(r() * open.length)].id;
  }

  function newSite({ seed, cols, find, first = false }) {
    const r = random(seed);
    const w = clamp(Math.round(cols), MIN_COLS, MAX_COLS);
    const soil = new Float32Array(w * H).fill(1);
    const parts = pieces(find);
    // Mỗi mảnh một khoảng ngang riêng nên không đè nhau (khi dải đủ rộng).
    const order = parts.map((_, i) => i).sort(() => r() - 0.5);
    const lane = w / parts.length;
    const frags = parts.map((p, i) => {
      const k = order.indexOf(i);
      const slack = Math.max(0, lane / 2 - p.hw - 1);
      return {
        x: clamp(lane * (k + 0.5) + (r() * 2 - 1) * slack, p.hw + 1, w - p.hw - 1),
        y: clamp(TOP + p.hh + 3 + r() * (H - TOP - p.hh * 2 - 5), TOP + p.hh, H - p.hh - 1.5),
        turn: (r() * 2 - 1) * 0.5,
        state: 0,
        chip: 0,
      };
    });
    const site = { seed, find, cols: w, soil, frags, state: "dig", first };
    // Người đi trước đã đào dở vài hố, một hố chạm vào mảnh đầu tiên.
    const f = frags[order[Math.min(1, order.length - 1)]];
    const holes = [[f.x + 5, f.y - 1, 6.5], [w * (0.15 + r() * 0.15), 12 + r() * 8, 9], [w * (0.65 + r() * 0.2), 10 + r() * 9, 8]];
    for (const [x, y, rad] of holes) stamp(site, x, y, rad * 1.5, rad * 0.95, 1.4);
    for (const g of frags) g.seen = seen(site, frags.indexOf(g));
    return site;
  }

  function stamp(site, x, y, rx, ry, power) {
    let moved = 0;
    const { cols, soil } = site;
    for (let j = Math.max(0, Math.floor(y - ry)); j <= Math.min(H - 1, y + ry); j++)
      for (let i = Math.max(0, Math.floor(x - rx)); i <= Math.min(cols - 1, x + rx); i++) {
        const d = Math.hypot((i + 0.5 - x) / rx, (j + 0.5 - y) / ry);
        if (d >= 1) continue;
        const k = j * cols + i;
        const next = Math.max(0, soil[k] - power * Math.min(1, (1 - d) * 1.7));
        moved += soil[k] - next;
        soil[k] = next;
      }
    return moved;
  }

  const bareAt = (site, x, y) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    return i < 0 || i >= site.cols || j < 0 || j >= H || site.soil[j * site.cols + i] < BARE;
  };

  function onFrag(site, i, x, y, pad = 0.8) {
    const f = site.frags[i];
    const [c, s] = [Math.cos(-f.turn), Math.sin(-f.turn)];
    const lx = (x - f.x) * c - (y - f.y) * s;
    const ly = (x - f.x) * s + (y - f.y) * c;
    return pieces(site.find)[i].pts.some(([px, py]) => Math.hypot(px - lx, py - ly) < pad);
  }

  /** Phần đã lộ của một mảnh, 0–1. */
  function seen(site, i) {
    const f = site.frags[i];
    const { pts } = pieces(site.find)[i];
    const [c, s] = [Math.cos(f.turn), Math.sin(f.turn)];
    let n = 0;
    for (const [px, py] of pts) if (bareAt(site, f.x + px * c - py * s, f.y + px * s + py * c)) n++;
    return pts.length ? n / pts.length : 1;
  }

  /** Mảnh nào vừa lộ đủ thì long ra; trả về danh sách. */
  function loosen(site) {
    const out = [];
    site.frags.forEach((f, i) => {
      if (f.state !== 0) return;
      f.seen = seen(site, i);
      if (f.seen >= FREE_AT) {
        f.state = 1;
        out.push(i);
      }
    });
    return out;
  }

  /** Quét từ điểm này tới điểm kia. */
  function brush(site, x0, y0, x1, y1, soil = "normal") {
    if (site.state !== "dig") return { moved: 0, freed: [] };
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(len / 2));
    let moved = 0;
    for (let k = 1; k <= n; k++) {
      const [x, y] = [x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n];
      moved += stamp(site, x, y, BRUSH, BRUSH, 0.085 * softness(y) * (SOIL[soil] ?? 1) * Math.min(1, 0.25 + len / n / 2));
    }
    return { moved, freed: loosen(site) };
  }

  /** Một nhát cuốc: khoét sâu, nhưng trúng mảnh còn vùi thì mẻ. */
  function pick(site, x, y, soil = "normal") {
    if (site.state !== "dig") return { moved: 0, freed: [], chipped: -1 };
    const covered = !bareAt(site, x, y);
    const chipped = covered ? site.frags.findIndex((f, i) => f.state === 0 && onFrag(site, i, x, y)) : -1;
    if (chipped >= 0) site.frags[chipped].chip = Math.min(3, site.frags[chipped].chip + 1);
    const power = 0.95 * Math.sqrt(softness(y) * (SOIL[soil] ?? 1));
    return { moved: stamp(site, x, y, PICK * 1.25, PICK, power), freed: loosen(site), chipped };
  }

  /** Mảnh đã long nằm dưới con trỏ, lấy mảnh trên cùng. */
  function looseAt(site, x, y) {
    for (let i = site.frags.length - 1; i >= 0; i--) if (site.frags[i].state === 1 && onFrag(site, i, x, y, 1.8)) return i;
    return -1;
  }

  /** Đặt mảnh ở (x, y); gần đúng chỗ trên phiến đá (tâm `slab`) thì khớp vào. */
  function drop(site, i, x, y, slab) {
    const f = site.frags[i];
    const p = pieces(site.find)[i];
    if (!f || f.state !== 1) return { fitted: false, done: false };
    if (Math.hypot(x - slab.x - p.cx, y - slab.y - p.cy) > SNAP) {
      f.x = clamp(x, p.hw, Math.max(p.hw, slab.x + 24 - p.hw));
      f.y = clamp(y, TOP + p.hh - 1, H - p.hh);
      return { fitted: false, done: false };
    }
    f.state = 2;
    f.turn = 0;
    const done = site.frags.every((g) => g.state === 2);
    if (done) site.state = "whole";
    return { fitted: true, done };
  }

  const flawless = (site) => site.frags.every((f) => f.chip === 0);

  function toMuseum(museum, site, day) {
    const old = museum[site.find];
    return { ...museum, [site.find]: { n: (old?.n ?? 0) + 1, fine: !!old?.fine || flawless(site), first: old?.first ?? day } };
  }

  const dug = (site) => 1 - site.soil.reduce((a, b) => a + b, 0) / site.soil.length;

  // ---- Bản lưu ---------------------------------------------------------------------

  /** Mỗi mắt lưới 4 bit, viết dạng chữ hex: dải rộng nhất hết khoảng 15 KB. */
  function pack({ museum, site }) {
    let soil = "";
    for (const v of site.soil) soil += Math.round(clamp(v, 0, 1) * 15).toString(16);
    const frags = site.frags.map((f) => ({ x: +f.x.toFixed(1), y: +f.y.toFixed(1), turn: +f.turn.toFixed(3), state: f.state, chip: f.chip }));
    return { schemaVersion: VERSION, museum, site: { seed: site.seed, find: site.find, cols: site.cols, state: site.state, soil, frags } };
  }

  const num = (v) => typeof v === "number" && Number.isFinite(v);

  function unpackSite(s) {
    if (!s || !Object.hasOwn(byId, s.find) || !num(s.seed) || !num(s.cols) || !Number.isInteger(s.cols) || s.cols < MIN_COLS || s.cols > MAX_COLS) return null;
    if (typeof s.soil !== "string" || s.soil.length !== s.cols * H || !/^[0-9a-f]+$/.test(s.soil)) return null;
    if (!Array.isArray(s.frags) || s.frags.length !== byId[s.find].parts) return null;
    if (!s.frags.every((f) => f && num(f.x) && num(f.y) && num(f.turn) && [0, 1, 2].includes(f.state))) return null;
    const site = {
      seed: s.seed, find: s.find, cols: s.cols,
      soil: Float32Array.from(s.soil, (c) => parseInt(c, 16) / 15),
      frags: s.frags.map((f) => ({ x: f.x, y: f.y, turn: f.turn, state: f.state, chip: num(f.chip) ? f.chip : 0 })),
    };
    site.state = site.frags.every((f) => f.state === 2) ? "whole" : "dig";
    site.frags.forEach((f, i) => (f.seen = seen(site, i)));
    return site;
  }

  function unpack(v) {
    if (v === undefined || v === null) return { empty: true };
    if (typeof v !== "object") return { broken: true };
    if (num(v.schemaVersion) && v.schemaVersion > VERSION) return { newer: true };
    const museum = {};
    for (const f of FINDS) {
      const m = v.museum && Object.hasOwn(v.museum, f.id) ? v.museum[f.id] : null;
      if (m && num(m.n) && m.n > 0) museum[f.id] = { n: Math.floor(m.n), fine: !!m.fine, first: num(m.first) ? m.first : 0 };
    }
    const site = unpackSite(v.site);
    return { museum, site, broken: !site };
  }

  /** Dải đổi bề ngang: kéo giãn hố đào theo, mảnh chưa ghép giữ chỗ tương đối. */
  function refit(site, cols) {
    const w = clamp(Math.round(cols), MIN_COLS, MAX_COLS);
    if (w === site.cols) return site;
    const soil = new Float32Array(w * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < w; i++) soil[j * w + i] = site.soil[j * site.cols + Math.min(site.cols - 1, Math.floor(((i + 0.5) * site.cols) / w))];
    const parts = pieces(site.find);
    const next = { ...site, cols: w, soil, frags: site.frags.map((f, i) => ({ ...f, x: clamp((f.x * w) / site.cols, parts[i].hw, w - parts[i].hw) })) };
    next.frags.forEach((f, i) => (f.seen = seen(next, i)));
    return next;
  }

  globalThis.CaveDig = { VERSION, H, TOP, MIN_COLS, MAX_COLS, LAYERS, BARE, newSite, nextFind, brush, pick, looseAt, drop, bareAt, seen, flawless, toMuseum, dug, pack, unpack, refit, softness };
})();
