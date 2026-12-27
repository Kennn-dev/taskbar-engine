// Luật chơi nối sao và bản lưu. Thuần dữ liệu: tiến trình chỉ có thêm, nên hai bản lưu gộp được với nhau.
(function () {
  "use strict";
  const { SIGNS, BY_ID } = globalThis.StarSky;
  const SCHEMA = 1;

  /** links[id]: các cạnh đã nối; found[id]: lúc khắc xong cả chòm. */
  const fresh = () => ({ schemaVersion: SCHEMA, links: {}, found: {} });

  /** Đọc bản lưu lạ mà không ném lỗi. `newer`: của plugin mới hơn, đừng ghi đè. */
  function parse(raw) {
    const state = fresh();
    if (!raw || typeof raw !== "object") return { state, newer: false };
    if (Number(raw.schemaVersion) > SCHEMA) return { state, newer: true };
    for (const s of SIGNS) {
      const at = Number(raw.found?.[s.id]);
      if (Number.isFinite(at) && at > 0) {
        state.found[s.id] = at;
        continue;
      }
      const list = Array.isArray(raw.links?.[s.id]) ? raw.links[s.id] : [];
      const ok = s.edges.map((_, i) => i).filter((i) => list.includes(i));
      if (ok.length) state.links[s.id] = ok;
    }
    return { state, newer: false };
  }

  const edgeOf = (sign, a, b) => sign.edges.findIndex(([p, q]) => (p === a && q === b) || (p === b && q === a));
  const linked = (state, id, edge) => !!state.found[id] || !!state.links[id]?.includes(edge);
  const foundCount = (state) => Object.keys(state.found).length;

  /** Nối một cạnh. `result`: "no" không phải nét của chòm, "old" đã nối, "link" nét mới, "done" xong cả chòm. */
  function connect(state, id, edge, now) {
    const sign = BY_ID.get(id);
    if (!sign || !sign.edges[edge]) return { state, result: "no" };
    if (linked(state, id, edge)) return { state, result: "old" };
    const list = [...(state.links[id] || []), edge].sort((a, b) => a - b);
    const links = { ...state.links };
    if (list.length < sign.edges.length) return { state: { ...state, links: { ...links, [id]: list } }, result: "link" };
    delete links[id];
    return { state: { ...state, links, found: { ...state.found, [id]: now } }, result: "done" };
  }

  /** Gộp hai bản (hai chỗ trên taskbar cùng chơi): lấy hợp, giữ lần tìm thấy sớm hơn. */
  function merge(a, b) {
    const out = fresh();
    for (const s of SIGNS) {
      const at = [a.found[s.id], b.found[s.id]].filter(Boolean);
      const all = s.edges.map((_, i) => i).filter((i) => a.links[s.id]?.includes(i) || b.links[s.id]?.includes(i));
      if (at.length) out.found[s.id] = Math.min(...at);
      else if (all.length === s.edges.length) out.found[s.id] = Date.now();
      else if (all.length) out.links[s.id] = all;
    }
    return out;
  }

  /** Những sao nối được tiếp từ sao `star`. */
  const nextStars = (state, sign, star) =>
    sign.edges.flatMap(([a, b], i) => (linked(state, sign.id, i) ? [] : a === star ? [b] : b === star ? [a] : []));

  const KEY = "atlas";
  const LOST_AFTER = 5000;

  /** Chỗ lưu chung của plugin: mỗi lượt đọc, gộp với bản đang có, khác thì ghi lại. */
  function createSave({ send, now, log, onChange }) {
    let serial = 1;
    let job = null;
    let again = false;
    let mine = fresh();
    let loaded = false;

    function ask(kind, data, done) {
      job = { id: `sao${serial++}`, at: now(), done };
      send(kind, { key: KEY, ...data, scope: "plugin" }, job.id);
    }
    function round() {
      again = false;
      ask("storageGet", {}, (r) => {
        if (!r.ok) return log(`không đọc được bản lưu: ${r.error}`);
        const { state: disk, newer } = parse(r.value);
        const next = merge(disk, mine);
        const grew = JSON.stringify(next) !== JSON.stringify(mine);
        mine = next;
        if (grew || !loaded) {
          loaded = true;
          onChange(mine);
        }
        if (newer || JSON.stringify(next) === JSON.stringify(disk)) return;
        ask("storageSet", { value: next }, (w) => {
          if (!w.ok) log(`không lưu được: ${w.error}`);
        });
      });
    }
    function sync() {
      if (job && now() >= job.at && now() - job.at < LOST_AFTER) again = true;
      else round();
    }
    return {
      sync,
      put(state) {
        mine = state;
        sync();
      },
      result(id, data) {
        if (!job || job.id !== id) return;
        const { done } = job;
        job = null;
        done(data || {});
        if (!job && again) round();
      },
    };
  }

  globalThis.StarGame = { fresh, parse, connect, merge, edgeOf, linked, foundCount, nextStars, createSave };
})();
