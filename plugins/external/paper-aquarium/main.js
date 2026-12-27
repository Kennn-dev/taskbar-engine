// Nối bể cá với host (postMessage thô, spec mục 9), vẽ lên canvas và nhận bấm chuột.
(function () {
  "use strict";
  const { createTank } = globalThis.PaperTank;
  const { createPainter, themeAt } = globalThis.PaperArt;

  /** 25 hình/giây lúc thức, chậm lại khi cả bể ngủ. */
  const TICK = 40;
  const TICK_ASLEEP = 80;
  const HIT_EVERY = 250;
  const MIN_TARGET = 24;

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const tank = createTank();
  const painter = createPainter(() => document.createElement("canvas"));

  let geo = null;
  let settings = {};
  let interactive = false;
  let running = false;
  let timer = null;
  let last = 0;
  let hits = "[]";
  let hitsAt = -Infinity;

  function send(kind, data) {
    parent.postMessage(data === undefined ? { td: 1, kind } : { td: 1, kind, data }, "*");
  }

  const dpr = () => (geo.dpr > 0 ? geo.dpr : 1);
  /** CSS px cho mỗi ô của bể. */
  const unit = () => geo.taskbarHeight / tank.H;

  function hour() {
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60;
  }

  function theme() {
    return ["day", "dusk", "night"].includes(settings.paper) ? settings.paper : themeAt(hour());
  }

  function applyGeometry(g) {
    if (!g || !(g.taskbarHeight > 0)) return;
    geo = g;
    const w = Math.max(1, Math.round(g.width * dpr()));
    const h = Math.max(1, Math.round(g.taskbarHeight * dpr()));
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.top = `${g.taskbarTop}px`;
    canvas.style.width = `${g.width}px`;
    canvas.style.height = `${g.taskbarHeight}px`;
    tank.resize(g.width / unit());
    draw();
    reportHits(true);
  }

  function applySettings(s) {
    settings = s || {};
    const n = Number(settings.fish);
    tank.configure({ fish: Number.isFinite(n) ? n : 6, school: settings.school !== false });
    if (!geo) return;
    draw();
    reportHits(true);
  }

  function draw() {
    tank.sleep(settings.sleep !== false && (hour() >= 23 || hour() < 6));
    painter.paint(ctx, tank, canvas.height / tank.H, theme());
  }

  // ---- Vùng nhận click ------------------------------------------------------------

  /** Bể rộng quá nửa màn hình mà nhận click hết thì không bấm được icon nào trên taskbar. */
  const wholeTank = () => settings.anywhere !== false && geo.width <= (window.screen?.width || Infinity) / 2;

  function targets() {
    if (wholeTank()) return [{ x: 0, y: geo.taskbarTop, w: geo.width, h: geo.taskbarHeight }];
    const w = Math.max(MIN_TARGET, 15 * unit());
    const h = Math.min(geo.taskbarHeight, Math.max(MIN_TARGET, 12 * unit()));
    return [{ x: Math.max(0, Math.min(geo.width - w, tank.boat.x * unit() - w / 2)), y: geo.taskbarTop, w, h }];
  }

  function reportHits(force) {
    const now = performance.now();
    if (!force && now - hitsAt < HIT_EVERY) return;
    hitsAt = now;
    const rects = interactive ? targets().map((r) => ({ ...r, x: Math.round(r.x) })) : [];
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    send("hitRegions", rects);
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !geo || !running || !interactive) return;
    const x = e.clientX / unit();
    const y = (e.clientY - geo.taskbarTop) / unit();
    const onBoat = Math.abs(x - tank.boat.x) < 8 && y < 11;
    if (onBoat || !wholeTank()) tank.feedFromBoat();
    else if (!tank.poke(x, y)) tank.feed(x);
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // ---- Nhịp -----------------------------------------------------------------------

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    tank.step(Math.max(0, now - last));
    last = now;
    draw();
    reportHits(false);
    timer = setTimeout(tick, tank.asleep && !tank.food.length ? TICK_ASLEEP : TICK);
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
    tank.forgetCursor();
  }

  function onCursor(p) {
    if (!p || !geo || !running) return;
    tank.moveCursor(p.x / unit(), (p.y - geo.taskbarTop) / unit(), Math.hypot(p.vx || 0, p.vy || 0) / unit());
  }

  window.addEventListener("message", (ev) => {
    if (ev.source !== parent) return;
    const m = ev.data;
    if (!m || m.td !== 1 || typeof m.kind !== "string") return;
    const d = m.data || {};
    switch (m.kind) {
      case "init":
        interactive = !!d.interactive;
        applySettings(d.settings);
        applyGeometry(d.geometry);
        canvas.style.cursor = "pointer";
        send("ready");
        start();
        break;
      case "settingsChanged":
        applySettings(d.settings);
        break;
      case "resize":
        applyGeometry(d.geometry);
        break;
      case "pause":
      case "destroy":
        stop();
        break;
      case "resume":
        start();
        break;
      case "signal":
        if (d.name === "cursor") onCursor(d.payload);
        break;
      case "interactionChanged":
        interactive = !!d.enabled;
        if (geo) reportHits(true);
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  window.addEventListener("unhandledrejection", (e) => send("error", { message: String(e.reason) }));
})();
