// Nối đồng hồ gạch với host (postMessage thô, spec mục 9): tín hiệu giờ và chuột, nhịp vẽ, cài đặt.
// Không có hẹn giờ riêng: gạch đứng yên thì chỉ thức dậy khi tín hiệu tới.
(function () {
  "use strict";
  const { H, arrange } = globalThis.ZelligeTiles;
  const { GLAZES, periodOf, patternAt } = globalThis.ZelligeGlaze;
  const { createMosaic } = globalThis.ZelligeMosaic;
  const { createWall } = globalThis.ZelligeWall;

  const FRAME = 25;
  const WEEK = { vi: ["CN", "T2", "T3", "T4", "T5", "T6", "T7"], en: ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] };

  const canvas = document.getElementById("c");
  const make = () => document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const shown = make(); // mặt gạch đang hiện
  const target = make(); // mặt gạch sẽ thành
  const shownCtx = shown.getContext("2d");
  const targetCtx = target.getContext("2d");
  const mosaic = createMosaic(make);
  const wall = createWall();

  let geo = null;
  let plan = null;
  let unit = 1;
  let settings = {};
  let locale = "vi";
  let running = false;
  let timer = null;
  let last = 0;
  let now = null; // gói `time` mới nhất
  let look = null;
  let mouse = null;

  function send(kind, data) {
    parent.postMessage(data === undefined ? { td: 1, kind } : { td: 1, kind, data }, "*");
  }

  const dpr = () => (geo && geo.dpr > 0 ? geo.dpr : 1);
  const scale = () => unit * dpr();

  // ---- Trạng thái cần hiện -------------------------------------------------------------

  /** Ngày trong tháng theo giờ địa phương. `iso` có thể ghi theo UTC, nên lấy từ đồng hồ của máy. */
  function dayOf() {
    const d = new Date();
    return { date: d.getDate(), serial: Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000) };
  }

  function lookAt(t) {
    const { date, serial } = dayOf();
    const two = (n) => String(n).padStart(2, "0");
    const hour = settings.hours === "12" ? String(t.hour % 12 || 12).padStart(2, " ") : two(t.hour);
    const every = [1, 5, 60].includes(Number(settings.change)) ? Number(settings.change) : 5;
    const names = String(locale).startsWith("vi") ? WEEK.vi : WEEK.en;
    return {
      glaze: GLAZES[settings.glaze] ? settings.glaze : periodOf(t.hour),
      pattern: patternAt(serial, t.hour * 60 + t.minute, every),
      time: `${hour}:${two(t.minute)}`,
      date: `${names[t.weekday] ?? ""} ${date}`,
      second: t.second,
    };
  }

  const same = (a, b) => Object.keys(a).every((k) => k === "second" || a[k] === b[k]);

  /** Tới trạng thái mới; `calm` thì hiện luôn, không lật. */
  function go(calm) {
    if (!plan || !now) return;
    const next = lookAt(now);
    const alike = !calm && look && same(look, next);
    if (alike && (settings.seconds === false || look.second === next.second)) return;
    const first = !look;
    // Mặt cũ của những viên đang lật dở vẫn nằm ở `shown`.
    const tiles = alike ? mosaic.second(targetCtx, wall.tiles, next, scale()) : mosaic.paint(targetCtx, plan, next, scale());
    look = next;
    if (calm || first) {
      wall.reset(tiles);
      copy();
    } else wall.change(tiles);
    if (calm || first) draw();
    else wake();
  }

  function copy() {
    shownCtx.setTransform(1, 0, 0, 1, 0, 0);
    shownCtx.clearRect(0, 0, shown.width, shown.height);
    shownCtx.drawImage(target, 0, 0);
  }

  // ---- Vẽ ------------------------------------------------------------------------------

  function layout() {
    if (!geo) return;
    unit = geo.taskbarHeight / H;
    plan = arrange(geo.width / unit, { date: settings.date !== false, seconds: settings.seconds !== false });
    unit *= plan.fit;
    const w = Math.max(1, Math.round(plan.w * scale()));
    const h = Math.max(1, Math.round(H * scale()));
    for (const c of [canvas, shown, target]) {
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
    }
    canvas.style.width = `${w / dpr()}px`;
    canvas.style.height = `${h / dpr()}px`;
    canvas.style.top = `${top()}px`;
    go(true);
  }
  const top = () => geo.taskbarTop + (geo.taskbarHeight - H * unit) / 2;

  function draw() {
    if (!look) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(shown, 0, 0);
    wall.draw(ctx, scale(), shown, target, GLAZES[look.glaze].grout);
  }

  function tick() {
    timer = null;
    if (!running) return;
    const t = performance.now();
    const dt = Math.min(0.1, Math.max(0, (t - last) / 1000));
    last = t;
    const wasTurning = wall.turning > 0;
    wall.settle(shownCtx, scale(), target, wall.step(dt));
    // Lật xong hết: lấy nguyên hình mới, để không còn vệt ở mép các viên.
    if (wasTurning && !wall.turning) copy();
    draw();
    if (wall.busy) timer = setTimeout(tick, FRAME);
  }

  function wake() {
    if (!running || timer !== null || !wall.busy) return;
    last = performance.now();
    timer = setTimeout(tick, FRAME);
  }

  // ---- Tín hiệu ----------------------------------------------------------------------------

  const whole = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;

  function onTime(t) {
    if (!t || !whole(t.hour, 23) || !whole(t.minute, 59) || !whole(t.second, 60)) return;
    now = t;
    if (running) go(false);
  }

  function onCursor(c) {
    if (!running || !plan || settings.ripple === false) return;
    if (!c || !c.inside || !Number.isFinite(c.x) || !Number.isFinite(c.y)) {
      mouse = null;
      return;
    }
    const at = { x: c.x / unit, y: (c.y - top()) / unit };
    if (mouse && (at.x !== mouse.x || at.y !== mouse.y)) {
      wall.push(mouse.x, mouse.y, at.x, at.y, Math.hypot(c.vx || 0, c.vy || 0) / unit);
      wake();
    }
    mouse = at;
  }

  function start() {
    if (running) return;
    running = true;
    go(false);
    wake();
  }

  function stop() {
    running = false;
    clearTimeout(timer);
    timer = null;
    mouse = null;
  }

  window.addEventListener("message", (ev) => {
    if (ev.source !== parent) return;
    const m = ev.data;
    if (!m || m.td !== 1 || typeof m.kind !== "string") return;
    const d = m.data || {};
    switch (m.kind) {
      case "init": {
        locale = d.locale || "vi";
        settings = d.settings || {};
        geo = d.geometry || null;
        // Vẽ ngay theo đồng hồ của máy, không chờ tín hiệu đầu tiên.
        const t = new Date();
        now ??= { hour: t.getHours(), minute: t.getMinutes(), second: t.getSeconds(), weekday: t.getDay() };
        running = true;
        layout();
        send("ready");
        break;
      }
      case "settingsChanged": {
        const before = settings;
        settings = d.settings || {};
        // Đổi bố cục thì lát lại, còn đổi màu hay kiểu giờ thì gạch lật.
        if (before.date !== settings.date || before.seconds !== settings.seconds) layout();
        else go(!running);
        break;
      }
      case "resize":
        geo = d.geometry || geo;
        layout();
        break;
      case "pause":
      case "destroy":
        stop();
        break;
      case "resume":
        start();
        break;
      case "signal":
        if (d.name === "time") onTime(d.payload);
        else if (d.name === "cursor") onCursor(d.payload);
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  // Phông tải xong sau lần vẽ đầu: lát lại bằng đúng phông.
  document.fonts?.load?.('700 20px "Reem Zellige"').then(() => layout());

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  window.addEventListener("unhandledrejection", (e) => send("error", { message: String(e.reason) }));
})();
