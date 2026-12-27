// Nối phòng điều khiển tên lửa với host (postMessage thô, spec mục 9): nhịp vẽ, chuột, tin nhắn, chữ.
(function () {
  "use strict";
  const { createMission } = globalThis.LaunchMission;
  const { H, TUBES, floorPlan, drawBack, drawFront } = globalThis.LaunchConsole;
  const { createSave, clean } = globalThis.LaunchSave;

  const QUICK = 16; // cần gạt, nắp, bộ đếm đang chuyển động
  const LIVE = 33; // đang đếm ngược hay đang bay
  const CALM = 100; // chờ ở bệ phóng
  const TEXT = {
    vi: {
      labels: ["ĐIỆN", "OXY", "DẦU", "LÁI"],
      power: "GẠT CÔNG TẮC ĐIỆN", off: "HÃY BẬT CHO PHÉP CLICK",
      steps: ["BẬT ĐIỆN", "NẠP OXY", "NẠP DẦU", "THỬ LÁI"],
      notYet: "CHƯA TỚI LƯỢT!", press: "SẴN SÀNG. BẤM PHÓNG!", flight: "CHUYẾN",
      count: "GIỮ CHẶT NHÉ", arms: "THÁP LÙI RA", ignite: "ĐÁNH LỬA!", liftoff: "CẤT CÁNH!",
      missions: { orbit: "THẢ VỆ TINH", flyby: "VÒNG QUANH TRĂNG", station: "LÊN TRẠM", comet: "BẮT SAO CHỔI", splash: "BAY RỒI RƠI XUỐNG BIỂN", landing: "ĐÁP XUỐNG MẶT TRĂNG" },
      acts: { launch: "PHÓNG", locked: "KHÓA", fly: "BAY", done: "XONG", stage: "TÁCH", burn: "ĐẨY", brake: "HÃM", net: "VỚT", chute: "DÙ" },
      cues: { stage: "TÁCH TẦNG!", burn: "ĐỐT ĐẨY!", brake: "HÃM LẠI!", net: "TUNG LƯỚI!", chute: "BUNG DÙ!" },
      perfect: "CHUẨN!", early: "HƠI SỚM", late: "HƠI TRỄ", missed: "MÁY TỰ LÀM",
      arrive: { orbit: "VỆ TINH ĐÃ PHÁT SÓNG", flyby: "VỀ TỚI NHÀ", station: "ĐÃ GHÉP TRẠM", comet: "ĐÃ VỚT ĐƯỢC BỤI SAO", splash: "THUYỀN THÚNG RA ĐÓN", landing: "GẶP CHÚ CUỘI" },
      record: "KỶ LỤC", rehearsal: "DIỄN TẬP", rehearsed: "DIỄN TẬP XONG",
    },
    en: {
      labels: ["POWER", "LOX", "FUEL", "GUIDE"],
      power: "FLIP THE POWER SWITCH", off: "TURN ON CLICKS TO PLAY",
      steps: ["POWER ON", "LOAD OXYGEN", "LOAD FUEL", "TEST GUIDANCE"],
      notYet: "NOT YET!", press: "GO. PRESS LAUNCH!", flight: "MISSION",
      count: "HOLD ON TIGHT", arms: "ARMS BACK", ignite: "IGNITION!", liftoff: "LIFT-OFF!",
      missions: { orbit: "SATELLITE", flyby: "AROUND THE MOON", station: "TO THE STATION", comet: "CATCH A COMET", splash: "UP AND SPLASH DOWN", landing: "LAND ON THE MOON" },
      acts: { launch: "LAUNCH", locked: "LOCKED", fly: "FLYING", done: "DONE", stage: "STAGE", burn: "BURN", brake: "BRAKE", net: "NET", chute: "CHUTE" },
      cues: { stage: "DROP THE STAGE!", burn: "BURN!", brake: "BRAKE!", net: "THROW THE NET!", chute: "OPEN THE CHUTE!" },
      perfect: "PERFECT!", early: "A BIT EARLY", late: "A BIT LATE", missed: "AUTOPILOT",
      arrive: { orbit: "SATELLITE ON AIR", flyby: "HOME AGAIN", station: "DOCKED", comet: "STARDUST CAUGHT", splash: "A BASKET BOAT COMES", landing: "MEETING CUỘI" },
      record: "RECORD", rehearsal: "REHEARSAL", rehearsed: "REHEARSED",
    },
  };

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const base = document.createElement("canvas");
  const baseCtx = base.getContext("2d");

  let geo = null;
  let plan = null;
  let settings = {};
  let locale = "vi";
  let interactive = false;
  let running = false;
  let timer = null;
  let last = 0;
  let unit = 1;
  let kit = TUBES.green;
  let stale = true; // lớp tĩnh cần vẽ lại
  let hits = "";
  let book = clean(null);
  const mission = createMission();
  const view = { hover: null, down: 0, boot: 0, fuel: 0, drum: 0, done: book.done, record: false, message: null };
  const T = () => (String(locale).startsWith("vi") ? TEXT.vi : TEXT.en);

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }

  const save = createSave({
    send,
    log: (text) => send("log", [`tên lửa: ${text}`]),
    onChange(log, first) {
      book = log;
      view.done = log.done;
      if (!first) return;
      view.drum = log.flights;
      // Chỉ nhảy tới chuyến kế khi người chơi chưa kịp chạm vào gì
      if (mission.phase === "check" && !mission.on.some(Boolean)) mission.index = log.next;
    },
  });

  // ---- Bố trí -------------------------------------------------------------------

  const dpr = () => (geo.dpr > 0 ? geo.dpr : 1);
  const top = () => geo.taskbarTop + (geo.taskbarHeight - H * unit) / 2;

  function applyGeometry(g) {
    if (!g || !(g.width > 0) || !(g.taskbarHeight > 0)) return;
    geo = g;
    const bar = g.taskbarHeight / H;
    plan = floorPlan(g.width / bar);
    unit = bar * plan.shrink;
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

  function applySettings(s) {
    settings = s || {};
    kit = TUBES[settings.phosphor] ?? TUBES.green;
    const n = Math.round(Number(settings.countdown));
    // Đang đếm dở thì giữ số cũ, chuyến sau mới đổi
    if (mission.phase !== "count") mission.count = n >= 3 && n <= 20 ? n : 10;
    mission.autoplay = settings.autoplay !== false;
    stale = true;
    draw();
  }

  // ---- Nhịp ----------------------------------------------------------------------

  function draw() {
    if (!plan) return;
    const s = unit * dpr();
    if (stale) {
      stale = false;
      baseCtx.setTransform(s, 0, 0, s, 0, 0);
      drawBack(baseCtx, plan, kit, T().labels);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(s, 0, 0, s, 0, 0);
    drawFront(ctx, plan, mission, kit, view, T());
  }

  const toward = (v, to, step) => v + Math.sign(to - v) * Math.min(Math.abs(to - v), step);

  function happen(e) {
    if (e.type === "arrive" && e.mine) {
      view.record = book.done[e.index] > 0 && e.score > book.best[e.index];
      save.add({ index: e.index, score: e.score });
    } else if (e.type === "check") mission.count = Math.round(Number(settings.countdown)) || 10;
  }

  function tick() {
    timer = null;
    if (!running || !plan) return;
    const now = performance.now();
    // Máy vừa ngủ dậy hay timer bị bóp: không cho nhảy cóc.
    const dt = Math.min(0.12, Math.max(0, (now - last) / 1000));
    last = now;
    for (const e of mission.step(dt)) happen(e);
    view.down = Math.max(0, view.down - dt);
    view.boot = toward(view.boot, mission.on[0] ? 1 : 0, dt * 2.4);
    view.fuel = toward(view.fuel, mission.on[2] ? 1 : 0, dt * (mission.on[2] ? 0.7 : 3));
    view.drum = toward(view.drum, book.flights, dt * Math.max(1.2, Math.abs(book.flights - view.drum)));
    view.message = !interactive && mission.phase === "check" && !mission.on[0] ? T().off : null;
    draw();
    const moving = view.down > 0 || view.drum !== book.flights || (view.boot > 0 && view.boot < 1) || (view.fuel > 0 && view.fuel < 1)
      || mission.lean.some((v) => v > 0 && v < 1) || (mission.cover > 0 && mission.cover < 1) || mission.wrong.t < 0.9;
    schedule(moving ? QUICK : mission.phase === "check" || mission.phase === "armed" ? CALM : LIVE);
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = running ? setTimeout(tick, ms) : null;
  }
  function start() {
    if (running || !plan) return;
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

  /** Cả bàn điều khiển là hình của plugin nên cả bàn nhận click. */
  function reportHits() {
    if (!plan) return;
    const rects = interactive ? [{ x: 0, y: top(), w: Math.min(geo.width, plan.width * unit), h: H * unit }] : [];
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    send("hitRegions", rects);
  }

  /** Số 0–3: công tắc · "press": nút lớn hoặc màn hình · "log": bộ đếm chuyến. */
  function partAt(e) {
    const x = e.clientX / unit;
    if (x < plan.button.x - 2) return Math.min(3, Math.max(0, Math.floor((x - 3) / 27)));
    if (plan.log && x >= plan.log.x) return "log";
    if (x < plan.crt.x || (x < plan.crt.x + plan.crt.w && ["armed", "fly"].includes(mission.phase))) return "press";
    return null;
  }
  function useful(part) {
    if (part === "press") return mission.phase === "armed" || !!(mission.mine && mission.cue);
    if (part === "log") return mission.phase === "check" || mission.phase === "armed";
    return part !== null && mission.phase === "check" && !mission.on[part];
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !running || !interactive || !plan) return;
    const part = partAt(e);
    if (part === "press") {
      view.down = 0.14;
      mission.press();
    } else if (part === "log") mission.choose(mission.index + 1);
    else if (part !== null) mission.flip(part);
    else mission.touch();
    schedule(0);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!running || !interactive || !plan) return;
    const part = partAt(e);
    view.hover = useful(part) ? part : null;
    canvas.style.cursor = view.hover === null ? "" : "pointer";
  });
  canvas.addEventListener("pointerleave", () => {
    view.hover = null;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // ---- Tin nhắn từ host -------------------------------------------------------------

  function setInteractive(on) {
    interactive = on;
    mission.forced = !on && settings.autoplay !== false;
    view.hover = null;
    reportHits();
  }

  window.addEventListener("message", (ev) => {
    if (ev.source !== parent) return;
    const m = ev.data;
    if (!m || m.td !== 1 || typeof m.kind !== "string") return;
    const d = m.data || {};
    switch (m.kind) {
      case "init":
        locale = d.locale || "vi";
        applySettings(d.settings);
        setInteractive(!!d.interactive);
        applyGeometry(d.geometry);
        send("ready");
        save.load();
        start();
        break;
      case "settingsChanged":
        applySettings(d.settings);
        mission.forced = !interactive && mission.autoplay;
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
        setInteractive(!!d.enabled);
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  // Phông tải xong sau lần vẽ đầu: vẽ lại để nhãn không giữ phông tạm.
  document.fonts?.load('600 10px "Barlow Launch"', "ĐIỆN").then(() => {
    stale = true;
    draw();
  }, () => {});

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  window.addEventListener("unhandledrejection", (e) => send("error", { message: String(e.reason) }));
})();
