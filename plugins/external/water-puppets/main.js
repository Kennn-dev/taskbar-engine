// Nối múa rối nước với host (postMessage thô, spec mục 9): vòng lặp vẽ, bấm gọi tích, đổi cài đặt.
(function () {
  "use strict";
  const { SCENES, burst } = globalThis.PuppetScenes;
  const { createShow, nextTime } = globalThis.PuppetShow;
  const Stage = globalThis.PuppetStage;

  const SHOW = 40; // rối nước vốn giật nhẹ: 25 hình mỗi giây là vừa
  const REST = 80;
  const SPLASH = 1.6;

  const TEXT = {
    vi: { next: "DIỄN LÚC", tap: ["BẤM ĐỂ", "XEM NGAY"], by: ["TÍCH TRÒ", "RỐI NƯỚC"], hello: ["CHÀO", "BÀ CON!"] },
    en: { next: "NEXT AT", tap: ["CLICK", "TO WATCH"], by: ["WATER", "PUPPETS"], hello: ["HELLO,", "FRIENDS!"] },
  };

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const back = document.createElement("canvas");
  const house = document.createElement("canvas");

  let geo = null;
  let plan = null;
  let kit = Stage.PAPERS.diep;
  let every = 60;
  let locale = "vi";
  let interactive = false;
  let running = false;
  let timer = null;
  let last = 0;
  let clock = 0;
  let layers = "";
  let hover = false;
  let hits = "";
  let splashes = [];

  const show = createShow({ every });
  const lang = () => (String(locale).startsWith("vi") ? "vi" : "en");

  function send(kind, data) {
    parent.postMessage(data === undefined ? { td: 1, kind } : { td: 1, kind, data }, "*");
  }

  const dpr = () => (geo && geo.dpr > 0 ? geo.dpr : 1);
  const isNight = () => {
    const h = new Date().getHours();
    return h >= 18 || h < 6;
  };

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    plan = Stage.arrange(g.width, g.taskbarHeight);
    const w = Math.max(1, Math.round(plan.width * plan.unit * dpr()));
    const h = Math.max(1, Math.round(Stage.H * plan.unit * dpr()));
    for (const c of [canvas, back, house]) {
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
    }
    canvas.style.width = `${w / dpr()}px`;
    canvas.style.height = `${h / dpr()}px`;
    canvas.style.top = `${g.taskbarTop + (g.taskbarHeight - h / dpr()) / 2}px`;
    layers = "";
    reportHits();
    draw();
  }

  function applySettings(s) {
    const v = s || {};
    kit = Stage.PAPERS[v.paper] ?? Stage.PAPERS.diep;
    every = [15, 30, 60].includes(Number(v.every)) ? Number(v.every) : v.every === "off" ? 0 : 60;
    show.every = every;
    layers = "";
    draw();
  }

  // ---- Vẽ -----------------------------------------------------------------------

  /** Giấy và thủy đình không đổi theo từng khung hình: vẽ sẵn, chỉ làm lại khi đổi cỡ, giấy hay ngày đêm. */
  function prepare(night) {
    const key = `${night}`;
    if (layers === key) return;
    layers = key;
    const s = plan.unit * dpr();
    for (const [c, paint] of [[back, (x) => Stage.drawBack(x, plan, kit, night)], [house, (x) => Stage.drawHouse(x, night)]]) {
      const x = c.getContext("2d");
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.clearRect(0, 0, c.width, c.height);
      x.setTransform(s, 0, 0, s, 0, 0);
      paint(x);
    }
  }

  function words() {
    const t = TEXT[lang()];
    if (show.mode === "scene") return SCENES[show.scene].name[lang()];
    if (show.playing) return t.hello;
    // Lúc nghỉ thì thay phiên: giờ diễn tới, cách gọi diễn.
    const turn = Math.floor(clock / 7) % 2;
    if (interactive && (turn || !every)) return t.tap;
    return every ? [t.next, nextTime(new Date(), every)] : t.by;
  }

  function draw() {
    if (!geo || !plan) return;
    const night = isNight();
    prepare(night);
    const s = plan.unit * dpr();
    const plain = () => ctx.setTransform(1, 0, 0, 1, 0, 0);
    const scaled = () => ctx.setTransform(s, 0, 0, s, 0, 0);
    plain();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(back, 0, 0);
    scaled();
    ctx.lineCap = ctx.lineJoin = "round";
    Stage.drawWater(ctx, plan.width, clock, kit, false);
    const actors = show.actors(plan.stage);
    for (const p of splashes) {
      const age = clock - p.at;
      actors.push(...burst(age, 0.01, p.x, 9, 0.9));
      if (age < 1.2) actors.push({ kind: "fish", x: p.x + age * 20 * p.dir, y: 8 - Math.sin((age / 1.2) * Math.PI) * 22, dir: p.dir, tilt: (-0.9 + (age / 1.2) * 1.8) * p.dir, step: age * 14 });
    }
    Stage.drawActors(ctx, plan, actors);
    const door = actors.some((a) => a.x > -16 && a.x < 10 && a.y < 14);
    plain();
    ctx.drawImage(house, 0, 0);
    scaled();
    Stage.drawBlind(ctx, clock, door ? 1 : 0, night);
    Stage.drawWater(ctx, plan.width, clock, kit, true);
    Stage.drawBoard(ctx, plan.board, words(), hover);
  }

  // ---- Nhịp ----------------------------------------------------------------------

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    // Máy vừa ngủ dậy hay timer bị bóp: tích đang diễn không nhảy cóc.
    const dt = Math.min(0.2, Math.max(0, (now - last) / 1000));
    last = now;
    clock += dt;
    splashes = splashes.filter((p) => clock - p.at < SPLASH);
    show.step(dt, new Date());
    draw();
    schedule(show.mode !== "pond" || splashes.length ? SHOW : REST);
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
    hover = false;
  }

  // ---- Chuột ----------------------------------------------------------------------

  /** Cả tờ tranh là hình của plugin nên cả tờ nhận click. */
  function reportHits() {
    const rects = interactive && plan
      ? [{ x: 0, y: geo.taskbarTop + (geo.taskbarHeight - Stage.H * plan.unit) / 2, w: Math.min(geo.width, plan.width * plan.unit), h: Stage.H * plan.unit }]
      : [];
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    send("hitRegions", rects);
  }

  /** Thủy đình và ô chữ gọi diễn; mặt nước thì cá nhảy. */
  const callsAt = (e) => {
    const x = e.clientX / plan.unit;
    return x < Stage.HOUSE - 6 || x >= plan.board.x;
  };

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !running || !interactive || !plan) return;
    if (callsAt(e)) show.call();
    else {
      const x = e.clientX / plan.unit - Stage.HOUSE + 6;
      splashes = [...splashes.slice(-4), { x, at: clock, dir: x > plan.stage / 2 ? -1 : 1 }];
    }
    schedule(0);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!running || !interactive || !plan) return;
    canvas.style.cursor = "pointer";
    hover = callsAt(e);
  });
  canvas.addEventListener("pointerleave", () => {
    hover = false;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // ---- Tin nhắn từ host -------------------------------------------------------------

  window.addEventListener("message", (ev) => {
    if (ev.source !== parent) return;
    const m = ev.data;
    if (!m || m.td !== 1 || typeof m.kind !== "string") return;
    const d = m.data || {};
    switch (m.kind) {
      case "init":
        locale = d.locale || "vi";
        interactive = !!d.interactive;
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
      case "interactionChanged":
        interactive = !!d.enabled;
        hover = false;
        if (geo) reportHits();
        draw();
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  // Phông tải xong sau lần vẽ đầu: vẽ lại để ô chữ không giữ phông tạm.
  document.fonts?.ready.then(() => draw());

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  window.addEventListener("unhandledrejection", (e) => send("error", { message: String(e.reason) }));
})();
