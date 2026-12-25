// Nối thú với host (postMessage thô, spec mục 9), vẽ lên canvas và nhận bấm chuột.
(function () {
  "use strict";
  const Life = globalThis.PetLife;
  const { createDirector, FRAME_W } = globalThis.PetShow;
  const { createSave } = globalThis.PetSave;
  const { ART, COLORS, layout, poopSpots } = globalThis.PetPanel;

  /** Dải đất của thú rộng tối đa chừng này ô. */
  const STRIP = 240;
  const FRAME_H = 60;
  /** Hàng cuối có hình trong khung: chạm đáy taskbar. */
  const FRAME_GROUND = 57;
  /** Con lớn nhất cao khoảng chừng này ô: chọn cỡ vẽ sao cho nó vừa taskbar. */
  const TALLEST = 44;
  const SYNC_EVERY = 30_000;
  const PANEL_MS = 5000;
  const SAY_MS = 1800;
  const HIT_EVERY = 100;
  /** Vuốt: mỗi lượt rê dài ít nhất chừng này ô, đổi chiều đủ số lần. */
  const STROKE = 4;
  const STROKES = 2;
  const STROKE_GAP = 1200;
  /** Giữ sẵn vài cảnh gần nhất, không giữ cả bộ. */
  const KEEP_IMAGES = 6;

  const TEXT = {
    vi: { touch: "Chạm vào trứng", off: "Bật cho phép click", full: "No rồi!", happy: "Vui lắm rồi!", newer: "Cần bản plugin mới hơn", unsaved: "Chưa lưu được!", nameless: "Bé cưng" },
    en: { touch: "Touch the egg", off: "Turn on clicks", full: "I'm full!", happy: "So happy!", newer: "Needs a newer plugin", unsaved: "Couldn't save!", nameless: "Little one" },
  };

  /** Nửa bề ngang và chiều cao của thú (ô), để vùng nhận click ôm sát hình. */
  const BODY = { egg: [9, 21], baby: [11, 18], kid: [11, 23], teen: [13, 33], adult: [16, 35], old: [16, 31], stone: [9, 19] };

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
  let scale = 1; // pixel màn hình cho mỗi ô
  let left = 0; // mép trái của dải trong instance, pixel màn hình
  let W = STRIP;
  let state = { ready: false, pet: null };
  let frame = null;
  let drawn = "";
  let panelLeft = 0; // bảng còn mở bao lâu (ms)
  let said = { text: "", left: 0 };
  let hits = "[]";
  let hitsAt = 0;
  // Loài của quả trứng đang chờ khi người dùng chọn "ngẫu nhiên".
  const surprise = Life.SPECIES[Math.floor(Math.random() * Life.SPECIES.length)];

  const director = createDirector({ width: W });

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }
  const log = (text) => send("log", [`thú nuôi: ${text}`]);
  const t = (key) => (String(locale).startsWith("vi") ? TEXT.vi : TEXT.en)[key];

  function hourOf(ts) {
    const d = new Date(ts);
    return d.getHours() + d.getMinutes() / 60;
  }
  const hourSetting = (v, fallback) => (Number.isInteger(v) && v >= 0 && v <= 23 ? v : fallback);
  const ownName = () => (typeof settings.name === "string" ? settings.name.trim() : "");
  const cfg = () => ({ sleepFrom: hourSetting(settings.sleepFrom, 23), sleepTo: hourSetting(settings.sleepTo, 7), hourOf, name: ownName() });

  const save = createSave({ send, now: () => Date.now(), cfg, log: problem, onChange });

  function problem(text) {
    log(text);
    say(t("unsaved"));
  }

  // ---- Thú và đạo diễn ---------------------------------------------------------

  const wanted = () => (Life.SPECIES.includes(settings.species) ? settings.species : surprise);

  /** Thú để vẽ; chưa có thú thì là quả trứng đang chờ được chạm. */
  function view() {
    if (state.pet) return Life.view(state.pet, cfg());
    return { phase: "egg", species: wanted(), stage: "egg", asleep: false, growing: false, cracked: false, food: 4, fun: 4, poops: 0, sick: false, critical: false };
  }

  const DONE = { feed: "fed", stroke: "stroked", cure: "cured" };

  function onChange(next, events, done) {
    state = next;
    if (state.newer) return redraw();
    const v = view();
    // Nhiều chuyện xảy ra lúc app tắt thì chỉ diễn chuyện sau cùng.
    const big = events.filter((e) => e.type !== "sick").at(-1);
    if (big) director.happen(big, v);
    if (done?.act === "begin" && done.ok) panelLeft = 0;
    // Hết tim vui thì cũng vuốt được khi đang vui: thú vẫn thích, chỉ là không thêm tim.
    if (done && (done.ok || done.act === "stroke") && DONE[done.act] && v.phase === "alive" && !big) {
      director.happen({ type: DONE[done.act] }, v);
    }
    if (done && !done.ok && v.phase === "alive") {
      if (done.act === "feed") say(t("full"));
      if (done.act === "stroke") say(t("happy"));
    }
    redraw();
  }

  function say(text) {
    said = { text, left: SAY_MS };
  }

  // ---- Hình --------------------------------------------------------------------

  const images = new Map();

  /** Ảnh của cảnh, hoặc `null` khi chưa tải xong. */
  function image(species, scene) {
    const src = `art/${species}/${scene}.webp`;
    let img = images.get(src);
    if (!img) {
      img = new Image();
      img.onload = () => {
        img.ready = true;
        redraw();
      };
      img.onerror = () => log(`không tải được ${src}`);
      img.src = src;
    }
    // Cảnh vừa dùng nằm cuối, cảnh lâu không dùng bị bỏ.
    images.delete(src);
    images.set(src, img);
    if (images.size > KEEP_IMAGES) images.delete(images.keys().next().value);
    return img.ready ? img : null;
  }

  const dpr = () => (geo && geo.dpr > 0 ? geo.dpr : 1);
  /** Mép dưới của taskbar, nơi thú đứng, theo pixel màn hình. */
  const ground = () => Math.round((geo.taskbarTop + geo.taskbarHeight) * dpr());

  /** Chỗ đặt dải theo tỉ lệ bề ngang. Bên phải chừa chỗ cho đồng hồ và khay hệ thống. */
  const PLACES = { left: 0.02, center: 0.5, right: 0.81 };

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    // Số nguyên để pixel luôn vuông và nét.
    scale = Math.max(1, Math.floor((g.taskbarHeight * dpr()) / TALLEST));
    const full = Math.max(1, Math.round(g.width * dpr()));
    const h = Math.max(1, Math.round(g.height * dpr()));
    W = Math.max(1, Math.min(STRIP, Math.floor(full / scale)));
    const w = W * scale;
    const at = PLACES[settings.place] ?? PLACES.left;
    const want = at * full - (at === 0.5 ? w / 2 : at > 0.5 ? w : 0);
    left = Math.round(Math.min(Math.max(0, want), full - w));
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.left = `${left / dpr()}px`;
    canvas.style.width = `${w / dpr()}px`;
    canvas.style.height = `${h / dpr()}px`;
    director.resize(W);
    redraw();
  }

  function sprite(name, x, y) {
    ART[name].forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] === ".") continue;
        ctx.fillStyle = COLORS[row[i]];
        ctx.fillRect((x + i) * scale, y + j * scale, scale, scale);
      }
    });
  }

  function box(x, y, w, h, color) {
    ctx.fillStyle = color;
    // Góc bo một ô.
    ctx.fillRect((x + 1) * scale, y, (w - 2) * scale, h * scale);
    ctx.fillRect(x * scale, y + scale, w * scale, (h - 2) * scale);
  }

  function label(text, x, y, size, maxW) {
    ctx.font = `600 ${size * scale}px "Segoe UI", system-ui, sans-serif`;
    ctx.textBaseline = "top";
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(2, 2 * scale);
    ctx.strokeStyle = COLORS.k;
    ctx.strokeText(text, x * scale, y, maxW && maxW * scale);
    ctx.fillStyle = COLORS.w;
    ctx.fillText(text, x * scale, y, maxW && maxW * scale);
  }

  /** Chữ cạnh thú: bên phải, hết chỗ thì sang trái. */
  function beside(text, half) {
    ctx.font = `600 ${9 * scale}px "Segoe UI", system-ui, sans-serif`;
    const w = ctx.measureText(text).width / scale;
    const x = frame.x + half + 6;
    label(text, x + w + 2 <= W ? x : Math.max(1, frame.x - half - 6 - w), ground() - 24 * scale, 9);
  }

  const dates = (pet) => {
    const d = (ts) => new Date(ts).toLocaleDateString(locale, { day: "numeric", month: "numeric" });
    return `${d(pet.born)} – ${d(pet.dead.at)}`;
  };

  const petName = () => ownName() || state.pet?.name || t("nameless");
  const panelFor = (v) => (panelLeft > 0 && state.pet && v.phase !== "egg" ? layout({ x: frame.x, width: W, view: v }) : null);

  function drawPanel(p, v) {
    const y = (up, h) => ground() - (up + h) * scale;
    box(p.left, y(p.up, p.h), p.w, p.h, "rgba(25, 22, 35, 0.88)");
    label(petName(), p.left + 4, y(p.up + p.h - 11, 9), 8, p.w - 8);
    if (!p.info) {
      // Dải hẹp: chỉ còn nút.
    } else if (v.phase === "dead") label(dates(state.pet), p.left + 4, y(p.up + 5, 9), 7, 46);
    else {
      [[v.food, 11], [v.fun, 3]].forEach(([n, up]) => {
        for (let i = 0; i < Life.FULL; i++) sprite(i < n ? "heart" : "empty", p.left + 11 + i * 6, y(p.up + up, 5));
      });
      // Ô màu trước mỗi hàng khớp với màu hình trên nút: cam là no, vàng là vui.
      box(p.left + 4, y(p.up + 11, 5), 5, 5, COLORS.o);
      box(p.left + 4, y(p.up + 3, 5), 5, 5, COLORS.y);
    }
    const icon = { feed: "food", stroke: "smile", cure: "pill", begin: "egg" };
    for (const b of p.buttons) {
      box(b.x, y(b.up, b.h), b.w, b.h, hover === b.act ? "#5b5678" : "#393550");
      const art = ART[icon[b.act]];
      sprite(icon[b.act], b.x + Math.floor((b.w - art[0].length) / 2), y(b.up, b.h) + Math.floor((b.h - art.length) / 2) * scale);
    }
  }

  /** Các bãi đang thấy. Cảnh "bẩn" có sẵn một bãi trong hình (`drawn`), trừ của chó. */
  function piles(v) {
    if (!v.poops || frame.scene !== "teen-dirty" || frame.species === "dog") return poopSpots(v.poops, W);
    const inScene = { x: frame.left + (frame.flip ? FRAME_W - 78 : 66), w: 12, h: 8, drawn: true };
    return [...poopSpots(v.poops - 1, W), inScene];
  }

  let hover = null;

  /** Vẽ nếu có gì khác lần trước. Cảnh chưa tải xong thì giữ nguyên hình cũ. */
  function draw() {
    const v = view();
    const img = image(frame.species, frame.scene);
    if (!img) return;
    const p = panelFor(v);
    const wiggle = v.poops ? Math.floor(performance.now() / 350) % 2 : 0;
    const text = hint(v);
    const key = JSON.stringify([frame.species, frame.scene, frame.frame, frame.left, frame.flip, v, p, hover, text, wiggle, settings.name]);
    if (key === drawn) return;
    drawn = key;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of piles(v)) {
      if (s.drawn) continue;
      sprite("poop", s.x, ground() - s.h * scale);
      ctx.fillStyle = "#96be6e";
      for (let i = 0; i < 3; i++) ctx.fillRect((s.x + 2 + i * 2) * scale, ground() - (s.h + 3 + ((i + wiggle) % 2)) * scale, scale, 2 * scale);
    }
    const top = ground() - FRAME_GROUND * scale;
    ctx.save();
    if (frame.flip) {
      ctx.translate((frame.left + FRAME_W) * scale, 0);
      ctx.scale(-1, 1);
    } else ctx.translate(frame.left * scale, 0);
    ctx.drawImage(img, 0, frame.frame * FRAME_H, FRAME_W, FRAME_H, 0, top, FRAME_W * scale, FRAME_H * scale);
    ctx.restore();
    if (v.critical) {
      const x = Math.round(Math.min(frame.x + 14, W - 12));
      box(x - 2, ground() - 43 * scale, 11, 11, COLORS.r);
      sprite("skull", x, ground() - 41 * scale);
    }
    if (p) drawPanel(p, v);
    else if (text) beside(text, body(v)[0]);
  }

  function hint(v) {
    if (said.left > 0) return said.text;
    if (state.newer) return t("newer");
    if (!state.ready) return "";
    if (!state.pet) return interactive ? t("touch") : t("off");
    // Đang cần chăm mà không bấm được: nói rõ vì sao.
    return !interactive && v.phase === "alive" && (v.food === 0 || v.sick) ? t("off") : "";
  }

  /** Vẽ lại ngay, không chờ nhịp kế tiếp. */
  function redraw() {
    drawn = "";
    if (!running || !geo) return;
    frame = director.step(0, view());
    draw();
  }

  // ---- Vùng nhận click ----------------------------------------------------------

  const body = (v) => BODY[v.phase === "dead" ? "stone" : v.stage];

  /** Các vùng bấm được, theo ô: x từ mép trái dải, up là độ cao của đáy vùng. */
  function targets() {
    const v = view();
    if (!frame || !state.ready || state.newer) return [];
    const [half, h] = body(v);
    // Trứng đang ấp thì bấm không được gì: không chặn click của taskbar.
    const list = state.pet && v.phase === "egg" ? [] : [{ act: "pet", x: frame.x - half, up: 0, w: half * 2, h }];
    if (v.phase === "alive") for (const s of piles(v)) list.unshift({ act: "clean", x: s.x, up: 0, w: s.w, h: s.h + 2 });
    const p = panelFor(v);
    if (p) list.unshift(...p.buttons, { act: "panel", x: p.left, up: p.up, w: p.w, h: p.h });
    return list;
  }

  const thingAt = ({ x, up }) => targets().find((r) => x >= r.x && x < r.x + r.w && up >= r.up && up <= r.up + r.h)?.act ?? null;

  function reportHits(now, force) {
    if (!force && now - hitsAt < HIT_EVERY) return;
    const k = scale / dpr();
    const bottom = geo.taskbarTop + geo.taskbarHeight;
    const rects = interactive
      ? targets()
          .filter((r) => r.act === "pet" || r.act === "clean" || r.act === "panel")
          .map((r) => ({ x: left / dpr() + r.x * k, y: bottom - (r.up + r.h) * k, w: r.w * k, h: r.h * k }))
      : [];
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    hitsAt = now;
    send("hitRegions", rects);
  }

  // ---- Bấm và vuốt ---------------------------------------------------------------

  function openPanel(ms) {
    panelLeft = ms;
    director.settle(ms > 0);
  }

  function begin() {
    save.change("begin", { species: wanted(), seed: Math.floor(Math.random() * 4294967296) });
  }

  const cell = (e) => ({ x: (e.clientX * dpr() - left) / scale, up: (ground() - e.clientY * dpr()) / scale });

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !frame || !geo || !running || !interactive) return;
    const act = thingAt(cell(e));
    if (!act) return;
    if (act === "pet") {
      if (!state.pet) begin();
      else openPanel(panelLeft > 0 ? 0 : PANEL_MS);
    } else if (act === "panel") openPanel(PANEL_MS);
    else {
      if (act === "begin") begin();
      else save.change(act);
      if (panelLeft > 0) openPanel(PANEL_MS);
    }
    schedule(0);
  });

  // turn: điểm bắt đầu lượt rê; dir: chiều của lượt đó; count: số lần đổi chiều.
  const hand = { on: false, turn: 0, dir: 0, count: 0, at: 0 };

  function feelHand(x, over, now) {
    if (!over || !hand.on || now - hand.at > STROKE_GAP) {
      Object.assign(hand, { on: over, turn: x, dir: 0, count: 0, at: now });
      return false;
    }
    const d = x - hand.turn;
    if (Math.sign(d) === hand.dir) {
      hand.turn = x;
      return false;
    }
    if (Math.abs(d) < STROKE) return false;
    if (hand.dir !== 0) hand.count++;
    Object.assign(hand, { turn: x, dir: Math.sign(d), at: now });
    if (hand.count < STROKES) return false;
    hand.on = false;
    return true;
  }

  canvas.addEventListener("pointermove", (e) => {
    if (!frame || !geo || !running || !interactive) return;
    const at = cell(e);
    const act = thingAt(at);
    canvas.style.cursor = act && act !== "panel" ? "pointer" : "";
    if (act !== hover) {
      hover = act;
      if (panelLeft > 0) redraw();
    }
    const v = view();
    // Đang diễn cảnh vuốt ve thì thôi, đừng bắt diễn lại từ đầu.
    const free = v.phase === "alive" && !frame.scene.endsWith("-pet");
    if (feelHand(at.x, act === "pet" && free, performance.now())) save.change("stroke");
  });
  canvas.addEventListener("pointerleave", () => {
    hover = null;
    hand.on = false;
  });

  // ---- Nhịp ----------------------------------------------------------------------

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    // Máy vừa ngủ dậy hay timer bị bóp: hình không nhảy cóc (giờ của thú tính riêng).
    const dt = Math.min(500, Math.max(0, now - last));
    last = now;
    if (panelLeft > 0) {
      panelLeft = hover ? PANEL_MS : Math.max(0, panelLeft - dt);
      if (panelLeft === 0) director.settle(false);
    }
    said.left = Math.max(0, said.left - dt);
    if (now - synced >= (state.ready ? SYNC_EVERY : 1000)) {
      synced = now;
      save.sync();
    }
    // Cảnh kế tiếp chưa tải xong thì đợi, để không mất khung đầu.
    const loaded = !frame || image(frame.species, frame.scene);
    frame = director.step(loaded ? dt : 0, view());
    draw();
    reportHits(now, false);
    schedule(frame.still && !panelLeft && !said.left ? 500 : frame.delay);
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
    hover = null;
    hand.on = false;
    openPanel(0);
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
      case "storageResult":
        save.result(m.id, d);
        break;
      case "interactionChanged":
        interactive = !!d.enabled;
        if (!interactive) openPanel(0);
        if (geo) reportHits(performance.now(), true);
        redraw();
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
})();
