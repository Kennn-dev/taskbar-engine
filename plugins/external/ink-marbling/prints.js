// Tập bản in và bản lưu. Bản in nằm ở chỗ lưu chung của plugin (gỡ khỏi cảnh không mất), mỗi bản một
// khóa riêng để lần lưu nào cũng nhẹ. Mặt nước đang chơi dở là của riêng từng chỗ trên taskbar.
(function () {
  "use strict";

  const VERSION = 1;
  const INDEX = "prints";
  const WATER = "water";
  const MAX_PRINTS = 16;
  /** Chỗ lưu chung có 1 MB cho cả plugin; chừa một ít. */
  const MAX_BYTES = 800_000;
  const LOST_AFTER = 5000;
  const RETRY = 3000;
  const keyOf = (id) => `print-${id}`;
  const num = (v) => typeof v === "number" && Number.isFinite(v);

  function parseIndex(v) {
    if (v === undefined || v === null) return { list: [] };
    if (typeof v !== "object") return { list: [] };
    if (num(v.schemaVersion) && v.schemaVersion > VERSION) return { newer: true, list: [] };
    const list = Array.isArray(v.list) ? v.list.filter((p) => p && num(p.id) && num(p.at) && num(p.bytes)).map(({ id, at, bytes }) => ({ id, at, bytes })) : [];
    return { list };
  }

  /** Bản cũ nhất nhường chỗ khi quá số lượng hay quá nặng. */
  function trim(list) {
    const keep = list.slice();
    const gone = [];
    while (keep.length > MAX_PRINTS || (keep.length > 1 && keep.reduce((s, p) => s + p.bytes, 0) > MAX_BYTES)) gone.push(keep.shift());
    return { keep, gone };
  }

  function createStore({ send, now, log, onIndex, onWater }) {
    let nextId = 1;
    let job = null;
    let queue = [];
    let ready = false;
    let locked = false;
    let retryAt = -Infinity;
    let water = null; // bản nước mới nhất chờ ghi

    function ask(kind, scope, key, value, done) {
      job = { id: `ink${nextId++}`, at: now(), done };
      send(kind, { key, scope, ...(kind === "storageSet" && { value }) }, job.id);
    }
    const get = (scope, key, done) => queue.push(() => ask("storageGet", scope, key, undefined, done));
    const set = (scope, key, value, done = (r) => r.ok || log(`không lưu được: ${r.error}`)) => queue.push(() => ask("storageSet", scope, key, value, done));
    const remove = (scope, key) => queue.push(() => ask("storageRemove", scope, key, undefined, () => {}));

    function load() {
      queue = [];
      get("plugin", INDEX, (r) => {
        if (!r.ok) return failed(r.error);
        const index = parseIndex(r.value);
        locked = !!index.newer;
        get("instance", WATER, (w) => {
          ready = true;
          if (w.ok) onWater(w.value);
          onIndex(index);
        });
      });
    }

    function failed(error) {
      retryAt = now() + RETRY;
      log(`không đọc được bản lưu: ${error}`);
    }

    function pump() {
      if (job && now() - job.at < LOST_AFTER && now() >= job.at) return;
      job = null;
      if (now() < retryAt && retryAt - now() <= RETRY) return;
      if (!queue.length && !ready) load();
      if (!queue.length && water) {
        const value = water;
        water = null;
        set("instance", WATER, value);
      }
      queue.shift()?.();
    }

    return {
      pump,
      water(value) {
        if (ready) water = value;
        pump();
      },
      /** Thêm một bản in: ghi ảnh trước, rồi mới ghi vào danh sách đọc lại từ đĩa. */
      add(id, src, done) {
        if (!ready || locked) return done(false);
        set("plugin", keyOf(id), src, (r) => {
          if (!r.ok) {
            log(`không lưu được bản in: ${r.error}`);
            return done(false);
          }
          get("plugin", INDEX, (g) => {
            if (!g.ok) return done(false);
            const index = parseIndex(g.value);
            if (index.newer) return done(false);
            const { keep, gone } = trim([...index.list, { id, at: now(), bytes: src.length }]);
            set("plugin", INDEX, { schemaVersion: VERSION, list: keep });
            for (const p of gone) remove("plugin", keyOf(p.id));
            onIndex({ list: keep });
            done(true);
          });
        });
        pump();
      },
      read(id, done) {
        get("plugin", keyOf(id), (r) => done(r.ok && typeof r.value === "string" && r.value.startsWith("data:image/") ? r.value : null));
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

  globalThis.MarblePrints = { createStore, parseIndex, trim, MAX_PRINTS, MAX_BYTES };
})();
