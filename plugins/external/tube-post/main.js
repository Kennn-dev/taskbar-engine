// Nối bưu điện ống hơi với host (postMessage thô, spec mục 9): nhịp vẽ, chuột, tin nhắn.
(function () {
  "use strict";
  const { createOffice, floorPlan, INTAKE, MOUTH } = globalThis.PostOffice;
  const { INKS, H, drawBack, drawFront } = globalThis.PostPoster;
  const { createSave } = globalThis.PostSave;

  const PLAY = 16; // có người chơi và có viên ống đang chạy
  const CALM = 33; // tự chạy
  const HINT_EVERY = 14; // giây
  const TEXT = {
    vi: { mail: (n) => `${n} THƯ`, run: (n) => `LIỀN ${n}!`, best: (n) => `KỶ LỤC ${n}!`, wrong: "NHẦM BÀN!", full: "ĐẦY BAO!", express: "HỎA TỐC!", hint: "BẤM BẺ GHI!", off: "HÃY BẬT CLICK" },
    en: { mail: (n) => `${n} SENT`, run: (n) => `${n} IN A ROW!`, best: (n) => `RECORD ${n}!`, wrong: "WRONG DESK!", full: "SACK FULL!", express: "EXPRESS!", hint: "CLICK A SWITCH", off: "TURN ON CLICKS" },
  };

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const base = document.createElement("canvas");
  const baseCtx = base.getContext("2d");

  let geo = null;
  let settings = {};
  let locale = "vi";
  let interactive = false;
  let running = false;
  let timer = null;
  let last = 0;
  let unit = 1;
  let kit = INKS.cream;
  let office = null;
  let stale = true; // lớp tĩnh cần vẽ lại
  let hits = "";
  let today = 0;
  let best = 0;
  let sinceHint = 0;
  const view = { turn: 0, call: { text: "", loud: 0 }, hover: null, bursts: [] };
  const t = () => (String(locale).startsWith("vi") ? TEXT.vi : TEXT.en);

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }

  const save = createSave({
    send,
    log: (text) => send("log", [`bưu điện: ${text}`]),
    onChange(ledger) {
      today = ledger.today;
      best = Math.max(best, ledger.best);
    },
  });

  // ---- Bố trí -------------------------------------------------------------------

  const dpr = () => (geo.dpr > 0 ? geo.dpr : 1);
  const top = () => geo.taskbarTop + (geo.taskbarHeight - H * unit) / 2;

  function applyGeometry(g) {
    if (!g || !(g.width > 0) || !(g.taskbarHeight > 0)) return;
    geo = g;
    const bar = g.taskbarHeight / H;
    const plan = floorPlan(g.width / bar);
    unit = bar * plan.shrink;
    if (!office || office.plan.width !== plan.width || office.plan.bays !== plan.bays) {
      office = createOffice(plan, { pace: pace() });
      view.bursts = [];
      view.hover = null;
    }
    const w = Math.max(1, Math.round(plan.width * unit * dpr()));
    const h = Math.max(1, Math.round(H * unit * dpr()));
    for (const c of [canvas, base]) {
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
    }
    canvas.style.width = `${w / dpr()}px`;
    canvas.style.height = `${h / dpr()}px`;
    canvas.style.top = `${top()}px`;
    stale = true;
    reportHits();
    draw();
  }

  const pace = () => (Number(settings.pace) > 0 ? Math.min(2, Math.max(0.5, Number(settings.pace) / 100)) : 1);

  function applySettings(s) {
    settings = s || {};
    kit = INKS[settings.paper] ?? INKS.cream;
    if (office) office.pace = pace();
    stale = true;
    draw();
  }

  // ---- Loa ----------------------------------------------------------------------

  let shoutLeft = 0;
  function shout(text, seconds = 1.8) {
    view.call.text = text;
    shoutLeft = seconds;
  }

  function callOut(dt) {
    sinceHint += dt;
    shoutLeft = Math.max(0, shoutLeft - dt);
    const loud = shoutLeft > 0 ? 1 : 0;
    view.call.loud += (loud - view.call.loud) * Math.min(1, dt * 14);
    if (view.call.loud < 0.02) view.call.loud = 0;
    if (shoutLeft > 0) return;
    if (office.auto && sinceHint > HINT_EVERY && (!interactive || best < 5)) {
      sinceHint = 0;
      return shout(interactive ? t().hint : t().off, 2.6);
    }
    view.call.text = t().mail(today);
  }

  function happen(e) {
    switch (e.type) {
      case "send":
        view.bursts.push({ kind: "puff", x: MOUTH - 8, t: 0, life: 0.6 });
        if (e.express) shout(t().express, 1.4);
        break;
      case "sorted":
        today += e.worth;
        save.add(e.worth, e.streak);
        if (e.streak > best && best >= 5 && e.streak % 5 === 0) shout(t().best(e.streak));
        else if (e.streak && e.streak % 5 === 0) shout(t().run(e.streak));
        best = Math.max(best, e.streak);
        break;
      case "wrong":
        shout(t().wrong);
        break;
      case "full":
        if (shoutLeft <= 0) shout(t().full, 1.4);
        break;
      case "stamp":
        view.bursts.push({ kind: "spark", bay: e.bay, right: e.right, t: 0, life: 0.28 });
        break;
    }
  }

  // ---- Nhịp ----------------------------------------------------------------------

  function draw() {
    if (!geo || !office) return;
    const s = unit * dpr();
    if (stale) {
      stale = false;
      baseCtx.setTransform(s, 0, 0, s, 0, 0);
      drawBack(baseCtx, office.plan, kit);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(s, 0, 0, s, 0, 0);
    drawFront(ctx, office, kit, view);
  }

  function tick() {
    timer = null;
    if (!running || !office) return;
    const now = performance.now();
    // Máy vừa ngủ dậy hay timer bị bóp: không cho nhảy cóc.
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    for (const e of office.step(dt)) happen(e);
    view.turn += dt * (office.auto ? 2.2 : 2.6 + Math.min(office.streak, 40) * 0.12);
    for (const b of view.bursts) b.t += dt;
    view.bursts = view.bursts.filter((b) => b.t < b.life);
    callOut(dt);
    draw();
    schedule(office.auto ? CALM : PLAY);
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = running ? setTimeout(tick, ms) : null;
  }
  function start() {
    if (running || !office) return;
    running = true;
    last = performance.now();
    schedule(0);
  }
  function stop() {
    running = false;
    clearTimeout(timer);
    timer = null;
    view.hover = null;
  }

  // ---- Chuột ----------------------------------------------------------------------

  /** Cả tờ áp phích là hình của plugin nên cả tờ nhận click. */
  function reportHits() {
    if (!geo || !office) return;
    const rects = interactive ? [{ x: 0, y: top(), w: Math.min(geo.width, office.plan.width * unit), h: H * unit }] : [];
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    send("hitRegions", rects);
  }

  /** Chỗ rẽ gần chuột nhất: bấm đâu trong nửa gian quanh nó cũng được. */
  function switchAt(e) {
    const x = e.clientX / unit;
    if (x < INTAKE - 10) return null;
    let near = 0;
    office.plan.junction.forEach((j, i) => Math.abs(j - x) < Math.abs(office.plan.junction[near] - x) && (near = i));
    return near < office.plan.bays - 1 ? near : null;
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !running || !interactive) return;
    const i = switchAt(e);
    if (i === null) return;
    office.toggle(i);
    schedule(0);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!running || !interactive) return;
    view.hover = switchAt(e);
    canvas.style.cursor = view.hover === null ? "" : "pointer";
  });
  canvas.addEventListener("pointerleave", () => {
    view.hover = null;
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
        view.call.text = t().mail(today);
        send("ready");
        save.load();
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
      case "storageResult":
        save.result(m.id, d);
        break;
      case "interactionChanged":
        interactive = !!d.enabled;
        view.hover = null;
        if (!interactive) office?.handBack();
        reportHits();
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  // Phông tải xong sau lần vẽ đầu: vẽ lại để biển không giữ phông tạm.
  document.fonts?.load('10px "Anton Post"', "HÀNỘ").then(() => {
    stale = true;
    draw();
  }, () => {});

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  window.addEventListener("unhandledrejection", (e) => send("error", { message: String(e.reason) }));
})();
