// Bản lưu của cây trong chỗ lưu chung của plugin (spec mục 8, `scope: "plugin"`): gỡ plugin
// khỏi cảnh không mất cây, mọi cảnh thấy cùng một cây.
// Bản trên đĩa luôn là bản thật: mỗi việc đều đọc → cho lớn tới giờ này → sửa → ghi.
(function () {
  "use strict";

  const Grow = globalThis.BonsaiGrow;
  const KEY = "tree";
  const BROKEN = "tree-broken";
  /** Cây không có gì mới thì chừng này mới ghi một lần. */
  const SAVE_EVERY = 10 * 60_000;
  /** Host không trả lời quá chừng này thì bỏ, làm việc kế tiếp. */
  const LOST_AFTER = 5000;

  function createSave({ send, now, seed, cfg, onChange, log }) {
    let nextId = 1;
    let job = null; // việc đang chờ host: { id, at, done }
    const waiting = [];

    function ask(kind, data, done) {
      job = { id: `bonsai${nextId++}`, at: now(), done };
      send(kind, { ...data, scope: "plugin" }, job.id);
    }

    function put(key, value) {
      ask("storageSet", { key, value }, (r) => {
        if (!r.ok) log(`không lưu được: ${r.error}`);
      });
    }

    function run({ cut, pace }) {
      ask("storageGet", { key: KEY }, (r) => {
        // Đọc lỗi thì không được đoán là chưa có cây: ghi đè là mất cây đang trồng.
        if (!r.ok) return log(`không đọc được bản lưu: ${r.error}`);
        const read = Grow.parse(r.value);
        if (read.newer) return onChange({ tree: null, newer: true });
        let tree = read.tree;
        let dirty = false;
        if (!tree) {
          if (read.broken) {
            log("bản lưu hỏng, đã cất sang chỗ khác");
            waiting.unshift({ put: [BROKEN, r.value] });
          }
          tree = Grow.newTree({ seed: seed(), now: now() });
          dirty = true;
        }
        const from = tree.at;
        const step = Grow.advance(tree, now(), { ...cfg(), ...(pace && { pace }) });
        tree = step.tree;
        let removed = 0;
        if (cut !== undefined) {
          const done = Grow.prune(tree, cut, { now: now(), seed: seed() });
          tree = done.tree;
          removed = done.removed;
        }
        // Đổi nhịp lớn thì phải chốt phần đã lớn theo nhịp cũ. Lệch cả hai chiều: đồng hồ
        // bị chỉnh lùi cũng ghi, không thì cây đứng mãi.
        dirty ||= step.grew > 0 || removed > 0 || !!pace || Math.abs(now() - from) >= SAVE_EVERY;
        if (dirty) waiting.unshift({ put: [KEY, tree] });
        onChange({ tree, grew: step.grew, removed });
      });
    }

    function pump() {
      if (job && now() - job.at < LOST_AFTER && now() >= job.at) return;
      job = null;
      const w = waiting.shift();
      if (!w) return;
      if (w.put) put(...w.put);
      else run(w);
    }

    return {
      sync() {
        if (!waiting.length) waiting.push({});
        pump();
      },
      /** Chốt phần đã lớn theo nhịp `pace` cũ, trước khi dùng nhịp mới. */
      settle(pace) {
        waiting.push({ pace });
        pump();
      },
      prune(id) {
        waiting.push({ cut: id });
        pump();
      },
      result(id, data) {
        if (!job || job.id !== id) return;
        const { done } = job;
        job = null;
        done(data && typeof data === "object" ? data : { ok: false, error: "trả lời lạ" });
        pump();
      },
    };
  }

  globalThis.BonsaiSave = { createSave };
})();
