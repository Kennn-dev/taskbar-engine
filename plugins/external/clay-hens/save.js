// Trứng và bộ sưu tập trong chỗ lưu chung của plugin (spec mục 8, `scope: "plugin"`): gỡ gà khỏi
// cảnh hay đổi cảnh không mất bộ sưu tập. Mỗi lần làm gì đều đọc → tính → sửa → ghi.
(function () {
  "use strict";
  const E = globalThis.HenEggs;

  const KEY = "flock";
  /** Host không trả lời quá chừng này thì bỏ, làm việc kế tiếp. */
  const LOST_AFTER = 5000;

  function createSave({ send, now, cfg, rnd, log, onChange }) {
    let nextId = 1;
    let job = null;
    let mine = E.fresh(); // bản trong bộ nhớ, dùng khi không đọc được đĩa
    const waiting = [];

    function ask(kind, data, done) {
      job = { id: `ga${nextId++}`, at: now(), done };
      send(kind, { ...data, scope: "plugin" }, job.id);
    }

    function run(pickId) {
      ask("storageGet", { key: KEY }, (r) => {
        const read = r.ok ? E.parse(r.value) : { state: mine, newer: true };
        if (!r.ok) log(`không đọc được bản lưu: ${r.error}`);
        const before = read.newer ? mine : read.state;
        const { state, laid } = E.advance(before, now(), cfg(), rnd);
        const { state: next, picked } = pickId ? E.pick(state, pickId) : { state, picked: null };
        mine = next;
        // Bản lưu không đọc được hay của plugin mới hơn thì để yên trên đĩa.
        if (next !== before && !read.newer) {
          waiting.unshift({ value: next });
        }
        onChange(next, { laid, picked });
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
      } else run(w.pickId);
    }

    return {
      pick(id) {
        waiting.push({ pickId: id });
        pump();
      },
      sync() {
        if (!waiting.length) waiting.push({ pickId: 0 });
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

  globalThis.HenSave = { createSave };
})();
