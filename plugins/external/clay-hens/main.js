// Nối đàn gà với host (postMessage thô, spec mục 9), vẽ lên canvas, nhận bấm và mở khay sưu tập.
(function () {
  "use strict";
  const E = globalThis.HenEggs;
  const Clay = globalThis.HenClay;
  const { createFlock, paintHen } = globalThis.HenFlock;

  /** 12 hình/giây như phim đất sét chụp từng khung; vừa đúng chất vừa đỡ tốn CPU. */
  const TICK = 83;
  /** Đất đổi bản nặn sau chừng này nhịp. */
  const BOIL = 4;
  const SYNC_EVERY = 30_000;
  const HIT_EVERY = 160;
  const H = 32;
  const WIDTH = 304;
  const MIN_WIDTH = 96;
  const GROUND = 30.4; // mặt cỏ
  const BASKET = { x: 13, half: 10.5, top: 24 };
  const EGG = 9.5;
  const FLY_MS = 750;
  const TOAST_MS = 2600;
  const TRAY_MS = 7000;
  const CELL = 15;
  const ARROW = 15;
  const LABEL = 100;
  const MIN_TARGET = 22;
  const MIN_TEXT = 12;
  const PLACES = { left: 0.02, center: 0.5, right: 0.81 };
  const FONT = '"Segoe UI", system-ui, sans-serif';

  const TEXT = {
    vi: { off: "Bật cho phép click", isNew: "Mới!", unseen: "Chưa gặp", kinds: "Bộ sưu tập", total: "loại", all: "Đủ bộ rồi!" },
    en: { off: "Turn on clicks", isNew: "New!", unseen: "Not found yet", kinds: "Collection", total: "kinds", all: "All found!" },
  };

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");

  let settings = {};
  let geo = null;
  let locale = "vi";
  let interactive = false;
  let running = false;
  let timer = null;
  let last = 0;
  let synced = -Infinity;
  let ready = false;
  let state = E.fresh();
  let W = WIDTH;
  let k = 1; // pixel màn hình cho mỗi u
  let left = 0; // mép trái trong instance, pixel màn hình
  let store = null;
  let storeKey = "";
  let beat = 0;
  let scene = { hens: [], crumbs: [], laid: [] };
  let hits = "[]";
  let hitsAt = -Infinity;
  let mouse = null; // chuột trên canvas, theo u
  let bump = 0; // giỏ nảy nhẹ khi trứng rơi vào
  let toast = null; // { kind, isNew, left }
  let tray = null; // { page, left }
  const hidden = new Set(); // trứng đã có trong bản lưu nhưng gà chưa kịp đẻ ra
  const flying = []; // trứng đang bay vào giỏ

  const flock = createFlock({ rnd: Math.random });

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }
  const vi = () => String(locale).startsWith("vi");
  const t = (key) => (vi() ? TEXT.vi : TEXT.en)[key];
  const said = (v) => (vi() ? v.vi : v.en);
  const hourOf = (ts) => new Date(ts).getHours();
  const isNight = () => hourOf(Date.now()) >= 22 || hourOf(Date.now()) < 5;

  const save = globalThis.HenSave.createSave({
    send,
    now: () => Date.now(),
    cfg: () => ({ pace: settings.pace, hourOf }),
    rnd: Math.random,
    log: (text) => send("log", [`gà: ${text}`]),
    onChange,
  });

  function onChange(next, { laid, picked }) {
    const first = !ready;
    ready = true;
    state = next;
    // Trứng đẻ lúc app tắt thì nằm sẵn đó; chỉ quả vừa đẻ mới diễn, từng quả một.
    if (!first && laid.length === 1 && !picked) {
      hidden.add(laid[0].id);
      flock.lay({ id: laid[0].id, x: slotX(laid[0].slot) });
    }
    const gone = [...hidden].filter((id) => !state.eggs.some((e) => e.id === id));
    if (gone.length) {
      flock.forget(gone);
      gone.forEach((id) => hidden.delete(id));
    }
    if (picked) {
      flying.push({ kind: picked.kind, isNew: picked.isNew, x: slotX(picked.slot), t: 0 });
      toast = { kind: picked.kind, isNew: picked.isNew, left: TOAST_MS };
    }
  }

  // ---- Kích thước ----------------------------------------------------------------

  const dpr = () => (geo && geo.dpr > 0 ? geo.dpr : 1);
  const grassFrom = () => BASKET.x + BASKET.half + 3;
  /** Chỗ của quả trứng thứ `slot` trên cỏ. */
  const slotX = (slot) => grassFrom() + 10 + ((slot + 0.5) / E.MAX) * (W - grassFrom() - 20);

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    const h = Math.max(1, Math.round(g.taskbarHeight * dpr()));
    const full = Math.max(1, Math.round(g.width * dpr()));
    k = h / H;
    W = Math.max(MIN_WIDTH, Math.min(WIDTH, Math.floor(full / k)));
    const w = Math.min(full, Math.round(W * k));
    const at = PLACES[settings.place] ?? PLACES.left;
    left = Math.round(Math.min(Math.max(0, at * full - (at === 0.5 ? w / 2 : at > 0.5 ? w : 0)), full - w));
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.left = `${left / dpr()}px`;
    canvas.style.top = `${g.taskbarTop}px`;
    canvas.style.width = `${w / dpr()}px`;
    canvas.style.height = `${h / dpr()}px`;
    if (storeKey !== `${k}/${W}`) {
      storeKey = `${k}/${W}`;
      store = Clay.createStore(k, () => document.createElement("canvas"));
    }
    configure();
    draw();
  }

  function configure() {
    // Chỗ hẹp thì bớt gà, để chúng còn đường đi.
    const room = Math.max(1, Math.floor((W - grassFrom()) / 45));
    const wanted = Number.isInteger(settings.hens) ? Math.min(3, Math.max(1, settings.hens)) : 3;
    flock.configure({ width: W, left: grassFrom(), hens: Math.min(room, wanted), night: isNight() });
  }

  // ---- Khay sưu tập -----------------------------------------------------------------

  /** Chia khay: mỗi trang bao nhiêu ô, ô nào ở đâu. */
  function trayLayout() {
    const label = Math.min(LABEL, W * 0.45);
    const all = E.KINDS.length;
    const plain = Math.floor((W - label - 8) / CELL);
    const cols = Math.max(2, plain >= all ? all : Math.floor((W - label - 8 - ARROW) / CELL));
    const pages = Math.ceil(all / cols);
    const page = tray.page % pages;
    const cells = E.KINDS.slice(page * cols, (page + 1) * cols).map((kind, i) => ({ kind, x: 5 + i * CELL }));
    return { cells, pages, page, arrow: pages > 1 ? 5 + cols * CELL : null, label: 5 + cols * CELL + (pages > 1 ? ARROW : 0) + 3 };
  }

  const cellAt = (l, at) => at && l.cells.find((c) => at.x >= c.x && at.x < c.x + CELL);

  function fitText(text, x, y, size, color, max, weight = 600) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    let s = text;
    while (s.length > 1 && ctx.measureText(s).width > max) s = `${s.slice(0, -2)}…`;
    ctx.fillText(s, x, y);
  }

  const textSize = () => Math.max((MIN_TEXT * dpr()) / k, 11);

  function drawTray() {
    const l = trayLayout();
    store.slab(ctx, W, H);
    const over = cellAt(l, mouse);
    for (const c of l.cells) {
      const have = state.found[c.kind.id];
      const up = over === c && have;
      ctx.save();
      ctx.translate(c.x + CELL / 2, up ? 24.6 : 26);
      if (up) ctx.rotate(beat % 2 ? 0.07 : -0.07);
      store.egg(ctx, have ? c.kind.id : "", 18, up ? Math.floor(beat / 2) : 0);
      ctx.restore();
    }
    if (l.arrow !== null) {
      const x = l.arrow + ARROW / 2;
      ctx.beginPath();
      ctx.roundRect(l.arrow + 1.5, 7, ARROW - 3, 18, 4);
      ctx.fillStyle = mouse && mouse.x >= l.arrow && mouse.x < l.arrow + ARROW ? "#ffd9a0" : "#f0b878";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - 2, 12);
      ctx.lineTo(x + 2.4, 16);
      ctx.lineTo(x - 2, 20);
      ctx.lineWidth = 2;
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.strokeStyle = "#6b2c1a";
      ctx.stroke();
    }
    const size = textSize();
    const max = W - l.label - 4;
    let [top, low] = [t("kinds"), `${E.kindsFound(state)}/${E.KINDS.length} ${t("total")}`];
    if (over) {
      const n = state.found[over.kind.id];
      [top, low] = n ? [said(over.kind.name), `× ${n}`] : [t("unseen"), over.kind.hint ? said(over.kind.hint) : "?"];
    } else if (E.kindsFound(state) === E.KINDS.length) top = t("all");
    fitText(top, l.label, 9.8, size, "#fff4e2", max);
    fitText(low, l.label, 22.8, size, "#ffd9a8", max);
  }

  // ---- Vẽ ----------------------------------------------------------------------------

  function drawBasket(v) {
    ctx.save();
    ctx.translate(BASKET.x, GROUND + 0.8 + (bump > 0 ? Math.sin(bump * Math.PI) * 1.4 : 0));
    store.basket(ctx, false, v);
    const spots = [[-4.2, -9.6], [4.2, -9.6], [0, -10.6]];
    // Quả còn đang bay thì chưa nằm trong giỏ.
    state.last.slice(flying.length).forEach((kind, i) => {
      ctx.save();
      ctx.translate(...spots[i]);
      store.egg(ctx, kind, EGG, 0);
      ctx.restore();
    });
    store.basket(ctx, true, v);
    ctx.restore();
  }

  function drawFlying(f) {
    const x = f.x + (BASKET.x - f.x) * f.t;
    const y = GROUND - 1 - Math.sin(f.t * Math.PI) * 13 - f.t * 9;
    ctx.save();
    ctx.translate(x, y - EGG / 2);
    ctx.rotate(-f.t * 6.3);
    ctx.translate(0, EGG / 2);
    store.egg(ctx, f.kind, EGG, 0);
    ctx.restore();
    if (!f.isNew) return;
    // Loại mới: vài viên đất vàng văng ra theo đường bay.
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + f.t * 5;
      const r = 5 + f.t * 6;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r, y - EGG / 2 + Math.sin(a) * r, 1.1 * (1 - f.t * 0.6), 0, Math.PI * 2);
      ctx.fillStyle = i % 2 ? "#ffd94d" : "#ff9f4a";
      ctx.fill();
    }
  }

  /** Thẻ chữ đất sét cạnh giỏ. */
  function plate(text, tag) {
    const size = textSize();
    ctx.font = `600 ${size}px ${FONT}`;
    const [a, b] = [ctx.measureText(text).width, tag ? ctx.measureText(tag).width + 5 : 0];
    const x = grassFrom() + 1;
    const w = Math.min(W - x - 1, a + b + 10);
    ctx.beginPath();
    ctx.roundRect(x, 6, w, 19, 5);
    ctx.fillStyle = "#fbe9cf";
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "#8a4a2c";
    ctx.stroke();
    fitText(text, x + 5, 16, size, "#4a2415", w - b - 8);
    if (tag) fitText(tag, x + 10 + a, 16, size, "#c8321f", b + 2, 700);
  }

  const shown = () => state.eggs.filter((e) => !hidden.has(e.id));

  function draw() {
    if (!geo || !store) return;
    const v = Math.floor(beat / BOIL);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    if (tray) return drawTray();
    if (settings.ground !== false) {
      ctx.save();
      ctx.translate(0, GROUND - 0.8);
      store.ground(ctx, W);
      ctx.restore();
    }
    drawBasket(v);
    const over = mouse && thingAt(mouse);
    ctx.save();
    ctx.translate(0, GROUND);
    scene.hens.forEach((h, i) => paintHen(ctx, store, h, v + i));
    for (const e of shown()) {
      // Trỏ vào thì trứng lắc lư, mời nhặt.
      const wag = over?.egg === e.id ? (Math.floor(beat / 2) % 2 ? 0.16 : -0.16) : 0;
      ctx.save();
      ctx.translate(slotX(e.slot), 0.4);
      ctx.rotate(wag);
      store.egg(ctx, e.kind, EGG, wag ? Math.floor(beat / 2) : 0);
      ctx.restore();
    }
    for (const c of scene.crumbs) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.size, 0, Math.PI * 2);
      ctx.fillStyle = "#8a5a35";
      ctx.fill();
    }
    ctx.restore();
    if (toast) plate(said(E.BY_ID.get(toast.kind).name), toast.isNew ? t("isNew") : "");
    else if (ready && !interactive && state.eggs.length >= E.MAX) plate(t("off"));
    flying.forEach(drawFlying);
  }

  // ---- Vùng bấm ------------------------------------------------------------------------

  /** Những thứ bấm được, theo u; thứ đứng trước được ưu tiên. */
  function targets() {
    if (!ready) return [];
    if (tray) return [{ tray: true, x: 0, y: 0, w: W, h: H }];
    const least = (MIN_TARGET * dpr()) / k;
    const wide = Math.max(EGG, Math.min(least, 20));
    const eggs = shown().map((e) => ({ egg: e.id, x: slotX(e.slot) - wide / 2, y: H - Math.max(12, wide), w: wide, h: Math.max(12, wide) }));
    const hens = scene.hens.map((h, i) => ({ hen: i, x: h.x - 9, y: 4, w: 18, h: H - 4 }));
    return [...eggs, { basket: true, x: BASKET.x - BASKET.half, y: H - BASKET.top, w: BASKET.half * 2, h: BASKET.top }, ...hens];
  }

  const thingAt = (p) => targets().find((r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) || null;

  function reportHits(force) {
    const now = performance.now();
    if (!force && now - hitsAt < HIT_EVERY) return;
    const u = k / dpr();
    const rects = interactive && geo ? targets().map((r) => ({ x: left / dpr() + r.x * u, y: geo.taskbarTop + r.y * u, w: r.w * u, h: r.h * u })) : [];
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    hitsAt = now;
    send("hitRegions", rects);
  }

  const cell = (e) => ({ x: (e.clientX * dpr() - left) / k, y: ((e.clientY - geo.taskbarTop) * dpr()) / k });

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !running || !interactive || !geo) return;
    mouse = cell(e);
    const thing = thingAt(mouse);
    if (!thing) return;
    if (thing.tray) {
      const l = trayLayout();
      if (l.arrow !== null && mouse.x >= l.arrow && mouse.x < l.arrow + ARROW) tray = { page: (l.page + 1) % l.pages, left: TRAY_MS };
      else if (!cellAt(l, mouse)) tray = null;
    } else if (thing.basket) {
      tray = { page: 0, left: TRAY_MS };
      toast = null;
      mouse = null; // chuột còn nằm chỗ giỏ: chờ nhúc nhích rồi mới tính là trỏ vào quả nào
    } else if (thing.egg) save.pick(thing.egg);
    else flock.poke(thing.hen);
    draw();
    reportHits(true);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!running || !interactive || !geo) return;
    mouse = cell(e);
    canvas.style.cursor = thingAt(mouse) ? "pointer" : "";
  });
  canvas.addEventListener("pointerleave", () => (mouse = null));
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  /** Chuột vụt nhanh ngang qua đàn gà. */
  function feelCursor(p) {
    if (settings.shy === false || !geo || tray || Math.abs(p.vx) < 1400) return;
    if (p.y < geo.taskbarTop - 6 || p.y > geo.taskbarTop + geo.taskbarHeight) return;
    flock.startle((p.x * dpr() - left) / k);
  }

  // ---- Nhịp ------------------------------------------------------------------------------

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    // Máy vừa ngủ dậy hay timer bị bóp: hình không nhảy cóc (giờ đẻ trứng tính riêng).
    const dt = Math.min(200, Math.max(0, now - last));
    last = now;
    beat++;
    const due = state.next > 0 && Date.now() >= state.next;
    if (now - synced >= (ready && !due ? SYNC_EVERY : 1000)) {
      synced = now;
      configure();
      save.sync();
    }
    scene = flock.step(dt);
    for (const id of scene.laid) hidden.delete(id);
    for (const f of flying) f.t += dt / FLY_MS;
    while (flying.length && flying[0].t >= 1) {
      flying.shift();
      bump = 1;
    }
    bump = Math.max(0, bump - dt / 260);
    if (toast && (toast.left -= dt) <= 0) toast = null;
    if (tray) {
      tray.left = mouse ? TRAY_MS : tray.left - dt;
      if (tray.left <= 0) tray = null;
    }
    draw();
    reportHits(false);
    timer = setTimeout(tick, TICK);
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    synced = -Infinity; // chạy lại thì tính ngay tới giờ này
    clearTimeout(timer);
    timer = setTimeout(tick, 0);
  }

  function stop() {
    running = false;
    clearTimeout(timer);
    timer = null;
    mouse = null;
    tray = null;
    toast = null;
    flying.length = 0;
    // Trứng đang chờ gà đẻ thì hiện luôn khi chạy lại.
    flock.forget([...hidden]);
    hidden.clear();
    ready = false;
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
        applyGeometry(d.geometry);
        send("ready");
        start();
        break;
      case "settingsChanged":
        settings = d.settings || {};
        applyGeometry(geo);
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
        if (d.name === "cursor" && d.payload && running) feelCursor(d.payload);
        break;
      case "storageResult":
        save.result(m.id, d);
        break;
      case "interactionChanged":
        interactive = !!d.enabled;
        if (!interactive) {
          mouse = null;
          tray = null;
        }
        if (geo) reportHits(true);
        draw();
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
})();
