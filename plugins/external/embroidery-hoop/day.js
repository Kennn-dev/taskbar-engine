// Một ngày thêu: mẫu nào, tới mũi thứ mấy, màu chỉ nào; và bộ sưu tập. Thuần dữ liệu.
(function () {
  "use strict";
  const { MOTIFS, BY_ID, THREADS } = globalThis.HoopMotifs;
  const SCHEMA = 1;
  const KEEP = 400; // hơn một năm khăn
  const DYES = 60;

  /** today: { day, motif, extra, dye: [[từ mũi, ống, màu], …] }; pieces: các ngày trước, cũ đứng đầu. */
  const fresh = () => ({ schemaVersion: SCHEMA, today: null, pieces: [] });

  const two = (n) => String(n).padStart(2, "0");
  const dayOf = (date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  const isDay = (v) => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v);

  function cleanDye(raw) {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((d) => Array.isArray(d) && Number.isInteger(d[0]) && d[0] >= 0 && [0, 1, 2, 3].includes(d[1]) && Number.isInteger(d[2]) && THREADS[d[2]])
      .map((d) => [d[0], d[1], d[2]])
      .slice(-DYES);
  }

  function parse(raw) {
    const state = fresh();
    if (!raw || typeof raw !== "object") return { state, newer: false };
    if (Number(raw.schemaVersion) > SCHEMA) return { state, newer: true };
    const seen = new Set();
    const good = (p) => p && typeof p === "object" && isDay(p.day) && BY_ID.has(p.motif) && !seen.has(p.day) && seen.add(p.day);
    if (good(raw.today)) {
      const extra = Number(raw.today.extra);
      state.today = { day: raw.today.day, motif: raw.today.motif, extra: Number.isInteger(extra) && extra > 0 ? extra : 0, dye: cleanDye(raw.today.dye) };
    }
    if (Array.isArray(raw.pieces)) state.pieces = raw.pieces.filter(good).map((p) => ({ day: p.day, motif: p.motif, dye: cleanDye(p.dye) })).slice(-KEEP);
    return { state, newer: false };
  }

  /** Mẫu cho ngày mới: loại ít thêu nhất, trong đó chọn theo ngày cho khỏi đoán trước. */
  function choose(day, pieces) {
    const count = new Map(MOTIFS.map((m) => [m.id, 0]));
    for (const p of pieces) count.set(p.motif, count.get(p.motif) + 1);
    const least = Math.min(...count.values());
    const open = MOTIFS.filter((m) => count.get(m.id) === least);
    let h = 7;
    for (const c of day) h = (h * 31 + c.charCodeAt(0)) % 100_003;
    return open[h % open.length].id;
  }

  /**
   * Đưa bản lưu tới hôm nay. Qua ngày thì khăn hôm qua vào giỏ: tay kim vẫn thêu khi máy tắt, nên khăn
   * đó coi như xong. Đồng hồ bị chỉnh lùi về một ngày đã có khăn thì lấy đúng khăn đó ra làm tiếp.
   */
  function turn(state, date) {
    const day = dayOf(date);
    if (state.today?.day === day) return state;
    let pieces = state.pieces;
    if (state.today) {
      const { extra: _, ...done } = state.today;
      pieces = [...pieces, done].sort((a, b) => (a.day < b.day ? -1 : 1)).slice(-KEEP);
    }
    const old = pieces.find((p) => p.day === day);
    if (old) return { ...state, today: { ...old, extra: 0 }, pieces: pieces.filter((p) => p !== old) };
    return { ...state, today: { day, motif: choose(day, pieces), extra: 0, dye: [] }, pieces };
  }

  const total = (piece) => BY_ID.get(piece.motif).stitches.length;

  /** Tới giờ này thì đã thêu bao nhiêu mũi. `hours`: giờ bắt đầu và giờ xong. */
  function count(today, date, { from, to }) {
    const n = total(today);
    const minutes = date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
    const end = to > from ? to : from + 1;
    const part = Math.min(1, Math.max(0, (minutes - from * 60) / ((end - from) * 60)));
    return Math.min(n, Math.floor(n * part) + today.extra);
  }

  /** Thêu sớm một mũi. */
  const sew = (state) => ({ ...state, today: { ...state.today, extra: Math.min(total(state.today), state.today.extra + 1) } });

  /** Màu của ống `role` ở mũi thứ `at`. */
  function dyeAt(piece, role, at) {
    let color = BY_ID.get(piece.motif).dyes[role];
    for (const [from, r, c] of piece.dye) if (r === role && from <= at) color = c;
    return color;
  }

  /** Đổi ống chỉ sang màu kế tiếp, tính từ mũi `at`; các mũi đã thêu giữ màu cũ. */
  function dip(state, role, at) {
    const color = (dyeAt(state.today, role, at) + 1) % THREADS.length;
    const dye = [...state.today.dye.filter(([from, r]) => !(from >= at && r === role)), [at, role, color]].slice(-DYES);
    return { ...state, today: { ...state.today, dye } };
  }

  /** Màu từng mũi, tính một lượt cho cả tấm. */
  function colors(piece) {
    const now = [...BY_ID.get(piece.motif).dyes];
    const dye = [...piece.dye].sort((a, b) => a[0] - b[0]);
    let i = 0;
    return BY_ID.get(piece.motif).stitches.map((s, at) => {
      while (i < dye.length && dye[i][0] <= at) now[dye[i][1]] = dye[i++][2];
      return THREADS[now[s.role]];
    });
  }

  globalThis.HoopDay = { fresh, parse, turn, choose, count, total, sew, dip, dyeAt, colors, dayOf };
})();
