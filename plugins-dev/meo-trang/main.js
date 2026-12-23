// Nối bộ não của mèo với host (postMessage thô, spec mục 9) và vẽ lên canvas.
(function () {
  "use strict";
  const { CAT_W, CAT_H, YARN, PALETTE, cat: catGrid, yarn: yarnGrid, yarnPalette, text } = globalThis.MeoSprites;

  const TICK = 50;
  const TICK_ASLEEP = 400;
  const HIT_EVERY = 100;

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");

  const brain = globalThis.MeoBrain.createBrain();
  let settings = {};
  let geo = null;
  let locale = "vi";
  let interactive = false;
  let mic = null;
  let hour = null;
  let scale = 2; // pixel màn hình cho mỗi ô
  let left = 0; // mép trái của canvas trong instance, pixel màn hình
  let frame = null;
  let drawn = "";
  let timer = null;
  let running = false;
  let last = 0;
  let hits = "[]";
  let hitsAt = 0;

  function send(kind, data) {
    parent.postMessage(data === undefined ? { td: 1, kind } : { td: 1, kind, data }, "*");
  }

  const dpr = () => (geo && geo.dpr > 0 ? geo.dpr : 1);
  /** Mép dưới của taskbar, nơi mèo đứng, theo pixel màn hình. */
  const ground = () => Math.round((geo.taskbarTop + geo.taskbarHeight) * dpr());

  /** Đoạn của instance mà mèo ở (tỉ lệ). Bên phải chừa chỗ cho đồng hồ và khay hệ thống. */
  const PLACES = { left: [0.02, 0.25], center: [0.38, 0.62], right: [0.62, 0.84], all: [0, 1] };
  /** Hẹp hơn chừng này (ô) thì mèo không có chỗ chơi. */
  const MIN_ROOM = 90;

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    // Số nguyên để pixel luôn vuông và nét.
    scale = Math.max(1, Math.floor((g.taskbarHeight * dpr()) / CAT_H));
    const full = Math.max(1, Math.round(g.width * dpr()));
    const [from, to] = PLACES[settings.place] || PLACES.left;
    const w = Math.min(full, Math.max(MIN_ROOM * scale, Math.round((to - from) * full)));
    const h = Math.max(1, Math.round(g.height * dpr()));
    left = Math.min(full - w, Math.round(from * full));
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.left = `${left / dpr()}px`;
    canvas.style.width = `${w / dpr()}px`;
    canvas.style.height = `${h / dpr()}px`;
    brain.resize(Math.floor(w / scale));
    redraw();
  }

  function applySettings(s) {
    settings = s || {};
    brain.configure({
      activity: settings.activity,
      sleepFrom: Number(settings.sleepFrom),
      sleepTo: Number(settings.sleepTo),
      micReaction: settings.micReaction !== false,
    });
    applyGeometry(geo);
  }

  /** Vẽ lại ngay, không chờ nhịp kế tiếp (lúc ngủ nhịp rất thưa, mèo sẽ nháy). */
  function redraw() {
    drawn = "";
    if (!frame || !geo) return;
    frame = brain.step(0, { mic, hour });
    draw();
  }

  /** Số ô trống phía trên đầu mèo mà không bị cắt. */
  function headroom() {
    const top = geo.overflowAllowed ? 0 : Math.round(geo.taskbarTop * dpr());
    return Math.max(0, Math.floor((ground() - top) / scale) - CAT_H);
  }

  function cells(grid, x, y, palette) {
    grid.forEach((row, j) =>
      row.forEach((c, i) => {
        if (c === ".") return;
        ctx.fillStyle = palette[c];
        ctx.fillRect((x + i) * scale, y + j * scale, scale, scale);
      }),
    );
  }

  /** Chữ cạnh đầu mèo: bên phải, hết chỗ thì sang trái. */
  function besideHead(widthCells) {
    const headLeft = frame.facing < 0 ? frame.x + 7 : frame.x + 6;
    const right = headLeft + 15;
    return (right + widthCells) * scale <= canvas.width ? right : Math.max(0, headLeft - 2 - widthCells);
  }

  function pixelText(s, y, color) {
    const t = text(s);
    const x = besideHead(t.width);
    // Viền tối để đọc được trên cả taskbar sáng lẫn tối.
    ctx.fillStyle = PALETTE.O;
    for (const [i, j] of t.cells) ctx.fillRect((x + i) * scale - 1, y + j * scale - 1, scale + 2, scale + 2);
    ctx.fillStyle = color;
    for (const [i, j] of t.cells) ctx.fillRect((x + i) * scale, y + j * scale, scale, scale);
  }

  function nameTag(name, y) {
    ctx.font = `600 ${6 * scale}px "Segoe UI", system-ui, sans-serif`;
    ctx.textBaseline = "top";
    ctx.lineJoin = "round";
    const x = besideHead(Math.ceil(ctx.measureText(name).width / scale) + 1) * scale;
    ctx.lineWidth = Math.max(2, scale);
    ctx.strokeStyle = PALETTE.O;
    ctx.strokeText(name, x + scale, y);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(name, x + scale, y);
  }

  function draw() {
    const phase = frame.state === "sleep" ? frame.frame : 0;
    const key = JSON.stringify(frame);
    if (key === drawn) return;
    drawn = key;
    const room = headroom();
    const base = ground() - CAT_H * scale;
    const top = base - Math.min(room, frame.hop) * scale;
    const labelY = base - Math.min(room, 2) * scale;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (frame.yarn) {
      cells(yarnGrid(frame.yarn.frame), frame.yarn.x, ground() - YARN * scale, yarnPalette(settings.yarnColor));
    }
    cells(catGrid(frame), frame.x, top, PALETTE);
    if (frame.state === "meow" && frame.mouth !== "shut") {
      pixelText(locale.startsWith("vi") ? "meo!" : "meow!", labelY, "#f5a0b2");
    } else if (frame.state === "sleep") {
      pixelText(phase ? "z z" : "z", labelY, "#c3cbe6");
    } else if (frame.state === "clicked" && settings.name) {
      nameTag(String(settings.name), labelY);
    }
  }

  // Phần có hình của mỗi dáng (ô, tính khi quay phải): mép trái, bề rộng, chiều cao.
  const BOXES = { walk: [2, 21, 14], sleep: [1, 22, 9], sit: [4, 16, 15], back: [4, 16, 15] };

  /** Vùng nhận click của mèo, ôm sát hình để không chặn taskbar bên dưới. */
  function catBox() {
    const [left, w, h] = BOXES[frame.pose];
    return { x: frame.x + (frame.facing < 0 ? CAT_W - left - w : left), w, h };
  }

  function reportHits(now, force) {
    if (!force && now - hitsAt < HIT_EVERY) return;
    const k = scale / dpr();
    const x0 = left / dpr();
    const bottom = geo.taskbarTop + geo.taskbarHeight;
    const rects = [];
    if (interactive && frame) {
      const b = catBox();
      rects.push({ x: x0 + b.x * k, y: bottom - b.h * k, w: b.w * k, h: b.h * k });
      if (frame.yarn) rects.push({ x: x0 + frame.yarn.x * k, y: bottom - YARN * k, w: YARN * k, h: YARN * k });
    }
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    hitsAt = now;
    send("hitRegions", rects);
  }

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    // Máy vừa ngủ dậy hay timer bị bóp: không nhảy cóc.
    const dt = Math.min(500, Math.max(0, now - last));
    last = now;
    frame = brain.step(dt, { mic, hour });
    draw();
    reportHits(now, false);
    schedule(frame.state === "sleep" ? TICK_ASLEEP : TICK);
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = running ? setTimeout(tick, ms) : null;
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    schedule(0);
  }

  function stop() {
    running = false;
    clearTimeout(timer);
    timer = null;
  }

  /** Có chuyện mới lúc mèo đang ngủ (nhịp chậm): phản ứng ngay. */
  function nudge() {
    if (running && frame && frame.state === "sleep") schedule(0);
  }

  function onSignal(name, p) {
    if (!p) return;
    if (name === "cursor" && geo) {
      brain.moveCursor((p.x * dpr() - left) / scale, (p.y * dpr() - (ground() - CAT_H * scale)) / scale);
      nudge();
    } else if (name === "time") {
      hour = Number.isInteger(p.hour) ? p.hour : null;
    } else if (name === "mic") {
      mic = p.supported ? { active: p.active === true, level: Number(p.level) } : null;
      nudge();
    }
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !frame || !geo) return;
    const x = (e.offsetX * dpr()) / scale;
    const up = (ground() - e.offsetY * dpr()) / scale;
    const b = catBox();
    const onCat = x >= b.x && x < b.x + b.w && up <= b.h + frame.hop;
    const onYarn = frame.yarn && x >= frame.yarn.x && x < frame.yarn.x + YARN && up <= YARN;
    if (onYarn) brain.clickYarn();
    else if (onCat) brain.clickCat();
    nudge();
  });

  window.addEventListener("message", (ev) => {
    if (ev.source !== parent) return;
    const m = ev.data;
    if (!m || m.td !== 1 || typeof m.kind !== "string") return;
    const d = m.data || {};
    switch (m.kind) {
      case "init":
        locale = d.locale || "vi";
        interactive = !!d.interactive;
        geo = d.geometry || null;
        applySettings(d.settings);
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
        // Giá trị cũ không còn đúng khi chạy lại; host gửi bù giá trị mới sau `resume`.
        mic = null;
        break;
      case "resume":
        start();
        break;
      case "signal":
        onSignal(d.name, d.payload);
        break;
      case "interactionChanged":
        interactive = !!d.enabled;
        if (geo) reportHits(performance.now(), true);
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
})();
