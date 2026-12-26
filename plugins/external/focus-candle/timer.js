// Phiên làm việc theo giờ thật: hàm thuần, không biết tới host hay hình.
(function () {
  "use strict";

  const SCHEMA = 1;
  const MINUTE = 60_000;
  const MODES = ["idle", "burn", "paused", "rest"];

  const fresh = () => ({ schemaVersion: SCHEMA, mode: "idle", total: 0, endsAt: 0, left: 0, day: "", today: 0, all: 0 });

  function dayOf(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  }

  const count = (n) => (Number.isInteger(n) && n >= 0 ? n : 0);
  const span = (n) => (Number.isFinite(n) && n >= 0 ? n : 0);

  /** Đọc bản lưu. Bản của plugin mới hơn thì không đụng vào (`newer`). */
  function parse(v) {
    if (!v || typeof v !== "object") return { state: fresh() };
    if (v.schemaVersion > SCHEMA) return { state: fresh(), newer: true };
    const s = { ...fresh(), day: typeof v.day === "string" ? v.day : "", today: count(v.today), all: count(v.all) };
    const total = span(v.total);
    if (!MODES.includes(v.mode) || v.mode === "idle" || total === 0) return { state: s };
    return { state: { ...s, mode: v.mode, total, endsAt: span(v.endsAt), left: Math.min(total, span(v.left)) } };
  }

  /** Tính tới `now`. `done`: số phiên vừa cháy hết (0 hoặc 1). */
  function advance(state, now, cfg) {
    let s = state;
    let done = 0;
    // Đồng hồ bị chỉnh lùi: nến không được dài hơn lúc mới thắp.
    if ((s.mode === "burn" || s.mode === "rest") && s.endsAt - now > s.total) s = { ...s, endsAt: now + s.total };
    if (s.mode === "burn" && now >= s.endsAt) {
      done = 1;
      const day = dayOf(s.endsAt);
      const rest = Math.max(0, cfg.rest) * MINUTE;
      s = { ...s, mode: rest > 0 ? "rest" : "idle", total: rest, endsAt: s.endsAt + rest, day, today: (s.day === day ? s.today : 0) + 1, all: s.all + 1 };
    }
    if (s.mode === "rest" && now >= s.endsAt) s = { ...s, mode: "idle", total: 0 };
    if (s.today > 0 && s.day !== dayOf(now)) s = { ...s, today: 0 };
    return { state: s, done };
  }

  /** Còn bao nhiêu mili giây của phần đang chạy. */
  function left(s, now) {
    if (s.mode === "idle") return 0;
    if (s.mode === "paused") return s.left;
    return Math.min(s.total, Math.max(0, s.endsAt - now));
  }

  // Mỗi việc nhận trạng thái đã tính tới `now`; việc không hợp lúc đó thì trả lại y nguyên.
  const acts = {
    light: (s, now, cfg) => (s.mode === "idle" || s.mode === "rest" ? { ...s, mode: "burn", total: cfg.minutes * MINUTE, endsAt: now + cfg.minutes * MINUTE } : s),
    pause: (s, now) => (s.mode === "burn" ? { ...s, mode: "paused", left: left(s, now) } : s),
    go: (s, now) => (s.mode === "paused" ? { ...s, mode: "burn", endsAt: now + s.left } : s),
    blow: (s) => (s.mode === "burn" || s.mode === "paused" ? { ...s, mode: "idle", total: 0 } : s),
    skip: (s) => (s.mode === "rest" ? { ...s, mode: "idle", total: 0 } : s),
  };

  /** 65000 → "1:05"; làm tròn lên để không hiện 0:00 khi nến còn cháy. */
  function clock(ms) {
    const sec = Math.ceil(ms / 1000);
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  }

  globalThis.CandleTimer = { fresh, parse, advance, left, acts, clock, MINUTE };
})();
