// Nối hình với host (postMessage thô, spec mục 9): đọc ảnh, vẽ lên canvas, dời canvas.
(function () {
  "use strict";
  const S = globalThis.ArtStage;
  /** Nhịp khi hình đang đi. */
  const TICK_MOVE = 1000 / 60;
  /** Pixel CSS mỗi giây cho mỗi nấc tốc độ. */
  const SPEED = 12;

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const walker = S.createWalker();

  let settings = {};
  let geo = null;
  let art = null; // { frames, durations, width?, height? }
  let wanted = null; // URL đang dùng hoặc đang đọc
  let clock = 0; // ms hoạt ảnh đã chạy
  let last = 0;
  let running = false;
  let timer = null;
  let drawn = "";

  function send(kind, data) {
    parent.postMessage(data === undefined ? { td: 1, kind } : { td: 1, kind, data }, "*");
  }

  const dpr = () => (geo && geo.dpr > 0 ? geo.dpr : 1);

  function loadArt() {
    const url = typeof settings.art === "string" && settings.art ? settings.art : "demo.gif";
    if (url === wanted) return;
    wanted = url;
    const alive = () => wanted === url;
    globalThis.ArtFile.load(url, alive).then(
      (a) => {
        if (!alive()) return;
        art = a;
        clock = 0;
        refresh();
      },
      (e) => {
        if (!alive()) return;
        send("log", ["Không mở được ảnh:", String(e && e.message)]);
        // File hỏng thì hiện hình mẫu, để còn thấy chỗ của nó trên taskbar.
        if (url === "demo.gif") return;
        settings = { ...settings, art: "demo.gif" };
        loadArt();
      },
    );
  }

  /** Các khung của ảnh hiện tại: ảnh động có sẵn, ảnh tĩnh thì có thể là sprite sheet. */
  function reel() {
    const first = art.frames[0];
    if (art.durations.length > 0) {
      return { count: art.frames.length, durations: art.durations, w: first.width, h: first.height };
    }
    const count = S.sheetFrames(art.width, art.height, settings.frames);
    const ms = 1000 / S.clamp(S.num(settings.fps, 8), 1, 60);
    // Cỡ gốc của một khung, để chọn kiểu phóng to cho đúng kể cả khi ảnh đã thu nhỏ.
    return { count, durations: Array(count).fill(ms), w: art.width / count, h: art.height };
  }

  function draw(dt) {
    if (!geo || !art) return Infinity;
    const k = dpr();
    const r = reel();
    clock += (dt * S.clamp(S.num(settings.playSpeed, 100), 1, 1000)) / 100;
    const now = S.frameAt(r.durations, clock);
    const bottom = Math.round((geo.taskbarTop + geo.taskbarHeight) * k);
    const top = geo.overflowAllowed ? 0 : Math.round(geo.taskbarTop * k);
    const room = Math.max(1, Math.round(geo.width * k));
    const size = S.fit(r.w, r.h, {
      target: (geo.taskbarHeight * k * S.num(settings.size, 100)) / 100,
      maxW: room,
      maxH: Math.max(1, bottom - top),
      look: settings.look,
    });
    const at = walker.step(dt, {
      move: settings.move,
      room,
      w: size.w,
      at: S.num(settings.x, 50) / 100,
      v: S.num(settings.moveSpeed, 3) * SPEED * k,
    });
    const flip = S.flipped(settings.facing, at.dir);
    const key = [now.index, size.w, size.h, size.sharp, flip].join();
    if (key !== drawn) {
      drawn = key;
      if (canvas.width !== size.w) canvas.width = size.w;
      if (canvas.height !== size.h) canvas.height = size.h;
      canvas.style.width = `${size.w / k}px`;
      canvas.style.height = `${size.h / k}px`;
      ctx.setTransform(flip ? -1 : 1, 0, 0, 1, flip ? size.w : 0, 0);
      ctx.clearRect(0, 0, size.w, size.h);
      ctx.imageSmoothingEnabled = !size.sharp;
      ctx.imageSmoothingQuality = "high";
      const sheet = art.durations.length === 0;
      const src = art.frames[sheet ? 0 : now.index];
      const cell = src.width / (sheet ? r.count : 1);
      ctx.drawImage(src, sheet ? now.index * cell : 0, 0, cell, src.height, 0, 0, size.w, size.h);
    }
    // Hình cao kín chỗ thì không còn gì để nâng.
    const y = bottom - size.h - Math.round(((bottom - top - size.h) * S.clamp(S.num(settings.lift, 0), 0, 100)) / 100);
    canvas.style.transform = `translate(${Math.round(at.x) / k}px, ${y / k}px)`;
    if (at.dir !== 0) return TICK_MOVE;
    return (now.left * 100) / S.clamp(S.num(settings.playSpeed, 100), 1, 1000);
  }

  function schedule(ms) {
    clearTimeout(timer);
    // Ảnh tĩnh đứng yên thì không cần nhịp nào.
    timer = running && Number.isFinite(ms) ? setTimeout(tick, Math.max(4, ms)) : null;
  }

  function tick() {
    const now = performance.now();
    // Máy vừa ngủ dậy hay timer bị bóp: không nhảy cóc.
    const dt = S.clamp(now - last, 0, 1000);
    last = now;
    schedule(draw(dt));
  }

  /** Vẽ lại ngay theo tùy chỉnh, kích thước hoặc ảnh mới. */
  function refresh() {
    drawn = "";
    if (running) tick();
    else draw(0);
  }

  function apply(next) {
    const s = next || {};
    // Đổi cách đi hay chỗ đứng thì bắt đầu lại từ chỗ người dùng chọn.
    if (s.move !== settings.move || s.x !== settings.x) walker.reset();
    settings = { ...s };
    loadArt();
    refresh();
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    tick();
  }

  function stop() {
    running = false;
    clearTimeout(timer);
    timer = null;
  }

  window.addEventListener("message", (ev) => {
    if (ev.source !== parent) return;
    const m = ev.data;
    if (!m || m.td !== 1 || typeof m.kind !== "string") return;
    const d = m.data || {};
    switch (m.kind) {
      case "init":
        geo = d.geometry || null;
        apply(d.settings);
        send("ready");
        start();
        break;
      case "settingsChanged":
        apply(d.settings);
        break;
      case "resize":
        geo = d.geometry || geo;
        refresh();
        break;
      case "pause":
      case "destroy":
        stop();
        break;
      case "resume":
        start();
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
})();
