// Nối mô phỏng tuyết với host (postMessage thô, spec mục 9) và vẽ lên canvas.
(function () {
  "use strict";
  /** ~30 hình/giây: tuyết rơi chậm nên đủ mượt, đỡ tốn CPU. */
  const TICK = 33;
  /** Viền xanh nhạt để tuyết trắng vẫn thấy được trên taskbar sáng; trên nền tối gần như không thấy. */
  const EDGE = "rgba(96, 128, 168, 0.55)";

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const snow = globalThis.SnowSim.createSnow();

  let geo = null;
  let color = "#ffffff";
  let running = false;
  let timer = null;
  let last = 0;

  function send(kind, data) {
    parent.postMessage(data === undefined ? { td: 1, kind } : { td: 1, kind, data }, "*");
  }

  const dpr = () => (geo.dpr > 0 ? geo.dpr : 1);

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    // Canvas chỉ phủ taskbar, kể cả khi người dùng cho instance cao hơn.
    const w = Math.max(1, Math.round(g.width * dpr()));
    const h = Math.max(1, Math.round(g.taskbarHeight * dpr()));
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.top = `${g.taskbarTop}px`;
    canvas.style.width = `${g.width}px`;
    canvas.style.height = `${g.taskbarHeight}px`;
    snow.resize(g.width, g.taskbarHeight);
    draw();
  }

  function applySettings(s) {
    const v = s || {};
    color = typeof v.color === "string" ? v.color : "#ffffff";
    snow.configure(v);
    if (geo) draw();
  }

  function drawFlakes() {
    // Gom theo ba lớp xa / vừa / gần để mỗi khung chỉ tô vài lần.
    for (let layer = 0; layer < 3; layer++) {
      ctx.beginPath();
      for (const f of snow.flakes) {
        if (Math.min(2, Math.floor(f.near * 3)) !== layer) continue;
        ctx.moveTo(f.x + f.r, f.y);
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      ctx.globalAlpha = 0.6 + layer * 0.2;
      ctx.stroke();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (snow.puffs.length === 0) return;
    ctx.beginPath();
    for (const p of snow.puffs) {
      ctx.moveTo(p.x + p.r, p.y);
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.fill();
  }

  function drawBed() {
    const w = geo.width;
    const h = geo.taskbarHeight;
    let any = false;
    ctx.beginPath();
    ctx.moveTo(-2, h + 2);
    for (let x = 0; x <= w + snow.COL; x += snow.COL) {
      const up = snow.heightAt(x);
      if (up > 0) any = true;
      // Chỗ chưa có tuyết thì để đường viền nằm dưới mép, không hiện thành vạch.
      const y = h - up + (up < 1 ? (1 - up) * 1.5 : 0);
      if (x === 0) ctx.lineTo(-2, y);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w + 2, h + 2);
    ctx.closePath();
    if (!any) return;
    ctx.stroke();
    ctx.fill();
  }

  function draw() {
    const k = dpr();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = color;
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1;
    drawFlakes();
    drawBed();
  }

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    snow.step(now - last);
    last = now;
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
    snow.forgetCursor();
  }

  function onSignal(name, p) {
    if (name !== "cursor" || !p || !geo || !running) return;
    snow.moveCursor({ x: p.x, y: p.y - geo.taskbarTop, vx: p.vx });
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
        onSignal(d.name, d.payload);
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  window.addEventListener("unhandledrejection", (e) => send("error", { message: String(e.reason) }));
})();
