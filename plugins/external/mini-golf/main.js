// Nối mini golf với host (postMessage thô, spec mục 9): vòng lặp vẽ, kéo thả, nút bấm, tự chơi.
(function () {
  "use strict";
  const { H, COUNT, MIN_L, clampLength, moving } = globalThis.GolfCourse;
  const { rehearse } = globalThis.GolfPhysics;
  const { createGame, mergeBest } = globalThis.GolfGame;
  const { createGolfer, drawGolfer } = globalThis.Golfer;
  const Sheet = globalThis.GolfSheet;
  const { createSave } = globalThis.GolfSave;

  const FAST = 16; // đang có gì đó chạy nhanh
  const SLOW = 40; // chỉ có vật cản xoay chậm
  const STILL = 100; // sân tĩnh: chỉ còn lá cờ và mặt nước
  const FULL_PULL = 92; // CSS px kéo để đánh hết lực
  const DEAD = 7; // kéo ngắn hơn chừng này là bỏ cú đánh
  const IDLE_MS = 90_000;
  const DEMO_TRIES = 70;
  const DEMO_LIMIT = 7;

  const TEXT = {
    vi: { hole: "HỐ", par: "CHUẨN", shots: "GẬY", best: "KỶ LỤC", angle: "GÓC", power: "LỰC", wet: "XUỐNG NƯỚC", plus: "+1 GẬY", ace: "MỘT GẬY!", ok: "ĐẠT CHUẨN", under: "DƯỚI CHUẨN", over: "TRÊN CHUẨN", record: "KỶ LỤC MỚI", total: "TỔNG", demo: "TỰ CHƠI", click: "BẤM ĐỂ CHƠI", off: "CẦN BẬT CLICK", hint: "KÉO RỒI THẢ", hint2: "ĐỂ ĐÁNH BÓNG", cancel: "THẢ ĐỂ BỎ" },
    en: { hole: "HOLE", par: "PAR", shots: "SHOTS", best: "BEST", angle: "ANGLE", power: "POWER", wet: "IN THE WATER", plus: "+1 SHOT", ace: "HOLE IN ONE!", ok: "ON PAR", under: "UNDER PAR", over: "OVER PAR", record: "NEW BEST", total: "TOTAL", demo: "DEMO", click: "CLICK TO PLAY", off: "TURN ON CLICKS", hint: "DRAG, THEN LET GO", hint2: "TO HIT THE BALL", cancel: "LET GO TO CANCEL" },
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
  let unit = 1; // CSS px cho mỗi đơn vị bản vẽ
  let plan = null; // chỗ của sân và khung tên
  let kit = Sheet.PAPERS.blue;
  let real = null;
  let demo = null;
  let loaded = false;
  let best = mergeBest(null, null);
  let strokes = [];
  let baseKey = "";
  let aim = null; // { x, y, dx, dy } lúc đang kéo
  let shot = null; // cú đánh đang chờ gậy chạm bóng
  let hover = null;
  let stamp = "";
  let splash = null;
  let idle = 0;
  let mind = null; // chế độ tự chơi đang nghĩ
  let hits = "";

  const golfer = createGolfer();
  const t = (key) => (String(locale).startsWith("vi") ? TEXT.vi : TEXT.en)[key];

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }

  const save = createSave({
    send,
    log: (text) => send("log", [`mini golf: ${text}`]),
    onLoad(value) {
      if (loaded) return;
      loaded = true;
      if (value) real = createGame(value, plan.length);
      enter();
    },
    onBest(all) {
      best = all;
    },
  });

  const game = () => demo ?? real;

  // ---- Bố trí -------------------------------------------------------------------

  const BLOCK = { full: 178, small: 128 };

  /** Chia bề ngang (CSS px) thành sân và khung tên. */
  function arrange(width, bar) {
    let u = bar / H;
    let w = width / u;
    const small = w < 420;
    const block = small ? BLOCK.small : BLOCK.full;
    // Chỗ quá hẹp thì thu nhỏ cả tờ thay vì cắt mất sân.
    if (w < MIN_L + block) {
      u = width / (MIN_L + block);
      w = MIN_L + block;
    }
    const length = clampLength(w - block);
    const x = length;
    const buttons = small
      ? [{ act: "redo", x: x + block - 26, w: 26 }]
      : [{ act: "prev", x, w: 24 }, { act: "next", x: x + block - 50, w: 24 }, { act: "redo", x: x + block - 26, w: 26 }];
    const from = small ? x : x + 24;
    return { unit: u, length, width: length + block, x, w: block, buttons, text: { x: from, w: buttons.at(small ? 0 : 1).x - from } };
  }

  const dpr = () => (geo && geo.dpr > 0 ? geo.dpr : 1);

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    const before = plan?.length;
    plan = arrange(g.width, g.taskbarHeight);
    unit = plan.unit;
    const w = Math.max(1, Math.round(plan.width * unit * dpr()));
    const h = Math.max(1, Math.round(H * unit * dpr()));
    for (const c of [canvas, base]) {
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
    }
    canvas.style.width = `${w / dpr()}px`;
    canvas.style.height = `${h / dpr()}px`;
    canvas.style.top = `${g.taskbarTop + (g.taskbarHeight - h / dpr()) / 2}px`;
    if (before !== plan.length) {
      real?.resize(plan.length);
      demo?.resize(plan.length);
    }
    enter();
    reportHits();
    draw();
  }

  /** Tờ bản vẽ đổi (hố khác, cỡ khác, giấy khác): dựng lại nét và gọi người chơi về chỗ. */
  function enter() {
    const g = game();
    if (!g || !plan) return;
    strokes = Sheet.strokesOf(g.course, kit);
    baseKey = "";
    aim = shot = splash = mind = null;
    stamp = "";
    golfer.pull(0);
    if (g.phase !== "sunk") golfer.address(g.ball, toward(g));
  }

  const toward = (g) => Math.atan2(g.course.cup[1] - g.ball.y, g.course.cup[0] - g.ball.x);

  // ---- Đánh ---------------------------------------------------------------------

  /** Kéo về sau, bóng bay về trước. */
  function pulled() {
    const len = Math.hypot(aim.dx, aim.dy);
    return { angle: Math.atan2(-aim.dy, -aim.dx), power: len < DEAD ? 0 : Math.min(1, 0.06 + (0.94 * (len - DEAD)) / (FULL_PULL - DEAD)) };
  }

  function letGo(angle, power) {
    shot = { angle, power };
    golfer.address(game().ball, angle, true);
    golfer.release();
  }

  function store() {
    if (!demo && loaded) save.round(real.snapshot());
  }

  function verdict(e) {
    if (e.round) return `${t("total")} ${e.round}`;
    if (e.strokes === 1) return t("ace");
    const d = e.strokes - e.par;
    return d === 0 ? t("ok") : `${d < 0 ? t("under") : t("over")} ${Math.abs(d)}`;
  }

  function happen(e) {
    const g = game();
    if (e.type === "cup") {
      stamp = verdict(e);
      const record = !demo && (best.holes[e.hole] === null || e.strokes < best.holes[e.hole]);
      if (record && e.strokes > 1 && !e.round && best.holes[e.hole] !== null) stamp = t("record");
      golfer.waitAt(g.course.cup[0] - 13, g.course.cup[1] < 16 ? 21 : 11, g.course.cup);
      golfer.feel("cheer");
      if (!demo) {
        const mine = { holes: best.holes.map((n, i) => (i === e.hole ? e.strokes : n)), round: e.round ?? null };
        best = mergeBest(best, mine);
        save.best(mine);
      }
      store();
    } else if (e.type === "splash") {
      splash = { x: e.x, y: e.y };
      golfer.feel("groan");
      store();
    } else if (e.type === "rest") {
      splash = null;
      golfer.address(g.ball, toward(g));
      store();
    } else if (e.type === "hole") {
      enter();
      store();
    }
  }

  // ---- Tự chơi khi không ai đụng tới -----------------------------------------------

  function startDemo() {
    demo = createGame({ hole: Math.floor(Math.random() * COUNT), rev: Math.floor(Math.random() * 2) }, plan.length);
    enter();
  }

  function stopDemo() {
    if (!demo) return;
    demo = null;
    enter();
    real.skip();
  }

  /** Mỗi nhịp thử một cú, để không nhịp nào nặng. Xong thì chọn cú đưa bóng tới gần lỗ nhất. */
  function think(dt) {
    const g = demo;
    if (g.phase !== "ready" || shot) return;
    mind ??= { tries: 0, best: null, score: Infinity, rest: 3 + Math.random() * 5 };
    if (mind.tries < DEMO_TRIES) {
      const angle = toward(g) + (Math.random() - 0.5) * (mind.tries % 3 ? 2.2 : 6.2);
      const power = 0.2 + Math.random() * 0.8;
      const r = rehearse(g.course, g.ball, angle, power, g.t + (DEMO_TRIES - mind.tries) * 0.04 + mind.rest, { seconds: 6 });
      const score = r.end === "splash" ? 900 : r.near;
      if (score < mind.score) Object.assign(mind, { best: { angle, power }, score });
      mind.tries++;
      return;
    }
    if (g.strokes >= DEMO_LIMIT) {
      g.go(g.hole + 1);
      return enter();
    }
    mind.rest -= dt;
    if (mind.rest > 0.9) return;
    golfer.address(g.ball, mind.best.angle);
    if (mind.rest > 0.5) return;
    golfer.pull(mind.best.power * Math.min(1, (0.5 - mind.rest) * 3));
    if (mind.rest > 0) return;
    const { angle, power } = mind.best;
    mind = null;
    letGo(angle, power);
  }

  // ---- Vẽ -----------------------------------------------------------------------

  function lines(g) {
    const holeNo = `${t("hole")} ${g.hole + 1}/${COUNT}`;
    if (aim) {
      const { angle, power } = pulled();
      if (!power) return [[t("power")], [{ hot: t("cancel") }]];
      return [[`${t("angle")} ${Math.round((((-angle * 180) / Math.PI) % 360 + 360) % 360)}°`], [{ hot: `${t("power")} ${Math.round(power * 100)}%` }]];
    }
    if (g.phase === "wet") return [[t("wet")], [{ hot: t("plus") }]];
    if (demo) return [[holeNo, { hot: t("demo") }], [interactive ? t("click") : t("off")]];
    const fresh = best.holes.every((n) => n === null) && real.strokes === 0 && real.hole === 0;
    if (fresh) return [[{ hot: t("hint") }], [t("hint2")]];
    return [[holeNo, `${t("par")} ${g.course.par}`], [`${t("shots")} ${g.strokes}`, `${t("best")} ${best.holes[g.hole] ?? "–"}`]];
  }

  function drawBase(g) {
    const key = `${base.width}x${base.height}`;
    if (baseKey === key) return;
    baseKey = key;
    const s = unit * dpr();
    baseCtx.setTransform(s, 0, 0, s, 0, 0);
    Sheet.drawPaper(baseCtx, plan.width, kit);
    if (g.drafted >= 1) Sheet.drawStrokes(baseCtx, strokes, 1);
    else baseKey = ""; // đang vẽ dở: chỉ có giấy, nét vẽ thẳng lên canvas chính
  }

  function draw() {
    const g = game();
    if (!g || !geo) return;
    const s = unit * dpr();
    drawBase(g);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(s, 0, 0, s, 0, 0);
    const drafting = g.drafted < 1;
    const c = g.course;
    if (drafting) {
      const tip = Sheet.drawStrokes(ctx, strokes, g.drafted);
      if (tip) Sheet.drawPencil(ctx, tip, kit);
    } else {
      Sheet.drawTrails(ctx, g.trails, kit);
      Sheet.drawMovers(ctx, c, g.t, kit);
      if (aim) {
        const { angle, power } = pulled();
        const reach = settings.guide === false ? 26 : 30 + power * 110;
        if (power) Sheet.drawAim(ctx, rehearse(c, g.ball, angle, power, g.t, { path: true, length: reach }).points, kit);
      }
      Sheet.drawBall(ctx, g.ball, g.sinking, g.phase === "sunk" ? c.cup : null, kit);
      if (splash) Sheet.drawSplash(ctx, splash.x, splash.y, g.sinking < 1 ? g.sinking * 0.35 : 0.35 + g.t - splash.at, kit);
    }
    drawGolfer(ctx, golfer.pose, { ink: kit.ink, paper: kit.paper, accent: kit.accent });
    if (stamp) Sheet.drawStamp(ctx, stamp, c.cup[0] > c.L - 90 ? c.L - 90 : c.cup[0], g.done - 0.45, kit);
    Sheet.drawBlock(ctx, plan, lines(g), hover, kit);
  }

  // ---- Nhịp ----------------------------------------------------------------------

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    // Máy vừa ngủ dậy hay timer bị bóp: ván đấu không nhảy cóc.
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    const g = game();
    if (golfer.step(dt) && shot) {
      if (g.strike(shot.angle, shot.power)) store();
      shot = null;
    }
    for (const e of g.step(dt)) happen(e);
    if (splash && splash.at === undefined && g.sinking >= 1) splash.at = g.t;
    if (demo) think(dt);
    else {
      idle += dt * 1000;
      const alone = interactive ? idle > IDLE_MS && settings.autoplay !== false : idle > 3000;
      if (alone && !aim && !shot && real.phase === "ready") startDemo();
    }
    draw();
    const h = game();
    const fast = h.phase !== "ready" || aim || shot || golfer.busy;
    schedule(fast ? FAST : moving(h.course) || (demo && h.phase === "ready") ? SLOW : STILL);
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
    aim = null;
    hover = null;
    golfer.pull(0);
  }

  // ---- Chuột ----------------------------------------------------------------------

  /** Cả tờ giấy là hình của plugin nên cả tờ nhận click. */
  function reportHits() {
    const rects = interactive && plan
      ? [{ x: 0, y: geo.taskbarTop + (geo.taskbarHeight - H * unit) / 2, w: Math.min(geo.width, plan.width * unit), h: H * unit }]
      : [];
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    send("hitRegions", rects);
  }

  function buttonAt(e) {
    const x = e.clientX / unit;
    return plan.buttons.find((b) => x >= b.x && x < b.x + b.w)?.act ?? null;
  }

  function press(act) {
    if (act === "redo") real.restart();
    else real.go(real.hole + (act === "next" ? 1 : -1));
    enter();
    store();
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) {
      if (aim) cancelAim(); // nút phải khi đang kéo: bỏ cú đánh
      return;
    }
    if (!running || !interactive || !real || !loaded) return;
    idle = 0;
    schedule(0);
    if (demo) return stopDemo();
    const act = buttonAt(e);
    if (act) return press(act);
    if (e.clientX / unit >= plan.x) return;
    if (real.phase !== "ready") return real.skip();
    if (shot) return;
    aim = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    canvas.setPointerCapture?.(e.pointerId);
  });

  function cancelAim() {
    aim = null;
    golfer.pull(0);
    golfer.address(real.ball, toward(real));
  }

  canvas.addEventListener("pointermove", (e) => {
    if (!running || !interactive || !plan) return;
    idle = 0;
    if (aim) {
      // Bóng bị cánh quạt gạt đi trong lúc ngắm: bỏ cú này.
      if (real.phase !== "ready") return cancelAim();
      aim.dx = e.clientX - aim.x;
      aim.dy = e.clientY - aim.y;
      const { angle, power } = pulled();
      if (power) golfer.address(real.ball, angle);
      golfer.pull(power);
      return schedule(0);
    }
    const act = demo ? null : buttonAt(e);
    canvas.style.cursor = act || demo ? "pointer" : e.clientX / unit < plan.x ? "crosshair" : "";
    if (act !== hover) {
      hover = act;
      schedule(0);
    }
  });

  canvas.addEventListener("pointerup", (e) => {
    if (e.button !== 0 || !aim) return;
    const { angle, power } = pulled();
    if (!power || real.phase !== "ready") return cancelAim();
    aim = null;
    letGo(angle, power);
    schedule(0);
  });
  canvas.addEventListener("pointercancel", () => aim && cancelAim());
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerleave", () => {
    hover = null;
  });

  // ---- Tin nhắn từ host -------------------------------------------------------------

  function applySettings(s) {
    settings = s || {};
    kit = Sheet.PAPERS[settings.paper] ?? Sheet.PAPERS.blue;
    if (settings.autoplay === false && interactive) stopDemo();
    const g = game();
    if (g) strokes = Sheet.strokesOf(g.course, kit);
    baseKey = "";
    draw();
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
        if (!d.geometry) return;
        plan = arrange(d.geometry.width, d.geometry.taskbarHeight);
        real ??= createGame(null, plan.length);
        applySettings(d.settings);
        applyGeometry(d.geometry);
        send("ready");
        if (!loaded) save.load();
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
        idle = 0;
        if (!interactive && aim) cancelAim();
        if (interactive) stopDemo();
        if (geo) reportHits();
        draw();
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  // Phông tải xong sau lần vẽ đầu: vẽ lại để khung tên không giữ phông tạm.
  document.fonts?.ready.then(() => draw());

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  window.addEventListener("unhandledrejection", (e) => send("error", { message: String(e.reason) }));
})();
