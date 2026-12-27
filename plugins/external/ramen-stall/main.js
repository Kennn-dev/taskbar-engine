// Nối quán ramen với host (postMessage thô, spec mục 9) và nhận bấm chuột.
(function () {
  "use strict";
  const S = globalThis.RamenStall;
  const V = globalThis.RamenShow;

  /** Khoảng 14 hình/giây, hợp nhịp hoạt hình vẽ tay; quán vắng thì chỉ còn làn khói. */
  const TICK = 70;
  const TICK_STILL = 500;
  const SYNC_EVERY = 60_000;
  const MIN_TEXT = 11;
  const PLACES = { left: 0.02, center: 0.5, right: 0.81 };

  const TEXT = {
    vi: {
      visit: (n) => `lần ${n}`, first: "khách mới", total: (n, g) => `${n} tô, ${g} tuyệt`,
      salary: "Anh Tan Ca", student: "Bé Cận", granny: "Bà Tư Chớp", sumo: "Chú Voi", robot: "RB-7", ghost: "Cô Tóc Dài", ninja: "???",
    },
    en: {
      visit: (n) => `visit ${n}`, first: "first time", total: (n, g) => `${n} bowls, ${g} great`,
      salary: "Mr. Overtime", student: "Foggy", granny: "Granny Flash", sumo: "Big Elephant", robot: "RB-7", ghost: "Miss Long Hair", ninja: "???",
    },
  };

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");

  let settings = {};
  let geo = null;
  let locale = "vi";
  let interactive = false;
  let running = false;
  let ready = false;
  let timer = null;
  let last = 0;
  let synced = -Infinity;
  let book = S.fresh();
  let k = 1;
  let left = 0;
  let built = "";
  let hits = "[]";
  let over = null; // khung bấm được đang nằm dưới chuột
  let cursor = null; // vị trí chuột theo u, từ tín hiệu của host

  const stall = S.createStall({ rnd: Math.random });
  const show = V.createShow({ rnd: Math.random });

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }
  const lang = () => (String(locale).startsWith("vi") ? "vi" : "en");

  const save = globalThis.RamenSave.createSave({
    send,
    now: () => Date.now(),
    log: (text) => send("log", [`ramen: ${text}`]),
    onChange(next) {
      book = next;
      ready = true;
    },
  });

  // ---- Kích thước ------------------------------------------------------------------

  const dpr = () => (geo && geo.dpr > 0 ? geo.dpr : 1);

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    const full = Math.max(1, Math.round(g.width * dpr()));
    // Đoạn hẹp thì thu nhỏ cả trang, không cắt mất bếp.
    const h = Math.max(1, Math.round(Math.min(g.taskbarHeight * dpr(), (full / V.W) * V.H)));
    k = h / V.H;
    const w = Math.min(full, Math.max(1, Math.round(V.W * k)));
    const at = PLACES[settings.place] ?? PLACES.left;
    left = Math.round(Math.min(Math.max(0, at * full - (at === 0.5 ? w / 2 : at > 0.5 ? w : 0)), full - w));
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.left = `${left / dpr()}px`;
    canvas.style.top = `${g.taskbarTop + (g.taskbarHeight - h / dpr()) / 2}px`;
    canvas.style.width = `${w / dpr()}px`;
    canvas.style.height = `${h / dpr()}px`;
    const key = `${w}x${h}`;
    if (key !== built) {
      built = key;
      show.build(k, (uw, uh) => {
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.ceil(uw * k));
        c.height = Math.max(1, Math.ceil(uh * k));
        return c;
      });
    }
    redraw();
  }

  // ---- Vẽ ----------------------------------------------------------------------------

  /** Rê chuột vào khách thì hiện tên và số lần ghé, vào bếp thì hiện sổ của quán. */
  function hoverTag(min) {
    const t = TEXT[lang()];
    if (over === "cook" && !stall.seats.some(Boolean)) return { text: t.total(book.total, book.great), at: 120, min };
    if (!cursor || cursor.y < 0 || cursor.y > V.H) return null;
    const c = stall.seats.find((s) => s && s.phase !== "happy" && Math.abs(s.x - cursor.x) < (s.who === "sumo" ? 20 : 13));
    if (!c) return null;
    const n = book.visits[c.who] ?? 0;
    return { text: `${t[c.who]} · ${n ? t.visit(n + (c.phase === "enter" || c.phase === "wait" ? 1 : 0)) : t.first}`, at: c.x, min };
  }

  function draw() {
    const min = Math.min(19, (MIN_TEXT * dpr()) / k);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const name = String(settings.name ?? "").trim().toUpperCase().slice(0, 9);
    show.paint(ctx, stall, {
      name: name || "RAMEN",
      sold: S.soldToday(book, Date.now()),
      on: interactive,
      cell: typeof over === "number" ? over : null,
      hover: hoverTag(min),
      sfx: settings.sfx !== false,
      words: V.WORDS[lang()],
      min,
    });
  }

  /** Vẽ lại ngay, không chờ nhịp kế tiếp. */
  function redraw() {
    if (geo && built) draw();
  }

  // ---- Bấm chuột -------------------------------------------------------------------------

  const toU = (px, py) => ({ x: (px * dpr() - left) / k, y: ((py - parseFloat(canvas.style.top)) * dpr()) / k });
  const under = (e) => {
    const p = toU(e.clientX, e.clientY);
    return V.hit(p.x, p.y);
  };

  function reportHits() {
    let rects = [];
    if (interactive && geo) {
      // Chỉ bếp và các khung món rắc nhận chuột; phía khách ngồi vẫn bấm xuyên xuống taskbar.
      const u = k / dpr();
      rects = [{ x: left / dpr() + V.COOK.l * u, y: parseFloat(canvas.style.top), w: (V.W - V.COOK.l) * u, h: V.H * u }];
    }
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    send("hitRegions", rects);
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !running || !interactive) return;
    const at = under(e);
    if (at === null) return;
    // Trong bếp thì bấm đâu cũng là việc đang tới lượt, khỏi phải nhắm trúng cái nồi bé xíu.
    stall.press(at !== "cook" ? S.TOPPINGS[at] : stall.job?.step === "ready" ? "bowl" : "pot");
    schedule(0);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!running || !interactive) return;
    const at = under(e);
    canvas.style.cursor = at === null ? "" : "pointer";
    if (at !== over) {
      over = at;
      schedule(0);
    }
  });
  canvas.addEventListener("pointerleave", () => {
    over = null;
    schedule(0);
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // ---- Nhịp ------------------------------------------------------------------------------

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    // Máy vừa ngủ dậy hay timer bị bóp: quán không nhảy cóc. Lúc vắng thì nhịp 500 ms là thật.
    const dt = Math.min(TICK_STILL + 100, Math.max(0, now - last));
    last = now;
    if (now - synced >= (ready ? SYNC_EVERY : 2000)) {
      synced = now;
      save.sync();
    }
    const events = stall.step(dt);
    show.hear(events, stall, V.WORDS[lang()]);
    for (const e of events) if (e.type === "served") save.act((s) => S.record(s, e, Date.now()));
    const f = show.step(dt, stall, V.WORDS[lang()]);
    draw();
    reportHits();
    schedule(f.still ? TICK_STILL : TICK);
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = running ? setTimeout(tick, ms) : null;
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    synced = -Infinity; // chạy lại thì đọc lại sổ ngay
    schedule(0);
  }

  function stop() {
    running = false;
    clearTimeout(timer);
    timer = null;
    over = null;
    cursor = null;
  }

  /** Chữ nằm trong gói; nạp xong thì vẽ lại, vì lần đầu có thể dùng nhầm chữ của máy. */
  function loadFont() {
    if (!document.fonts?.load) return;
    document.fonts
      .load(`20px ${globalThis.RamenInk.FONT}`, "AĐẾ1")
      .then(redraw)
      .catch((e) => send("log", [`ramen: không nạp được chữ: ${e}`]));
  }

  window.addEventListener("message", (ev) => {
    if (ev.source !== parent) return;
    const m = ev.data;
    if (!m || m.td !== 1 || typeof m.kind !== "string") return;
    const d = m.data || {};
    switch (m.kind) {
      case "init":
        locale = d.locale || "vi";
        interactive = !!d.interactive;
        hits = "[]";
        settings = d.settings || {};
        stall.pace = settings.pace;
        applyGeometry(d.geometry);
        loadFont();
        send("ready");
        start();
        break;
      case "settingsChanged":
        settings = d.settings || {};
        stall.pace = settings.pace;
        applyGeometry(geo);
        if (geo) reportHits();
        break;
      case "resize":
        applyGeometry(d.geometry);
        if (geo) reportHits();
        break;
      case "pause":
      case "destroy":
        stop();
        break;
      case "resume":
        start();
        break;
      case "signal":
        if (d.name === "cursor" && d.payload && geo && running) cursor = d.payload.inside ? toU(d.payload.x, d.payload.y) : null;
        break;
      case "storageResult":
        save.result(m.id, d);
        break;
      case "interactionChanged":
        interactive = !!d.enabled;
        if (!interactive) over = null;
        if (geo) reportHits();
        redraw();
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
})();
