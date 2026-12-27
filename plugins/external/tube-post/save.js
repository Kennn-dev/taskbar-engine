// Sổ của bưu điện, chung cho cả plugin (gỡ khỏi cảnh không mất): tổng số thư, số thư hôm nay, chuỗi dài nhất.
(function () {
  "use strict";
  const KEY = "ledger";
  const whole = (n) => (Number.isSafeInteger(n) && n > 0 ? n : 0);
  const two = (n) => String(n).padStart(2, "0");
  const dayOf = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

  /** Cộng phần vừa làm vào sổ. Sổ hỏng thì phần hỏng tính là 0. */
  function addTo(old, { sorted, streak }, day) {
    const o = old && typeof old === "object" ? old : {};
    return {
      schemaVersion: 1,
      total: whole(o.total) + sorted,
      today: (o.day === day ? whole(o.today) : 0) + sorted,
      day,
      best: Math.max(whole(o.best), streak),
    };
  }

  /** Mỗi lần ghi đều đọc lại rồi cộng thêm, vì chỗ đặt khác có thể vừa ghi. `onChange(sổ)` gọi khi có số mới. */
  function createSave({ send, log, onChange, today = () => dayOf(new Date()) }) {
    let nextId = 1;
    let writing = false;
    let extra = { sorted: 0, streak: 0 };
    const waiting = new Map();

    function ask(kind, data, done) {
      const id = `post${nextId++}`;
      waiting.set(id, done);
      send(kind, { key: KEY, scope: "plugin", ...data }, id);
    }

    function flush() {
      if (writing || (!extra.sorted && !extra.streak)) return;
      writing = true;
      ask("storageGet", {}, (r) => {
        if (!r.ok) {
          writing = false; // giữ phần chưa ghi cho lần sau, không ghi đè
          return log(`không đọc được sổ: ${r.error}`);
        }
        const part = extra;
        extra = { sorted: 0, streak: 0 };
        const value = addTo(r.value, part, today());
        ask("storageSet", { value }, (w) => {
          writing = false;
          if (w.ok) onChange(value);
          else {
            extra = { sorted: extra.sorted + part.sorted, streak: Math.max(extra.streak, part.streak) };
            return log(`không ghi được sổ: ${w.error}`);
          }
          flush();
        });
      });
    }

    return {
      load() {
        ask("storageGet", {}, (r) => r.ok && onChange(addTo(r.value, { sorted: 0, streak: 0 }, today())));
      },
      add(sorted, streak) {
        extra = { sorted: extra.sorted + sorted, streak: Math.max(extra.streak, streak) };
        flush();
      },
      result(id, data) {
        const done = waiting.get(id);
        if (!done) return;
        waiting.delete(id);
        done(data && typeof data === "object" ? data : { ok: false, error: "trả lời lạ" });
      },
    };
  }

  globalThis.PostSave = { createSave, addTo, dayOf };
})();
