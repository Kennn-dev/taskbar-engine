// Nối khay mực với host (postMessage thô, spec mục 9): nhịp vẽ, chuột, nhấc bản in, tự nhỏ mực.
(function () {
  "use strict";
  const { createWater, D } = globalThis.MarbleInk;
  const { createTray, POTS, DOCK, RIM, H } = globalThis.MarbleTray;
  const { createStore } = globalThis.MarblePrints;

  const FAST = 33;
  /** Không ai đụng vào, chỉ có nước trôi: 10 hình/giây; đứng yên hẳn: 5. */
  const CALM = 100;
  /** Khay đang tự nhỏ mực. */
  const SELF = 50;
  const STILL = 200;
  const MIN_L = 60;
  const MAX_L = 460;
  const MIN_TEXT = 11;
  const RING_EVERY = 0.34;
  const HOLD = 0.32;
  const SAVE_EVERY = 20_000;
  /** Chạm lần cuối quá chừng này giây thì khay tự chơi. */
  const IDLE = 9;
  /** Thời gian (giây) trải giấy, ngấm mực, lột giấy. */
  const STAGES = [0.8, 0.75, 1.3];

  const TEXT = {
    vi: { off: "Bật click để chơi mực", newer: "Cần bản plugin mới hơn", unsaved: "Chưa lưu được", none: "Chưa có bản in nào", empty: "Nhỏ mực trước đã", start: "Bấm nhỏ mực, giữ loang, kéo chải", lift: "Nhấc bản in", show: "Xem bản in", back: "Về khay mực", water: "Nước trong" },
    en: { off: "Turn on clicks to marble", newer: "Needs a newer plugin", unsaved: "Couldn't save", none: "No prints yet", empty: "Drip some ink first", start: "Click drips, hold spreads, drag combs", lift: "Lift a print", show: "See prints", back: "Back to the tray", water: "Clear water" },
  };

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const makeCanvas = () => document.createElement("canvas");
  const tray = createTray(makeCanvas);
  const water = createWater(200);

  let geo = null;
  let settings = {};
  let locale = "vi";
  let interactive = false;
  let running = false;
  let timer = null;
  let last = 0;
  let t = 0;
  let unit = 1;
  let W = 0;
  let loaded = false;
  let newer = false;
  let pick = -1; // chén đang chọn; -1 là tự đổi màu
  let turn = 0;
  let mouse = null;
  let grab = null;
  let angle = 0;
  let press = 0;
  let ghost = null; // bút tự nhỏ mực: { x, y, u, ink }
  let idle = IDLE - 3;
  let autoIn = 1;
  let ripples = [];
  let dip = null;
  let lift = -1;
  let pending = null; // bản đang lột: { image, id, src }
  let fly = null;
  let prints = [];
  const images = new Map();
  let showing = -1; // vị trí trong `prints`
  let shownFor = 0;
  let gust = 0;
  let note = null;
  let inkDirty = true;
  let savedAt = -Infinity;
  let changed = false;
  let hits = "[]";

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const words = () => (String(locale).startsWith("vi") ? TEXT.vi : TEXT.en);
  const say = (text, left = 2.6, x) => (note = { text, left, x });
  const teeth = () => [1, 3, 5].find((n) => String(n) === String(settings.teeth)) ?? 3;
  const drift = () => clamp(Number(settings.drift ?? 4) || 0, 0, 10) / 10;

  const store = createStore({
    send,
    now: () => Date.now(),
    log(text) {
      send("log", [`mực loang: ${text}`]);
      if (geo) say(words().unsaved);
    },
    onIndex(index) {
      newer = !!index.newer;
      prints = index.list;
      if (showing >= prints.length) showing = prints.length - 1;
      if (prints.length) image(prints.at(-1).id);
    },
    onWater(v) {
      loaded = true;
      // Người dùng đã kịp nhỏ mực trước khi đọc xong thì giữ mực mới.
      if (water.drops.length) return;
      if (water.unpack(v, 3)) turn = water.drops.length;
      else if (interactive) say(words().start, 6);
      inkDirty = true;
    },
  });

  /** Ảnh của một bản in, đọc từ chỗ lưu khi cần tới. */
  function image(id) {
    if (images.has(id)) return images.get(id);
    const img = new Image();
    images.set(id, img);
    store.read(id, (src) => {
      if (src) img.src = src;
      else images.delete(id);
    });
    return img;
  }

  function applyGeometry(g) {
    if (!g || !(g.taskbarHeight > 0) || !(g.width > 0)) return;
    geo = g;
    unit = Math.min(g.taskbarHeight / H, g.width / (POTS + DOCK + MIN_L));
    W = Math.floor(clamp(g.width / unit, POTS + DOCK + MIN_L, POTS + DOCK + MAX_L));
    const dpr = g.dpr > 0 ? g.dpr : 1;
    const w = Math.max(1, Math.round(W * unit * dpr));
    const h = Math.max(1, Math.round(H * unit * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.top = `${topOf()}px`;
    canvas.style.width = `${W * unit}px`;
    canvas.style.height = `${H * unit}px`;
    tray.layout(W, canvas.height / H, settings.palette);
    if (water.length !== tray.length) water.resize(tray.length);
    water.drift = drift();
    inkDirty = true;
    reportHits();
    draw();
  }
  const topOf = () => geo.taskbarTop + geo.taskbarHeight - H * unit;

  function applySettings(s) {
    settings = s || {};
    water.drift = drift();
    if (!geo) return;
    tray.layout(W, canvas.height / H, settings.palette);
    inkDirty = true;
    draw();
  }

  // ---- Nhỏ mực -----------------------------------------------------------------------

  /** Màu sắp nhỏ. Tự đổi màu thì xen nước trong vào giữa cho ra vòng. */
  const nextInk = () => (pick === 3 ? -1 : pick >= 0 ? pick : [0, -1, 1, -1, 2, -1][turn % 6]);

  function drip(x, y, r) {
    const ink = nextInk();
    water.drip(x, y, r, ink);
    ripples.push({ x, y, t: 0 });
    if (ripples.length > 8) ripples.shift();
    dip = { pot: ink < 0 ? 3 : ink, t: 0, left: 1 };
    turn++;
    changed = true;
  }

  /** Bấm một cái là đủ một giọt mực kèm vòng nước trong lòng nó, để cú bấm sau ra vòng mới. */
  function tap(x, y) {
    if (pick < 0 && nextInk() < 0) turn++;
    drip(x, y, 7 + Math.random() * 2);
    if (pick < 0) later.push({ in: 0.4, x, y, r: 4.8 + Math.random() });
  }
  let later = [];

  function startLift() {
    if (lift >= 0) return;
    if (showing >= 0) showing = -1;
    if (!water.drops.some((d) => d.ink >= 0)) return say(words().empty);
    if (newer) return say(words().newer);
    lift = 0;
    grab = null;
    later = [];
  }

  function stepLift(dt) {
    if (lift < 0) return;
    const before = lift;
    lift += dt / STAGES[Math.min(2, Math.floor(lift))];
    // Mực đã ngấm hết vào giấy: chụp bản in rồi mới bắt đầu lột.
    if (before < 2 && lift >= 2) {
      lift = 2;
      const src = tray.makePrint(water.drops);
      const id = Date.now();
      const img = new Image();
      img.src = src;
      images.set(id, img);
      pending = { id, src, image: img };
    }
    if (lift >= 3) {
      lift = -1;
      water.clear();
      inkDirty = changed = true;
      fly = { u: 0, image: pending.image };
      const { id, src } = pending;
      pending = null;
      store.add(id, src, (ok) => ok || say(words().unsaved));
      turn = 0;
      autoIn = 5;
    }
  }

  // ---- Tự chơi khi không ai đụng ------------------------------------------------------

  function play(dt) {
    if (settings.auto === false || lift >= 0 || showing >= 0 || !loaded || newer) return (ghost = null);
    if (ghost) {
      ghost.u += dt / (ghost.comb ? 3.4 : 1.5);
      if (ghost.comb) {
        // Một que tre lượn sóng qua mặt nước.
        const [x, y] = [ghost.x0 + ghost.dir * ghost.u * ghost.len, D / 2 + Math.sin(ghost.u * 11) * 9];
        const [dx, dy] = [x - ghost.x, y - ghost.y];
        if (dt > 0) stroke({ x: ghost.x + POTS, y: ghost.y + RIM }, { x: x + POTS, y: y + RIM }, dx / dt, dy / dt, 1, 0.75);
        Object.assign(ghost, { x, y });
        changed = true;
      } else if (ghost.u > 0.42 && !ghost.done) {
        ghost.done = true;
        drip(ghost.x, ghost.y, ghost.r);
      }
      if (ghost.u >= 1) ghost = null;
      return;
    }
    if (mouse || idle < IDLE) return;
    autoIn -= dt;
    if (autoIn > 0) return;
    // Một chỗ nhỏ liền vài giọt cho ra vòng đồng tâm, rồi mới sang chỗ khác.
    if (!play.left) {
      play.rounds = (play.rounds ?? 0) + 1;
      if (play.rounds % 4 === 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        const len = Math.min(tray.length * 0.8, 150);
        const x0 = dir > 0 ? Math.random() * (tray.length - len) : len + Math.random() * (tray.length - len);
        ghost = { comb: true, x0, x: x0, y: D / 2, dir, len, u: 0, ink: 0 };
        autoIn = 6 + Math.random() * 5;
        return;
      }
      play.left = 5 + Math.floor(Math.random() * 5);
      play.x = 14 + Math.random() * (tray.length - 28);
      play.y = 6 + Math.random() * (D - 12);
    }
    play.left--;
    ghost = { x: play.x + (Math.random() - 0.5) * 1.6, y: play.y + (Math.random() - 0.5) * 1.6, r: 4.6 + Math.random() * 2.6, u: 0, ink: nextInk() };
    autoIn = play.left ? 0.3 : 4 + Math.random() * 5;
  }

  // ---- Vẽ ----------------------------------------------------------------------------

  const where = (p) => {
    if (!p) return null;
    if (p.x < POTS) return { pot: clamp(Math.floor((p.x - 0.8) / 13.1), 0, 3) };
    if (p.x >= W - DOCK) return { dock: p.x < W - DOCK + 24 ? "lift" : "show" };
    return { water: true };
  };

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const at = interactive ? where(mouse) : null;
    let tool = null;
    if (at?.water && lift < 0 && showing < 0) {
      const [x, y] = [mouse.x - POTS, mouse.y - RIM];
      tool = grab?.mode === "comb" ? { kind: "comb", x, y, angle, teeth: teeth() } : { kind: "brush", x, y, press, ink: nextInk() };
    } else if (ghost?.comb) {
      tool = { kind: "comb", x: ghost.x, y: ghost.y, angle: 0, teeth: 1 };
    } else if (ghost) {
      const dive = Math.sin(clamp(ghost.u, 0, 1) * Math.PI);
      tool = { kind: "brush", x: ghost.x + (1 - dive) * 7, y: ghost.y - (1 - dive) * 24, press: dive > 0.93 ? 1 : 0, ink: ghost.ink };
    }
    let tag = note;
    if (!tag && at?.dock && lift < 0) tag = { text: at.dock === "lift" ? words().lift : showing >= 0 ? words().back : words().show, x: W - DOCK - 40 };
    if (!tag && at?.water && showing >= 0 && prints[showing]) {
      const date = new Date(prints[showing].at);
      tag = { text: `${showing + 1}/${prints.length} · ${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`, x: POTS + 40 };
    }
    const latest = prints.at(-1);
    tray.draw(ctx, {
      scale: canvas.height / H, t, drops: water.drops, inkDirty, ripples, pick, dip,
      next: nextInk() < 0 ? 3 : nextInk(), hotPot: at?.pot ?? -1, hotDock: at?.dock ?? null,
      lift, fly, canLift: water.drops.some((d) => d.ink >= 0), count: prints.length,
      thumb: latest ? images.get(latest.id) : null,
      showing: showing >= 0, image: showing >= 0 && prints[showing] ? image(prints[showing].id) : null, shownFor, gust,
      tool, note: tag, noteSize: Math.max(8.5, MIN_TEXT / unit),
    });
    inkDirty = false;
    canvas.style.cursor = !at ? "" : at.water && showing < 0 ? "none" : "pointer";
  }

  // ---- Chuột -------------------------------------------------------------------------

  const spot = (e) => ({ x: e.clientX / unit, y: (e.clientY - topOf()) / unit });
  const live = () => geo && running && interactive;

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !live()) return;
    try {
      canvas.setPointerCapture?.(e.pointerId);
    } catch {
      // con trỏ vừa mất: vẫn làm tiếp với sự kiện thường
    }
    mouse = spot(e);
    idle = 0;
    ghost = null;
    note = null;
    const at = where(mouse);
    if (at.pot !== undefined) pick = pick === at.pot ? -1 : at.pot;
    else if (at.dock === "lift") startLift();
    else if (at.dock === "show") {
      if (!prints.length) say(words().none);
      else if (lift < 0) turnPage(showing >= 0 ? -1 : prints.length - 1);
    } else if (showing >= 0) turnPage((showing + prints.length - 1) % prints.length);
    else if (lift < 0) grab = { mode: "press", x: mouse.x, y: mouse.y, x0: mouse.x, y0: mouse.y, held: 0, rings: 0, at: performance.now() };
    wake();
  });

  function turnPage(n) {
    showing = n;
    shownFor = 0;
    if (n < 0) inkDirty = true;
  }

  canvas.addEventListener("pointermove", (e) => {
    if (!live()) return;
    const p = spot(e);
    const now = performance.now();
    if (mouse && lift < 0) {
      const [dx, dy] = [p.x - mouse.x, p.y - mouse.y];
      const dt = Math.max(0.008, (now - (mouse.at ?? now - 16)) / 1000);
      if (showing >= 0) gust = Math.min(2, gust + Math.abs(dx) * 0.03);
      else if (grab) {
        if (grab.mode === "press" && grab.rings === 0 && Math.hypot(p.x - grab.x0, p.y - grab.y0) > 2.5) grab.mode = "comb";
        if (grab.mode === "comb") {
          if (Math.hypot(dx, dy) > 0.3) {
            const a = Math.atan2(dy, dx);
            angle += Math.atan2(Math.sin(a - angle), Math.cos(a - angle)) * 0.5;
          }
          stroke(mouse, p, dx / dt, dy / dt, teeth(), 0.8);
          changed = true;
        }
      } else if (where(p).water) stroke(mouse, p, dx / dt, dy / dt, 1, 0.16);
    }
    mouse = { ...p, at: now };
    idle = 0;
    wake();
  });

  /** Kéo nhanh thì hai lần báo chuột cách xa nhau: đẩy nước dọc cả đoạn. */
  function stroke(a, b, vx, vy, n, power) {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = clamp(Math.ceil(len / 3), 1, 14);
    for (let i = 1; i <= steps; i++) water.comb(a.x + ((b.x - a.x) * i) / steps - POTS, a.y + ((b.y - a.y) * i) / steps - RIM, vx, vy, n, power);
  }

  function release() {
    const g = grab;
    grab = null;
    if (g?.mode === "press" && g.rings === 0 && live() && lift < 0) tap(g.x0 - POTS, g.y0 - RIM);
    wake();
  }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", () => (grab = null));
  canvas.addEventListener("pointerleave", () => {
    if (!grab) mouse = null;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  function reportHits() {
    const rects = geo && interactive ? [{ x: 0, y: topOf(), w: Math.round(W * unit), h: H * unit }] : [];
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    send("hitRegions", rects);
  }

  // ---- Nhịp --------------------------------------------------------------------------

  function keep() {
    changed = false;
    savedAt = Date.now();
    store.water(water.pack());
  }

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    const dt = clamp((now - last) / 1000, 0, 0.1);
    last = now;
    t += dt;
    store.pump();
    if (!mouse) idle += dt;
    if (grab?.mode === "press") {
      grab.held += dt;
      if (grab.held > HOLD + grab.rings * RING_EVERY) {
        if (grab.rings === 0 && pick < 0 && nextInk() < 0) turn++;
        grab.rings++;
        // Giữ thì mỗi vòng một màu, vòng sau nhỏ hơn chút cho khỏi tràn khay.
        drip(mouse.x - POTS, mouse.y - RIM, 5.8 * 0.97 ** grab.rings);
      }
    }
    for (const q of later) q.in -= dt;
    for (const q of later.filter((q) => q.in <= 0)) drip(q.x, q.y, q.r);
    later = later.filter((q) => q.in > 0);
    play(dt);
    stepLift(dt);
    const flowing = lift < 1 && showing < 0 && (water.busy || (drift() > 0 && water.drops.length > 0));
    if (flowing) {
      // Dòng chảy nhanh thì chia nhỏ bước cho mực khỏi nhảy.
      const parts = water.flow.speed > 70 ? 2 : 1;
      for (let i = 0; i < parts; i++) water.step(dt / parts);
      inkDirty = true;
    }
    for (const r of ripples) r.t += dt;
    ripples = ripples.filter((r) => r.t < 1.15);
    if (dip) {
      dip.t += dt;
      dip.left -= dt * 1.5;
      if (dip.left <= 0) dip = null;
    }
    if (fly && (fly.u += dt * 1.5) >= 1) fly = null;
    shownFor += dt;
    gust *= Math.exp(-dt * 1.2);
    press += ((grab?.mode === "press" ? 1 : 0) - press) * Math.min(1, dt * 16);
    if (note && (note.left -= dt) <= 0) note = null;
    if (changed && loaded && !grab && lift < 0 && Date.now() - savedAt > SAVE_EVERY) keep();
    draw();
    const busy = grab || mouse || lift >= 0 || fly || later.length || (idle < 4 && water.busy);
    const self = ghost || water.busy || ripples.length;
    timer = setTimeout(tick, busy ? FAST : self ? SELF : flowing || showing >= 0 ? CALM : STILL);
  }

  function wake() {
    if (!running || performance.now() - last < FAST) return;
    clearTimeout(timer);
    timer = setTimeout(tick, 0);
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    timer = setTimeout(tick, 0);
  }

  function stop() {
    if (running && changed && loaded && lift < 0) keep();
    running = false;
    clearTimeout(timer);
    timer = null;
    grab = mouse = ghost = null;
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
        settings = d.settings || {};
        applyGeometry(d.geometry);
        if (!interactive && geo) say(words().off, 6);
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
        // Tắt click thì chuột lướt qua vẫn khuấy nhẹ được mặt nước.
        if (d.name === "cursor" && d.payload && geo && running && !interactive && d.payload.inside && lift < 0 && showing < 0)
          water.comb(d.payload.x / unit - POTS, (d.payload.y - topOf()) / unit - RIM, (d.payload.vx || 0) / unit, (d.payload.vy || 0) / unit, 1, 0.16);
        break;
      case "storageResult":
        store.result(m.id, d);
        break;
      case "interactionChanged":
        interactive = !!d.enabled;
        if (!interactive) grab = mouse = null;
        if (geo) {
          reportHits();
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
