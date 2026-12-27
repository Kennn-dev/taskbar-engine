// Khăn thêu nằm trong chỗ lưu chung của plugin (spec mục 8, `scope: "plugin"`): gỡ khỏi cảnh hay đổi
// cảnh không mất. Mỗi việc đều đọc → tính → sửa → ghi, nên hai khung cùng chạy không ghi đè nhau.
(function () {
  "use strict";
  const D = globalThis.HoopDay;
  const KEY = "sewing";
  /** Host không trả lời quá chừng này thì bỏ, làm việc kế tiếp. */
  const LOST_AFTER = 5000;

  function createSave({ send, now, today, log, onChange }) {
    let serial = 1;
    let job = null;
    let mine = D.fresh(); // bản trong bộ nhớ, dùng khi không đọc được đĩa
    const waiting = [];

    function ask(kind, data, done) {
      job = { id: `chi${serial++}`, at: now(), done };
      send(kind, { key: KEY, ...data, scope: "plugin" }, job.id);
    }

    function run(edits) {
      ask("storageGet", {}, (r) => {
        const read = r.ok ? D.parse(r.value) : { state: mine, newer: true };
        if (!r.ok) log(`không đọc được bản lưu: ${r.error}`);
        const before = read.newer ? mine : read.state;
        mine = edits.reduce((s, edit) => edit(s), D.turn(before, today()));
        const next = mine;
        onChange(next);
        // Bản lưu không đọc được hay của plugin mới hơn thì để yên trên đĩa.
        if (next === before || read.newer) return;
        ask("storageSet", { value: next }, (w) => {
          if (!w.ok) log(`không lưu được: ${w.error}`);
        });
      });
    }

    function pump() {
      if (job && now() >= job.at && now() - job.at < LOST_AFTER) return;
      job = null;
      if (waiting.length) run(waiting.splice(0).filter(Boolean));
    }

    return {
      /** Sửa bản lưu bằng một hàm thuần; nhiều cú bấm dồn lại thì ghi chung một lần. */
      edit(change) {
        waiting.push(change);
        pump();
      },
      sync() {
        if (!waiting.length) waiting.push(null);
        pump();
      },
      result(id, data) {
        if (!job || job.id !== id) return;
        const { done } = job;
        job = null;
        done(data || {});
        if (!job) pump();
      },
    };
  }

  globalThis.HoopSave = { createSave };
})();
