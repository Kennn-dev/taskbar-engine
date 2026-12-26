// Sổ bay, chung cho cả plugin (gỡ khỏi cảnh không mất): số chuyến, số lần và điểm cao nhất của từng loại chuyến.
(function () {
  "use strict";
  const KEY = "flightlog";
  const COUNT = globalThis.LaunchMission.MISSIONS.length;
  const whole = (n, most = Number.MAX_SAFE_INTEGER) => (Number.isSafeInteger(n) && n > 0 && n <= most ? n : 0);
  const list = (a, most) => Array.from({ length: COUNT }, (_, i) => whole(Array.isArray(a) ? a[i] : 0, most));

  /** Đọc sổ. Phần nào hỏng thì phần đó tính là 0. */
  function clean(raw) {
    const o = raw && typeof raw === "object" ? raw : {};
    return { schemaVersion: 1, flights: whole(o.flights), done: list(o.done), best: list(o.best, 100), next: whole(o.next, COUNT - 1) };
  }

  function addFlight(raw, { index, score }) {
    const o = clean(raw);
    o.flights++;
    o.done[index]++;
    o.best[index] = Math.max(o.best[index], score);
    o.next = (index + 1) % COUNT;
    return o;
  }

  /** Mỗi lần ghi đều đọc lại trước, vì chỗ đặt khác có thể vừa ghi. Lỗi thì giữ chuyến bay lại, ghi cùng chuyến sau. */
  function createSave({ send, log, onChange }) {
    let nextId = 1;
    let writing = false;
    const pending = [];
    const waiting = new Map();

    function ask(kind, data, done) {
      const id = `launch${nextId++}`;
      waiting.set(id, done);
      send(kind, { key: KEY, scope: "plugin", ...data }, id);
    }

    function flush() {
      if (writing || !pending.length) return;
      writing = true;
      ask("storageGet", {}, (r) => {
        if (!r.ok) {
          writing = false;
          return log(`không đọc được sổ bay: ${r.error}`);
        }
        const part = pending.splice(0);
        const value = part.reduce(addFlight, clean(r.value));
        ask("storageSet", { value }, (w) => {
          writing = false;
          if (!w.ok) {
            pending.unshift(...part);
            return log(`không ghi được sổ bay: ${w.error}`);
          }
          onChange(value, false);
          flush();
        });
      });
    }

    return {
      load() {
        ask("storageGet", {}, (r) => r.ok && onChange(clean(r.value), true));
      },
      add(flight) {
        pending.push(flight);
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

  globalThis.LaunchSave = { createSave, clean, addFlight };
})();
