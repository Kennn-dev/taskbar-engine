// Bản lưu của thú trong chỗ lưu chung của plugin (spec mục 8, `scope: "plugin"`): gỡ plugin
// khỏi cảnh không mất thú, mọi cảnh thấy cùng một con.
// Dữ liệu trên đĩa luôn là bản thật: mỗi lần làm gì đều đọc → tính tới giờ này → sửa → ghi.
// Đọc rồi ghi không phải một bước liền: hai chỗ đặt cùng plugin làm đúng cùng một lúc
// (vài mili giây) thì có thể mất một lần chăm, nhưng không mất thú.
(function () {
  "use strict";

  const Life = globalThis.PetLife;

  const KEY = "pet";
  const BROKEN = "pet-broken";
  /** Không có gì mới thì chừng này mới ghi một lần. */
  const SAVE_EVERY = 10 * 60_000;
  /** Host không trả lời quá chừng này thì bỏ, làm việc kế tiếp. */
  const LOST_AFTER = 5000;

  function createSave({ send, now, cfg, onChange, log }) {
    let nextId = 1;
    let job = null; // việc đang chờ host: { id, at, done }
    const waiting = [];
    let setAside = false; // bản hỏng đã cất rồi

    function ask(kind, data, done) {
      job = { id: `pet${nextId++}`, at: now(), done };
      send(kind, { ...data, scope: "plugin" }, job.id);
    }

    function put(key, value) {
      ask("storageSet", { key, value }, (r) => {
        if (!r.ok) log(`không lưu được: ${r.error}`);
      });
    }

    function run({ act, arg }) {
      ask("storageGet", { key: KEY }, (r) => {
        // Đọc lỗi thì không được đoán là chưa có thú: ghi đè là mất con đang nuôi.
        if (!r.ok) return log(`không đọc được bản lưu: ${r.error}`);
        const read = Life.parse(r.value);
        if (read.newer) return onChange({ ready: true, pet: null, newer: true }, [], null);
        if (read.broken && !setAside) {
          setAside = true;
          log("bản lưu hỏng, đã cất sang chỗ khác");
          waiting.unshift({ put: [BROKEN, r.value] });
        }
        let pet = read.pet;
        let events = [];
        if (pet) ({ pet, events } = Life.advance(pet, now(), cfg()));
        let done = null;
        if (act === "begin") {
          const ok = !pet || !!pet.dead;
          if (ok) pet = Life.newPet({ ...arg, now: now() });
          done = { act, ok };
        } else if (act) {
          const acted = pet ? Life[act](pet) : { pet, ok: false };
          pet = acted.pet;
          done = { act, ok: acted.ok };
        }
        // Lệch cả hai chiều: đồng hồ bị chỉnh lùi cũng phải ghi, không thì thú đứng mãi.
        const revived = read.pet?.dead && !pet.dead;
        const stale = pet && !pet.dead && Math.abs(now() - read.pet?.at) >= SAVE_EVERY;
        const { name } = cfg();
        if (pet && name) pet = { ...pet, name };
        if (pet && (revived || events.length || done?.ok || stale)) waiting.unshift({ put: [KEY, pet] });
        onChange({ ready: true, pet }, events, done);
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
      /** Tính thú tới giờ này (đọc lại từ đĩa). */
      sync() {
        if (!waiting.length) waiting.push({});
        pump();
      },
      /** `begin` (kèm loài và seed), `feed`, `stroke`, `clean`, `cure`. */
      change(act, arg) {
        waiting.push({ act, arg });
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

  globalThis.PetSave = { createSave };
})();
