// Tiến trình trong chỗ lưu chung của plugin (spec mục 8, `scope: "plugin"`): đổi cảnh hay gỡ plugin khỏi cảnh
// thì chuỗi ngày và ván đang xếp vẫn còn. Mỗi việc đều đọc → sửa → ghi, lần lượt từng việc.
(function () {
  "use strict";
  const P = globalThis.PressPuzzle;

  const KEY = "press";
  /** Host không trả lời quá chừng này thì bỏ, làm việc kế tiếp. */
  const LOST_AFTER = 5000;

  function createSave({ send, now, log, onChange }) {
    let nextId = 1;
    let job = null;
    let mine = P.fresh(); // bản trong bộ nhớ, dùng khi không đọc được đĩa
    const waiting = []; // { name, change } hoặc { value } cần ghi

    function ask(kind, data, done) {
      job = { id: `chu${nextId++}`, at: now(), done };
      send(kind, { ...data, scope: "plugin" }, job.id);
    }

    function run({ name, change }) {
      ask("storageGet", { key: KEY }, (r) => {
        const read = r.ok ? P.parse(r.value) : { state: mine, newer: true };
        if (!r.ok) log(`không đọc được bản lưu: ${r.error}`);
        const before = read.newer ? mine : read.state;
        const next = change ? change(before) : before;
        mine = next;
        // Bản lưu không đọc được hay của plugin mới hơn thì để yên trên đĩa.
        if (next !== before && !read.newer) waiting.unshift({ value: next });
        onChange(next, { name, changed: next !== before, busy: waiting.some((w) => w.change) });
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
      } else run(w);
    }

    return {
      act(name, change) {
        waiting.push({ name, change });
        pump();
      },
      sync() {
        if (!waiting.length) waiting.push({ name: "sync" });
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

  globalThis.PressSave = { createSave };
})();
