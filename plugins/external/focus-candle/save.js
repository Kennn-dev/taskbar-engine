// Trạng thái phiên trong chỗ lưu chung của plugin (spec mục 8, `scope: "plugin"`): đổi cảnh hay gỡ
// nến khỏi cảnh thì phiên đang cháy và số hoa vẫn còn. Mỗi lần làm gì đều đọc → tính → sửa → ghi.
(function () {
  "use strict";
  const T = globalThis.CandleTimer;

  const KEY = "session";
  /** Host không trả lời quá chừng này thì bỏ, làm việc kế tiếp. */
  const LOST_AFTER = 5000;

  function createSave({ send, now, cfg, log, onChange }) {
    let nextId = 1;
    let job = null;
    let mine = T.fresh(); // bản trong bộ nhớ, dùng khi không đọc được đĩa
    const waiting = [];

    function ask(kind, data, done) {
      job = { id: `nen${nextId++}`, at: now(), done };
      send(kind, { ...data, scope: "plugin" }, job.id);
    }

    function run(act) {
      ask("storageGet", { key: KEY }, (r) => {
        const read = r.ok ? T.parse(r.value) : { state: mine, newer: true };
        if (!r.ok) log(`không đọc được bản lưu: ${r.error}`);
        const before = read.newer ? mine : read.state;
        const { state, done } = T.advance(before, now(), cfg());
        const next = act ? T.acts[act](state, now(), cfg()) : state;
        mine = next;
        // Bản lưu không đọc được hay của plugin mới hơn thì để yên trên đĩa.
        if (next !== before && !read.newer) {
          waiting.unshift({ value: next });
        }
        onChange(next, { done, act: next !== state ? act : null });
      });
    }

    function pump() {
      if (job && now() - job.at < LOST_AFTER && now() >= job.at) return;
      job = null;
      const w = waiting.shift();
      if (!w) return;
      if (w.value) {
        ask("storageSet", { key: KEY, value: w.value }, (r) => {
          if (!r.ok) log(`không lưu được: ${r.error}`);
        });
      } else run(w.act);
    }

    return {
      act(name) {
        waiting.push({ act: name });
        pump();
      },
      sync() {
        if (!waiting.length) waiting.push({ act: null });
        pump();
      },
      result(id, data) {
        if (!job || job.id !== id) return;
        const { done } = job;
        job = null;
        done(data || {});
        pump();
      },
    };
  }

  globalThis.CandleSave = { createSave };
})();
