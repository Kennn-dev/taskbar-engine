// Bản lưu trong chỗ lưu chung của plugin (spec mục 8, `scope: "plugin"`): gỡ khỏi cảnh không mất bảo tàng.
// Trước khi ghi luôn đọc lại, để không đè bảo tàng mà một cảnh khác vừa thêm.
(function () {
  "use strict";
  const Dig = globalThis.CaveDig;
  const KEY = "dig";
  const LOST_AFTER = 5000;
  /** Đọc lỗi thì chừng này mới thử lại. */
  const RETRY = 3000;

  /** Gộp hai bảo tàng: món nào cũng lấy số lớn hơn. */
  function merge(a, b) {
    const out = { ...a };
    for (const [id, m] of Object.entries(b)) {
      const o = out[id];
      out[id] = o ? { n: Math.max(o.n, m.n), fine: o.fine || m.fine, first: Math.min(o.first, m.first) } : m;
    }
    return out;
  }

  function createSave({ send, now, onLoad, onMuseum, log }) {
    let nextId = 1;
    let job = null;
    let loaded = false;
    let locked = false; // bản lưu của plugin mới hơn: không ghi
    let retryAt = -Infinity;
    let state = null; // bản mới nhất chờ ghi

    function ask(kind, data, done) {
      job = { id: `cave${nextId++}`, at: now(), done };
      send(kind, { ...data, scope: "plugin" }, job.id);
    }

    function failed(error) {
      retryAt = now() + RETRY;
      log(`không đọc được bản lưu: ${error}`);
    }

    function load() {
      ask("storageGet", { key: KEY }, (r) => {
        if (!r.ok) return failed(r.error);
        const got = Dig.unpack(r.value);
        locked = !!got.newer;
        // Hỏng thì cất bản cũ sang một bên rồi mới làm lại.
        if (got.broken) ask("storageSet", { key: `${KEY}-broken`, value: r.value }, () => {});
        loaded = true;
        onLoad(got);
      });
    }

    function write() {
      ask("storageGet", { key: KEY }, (r) => {
        if (!r.ok) return failed(r.error);
        const disk = Dig.unpack(r.value);
        if (disk.newer) {
          locked = true;
          return onLoad(disk);
        }
        if (!state) return;
        const museum = merge(state.museum, disk.museum || {});
        const value = Dig.pack({ museum, site: state.site });
        state = null;
        onMuseum(museum);
        ask("storageSet", { key: KEY, value }, (w) => {
          if (!w.ok) log(`không lưu được: ${w.error}`);
        });
      });
    }

    function pump() {
      if (job && now() - job.at < LOST_AFTER && now() >= job.at) return;
      job = null;
      if (now() < retryAt && retryAt - now() <= RETRY) return;
      if (!loaded) load();
      else if (state && !locked) write();
    }

    return {
      pump,
      put(next) {
        state = next;
        pump();
      },
      result(id, data) {
        if (!job || job.id !== id) return;
        const { done } = job;
        job = null;
        done(data && typeof data === "object" ? data : { ok: false, error: "trả lời lạ" });
        if (loaded) pump();
      },
    };
  }

  globalThis.CaveSave = { createSave, merge };
})();
