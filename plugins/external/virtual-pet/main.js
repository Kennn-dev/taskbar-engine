// Nối thú với host (postMessage thô, spec mục 9), vẽ lên canvas và nhận bấm chuột.
(function () {
  "use strict";
  const Life = globalThis.PetLife;
  const { createDirector, FRAME_W } = globalThis.PetShow;
  const { createSave } = globalThis.PetSave;
  const { ART, COLORS, heartStep, layout, atLeast, poopSpots } = globalThis.PetPanel;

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
  /** Canvas rộng hơn dải của thú chừng này mỗi bên (CSS px), để bảng luôn có chỗ mở cạnh thú. */
  const PANEL_ROOM = 260;
  /** Vùng bấm nhỏ nhất, chữ nhỏ nhất, và tên dài tối đa (CSS px). */
  const MIN_TARGET = 24;
  const MIN_TEXT = 12;
  const NAME_SIZE = 13;
  const NAME_MAX = 110;
  const FONT = '"Segoe UI", system-ui, sans-serif';
  /** Vuốt: mỗi lượt rê dài ít nhất chừng này ô, đổi chiều đủ số lần. */
  const STROKE = 4;
  const STROKES = 2;
  const STROKE_GAP = 1200;
  /** Giữ sẵn vài cảnh gần nhất, không giữ cả bộ. */
  const KEEP_IMAGES = 6;

  const TEXT = {
    vi: { touch: "Chạm vào trứng", hatching: "Đang ấp…", off: "Bật cho phép click", full: "No rồi!", happy: "Vui lắm rồi!", newer: "Cần bản plugin mới hơn", unsaved: "Chưa lưu được!", nameless: "Bé cưng" },
    en: { touch: "Touch the egg", hatching: "Hatching…", off: "Turn on clicks", full: "I'm full!", happy: "So happy!", newer: "Needs a newer plugin", unsaved: "Couldn't save!", nameless: "Little one" },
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
  let inset = 0; // dải của thú bắt đầu ở đâu trong canvas, pixel màn hình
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
    if (done?.act === "begin" && done.ok) {
      panelLeft = 0;
      nudge();
    }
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
    // Đất bên phải của chỗ ở "phải" là khay hệ thống: bảng không mở sang đó.
    const room = Math.round(PANEL_ROOM * dpr());
    const from = Math.max(0, left - room);
    const to = settings.place === "right" ? left + w : Math.min(full, left + w + room);
    inset = left - from;
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    if (canvas.width !== to - from) canvas.width = to - from;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.left = `${from / dpr()}px`;
    canvas.style.width = `${(to - from) / dpr()}px`;
    canvas.style.height = `${h / dpr()}px`;
    director.resize(W);
    redraw();
  }

  /** Vẽ hình với góc trên trái ở (x, y), mỗi điểm `k` pixel màn hình. */
  function sprite(name, x, y, k = scale) {
    ART[name].forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] === ".") continue;
        ctx.fillStyle = COLORS[row[i]];
        ctx.fillRect(x + i * k, y + j * k, k, k);
      }
    });
  }

  /** Ô màu góc bo `r` pixel màn hình. */
  function box(x, y, w, h, r, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x + r, y, w - 2 * r, h);
    ctx.fillRect(x, y + r, w, h - 2 * r);
  }

  const setFont = (size) => (ctx.font = `600 ${size * dpr()}px ${FONT}`);

  /** Bề ngang chữ, CSS px. */
  function widthOf(text, size) {
    setFont(size);
    return ctx.measureText(text).width / dpr();
  }

  /** Chữ dài quá thì cắt bớt, không bóp méo. */
  function shorten(text, size, max) {
    if (widthOf(text, size) <= max) return text;
    const letters = [...text];
    while (letters.length > 1 && widthOf(`${letters.join("")}…`, size) > max) letters.pop();
    return `${letters.join("")}…`;
  }

  /** Chữ có viền, `y` là giữa dòng; toạ độ là pixel màn hình, cỡ chữ là CSS px. */
  function label(text, x, y, size) {
    setFont(size);
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2 * dpr();
    ctx.strokeStyle = COLORS.k;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = COLORS.w;
    ctx.fillText(text, x, y);
  }

  /** Chữ cạnh thú: bên phải, hết chỗ thì sang trái. */
  function beside(text, half) {
    const w = widthOf(text, NAME_SIZE) * dpr();
    const x = inset + (frame.x + half + 6) * scale;
    const fits = x + w + 2 <= canvas.width;
    label(text, fits ? x : Math.max(1, inset + (frame.x - half - 6) * scale - w), ground() - (geo.taskbarHeight * dpr()) / 2, NAME_SIZE);
  }

  const dates = (pet) => {
    const d = (ts) => new Date(ts).toLocaleDateString(locale, { day: "numeric", month: "numeric" });
    return `${d(pet.born)} – ${d(pet.dead.at)}`;
  };

  const petName = () => ownName() || state.pet?.name || t("nameless");

  /** Phần chữ của bảng: tên thú, hoặc hai dòng tên và ngày trên bia. */
  function panelText(v) {
    const lines = [shorten(petName(), NAME_SIZE, NAME_MAX)];
    if (v.phase === "dead") lines.push(dates(state.pet));
    return lines;
  }

  /** Bảng đang mở, theo CSS px tính từ mép trái canvas. */
  function panelFor(v) {
    if (panelLeft <= 0 || !state.pet || v.phase === "egg") return null;
    const k = scale / dpr();
    const lines = panelText(v);
    return {
      ...layout({
        x: inset / dpr() + frame.x * k,
        width: canvas.width / dpr(),
        bar: geo.taskbarHeight,
        unit: Math.max(1, Math.round(2 * dpr())) / dpr(),
        nameW: Math.ceil(Math.max(widthOf(lines[0], NAME_SIZE), lines[1] ? widthOf(lines[1], MIN_TEXT) : 0)),
        view: v,
        clear: (body(v)[0] + 4) * k,
      }),
      lines,
    };
  }

  function drawPanel(p, v) {
    // Làm tròn về pixel màn hình để hình luôn nét.
    const px = (n) => Math.round(n * dpr());
    const y = (up) => ground() - px(up);
    const round = Math.max(1, px(1.5));
    const middle = y(p.up + p.h / 2);
    box(px(p.left), y(p.up + p.h), px(p.w), px(p.h), round, "rgba(25, 22, 35, 0.94)");
    if (said.left > 0 && (p.name || p.hearts)) {
      // Lời thú nói thay chỗ tên và tim, để nút không xê dịch.
      const x = (p.name ?? p.hearts).x;
      label(shorten(said.text, MIN_TEXT, p.buttons[0].x - x - 2), px(x), middle, MIN_TEXT);
    } else {
      if (p.name) {
        if (p.lines.length === 1) label(p.lines[0], px(p.name.x), middle, NAME_SIZE);
        else {
          label(p.lines[0], px(p.name.x), middle - px(7), NAME_SIZE);
          label(p.lines[1], px(p.name.x), middle + px(7), MIN_TEXT);
        }
      }
      if (p.hearts) {
        const k = Math.max(1, Math.round(2 * dpr()));
        // Ô màu trước mỗi hàng khớp với màu hình trên nút: cam là no, vàng là vui.
        [[v.food, COLORS.o, middle - px(1.5) - 5 * k], [v.fun, COLORS.y, middle + px(1.5)]].forEach(([n, color, top]) => {
          box(px(p.hearts.x), top, 4 * k, 5 * k, k, color);
          for (let i = 0; i < Life.FULL; i++) sprite(i < n ? "heart" : "empty", px(p.hearts.x) + 4 * k + px(3) + i * px(heartStep(k / dpr())), top, k);
        });
      }
    }
    const icon = { feed: "food", stroke: "smile", cure: "pill", begin: "egg" };
    for (const b of p.buttons) {
      const [bx, by, size] = [px(b.x), y(b.up + b.h), px(b.w)];
      box(bx, by, size, size, round, hover === b.act ? "#6a6490" : "#393550");
      const art = ART[icon[b.act]];
      const k = Math.max(1, Math.floor((size * 0.8) / 9));
      sprite(icon[b.act], bx + Math.floor((size - art[0].length * k) / 2), by + Math.floor((size - art.length * k) / 2), k);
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
    const key = JSON.stringify([frame.species, frame.scene, frame.frame, frame.left, frame.flip, v, p, hover, text, wiggle]);
    if (key === drawn) return;
    drawn = key;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Thú và bãi phân vẽ theo ô, tính từ mép trái dải.
    ctx.save();
    ctx.translate(inset, 0);
    for (const s of piles(v)) {
      if (s.drawn) continue;
      sprite("poop", s.x * scale, ground() - s.h * scale);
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
      box((x - 2) * scale, ground() - 43 * scale, 11 * scale, 11 * scale, scale, COLORS.r);
      sprite("skull", x * scale, ground() - 41 * scale);
    }
    ctx.restore();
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

  /** Các vùng bấm được, theo CSS px của instance; vùng đứng trước được ưu tiên. */
  function targets() {
    const v = view();
    if (!frame || !state.ready || state.newer) return [];
    const k = scale / dpr();
    const from = left / dpr();
    const bottom = geo.taskbarTop + geo.taskbarHeight;
    const room = { left: from, right: from + W * k, bottom };
    const strip = (act, x, w, h) => ({ act, ...atLeast({ x: from + x * k, y: bottom - h * k, w: w * k, h: h * k }, MIN_TARGET, room) });
    const [half, h] = body(v);
    const list = [strip("pet", frame.x - half, half * 2, h)];
    if (v.phase === "alive") for (const s of piles(v)) list.unshift(strip("clean", s.x, s.w, s.h + 2));
    const p = panelFor(v);
    if (p) {
      const origin = (left - inset) / dpr();
      const place = (act, r) => ({ act, x: origin + (r.x ?? r.left), y: bottom - r.up - r.h, w: r.w, h: r.h });
      list.unshift(...p.buttons.map((b) => place(b.act, b)), place("panel", p));
    }
    return list;
  }

  const thingAt = (e) => targets().find((r) => e.clientX >= r.x && e.clientX < r.x + r.w && e.clientY >= r.y && e.clientY <= r.y + r.h)?.act ?? null;

  function reportHits(now, force) {
    if (!force && now - hitsAt < HIT_EVERY) return;
    const rects = interactive
      ? targets()
          .filter((r) => r.act === "pet" || r.act === "clean" || r.act === "panel")
          .map(({ x, y, w, h }) => ({ x, y, w, h }))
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

  /** Trứng chưa có gì để chăm, nhưng bấm vào phải có trả lời. */
  function nudge() {
    say(t("hatching"));
    director.happen({ type: "nudged" }, view());
    redraw();
  }

  function begin() {
    save.change("begin", { species: wanted(), seed: Math.floor(Math.random() * 4294967296) });
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !frame || !geo || !running || !interactive) return;
    const act = thingAt(e);
    if (!act) return;
    if (act === "pet") {
      if (!state.pet) begin();
      else if (view().phase === "egg") nudge();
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
    const act = thingAt(e);
    canvas.style.cursor = act && act !== "panel" ? "pointer" : "";
    if (act !== hover) {
      hover = act;
      if (panelLeft > 0) redraw();
    }
    const v = view();
    // Đang diễn cảnh vuốt ve thì thôi, đừng bắt diễn lại từ đầu.
    const free = v.phase === "alive" && !frame.scene.endsWith("-pet");
    if (feelHand((e.clientX * dpr() - left) / scale, act === "pet" && free, performance.now())) save.change("stroke");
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
