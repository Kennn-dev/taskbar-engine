// Lưu ván đang chơi (riêng từng chỗ đặt) và số trận thắng thua (chung cho cả plugin).
(function () {
  "use strict";
  const { revive } = globalThis.QuanRules;

  const GAME = "game";
  const RECORD = "record";
  const VERSION = 1;
  const LEVELS = ["easy", "medium", "hard"];
  const whole = (n) => (Number.isInteger(n) && n > 0 ? n : 0);

  /** `{ easy: [thắng, thua, hòa], … }`, thiếu hay hỏng chỗ nào thì chỗ đó về không. */
  function readRecord(v) {
    return Object.fromEntries(LEVELS.map((l) => [l, [0, 1, 2].map((i) => whole(v?.[l]?.[i]))]));
  }

  function createSave({ send, log, onLoad }) {
    let nextId = 1;
    const waiting = new Map();
    function ask(kind, data, done) {
      const id = `quan${nextId++}`;
      waiting.set(id, done);
      send(kind, data, id);
    }
    const failed = (what) => (r) => {
      if (!r.ok) log(`không lưu được ${what}: ${r.error}`);
    };

    return {
      /** `onLoad({ state, first })`, hoặc `null` khi chưa có ván nào đọc được. */
      load() {
        ask("storageGet", { key: GAME }, (r) => {
          const state = r.ok && r.value?.schemaVersion === VERSION ? revive(r.value.state) : null;
          onLoad(state ? { state, first: r.value.first === 1 ? 1 : 0 } : null);
        });
      },
      game(state, first) {
        ask("storageSet", { key: GAME, value: { schemaVersion: VERSION, state, first } }, failed("ván đang chơi"));
      },
      /** Đọc lại rồi mới cộng: chỗ đặt khác có thể vừa đấu xong. `done` nhận sổ mới. */
      result(level, who, done) {
        ask("storageGet", { key: RECORD, scope: "plugin" }, (r) => {
          if (!r.ok) return log(`không đọc được sổ thắng thua: ${r.error}`);
          const all = readRecord(r.value);
          const row = all[LEVELS.includes(level) ? level : "medium"];
          row[who === 0 ? 0 : who === 1 ? 1 : 2]++;
          ask("storageSet", { key: RECORD, value: { schemaVersion: VERSION, ...all }, scope: "plugin" }, failed("sổ thắng thua"));
          done(row);
        });
      },
      answer(id, data) {
        const done = waiting.get(id);
        if (!done) return;
        waiting.delete(id);
        done(data && typeof data === "object" ? data : { ok: false, error: "trả lời lạ" });
      },
    };
  }

  globalThis.QuanSave = { createSave, readRecord };
})();
