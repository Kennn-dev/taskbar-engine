// Nối ô ăn quan với host (postMessage thô, spec mục 9): nhịp vẽ, chuột, lượt chơi, tự chơi.
(function () {
  "use strict";
  const { fresh, moves, play, winner, score, isQuan } = globalThis.QuanRules;
  const { createMind } = globalThis.QuanRival;
  const C = globalThis.QuanCeramic;
  const { drawHand, createDragonfly, drawDragonfly } = globalThis.QuanHands;
  const { createTable } = globalThis.QuanTable;
  const { createSave } = globalThis.QuanSave;

  const FAST = 20;
  const CALM = 50; // chỉ có mũi tên hay chuồn chuồn cử động
  const STILL = 400; // không có gì cử động
  const IDLE_S = 180;
  const FLY_S = 12;
  const PACE = [0.55, 0.75, 1, 1.4, 2];
  const HURRY = 4;

  const TEXT = {
    vi: { you: "BẠN", easy: "MÁY DỄ", medium: "MÁY VỪA", hard: "MÁY KHÓ", demo: "TỰ CHƠI", again: "VÁN MỚI?", how: "BẤM NỬA TRÁI HOẶC NỬA PHẢI MỘT Ô ĐỂ RẢI", back: "BẤM ĐỂ VỀ VÁN CỦA BẠN", win: "BẠN THẮNG", lose: "MÁY THẮNG", draw: "HÒA", next: "BẤM ĐỂ CHƠI VÁN MỚI", feed0: "NHÀ BẠN HẾT DÂN, RẢI LẠI NĂM VIÊN", feed1: "NHÀ MÁY HẾT DÂN, RẢI LẠI NĂM VIÊN", repeat: "THẾ CỜ LẶP BA LẦN, THU QUÂN", tally: (r) => `${r[0]} THẮNG ${r[1]} THUA` },
    en: { you: "YOU", easy: "EASY", medium: "MEDIUM", hard: "HARD", demo: "DEMO", again: "RESTART?", how: "CLICK THE LEFT OR RIGHT HALF OF A SQUARE TO SOW", back: "CLICK TO RETURN TO YOUR GAME", win: "YOU WIN", lose: "COMPUTER WINS", draw: "A DRAW", next: "CLICK FOR A NEW GAME", feed0: "YOUR ROW IS EMPTY: FIVE STONES GO BACK", feed1: "ITS ROW IS EMPTY: FIVE STONES GO BACK", repeat: "SAME BOARD THREE TIMES: COUNT UP", tally: (r) => `WON ${r[0]} LOST ${r[1]}` },
  };

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const base = document.createElement("canvas");
  const baseCtx = base.getContext("2d");

  let geo = null;
  let plan = null;
  let unit = 1;
  let settings = {};
  let locale = "vi";
  let interactive = false;
  let running = false;
  let timer = null;
  let last = 0;
  let loaded = false;
  let hits = "";

  let real = { state: fresh(0), first: 0 };
  let demo = null;
  let table = null;
  let mind = null;
  let wait = 0; // còn chừng này giây nữa thì bên máy mới ra tay
  let hurry = false;
  let hover = null; // { cell, dir } hoặc { panel }
  let sure = 0; // giây còn lại để bấm lần hai "ván mới?"
  let say = null; // { text, t, keep }
  let turnClock = 0;
  let idle = 0;
  let clock = 0;
  const fly = createDragonfly();

  const words = () => (String(locale).startsWith("vi") ? TEXT.vi : TEXT.en);
  const game = () => demo ?? real;
  const rules = () => ({ young: settings.young === true });
  const human = () => !demo && game().state.turn === 0;

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }

  const save = createSave({
    send,
    log: (text) => send("log", [`ô ăn quan: ${text}`]),
    onLoad(value) {
      if (loaded) return;
      loaded = true;
      if (value) real = value;
      else say = { text: words().how, t: 0, keep: 7 };
      if (!demo) show();
    },
  });

  // ---- Lượt chơi --------------------------------------------------------------------

  /** Bày lại bàn theo ván hiện tại. */
  function show() {
    if (!table) return;
    table.set(game().state);
    mind = null;
    wait = 1.2;
    hurry = false;
    turnClock = 0;
    if (game().state.over) say = { text: words().next, t: 0, keep: Infinity };
    draw();
  }

  function make(move) {
    const g = game();
    const side = g.state.turn;
    const r = play(g.state, move, rules());
    if (!r) return;
    // Ghi kết quả trước, rồi mới diễn: tắt app giữa chừng cũng không mất nước đi.
    g.state = r.state;
    if (!demo) save.game(g.state, g.first);
    table.perform(r.steps, side);
    const feed = r.steps.find((s) => s.type === "feed");
    const note = r.steps.at(-1).repeated ? "repeat" : feed && `feed${feed.side}`;
    say = note ? { text: words()[note], t: -Math.max(0, r.steps.length * 0.2), keep: 2.6 } : null;
    if (demo) say = null;
    mind = null;
    hurry = false;
    hover = null;
    wait = demo ? 2.6 : 0.7;
    if (r.state.over) finish(g);
  }

  function finish(g) {
    if (demo) {
      wait = 9;
      return;
    }
    const who = winner(g.state);
    const [a, b] = [0, 1].map((s) => score(g.state, s));
    const head = `${who === 0 ? words().win : who === 1 ? words().lose : words().draw} ${a} – ${b}`;
    g.ending = `${head} · ${words().next}`;
    save.result(settings.level, who, (row) => {
      if (real.state.over) g.ending = `${head} · ${words().tally(row)}`;
    });
  }

  function newGame() {
    const first = real.state.over ? 1 - real.first : real.first;
    real = { state: fresh(first), first };
    save.game(real.state, first);
    say = null;
    show();
  }

  function startDemo() {
    demo = { state: fresh(Math.random() < 0.5 ? 0 : 1) };
    say = null;
    hover = null;
    fly.hide();
    show();
  }
  function stopDemo() {
    if (!demo) return;
    demo = null;
    say = null;
    idle = 0;
    show();
  }

  /** Bên máy (và cả hai bên khi tự chơi) nghĩ rồi đi. */
  function machine(dt) {
    const g = game();
    if (g.state.over) {
      if (demo && (wait -= dt) < 0) startDemo();
      return;
    }
    const side = g.state.turn;
    const home = plan.cells[side === 0 ? 2 : 8];
    wait -= dt;
    if (demo && wait > 1.3) return;
    table.ponder(side, home.x + home.w / 2);
    mind ??= { think: createMind(g.state, demo ? "medium" : settings.level, rules()), move: null };
    mind.move ??= mind.think.step();
    if (mind.move && wait <= 0) make(mind.move);
  }

  // ---- Vẽ ---------------------------------------------------------------------------

  const dpr = () => (geo && geo.dpr > 0 ? geo.dpr : 1);

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    unit = Math.min(g.taskbarHeight / C.H, g.width / C.MIN_W);
    plan = C.arrange(g.width / unit);
    const w = Math.max(1, Math.round(plan.w * unit * dpr()));
    const h = Math.max(1, Math.round(C.H * unit * dpr()));
    for (const c of [canvas, base]) {
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
    }
    canvas.style.width = `${w / dpr()}px`;
    canvas.style.height = `${h / dpr()}px`;
    canvas.style.top = `${top()}px`;
    const s = unit * dpr();
    baseCtx.setTransform(1, 0, 0, 1, 0, 0);
    baseCtx.clearRect(0, 0, w, h);
    baseCtx.setTransform(s, 0, 0, s, 0, 0);
    C.drawTray(baseCtx, plan);
    if (table) table.resize(plan);
    else table = createTable(plan);
    hover = null;
    fly.hide();
    reportHits();
    show();
  }
  const top = () => geo.taskbarTop + (geo.taskbarHeight - C.H * unit) / 2;

  function draw() {
    if (!plan || !table) return;
    const s = unit * dpr();
    const g = game();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, plan.w, C.H, 9);
    ctx.clip();

    const mine = loaded && human() && !g.state.over && !table.busy;
    if (mine && interactive) {
      const can = new Set(moves(g.state).map((m) => m.cell));
      for (const i of can) C.drawMark(ctx, plan, i, 0.75, hover?.cell === i);
      if (hover?.dir && settings.hint) {
        for (const e of play(g.state, hover, rules()).steps) if (e.type === "eat") C.drawMark(ctx, plan, e.cell, 1, true);
      }
    }
    const held = new Set(table.held.map((h) => h.quan).filter(Boolean));
    for (const q of table.quans) if (!held.has(q)) C.drawQuan(ctx, q.x, q.y, q.r);
    for (const p of table.stones) C.drawDan(ctx, p.x, p.y - p.z, p.kind);
    for (let i = 0; i < 12; i++) C.drawCount(ctx, plan, i, table.count(i));
    if (mine && hover?.dir) C.drawArrow(ctx, plan, hover.cell, hover.dir, clock);

    const w = words();
    const turn = table.busy || g.state.over ? null : g.state.turn;
    C.drawPanel(ctx, plan, 0, { label: sure > 0 ? w.again : demo ? w.demo : w.you, value: table.points(0), active: turn === 0, t: turnClock });
    C.drawPanel(ctx, plan, 1, { label: demo ? w.demo : (w[settings.level] ?? w.medium), value: table.points(1), active: turn === 1, t: turnClock });

    drawDragonfly(ctx, fly);
    if (!table.hand.out) {
      for (const h of table.held) if (h.quan) C.drawQuan(ctx, h.quan.x, h.quan.y, h.quan.r);
      table.held.slice(0, 7).forEach((h) => !h.quan && C.drawDan(ctx, h.x, h.y, h.kind));
      drawHand(ctx, table.hand);
    }
    if (say && say.t > 0) C.drawPlaque(ctx, plan, say.text, Math.min(1, say.t * 5, (say.keep - say.t) * 4));
    ctx.restore();
  }

  // ---- Nhịp -------------------------------------------------------------------------

  /** Chuồn chuồn đậu ở ô trống hay mép khay. */
  function perches() {
    const spots = [{ x: plan.w - 22, y: 4 }, { x: plan.bowls[1].x, y: 27 }, { x: plan.bowls[0].x, y: 5 }];
    table.piles.forEach((p, i) => !p.length && !isQuan(i) && spots.push(C.heart(plan, i)));
    return spots;
  }

  /** Trả về số ms tới nhịp sau. */
  function step(dt) {
    clock += dt;
    idle += dt;
    if (sure > 0) sure -= dt;
    if (say) {
      say.t += dt;
      if (say.t >= say.keep) say = null;
    }
    const speed = (PACE[(settings.pace ?? 3) - 1] ?? 1) * (demo ? 0.8 : hurry ? HURRY : 1);
    const wasBusy = table.busy;
    if (wasBusy || table.hand.drum) table.step(dt * (wasBusy ? speed : 1));
    if (table.busy) {
      turnClock = 0;
      return FAST;
    }
    turnClock += dt;
    if (!loaded) return CALM;
    const g = game();
    if (g.state.over && !demo) {
      if (g.ending && !say) say = { text: g.ending, t: 0, keep: Infinity };
      if (say && g.ending) say.text = g.ending;
    } else if (!human()) {
      machine(dt);
      return table.hand.out ? CALM : FAST;
    }
    const alone = interactive ? settings.autoplay !== false && idle > IDLE_S : idle > 3;
    if (!demo && alone) {
      startDemo();
      return FAST;
    }
    let lively = false;
    if (!demo && idle > FLY_S) lively = fly.step(dt, perches(), plan.w);
    else if (fly.shown) {
      fly.shoo(plan.w);
      lively = fly.step(dt, perches(), plan.w);
    }
    if (lively) return FAST * 2;
    if (hover?.dir || turnClock < 0.5 || (say && (say.t < 0.4 || say.keep - say.t < 0.6))) return CALM;
    return STILL;
  }

  function tick() {
    timer = null;
    if (!running || !table) return;
    const now = performance.now();
    // Máy vừa ngủ dậy hay timer bị bóp: động tác không nhảy cóc.
    const dt = Math.min(0.5, Math.max(0, (now - last) / 1000));
    last = now;
    const ms = step(dt);
    draw();
    schedule(ms);
  }
  function schedule(ms) {
    clearTimeout(timer);
    timer = running ? setTimeout(tick, ms) : null;
  }
  function wake() {
    if (!running) return;
    // Đang nghỉ thì nhịp trước đã lâu: bắt đầu đếm giờ từ bây giờ.
    if (performance.now() - last > 60) last = performance.now() - 16;
    schedule(0);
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
    hover = null;
  }

  // ---- Chuột ------------------------------------------------------------------------

  /** Cả khay là hình của plugin nên cả khay nhận click. */
  function reportHits() {
    const rects = interactive && plan ? [{ x: 0, y: top(), w: Math.min(geo.width, plan.w * unit), h: C.H * unit }] : [];
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    send("hitRegions", rects);
  }

  function under(e) {
    const x = e.clientX / unit;
    const y = (e.clientY - parseFloat(canvas.style.top || 0)) / unit;
    if (x > plan.bowls[0].x - 14) return { panel: 0 };
    if (x < plan.bowls[1].x + 14) return { panel: 1 };
    // Bấm hơi lệch lên hàng trên vẫn tính là cột đó: taskbar chỉ cao 32 px.
    const cell = [0, 1, 2, 3, 4].find((i) => x >= plan.cells[i].x && x < plan.cells[i].x + plan.cells[i].w);
    if (cell === undefined || y < 11 || !game().state.dan[cell]) return null;
    return { cell, dir: x > plan.cells[cell].x + plan.cells[cell].w / 2 ? 1 : -1 };
  }

  canvas.addEventListener("pointermove", (e) => {
    if (!running || !interactive || !plan || !loaded) return;
    idle = 0;
    if (demo) {
      canvas.style.cursor = "pointer";
      if (!say) say = { text: words().back, t: 0, keep: 2.5 };
      return;
    }
    const at = human() && !real.state.over && !table.busy ? under(e) : null;
    const next = at?.dir ? at : null;
    canvas.style.cursor = next || at?.panel === 0 || real.state.over || table.busy ? "pointer" : "";
    if (next?.cell !== hover?.cell || next?.dir !== hover?.dir) {
      hover = next;
      wake();
    } else if (fly.shown && !fly.flying) wake();
  });
  canvas.addEventListener("pointerleave", () => {
    if (!hover) return;
    hover = null;
    wake();
  });
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !running || !interactive || !plan || !loaded) return;
    idle = 0;
    if (demo) stopDemo();
    else if (table.busy) hurry = true;
    else if (real.state.over) newGame();
    else {
      const at = under(e);
      if (at?.panel === 0) {
        if (sure > 0) {
          sure = 0;
          newGame();
        } else sure = 3;
      } else if (at?.dir && human()) {
        sure = 0;
        make(at);
      }
    }
    wake();
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // ---- Tin nhắn từ host ----------------------------------------------------------------

  window.addEventListener("message", (ev) => {
    if (ev.source !== parent) return;
    const m = ev.data;
    if (!m || m.td !== 1 || typeof m.kind !== "string") return;
    const d = m.data || {};
    switch (m.kind) {
      case "init":
        locale = d.locale || "vi";
        interactive = !!d.interactive;
        settings = d.settings || {};
        if (!d.geometry) return;
        applyGeometry(d.geometry);
        send("ready");
        if (!loaded) save.load();
        start();
        break;
      case "settingsChanged":
        settings = d.settings || {};
        mind = null; // đang nghĩ dở theo mức cũ
        if (settings.autoplay === false && interactive) stopDemo();
        draw();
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
        save.answer(m.id, d);
        break;
      case "interactionChanged":
        interactive = !!d.enabled;
        idle = 0;
        hover = null;
        if (interactive) stopDemo();
        if (geo) reportHits();
        draw();
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  // Phông tải xong sau lần vẽ đầu: vẽ lại để số không giữ phông tạm.
  document.fonts?.ready.then(() => draw());

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  window.addEventListener("unhandledrejection", (e) => send("error", { message: String(e.reason) }));
})();
