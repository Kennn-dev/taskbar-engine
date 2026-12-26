// Nối cây với host (postMessage thô, spec mục 9), vẽ lên canvas và nhận nhát kéo.
(function () {
  "use strict";
  const Grow = globalThis.BonsaiGrow;
  const { createPainter, seasonOf, SEASONS, H } = globalThis.BonsaiInk;
  const { createSave } = globalThis.BonsaiSave;
  const { createBird } = globalThis.BonsaiBird;

  /** 20 hình/giây khi có gì đang động (chim, kéo, cành rơi, tranh đang mở); chỉ gió lay thì 12. */
  const TICK = 50;
  const TICK_CALM = 83;
  const SYNC_EVERY = 30_000;
  /** Nhịp xem thử thì cây mọc mỗi vài giây. */
  const SYNC_DEMO = 3000;
  const PACES = { real: 1, fast: 24, demo: 1440 };
  const HIT_EVERY = 300;
  /** Tranh dài nhất chừng này ô, ngắn nhất chừng kia. */
  const LONGEST = 262;
  const SHORTEST = 96;
  /** Chỗ chừa bên phải ngọn cây cho ấn son. */
  const MARGIN = 26;
  const UNROLL = 1.8;
  const CONFIRM_MS = 3500;
  const NOTE_MS = 3200;
  const MAX_PETALS = 90;
  const MIN_TEXT = 11;

  const TEXT = {
    vi: { again: "Bấm lần nữa để cắt", root: "Bấm lần nữa để trồng mới", age: (d, n) => `${d} ngày tuổi, ${n} đốt cành`, off: "Bật click để tỉa", newer: "Cần bản plugin mới hơn", unsaved: "Chưa lưu được" },
    en: { again: "Click again to cut", root: "Click again to replant", age: (d, n) => `${d} days old, ${n} shoots`, off: "Turn on clicks to prune", newer: "Needs a newer plugin", unsaved: "Couldn't save" },
  };

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const painter = createPainter(() => document.createElement("canvas"));
  const bird = createBird();

  let geo = null;
  let settings = {};
  let locale = "vi";
  let interactive = false;
  let running = false;
  let timer = null;
  let last = 0;
  let synced = -Infinity;
  let t = 0;
  let tree = null;
  let newer = false;
  let open = 0;
  let width = SHORTEST;
  let breeze = 0; // gió do chuột lướt qua
  let pts = [];
  let hot = null; // { id, ids }
  let confirm = { id: null, until: 0 };
  let mouse = null;
  let snip = 0;
  let note = { text: "", left: 0 };
  let dropIn = 2;
  let falling = [];
  let petals = [];
  let hits = "[]";
  let hitsAt = -Infinity;

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }
  const words = () => (String(locale).startsWith("vi") ? TEXT.vi : TEXT.en);
  const say = (text) => (note = { text, left: NOTE_MS });

  const dpr = () => (geo.dpr > 0 ? geo.dpr : 1);
  /** CSS px cho mỗi ô. */
  const unit = () => geo.taskbarHeight / H;
  const room = () => Math.max(20, geo.width / unit());
  const paceOf = (s) => PACES[s.pace] ?? 1;
  const reach = () => Math.max(12, Math.min(room(), LONGEST) - Grow.ROOT.x - MARGIN);
  const season = () => (SEASONS[settings.season] ? settings.season : seasonOf(new Date().getMonth()));
  const hour = () => new Date().getHours() + new Date().getMinutes() / 60;
  const wind = () => {
    const base = clamp(Number(settings.wind ?? 4) || 0, 0, 10) / 10;
    return base * (0.7 + 0.5 * Math.sin(t * 0.23) + 0.3 * Math.sin(t * 0.61)) + breeze;
  };
  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  const save = createSave({
    send,
    now: () => Date.now(),
    seed: () => Math.floor(Math.random() * 4294967296),
    cfg: () => ({ pace: paceOf(settings), reach: reach() }),
    log(text) {
      send("log", [`bonsai: ${text}`]);
      say(words().unsaved);
    },
    onChange(next) {
      if (next.newer) {
        newer = true;
        tree = null;
        say(words().newer);
        return;
      }
      newer = false;
      // Vẫn là cây cũ thì giữ nguyên đối tượng nút, chỉ cập nhật tuổi: khỏi tính lại lá.
      const same = tree && !next.grew && !next.removed && tree.next === next.tree.next && tree.nodes.length === next.tree.nodes.length;
      if (same) Object.assign(tree, { age: next.tree.age, at: next.tree.at });
      else tree = next.tree;
      if (hot && !tree.nodes.some((n) => n.i === hot.id)) hot = null;
      // Lần đầu có cây thì mở đúng cỡ luôn, trục cuộn đang chạy sẵn.
      if (geo && open === 0) width = wanted();
      // Chỗ của các đốt (`pts`) phải luôn khớp với cây đang giữ.
      if (geo && !same) draw();
    },
  });

  const noteSize = () => Math.max(7.5, MIN_TEXT / unit());

  /** Tranh mở dài theo cây và theo lời ghi chú, không quá chỗ được cấp. */
  function wanted() {
    const words = note.left > 0 ? painter.noteWidth(ctx, note.text, noteSize()) + 62 : 0;
    return Math.min(room(), clamp(Math.max(tree ? Grow.extent(tree) + MARGIN : 0, words), SHORTEST, LONGEST));
  }

  /** Cuộn thêm hay thu bớt từ từ; cành vừa cắt rơi xong mới thu. */
  function unroll(dt) {
    const goal = wanted();
    if (goal > width) width = Math.min(goal, width + Math.max(12, (goal - width) * 5) * dt);
    else if (!falling.length) width = Math.max(goal, width - Math.max(8, (width - goal) * 2) * dt);
  }

  function applyGeometry(g) {
    if (!g || !(g.taskbarHeight > 0)) return;
    geo = g;
    const wide = Math.min(g.width, (LONGEST + 2) * unit());
    const w = Math.max(1, Math.round(wide * dpr()));
    const h = Math.max(1, Math.round(g.taskbarHeight * dpr()));
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.top = `${g.taskbarTop}px`;
    canvas.style.width = `${wide}px`;
    canvas.style.height = `${g.taskbarHeight}px`;
    width = wanted();
    draw();
    reportHits(true);
  }

  function applySettings(s) {
    const next = s || {};
    if (geo && paceOf(next) !== paceOf(settings)) save.settle(paceOf(settings));
    settings = next;
    if (geo) draw();
  }

  /** Tuổi tính theo ngày của cây: ngày trồng là ngày 1. */
  const days = () => Math.floor(tree.age) + 1;

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Tranh mở ra chậm dần, như buông tay khỏi trục cuộn.
    const eased = 1 - (1 - open) ** 3;
    pts = painter.paint(ctx, {
      tree, k: canvas.height / H, width, open: eased, season: season(), hour: hour(), t, wind: wind(),
      hot: hot && interactive ? hot.ids : null, falling, petals, bird: bird.state,
      scissors: mouse && hot && interactive ? { x: mouse.x, y: mouse.y, open: snip > 0 ? Math.abs(snip - 0.5) * 2 : 0.55 + 0.25 * Math.sin(t * 5) } : null,
      note: note.left > 0 ? note.text : "", noteSize: noteSize(), seal: tree ? String(days()) : "",
    });
  }

  // ---- Tỉa -------------------------------------------------------------------------

  /** Đốt gần con trỏ nhất, trong tầm với của kéo. */
  function limbAt(x, y) {
    let best = null;
    let near = 3.2;
    pts.forEach((q, i) => {
      const [dx, dy] = [q.x - q.fx, q.y - q.fy];
      const u = clamp(((x - q.fx) * dx + (y - q.fy) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      const d = Math.hypot(x - q.fx - dx * u, y - q.fy - dy * u) - q.r * 0.6;
      if (d < near) {
        near = d;
        best = tree.nodes[i]?.i ?? null;
      }
    });
    return best;
  }

  const onPot = (x, y) => y > 25.6 && x > 13 && x < 38;
  const onBird = (x, y) => bird.state.mode === "sit" && Math.hypot(x - bird.state.x, y - (bird.state.y - 2.5)) < 4;

  function aim(x, y) {
    const id = tree && !newer && !onPot(x, y) && !onBird(x, y) ? limbAt(x, y) : null;
    if (id === null) hot = null;
    else if (hot?.id !== id) hot = { id, ids: Grow.limb(tree, id) };
  }

  function cut(id) {
    const ids = Grow.limb(tree, id);
    const nodes = [];
    const at = [];
    tree.nodes.forEach((n, i) => {
      if (!ids.has(n.i) || !pts[i]) return;
      nodes.push(n);
      at.push(pts[i]);
    });
    if (at.length) {
      falling.push({ tree: { nodes }, pts: at, x: at[0].fx, y: at[0].fy, vx: (Math.random() - 0.5) * 5, spin: (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.6), t: 0 });
      for (const l of painter.leavesOn(tree, season(), pts, ids)) shed(l, 1);
    }
    snip = 1;
    hot = null;
    if (confirm.id !== null) note.left = 0;
    confirm = { id: null, until: 0 };
    bird.scare(width);
    save.prune(id);
  }

  function press(x, y) {
    if (onBird(x, y)) return bird.scare(width);
    if (onPot(x, y)) return say(words().age(days(), tree.nodes.length));
    aim(x, y);
    if (!hot) return;
    const now = Date.now();
    if (Grow.isBig(tree, hot.id) && !(confirm.id === hot.id && now < confirm.until)) {
      confirm = { id: hot.id, until: now + CONFIRM_MS };
      return say(tree.nodes[0].i === hot.id ? words().root : words().again);
    }
    cut(hot.id);
  }

  function shed(l, rush = 0) {
    if (petals.length >= MAX_PETALS) petals.shift();
    petals.push({ ...l, vx: (Math.random() - 0.5) * 7 * rush, vy: -rush * Math.random() * 4, spin: Math.random() * 6, left: 9 + Math.random() * 3 });
  }

  function stepPetals(dt) {
    const w = wind();
    for (const p of petals) {
      p.left -= dt;
      if (p.y >= 28.6) {
        p.left = Math.min(p.left, 3);
        continue;
      }
      p.spin += dt * 2.6;
      p.vy += (3.6 - p.vy) * dt * 1.5;
      p.vx += (w * 7 + Math.sin(p.spin) * 4 - p.vx) * dt * 2;
      p.x += p.vx * dt;
      p.y = Math.min(28.6, p.y + p.vy * dt);
      p.turn += Math.cos(p.spin) * dt * 1.8;
    }
    petals = petals.filter((p) => p.left > 0);
    dropIn -= dt * (0.4 + w);
    if (dropIn > 0 || !tree || !pts.length) return;
    dropIn = SEASONS[season()].fall * (0.6 + Math.random() * 0.8);
    const all = painter.leavesOn(tree, season(), pts, new Set(tree.nodes.map((n) => n.i)));
    if (all.length) shed(all[Math.floor(Math.random() * all.length)]);
  }

  // ---- Chuột ------------------------------------------------------------------------

  const spot = (e) => ({ x: e.clientX / unit(), y: (e.clientY - geo.taskbarTop) / unit() });

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !geo || !running || !interactive || !tree) return;
    mouse = spot(e);
    press(mouse.x, mouse.y);
    draw();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!geo || !running || !interactive || !tree) return;
    mouse = spot(e);
    aim(mouse.x, mouse.y);
    // Có kéo vẽ sẵn thì giấu con trỏ của Windows.
    canvas.style.cursor = hot ? "none" : onPot(mouse.x, mouse.y) ? "help" : "";
  });
  canvas.addEventListener("pointerleave", () => {
    mouse = null;
    hot = null;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  function reportHits(force) {
    const now = performance.now();
    if (!force && now - hitsAt < HIT_EVERY) return;
    hitsAt = now;
    const rects = interactive && !newer ? [{ x: 0, y: geo.taskbarTop, w: Math.round(width * unit()), h: geo.taskbarHeight }] : [];
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    send("hitRegions", rects);
  }

  // ---- Nhịp -------------------------------------------------------------------------

  const perches = () => tree.nodes.filter((n) => n.o < 2 && n.x > 36 && n.y > 9.5 && n.y < 22 && Grow.ripe(tree, n) > 0.95).map((n) => n.i);
  function perchAt(id) {
    const i = tree ? tree.nodes.findIndex((n) => n.i === id) : -1;
    return i < 0 || !pts[i] ? null : { x: pts[i].x, y: pts[i].y - pts[i].r * 0.8 };
  }

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    const dt = clamp((now - last) / 1000, 0, 0.2);
    last = now;
    t += dt;
    if (now - synced >= (!tree ? 1000 : settings.pace === "demo" ? SYNC_DEMO : SYNC_EVERY)) {
      synced = now;
      if (!newer) save.sync();
    }
    if (tree) open = Math.min(1, open + dt / UNROLL);
    breeze *= Math.exp(-dt * 1.6);
    snip = Math.max(0, snip - dt * 4);
    note.left = Math.max(0, note.left - dt * 1000);
    for (const f of falling) f.t += dt;
    falling = falling.filter((f) => f.t < 1.6);
    unroll(dt);
    stepPetals(dt);
    if (tree) bird.step(dt, { on: settings.bird !== false, width, spots: perches, at: perchAt });
    draw();
    reportHits(false);
    const busy = open < 1 || mouse || falling.length || note.left > 0 || breeze > 0.05 || bird.seen || Math.abs(width - wanted()) > 0.5;
    timer = setTimeout(tick, busy ? TICK : TICK_CALM);
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    synced = -Infinity; // chạy lại thì tính ngay tới giờ này
    timer = setTimeout(tick, 0);
  }

  function stop() {
    running = false;
    clearTimeout(timer);
    timer = null;
    mouse = null;
    hot = null;
  }

  function onCursor(p) {
    if (!p || !geo || !running) return;
    const y = p.y - geo.taskbarTop;
    if (p.x < 0 || p.x > width * unit() || y < 0 || y > geo.taskbarHeight) return;
    const speed = Math.abs(p.vx || 0) / unit();
    if (speed > 300) breeze = Math.min(1.1, breeze + speed / 9000);
    if (speed > 500 && bird.state.mode === "sit" && Math.abs(p.x / unit() - bird.state.x) < 18) bird.scare(width);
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
        applySettings(d.settings);
        applyGeometry(d.geometry);
        if (!interactive) say(words().off);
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
        if (d.name === "cursor") onCursor(d.payload);
        break;
      case "storageResult":
        save.result(m.id, d);
        break;
      case "interactionChanged":
        interactive = !!d.enabled;
        if (!interactive) hot = null;
        if (geo) {
          reportHits(true);
          draw();
        }
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  window.addEventListener("unhandledrejection", (e) => send("error", { message: String(e.reason) }));
})();
