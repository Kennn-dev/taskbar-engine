// Nối nến với host (postMessage thô, spec mục 9), dựng các lớp kính và nhận bấm chuột.
(function () {
  "use strict";
  const T = globalThis.CandleTimer;
  const G = globalThis.CandleGlass;
  const S = globalThis.CandleScene;

  /** 20 hình/giây khi có gì động; đứng yên thì chỉ ngó lại đồng hồ. */
  const TICK = 50;
  const TICK_STILL = 500;
  const SYNC_EVERY = 30_000;
  /** Bề ngang ô kính (u), khi đủ chỗ. */
  const WIDTH = 204;
  const MIN_WIDTH = 24;
  /** Nửa bề ngang vùng bấm quanh nến (u). Phần còn lại vẫn bấm xuyên xuống taskbar. */
  const GRIP = 15;
  /** Giữ chuột chừng này thì thổi tắt. */
  const BLOW_AFTER = 350;
  const BLOW_MS = 700;
  const SAY_MS = 2600;
  const MIN_TEXT = 12;
  const PLACES = { left: 0.02, center: 0.5, right: 0.81 };
  const FONT = '"Segoe UI", system-ui, sans-serif';

  const TEXT = {
    vi: { light: "Bấm để thắp", off: "Bật cho phép click", hold: "Giữ để thổi tắt", rest: "Nghỉ", done: "Xong phiên!" },
    en: { light: "Click to light", off: "Turn on clicks", hold: "Hold to blow out", rest: "Break", done: "All done!" },
  };

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const layer = () => document.createElement("canvas");
  const layers = { dark: layer(), lit: layer(), lead: layer(), mask: layer() };

  let settings = {};
  let geo = null;
  let locale = "vi";
  let interactive = false;
  let running = false;
  let timer = null;
  let last = 0;
  let synced = -Infinity;
  let ready = false;
  let state = T.fresh();
  let W = WIDTH;
  let k = 1; // pixel màn hình cho mỗi u
  let left = 0; // mép trái ô kính trong instance, pixel màn hình
  let spots = [];
  let built = "";
  let drawn = "";
  let hits = "[]";
  let hover = false;
  let press = null; // { at } khi đang giữ chuột trên nến
  let said = { text: "", until: 0 };
  let cursor = null;

  const scene = S.createScene({ rnd: Math.random });

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }
  const t = (key) => (String(locale).startsWith("vi") ? TEXT.vi : TEXT.en)[key];
  const between = (v, a, b, fallback) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : fallback);
  const cfg = () => ({ minutes: between(settings.minutes, 1, 180, 25), rest: between(settings.rest, 0, 60, 5) });
  const glass = () => (G.GLASS[settings.glass] ? settings.glass : "dusk");
  const say = (text) => (said = { text, until: performance.now() + SAY_MS });

  const save = globalThis.CandleSave.createSave({
    send,
    now: () => Date.now(),
    cfg,
    log: (text) => send("log", [`nến: ${text}`]),
    onChange(next, { done, act }) {
      const first = !ready;
      ready = true;
      state = next;
      if (first) scene.restart();
      if (act === "light") scene.light();
      // Nến cháy hết lúc app tắt thì chỉ thấy hoa mới, không diễn lại.
      if (done && !first) {
        scene.finish();
        say(t("done"));
      }
      schedule(0);
    },
  });

  // ---- Kích thước và các lớp đứng yên -------------------------------------------

  const dpr = () => (geo && geo.dpr > 0 ? geo.dpr : 1);

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    const h = Math.max(1, Math.round(g.taskbarHeight * dpr()));
    const full = Math.max(1, Math.round(g.width * dpr()));
    k = h / G.H;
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
    build();
    redraw();
  }

  /** Vẽ sẵn kính tối, kính sáng và đường chì; mỗi khung hình chỉ còn ghép lại. */
  function build() {
    const key = JSON.stringify([canvas.width, canvas.height, W, glass()]);
    if (key === built) return;
    built = key;
    spots = G.flowerSpots(W);
    const list = G.panes(W, G.GLASS[glass()]);
    const paint = (name, fn, clip) => {
      const c = layers[name];
      c.width = canvas.width;
      c.height = canvas.height;
      const x = c.getContext("2d");
      x.setTransform(k, 0, 0, k, 0, 0);
      if (clip) {
        G.framePath(x, W, 0.6);
        x.clip();
      }
      fn(x);
    };
    paint("dark", (x) => G.paintPanes(x, W, list, false), true);
    paint("lit", (x) => G.paintPanes(x, W, list, true), true);
    paint("lead", (x) => {
      x.save();
      G.framePath(x, W, 0.6);
      x.clip();
      G.paintLead(x, W, list, spots);
      x.restore();
      G.paintFrame(x, W);
    });
    paint("mask", () => {});
  }

  /** Kính sáng lên quanh một nguồn sáng. */
  function shine(l) {
    const x = layers.mask.getContext("2d");
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = "copy";
    x.drawImage(layers.lit, 0, 0);
    x.setTransform(k, 0, 0, k, 0, 0);
    if (l.cool) {
      x.globalCompositeOperation = "source-atop";
      x.fillStyle = "rgba(150, 185, 255, 0.45)";
      x.fillRect(0, 0, W, G.H);
    }
    x.globalCompositeOperation = "destination-in";
    const g = x.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
    g.addColorStop(0, `rgba(0, 0, 0, ${l.power})`);
    g.addColorStop(0.45, `rgba(0, 0, 0, ${l.power * 0.82})`);
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    x.fillStyle = g;
    x.fillRect(0, 0, W, G.H);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layers.mask, 0, 0);
  }

  // ---- Vẽ ----------------------------------------------------------------------

  function caption(now) {
    if (!ready) return "";
    if (now < said.until) return said.text;
    if (state.mode === "idle") return interactive ? (hover ? t("light") : "") : state.all === 0 ? t("off") : "";
    if (settings.clock !== "always" && !hover) return "";
    const time = T.clock(T.left(state, Date.now()));
    if (state.mode === "rest") return `${t("rest")} ${time}`;
    return state.mode === "paused" && hover ? t("hold") : time;
  }

  /** Bảng chữ nhỏ cạnh nến, nền đặc để đọc được trên mọi màu kính. */
  function plate(text) {
    const size = Math.max((MIN_TEXT * dpr()) / k, 11.5);
    ctx.font = `600 ${size}px ${FONT}`;
    ctx.textBaseline = "middle";
    const w = ctx.measureText(text).width + 8;
    const x = Math.max(1, Math.min(W / 2 + 13, W - w - 2));
    ctx.beginPath();
    ctx.roundRect(x, 6, w, 20, 3);
    ctx.fillStyle = "rgba(21, 18, 28, 0.93)";
    ctx.fill();
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = "#d99a3a";
    ctx.stroke();
    ctx.fillStyle = "#fff1cf";
    ctx.fillText(text, x + 4, 16.6);
  }

  function view(now) {
    const total = state.total || 1;
    const blowing = press && state.mode === "burn" ? Math.min(1, Math.max(0, now - press.at - BLOW_AFTER) / BLOW_MS) : 0;
    return { mode: state.mode, share: T.left(state, Date.now()) / total, flowers: spots.length, today: state.today, blowing };
  }

  function draw(f, now) {
    const text = caption(now);
    // Đứng yên thì chỉ vẽ lại khi chữ, trăng hay hoa đổi.
    const key = f.still ? JSON.stringify([built, text, state.mode, state.today, Math.round(f.share * 400), f.cap, f.moon]) : "";
    if (key && key === drawn) return;
    drawn = key;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(layers.dark, 0, 0);
    for (const l of S.lights(f, W)) shine(l);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layers.lead, 0, 0);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    S.paintScene(ctx, f, { width: W, spots, glass: glass(), today: state.today });
    if (text) plate(text);
  }

  /** Vẽ lại ngay, không chờ nhịp kế tiếp. */
  function redraw() {
    drawn = "";
    if (!geo) return;
    const now = performance.now();
    draw(scene.step(0, view(now)), now);
  }

  // ---- Bấm, giữ và rê chuột -------------------------------------------------------

  /** Phần nến ở giữa ô kính, CSS px của instance. */
  function grip() {
    const u = k / dpr();
    const mid = left / dpr() + (W * u) / 2;
    const half = Math.max(12, GRIP * u);
    return { x: mid - half, y: geo.taskbarTop, w: half * 2, h: geo.taskbarHeight };
  }

  const over = (e) => {
    const g = grip();
    return e.clientX >= g.x && e.clientX <= g.x + g.w && e.clientY >= g.y && e.clientY <= g.y + g.h;
  };

  function reportHits() {
    const rects = interactive && geo ? [grip()] : [];
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    send("hitRegions", rects);
  }

  const CLICK = { idle: "light", burn: "pause", paused: "go", rest: "skip" };

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !running || !interactive || !ready || !over(e)) return;
    canvas.setPointerCapture?.(e.pointerId);
    press = { at: performance.now() };
    schedule(0);
  });
  canvas.addEventListener("pointerup", () => {
    if (!press) return;
    const held = performance.now() - press.at;
    press = null;
    // Giữ nửa chừng rồi thả là đổi ý: không làm gì.
    if (held < BLOW_AFTER) {
      save.act(CLICK[state.mode]);
      said.until = 0;
    }
    schedule(0);
  });
  for (const type of ["pointercancel", "lostpointercapture"]) canvas.addEventListener(type, () => (press = null));
  canvas.addEventListener("pointermove", (e) => {
    if (!running || !interactive) return;
    const now = over(e);
    canvas.style.cursor = now ? "pointer" : "";
    if (now !== hover) {
      hover = now;
      schedule(0);
    }
  });
  canvas.addEventListener("pointerleave", () => {
    hover = false;
    schedule(0);
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  /** Chuột lướt nhanh ngang ngọn lửa thì lửa ngả theo. */
  function feelDraft(p) {
    const was = cursor;
    cursor = p;
    if (!geo || !was || state.mode !== "burn" || Math.abs(p.vx) < 250) return;
    const g = grip();
    const mid = g.x + g.w / 2;
    const near = p.y > geo.taskbarTop - 20 && p.y < geo.taskbarTop + geo.taskbarHeight + 20;
    if (near && Math.abs(p.x - mid) < 45) scene.draft(Math.sign(p.vx) * Math.min(1.6, Math.abs(p.vx) / 900));
  }

  // ---- Nhịp ----------------------------------------------------------------------

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    // Máy vừa ngủ dậy hay timer bị bóp: hình không nhảy cóc (giờ của nến tính riêng).
    const dt = Math.min(200, Math.max(0, now - last));
    last = now;
    const v = view(now);
    if (v.blowing === 1) {
      press = null;
      save.act("blow");
    }
    // Hết giờ thì tính ngay, không chờ lượt đồng bộ.
    const due = (state.mode === "burn" || state.mode === "rest") && Date.now() >= state.endsAt;
    if (now - synced >= (ready && !due ? SYNC_EVERY : 1000)) {
      synced = now;
      save.sync();
    }
    const f = scene.step(dt, v);
    draw(f, now);
    reportHits();
    schedule(f.still && !press ? TICK_STILL : TICK);
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = running ? setTimeout(tick, ms) : null;
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    synced = -Infinity; // chạy lại thì tính ngay tới giờ này
    schedule(0);
  }

  function stop() {
    running = false;
    clearTimeout(timer);
    timer = null;
    hover = false;
    press = null;
    cursor = null;
    said.until = 0;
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
        if (d.name === "cursor" && d.payload && running) feelDraft(d.payload);
        break;
      case "storageResult":
        save.result(m.id, d);
        break;
      case "interactionChanged":
        interactive = !!d.enabled;
        if (!interactive) {
          hover = false;
          press = null;
        }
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
