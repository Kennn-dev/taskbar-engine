// Lưu ván đang chơi (riêng từng chỗ đặt) và kỷ lục (chung cho cả plugin, gỡ khỏi cảnh không mất).
(function () {
  "use strict";
  const { mergeBest } = globalThis.GolfGame;

  const ROUND = "round";
  const BEST = "best";

  /** `onLoad(ván đã lưu)` gọi một lần; `onBest(kỷ lục)` gọi mỗi khi đọc được kỷ lục. */
  function createSave({ send, log, onLoad, onBest }) {
    let nextId = 1;
    const waiting = new Map();

    function ask(kind, data, done) {
      const id = `golf${nextId++}`;
      waiting.set(id, done);
      send(kind, data, id);
    }
    const failed = (what) => (r) => {
      if (!r.ok) log(`không lưu được ${what}: ${r.error}`);
    };

    return {
      load() {
        ask("storageGet", { key: ROUND }, (r) => onLoad(r.ok ? r.value : null));
        ask("storageGet", { key: BEST, scope: "plugin" }, (r) => r.ok && onBest(mergeBest(r.value, null)));
      },
      round(value) {
        ask("storageSet", { key: ROUND, value }, failed("ván đang chơi"));
      },
      /** Đọc lại rồi gộp: chỗ đặt khác có thể vừa lập kỷ lục. Đọc lỗi thì không ghi đè. */
      best(mine) {
        ask("storageGet", { key: BEST, scope: "plugin" }, (r) => {
          if (!r.ok) return log(`không đọc được kỷ lục: ${r.error}`);
          const all = mergeBest(r.value, mine);
          ask("storageSet", { key: BEST, value: all, scope: "plugin" }, failed("kỷ lục"));
          onBest(all);
        });
      },
      result(id, data) {
        const done = waiting.get(id);
        if (!done) return;
        waiting.delete(id);
        done(data && typeof data === "object" ? data : { ok: false, error: "trả lời lạ" });
      },
    };
  }

  globalThis.GolfSave = { createSave };
})();
