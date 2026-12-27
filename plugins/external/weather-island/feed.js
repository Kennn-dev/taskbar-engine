// Lấy thời tiết: dùng lại bản đã lưu, gọi lại theo nhịp, lỗi thì thử thưa dần. Dừng hẳn khi `stop`.
(function () {
  "use strict";
  const MIN = 60_000;
  const EVERY = 15 * MIN;
  const RETRY = MIN;
  /** Quá lâu không có tin mới thì thôi hiện số cũ. */
  const STALE = 6 * 60 * MIN;
  const TIMEOUT = 15_000;

  /** `load(url, signal)` → JSON; `read()` / `write(v)`: chỗ lưu; `onChange()`: có dữ liệu khác. */
  function createFeed({ load, read, write, onChange, now = () => Date.now() }) {
    const { url, parse } = globalThis.IslandWeather;
    let place = null;
    let saved = null; // { key, at, w }
    let timer = null;
    let abort = null;
    let fails = 0;
    let running = false;
    let turn = 0; // lượt gọi: kết quả của lượt cũ thì bỏ

    const age = () => {
      const a = now() - saved.at;
      // Đồng hồ máy bị chỉnh lùi: coi như dữ liệu cũ.
      return a < 0 ? Infinity : a;
    };
    const mine = () => saved && place && saved.key === place.key;

    function halt() {
      turn++;
      clearTimeout(timer);
      timer = null;
      abort?.abort();
      abort = null;
    }
    function later(ms) {
      clearTimeout(timer);
      timer = setTimeout(refresh, ms);
    }

    async function refresh() {
      halt();
      if (!running || !place) return;
      if (mine() && age() < EVERY) return later(EVERY - age());
      const my = turn;
      const at = place;
      abort = new AbortController();
      const ctl = abort;
      timer = setTimeout(() => ctl.abort(), TIMEOUT);
      let w = null;
      try {
        w = parse(await load(url(at), ctl.signal));
      } catch {
        w = null;
      }
      if (my !== turn) return;
      abort = null;
      if (w) {
        fails = 0;
        saved = { key: at.key, at: now(), w };
        write(saved);
        later(EVERY);
      } else {
        later(Math.min(EVERY, RETRY * 2 ** fails++));
      }
      onChange();
    }

    return {
      /** Bắt đầu: đọc bản lưu trước, để mở máy là có cảnh ngay. */
      async start() {
        running = true;
        const old = await read().catch(() => null);
        if (!saved && old && typeof old.key === "string" && Number.isFinite(old.at) && old.w && Number.isFinite(old.w.temp)) saved = old;
        if (!running) return;
        onChange();
        await refresh();
      },
      /** `wait`: chờ một chút trước khi gọi, vì người dùng có thể còn đang gõ. */
      setPlace(p, wait = 0) {
        if (p?.key === place?.key) return;
        place = p;
        fails = 0;
        halt();
        if (running && place) later(wait);
      },
      resume() {
        running = true;
        return refresh();
      },
      stop() {
        running = false;
        halt();
      },
      get data() {
        return mine() && age() < STALE ? saved.w : null;
      },
    };
  }

  globalThis.IslandFeed = { createFeed, EVERY, STALE };
})();
