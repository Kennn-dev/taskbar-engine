// Nối hòn đảo với host (postMessage thô, spec mục 9): vòng đời, chỗ lưu, mạng, chuột.
(function () {
  "use strict";
  const { placeOf } = globalThis.IslandCities;
  const { sceneOf, label } = globalThis.IslandWeather;
  const island = globalThis.WeatherIsland.createIsland();

  /** ~20 hình/giây: đủ mượt cho cối xay gió và sóng, đỡ tốn CPU. */
  const TICK = 50;
  /** Trời đổi chậm: tính lại cảnh vài giây một lần. */
  const SCENE_EVERY = 5000;
  const TYPING = 900;
  const SAVE_KEY = "weather";
  const STORE_TIMEOUT = 3000;

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");

  let geo = null;
  let settings = {};
  let place = null;
  let running = false;
  let started = false;
  let timer = null;
  let last = 0;
  let sceneAt = -Infinity;
  let temp = null;
  let hover = false;
  let seq = 0;
  const waiting = new Map(); // id → { resolve, timer }

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }

  // ---- chỗ lưu ----

  /** Hỏi host; quá giờ hay lỗi thì coi như không có. */
  function ask(kind, data) {
    return new Promise((resolve) => {
      const id = `w${++seq}`;
      waiting.set(id, { resolve, timer: setTimeout(() => settle(id, undefined), STORE_TIMEOUT) });
      send(kind, data, id);
    });
  }
  function settle(id, value) {
    const w = waiting.get(id);
    if (!w) return;
    waiting.delete(id);
    clearTimeout(w.timer);
    w.resolve(value);
  }

  const feed = globalThis.IslandFeed.createFeed({
    async load(url, signal) {
      const r = await fetch(url, { signal, credentials: "omit", referrerPolicy: "no-referrer" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    },
    read: () => ask("storageGet", { key: SAVE_KEY }),
    write: (value) => send("storageSet", { key: SAVE_KEY, value }, `w${++seq}`),
    onChange: () => {
      refreshScene();
      draw();
    },
  });

  // ---- vẽ ----

  const dpr = () => (geo.dpr > 0 ? geo.dpr : 1);

  function refreshScene(sudden = false) {
    sceneAt = performance.now();
    const scene = sceneOf(feed.data, place, Date.now(), { sky: settings.sky, hour: settings.hour });
    temp = scene.temp;
    island.setScene(scene, sudden);
  }

  function text() {
    const vi = !String(settings.locale).startsWith("en");
    if (!place) return vi ? "Sai tọa độ" : "Bad coordinates";
    const t = settings.temperature === false ? "" : label(temp, settings.unit);
    // Rê chuột vào thì hiện thêm tên nơi, để biết đang xem trời ở đâu.
    return hover ? `${place.name} ${t}`.trim() : t;
  }

  function draw() {
    if (!geo) return;
    const k = dpr();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    island.draw(ctx, text());
  }

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    island.step(Math.min(0.1, Math.max(0, (now - last) / 1000)));
    last = now;
    if (now - sceneAt > SCENE_EVERY) refreshScene();
    draw();
    timer = setTimeout(tick, TICK);
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    timer = setTimeout(tick, TICK);
  }

  function stop() {
    running = false;
    clearTimeout(timer);
    timer = null;
    feed.stop();
    for (const id of [...waiting.keys()]) settle(id, undefined);
  }

  // ---- host ----

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    const w = Math.max(1, Math.round(g.width * dpr()));
    const h = Math.max(1, Math.round(g.taskbarHeight * dpr()));
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.top = `${g.taskbarTop}px`;
    canvas.style.width = `${g.width}px`;
    canvas.style.height = `${g.taskbarHeight}px`;
    island.layout(g.width, g.taskbarHeight, dpr());
  }

  function applySettings(s, locale, wait) {
    settings = { ...(s || {}), locale: locale ?? settings.locale };
    place = placeOf(settings);
    feed.setPlace(place, wait);
    refreshScene(true);
  }

  const HANDLERS = {
    init(d) {
      stop();
      applySettings(d.settings, d.locale ?? "vi", 0);
      applyGeometry(d.geometry);
      draw();
      send("ready");
      start();
      started = true;
      feed.start();
    },
    settingsChanged(d) {
      applySettings(d.settings, undefined, TYPING);
      draw();
    },
    resize(d) {
      applyGeometry(d.geometry);
      draw();
    },
    pause: stop,
    resume() {
      if (running || !started) return;
      refreshScene();
      start();
      feed.resume();
    },
    destroy: stop,
    ping: () => send("pong"),
    signal(d) {
      const p = d.payload;
      if (d.name !== "cursor" || !p || !geo) return;
      hover = p.inside === true;
      island.lookAt(hover ? (p.x / geo.width) * 2 - 1 : 0);
    },
  };

  window.addEventListener("message", (e) => {
    const m = e.data;
    if (e.source !== parent || !m || m.td !== 1 || typeof m.kind !== "string") return;
    if (m.kind === "storageResult") return settle(m.id, m.data?.ok ? m.data.value : undefined);
    if (Object.hasOwn(HANDLERS, m.kind)) HANDLERS[m.kind](m.data || {});
  });
  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  window.addEventListener("unhandledrejection", (e) => send("error", { message: String(e.reason) }));
})();
