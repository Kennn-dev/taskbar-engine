// Nối con phố với host (postMessage thô, spec mục 9). Không có luật chơi hay hình vẽ ở đây.
(function () {
  "use strict";
  /** Có nhạc thì ~30 hình/giây; yên tĩnh thì ~20, đỡ tốn CPU. */
  const LIVELY = 33;
  const CALM = 50;

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const pulse = globalThis.NeonPulse.createPulse();
  const street = globalThis.NeonStreet.createStreet();
  const painter = globalThis.NeonPaint.createPainter(() => document.createElement("canvas"));

  let geo = null;
  let backdrop = true;
  let running = false;
  let timer = null;
  let last = 0;

  function send(kind, data) {
    parent.postMessage(data === undefined ? { td: 1, kind } : { td: 1, kind, data }, "*");
  }

  function layout() {
    street.resize((geo.width * street.HIGH) / Math.max(1, geo.taskbarHeight), painter.wordWidth(ctx));
  }

  function draw() {
    painter.draw(ctx, canvas, street, pulse, backdrop);
  }

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    const dpr = g.dpr > 0 ? g.dpr : 1;
    const w = Math.max(1, Math.round(g.width * dpr));
    const h = Math.max(1, Math.round(g.taskbarHeight * dpr));
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.top = `${g.taskbarTop}px`;
    canvas.style.width = `${g.width}px`;
    canvas.style.height = `${g.taskbarHeight}px`;
    painter.scale(h / street.HIGH);
    layout();
    draw();
  }

  function applySettings(s) {
    const v = s || {};
    backdrop = v.backdrop !== false;
    pulse.configure(v);
    street.configure(v);
    painter.configure(ctx, v);
    if (!geo) return;
    layout();
    draw();
  }

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    // Máy ngủ dậy thì khoảng trống rất dài: đi tiếp từ chỗ cũ, không nhảy cóc.
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    pulse.step(dt);
    street.step(dt, pulse);
    draw();
    timer = setTimeout(tick, pulse.playing ? LIVELY : CALM);
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    timer = setTimeout(tick, CALM);
  }

  function stop() {
    running = false;
    clearTimeout(timer);
    timer = null;
    pulse.quiet();
  }

  window.addEventListener("message", (ev) => {
    if (ev.source !== parent) return;
    const m = ev.data;
    if (!m || m.td !== 1 || typeof m.kind !== "string") return;
    const d = m.data || {};
    switch (m.kind) {
      case "init":
        applySettings(d.settings);
        applyGeometry(d.geometry);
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
        if (running && d.name === "audio") pulse.hear(d.payload);
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  window.addEventListener("unhandledrejection", (e) => send("error", { message: String(e.reason) }));
})();
