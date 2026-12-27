// Nối xưởng in với host (postMessage thô, spec mục 9), dựng sẵn các hình đứng yên và nhận kéo thả.
(function () {
  "use strict";
  const P = globalThis.PressPuzzle;
  const F = globalThis.PressForme;
  const S = globalThis.PressShow;
  const WORDS = globalThis.PressWords;

  /** 25 hình/giây khi có gì động, nhanh hơn lúc kéo; đứng yên thì chỉ ngó đồng hồ. */
  const TICK = 40;
  const TICK_DRAG = 16;
  const TICK_STILL = 500;
  const SYNC_EVERY = 30_000;
  const MIN_TEXT = 11;
  /** Nhúc nhích dưới chừng này (px) là bấm chọn, không phải kéo. */
  const CLICK_SLOP = 4;
  const PULL_LOST = 6000;
  const PLACES = { left: 0.02, center: 0.5, right: 0.81 };
  const PAD = 6; // chừa quanh hình con chữ cho dấu mũ và lúc nghiêng

  const TEXT = {
    vi: { days: "ngày", off: "Bật cho phép click", won: "Mai có chữ mới", best: "Kỷ lục", total: "Đã giải", blind: "Chữ hôm nay" },
    en: { days: "days", off: "Turn on clicks", won: "New word tomorrow", best: "Best", total: "Solved", blind: "Today's word" },
  };

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");

  let settings = {};
  let geo = null;
  let locale = "vi";
  let interactive = false;
  let running = false;
  let ready = false;
  let timer = null;
  let last = 0;
  let synced = -Infinity;
  let state = P.fresh();
  let old = state; // trạng thái trước lần in, còn hiện cho tới khi bản in lộ ra
  let day = P.dayOf(Date.now());
  let L = null;
  let puzzle = null;
  let k = 1;
  let left = 0;
  let art = new Map();
  let panel = null;
  let built = "";
  let drawn = "";
  let hits = "[]";
  let hover = false;
  let drag = null; // { k, x, grab, from, moved }
  let picked = null; // ô đang được chọn bằng cách bấm
  let touched = false; // đã xếp lại từ lần in trước
  let pulling = 0;

  const show = S.createShow({ rnd: Math.random });

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }
  const t = (key) => (String(locale).startsWith("vi") ? TEXT.vi : TEXT.en)[key];
  const lang = () => (settings.lang === "en" ? "en" : "vi");
  const stock = () => (F.STOCK[settings.stock] ? settings.stock : "cream");
  const round = (s = state) => P.roundOf(s, day, lang(), WORDS);

  const save = globalThis.PressSave.createSave({
    send,
    now: () => Date.now(),
    log: (text) => send("log", [`đố chữ: ${text}`]),
    onChange(next, { name, changed, busy }) {
      if (name === "pull") {
        pulling = 0;
        if (changed) {
          old = state;
          state = next;
          const r = round();
          show.print(r.order, r.locked, r.won);
          touched = false;
          picked = null;
        } else state = next;
      } else if (!busy && !drag && !pulling && !show.printing) state = next;
      ready = true;
      fit();
      schedule(0);
    },
  });

  // ---- Kích thước và các hình dựng sẵn ----------------------------------------------

  const dpr = () => (geo && geo.dpr > 0 ? geo.dpr : 1);

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    puzzle = P.puzzleOf(day, lang(), WORDS);
    L = F.layout(puzzle.letters.length, puzzle.split);
    const full = Math.max(1, Math.round(g.width * dpr()));
    // Đoạn hẹp thì thu nhỏ cả xưởng, không cắt mất chữ.
    const h = Math.max(1, Math.round(Math.min(g.taskbarHeight * dpr(), (full / L.width) * F.H)));
    k = h / F.H;
    const w = Math.min(full, Math.max(1, Math.round(L.width * k)));
    const at = PLACES[settings.place] ?? PLACES.left;
    left = Math.round(Math.min(Math.max(0, at * full - (at === 0.5 ? w / 2 : at > 0.5 ? w : 0)), full - w));
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.left = `${left / dpr()}px`;
    canvas.style.top = `${g.taskbarTop + (g.taskbarHeight - h / dpr()) / 2}px`;
    canvas.style.width = `${w / dpr()}px`;
    canvas.style.height = `${h / dpr()}px`;
    const key = JSON.stringify([w, h, day, lang(), stock(), !!settings.mirror]);
    if (key !== built) {
      built = key;
      art = new Map();
      panel = picture(w, h, (x) => F.paintPanel(x, L, stock()));
      drag = null;
      picked = null;
      show.cancel();
      show.place(L, round().order);
    }
    redraw();
  }

  /** Sang ngày mới, hay ván vừa đọc từ đĩa khác ván đang bày. */
  function fit() {
    const today = P.dayOf(Date.now());
    if (today === day || show.printing || (pulling && Date.now() - pulling < PULL_LOST)) return;
    day = today;
    touched = false;
    applyGeometry(geo);
  }

  function picture(w, h, paint) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const x = c.getContext("2d");
    x.setTransform(k, 0, 0, k, 0, 0);
    paint(x);
    return c;
  }

  function sprite(key, paint) {
    let c = art.get(key);
    if (!c) {
      const w = F.CELL + PAD * 2;
      c = picture(Math.ceil(w * k), Math.ceil((F.H + PAD * 2) * k), (x) => {
        x.translate(w / 2, PAD);
        paint(x);
      });
      art.set(key, c);
    }
    return c;
  }

  function put(c, x, y, tilt) {
    const half = (F.CELL / 2 + PAD) * k;
    // Đứng yên thì khớp điểm ảnh cho nét, nghiêng thì thôi.
    if (!tilt) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(c, Math.round(x * k - half), Math.round((y - PAD) * k));
    } else {
      ctx.setTransform(Math.cos(tilt), Math.sin(tilt), -Math.sin(tilt), Math.cos(tilt), x * k, (y + 24) * k);
      ctx.drawImage(c, -half, -(24 + PAD) * k);
    }
    ctx.setTransform(k, 0, 0, k, 0, 0);
  }

  const look = (i) => ({ ch: puzzle.letters[i], metal: F.isMetal(i, day), seed: day + i, mirror: !!settings.mirror });
  const pictures = {
    block: (i, inked, x, y, tilt) => put(sprite(`b${i}${inked}`, (c) => F.paintBlock(c, { ...look(i), inked })), x, y, tilt),
    // Hình in nằm trong vùng cắt của tờ giấy; tờ hỏng còn đang bay thì phải theo tờ giấy, nên không khớp điểm ảnh.
    print(i, kind, x) {
      const c = sprite(`p${i}${kind}`, (g) => F.paintPrint(g, { ...look(i), kind }));
      ctx.drawImage(c, x - F.CELL / 2 - PAD, -PAD, c.width / k, c.height / k);
    },
  };

  // ---- Vẽ ----------------------------------------------------------------------------

  function note(r) {
    if (r.won && show.revealed) {
      if (hover) return `${t("best")} ${state.best} ${t("total")} ${state.total}`;
      return t("won");
    }
    if (!interactive) return t("off");
    return settings.hint === false ? t("blind") : puzzle.hint;
  }

  /** 6 ngày gần nhất, hôm nay ở bên phải. */
  function week(s) {
    return Array.from({ length: F.PEGS }, (_, i) => s.history.find((h) => h.day === day - (F.PEGS - 1 - i))?.pulls ?? 0);
  }

  function view() {
    const r = round();
    return {
      L, order: r.order, won: r.won && show.revealed, stock: stock(), drag, interactive,
      locked: show.revealed ? r.locked : round(old).locked,
      picked, hinting: !r.won && !touched,
      ready: touched && interactive && !r.won && !show.printing,
    };
  }

  function draw(f, v) {
    const shown = show.revealed ? state : old;
    const r = round();
    const text = note(r);
    const key = f.still ? JSON.stringify([built, text, r, picked, v.ready, shown.streak, shown.history, f.pose]) : "";
    if (key && key === drawn) return;
    drawn = key;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(panel, 0, 0);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const c = F.STOCK[v.stock];
    // Đoạn quá hẹp thì chữ nhỏ theo, không đè ra ngoài.
    const min = Math.min(17.5, (MIN_TEXT * dpr()) / k);
    const streak = P.streakAt(shown, day);
    F.paintLine(ctx, { sheets: week(shown), streak, today: shown.last === day, sway: f.sway, drop: f.drop }, c, t("days"), min);
    F.paintFist(ctx, L.hint + 12, F.H / 2, f.nudge, c);
    F.paintNote(ctx, text, L.hint + 27, F.HINT - 32, c.ink, min);
    ctx.save();
    F.box(ctx, 0.5, 0.5, L.width - 1, F.H - 1, 2.5);
    ctx.clip();
    S.paint(ctx, f, v, pictures);
    ctx.restore();
  }

  /** Vẽ lại ngay, không chờ nhịp kế tiếp. */
  function redraw() {
    drawn = "";
    if (!geo || !L) return;
    const v = view();
    draw(show.step(0, v), v);
  }

  // ---- Kéo, bấm ------------------------------------------------------------------------

  const toU = (e) => ({ x: (e.clientX * dpr() - left) / k, y: ((e.clientY - parseFloat(canvas.style.top)) * dpr()) / k });
  const inBed = (p) => p.x >= L.bed && p.x < L.shop && p.y >= 0 && p.y <= F.H;
  const inShop = (p) => p.x >= L.shop && p.x <= L.width && p.y >= 0 && p.y <= F.H;
  const free = () => ready && interactive && running && !show.printing && !(pulling && Date.now() - pulling < PULL_LOST);

  function nearest(x) {
    let best = 0;
    L.slots.forEach((s, i) => {
      if (Math.abs(s - x) < Math.abs(L.slots[best] - x)) best = i;
    });
    return best;
  }

  /** Đổi chỗ hai ô rồi lưu ngay. */
  function swap(from, to) {
    const before = round();
    const after = P.swap(before, from, to);
    if (after === before) return false;
    state = P.arrange(state, after, lang());
    touched = true;
    return true;
  }

  function keep() {
    const mine = round();
    const code = lang();
    const on = day;
    save.act("arrange", (s) => {
      const theirs = P.roundOf(s, on, code, WORDS);
      // Bản kia đã in thêm thì bản của ta cũ rồi.
      if (theirs.won || theirs.pulls > mine.pulls || theirs.word !== mine.word) return s;
      return P.arrange(s, { ...theirs, order: mine.order }, code);
    });
  }

  function pull() {
    const code = lang();
    const on = day;
    pulling = Date.now();
    save.act("pull", (s) => P.pull(s, on, code, WORDS));
  }

  function reportHits() {
    let rects = [];
    if (interactive && geo && L) {
      const u = k / dpr();
      // Giải xong rồi thì chỉ còn chú thợ nhận chuột, phần còn lại trả cho taskbar.
      const from = round().won && !show.printing ? L.shop : L.bed;
      rects = [{ x: left / dpr() + from * u, y: parseFloat(canvas.style.top), w: (L.width - from) * u, h: F.H * u }];
    }
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    send("hitRegions", rects);
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !L || !free()) return;
    const p = toU(e);
    const r = round();
    if (inShop(p)) {
      if (r.won) show.poke("cheer");
      else pull();
      schedule(0);
      return;
    }
    if (!inBed(p) || r.won) return;
    const slot = nearest(p.x);
    if (r.locked.includes(slot)) return;
    if (picked !== null && picked !== slot) {
      swap(picked, slot);
      picked = null;
      keep();
      schedule(0);
      return;
    }
    canvas.setPointerCapture?.(e.pointerId);
    drag = { k: r.order[slot], x: L.slots[slot], grab: p.x - L.slots[slot], start: e.clientX, moved: false, changed: false };
    schedule(0);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!L || !running || !interactive) return;
    const p = toU(e);
    const r = round();
    if (drag) {
      if (Math.abs(e.clientX - drag.start) > CLICK_SLOP) drag.moved = true;
      if (!drag.moved) return;
      const half = F.CELL / 2;
      drag.x = Math.min(L.shop - half, Math.max(L.bed + half, p.x - drag.grab));
      if (swap(r.order.indexOf(drag.k), nearest(drag.x))) drag.changed = true;
      return;
    }
    const over = inShop(p);
    const grabbable = !r.won && inBed(p) && !r.locked.includes(nearest(p.x));
    canvas.style.cursor = !free() ? "" : over ? "pointer" : grabbable ? "grab" : "";
    if (over !== hover) {
      hover = over;
      schedule(0);
    }
  });

  canvas.addEventListener("pointerup", () => {
    if (!drag) return;
    const { moved, changed, k: i } = drag;
    drag = null;
    if (!moved) {
      const slot = round().order.indexOf(i);
      picked = picked === slot ? null : slot;
    } else {
      picked = null;
      if (changed) keep();
    }
    schedule(0);
  });
  for (const type of ["pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(type, () => {
      if (!drag) return;
      const { changed } = drag;
      drag = null;
      if (changed) keep();
      schedule(0);
    });
  }
  canvas.addEventListener("pointerleave", () => {
    hover = false;
    schedule(0);
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // ---- Nhịp ------------------------------------------------------------------------------

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    // Máy vừa ngủ dậy hay timer bị bóp: hình không nhảy cóc.
    const dt = Math.min(200, Math.max(0, now - last));
    last = now;
    if (!drag) fit();
    if (now - synced >= (ready ? SYNC_EVERY : 1000) && !drag) {
      synced = now;
      save.sync();
    }
    const v = view();
    const f = show.step(dt, v);
    draw(f, v);
    reportHits();
    schedule(drag ? TICK_DRAG : f.still ? TICK_STILL : TICK);
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = running ? setTimeout(tick, ms) : null;
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    synced = -Infinity; // chạy lại thì đọc lại ngay
    schedule(0);
  }

  function stop() {
    if (drag?.changed) keep();
    running = false;
    clearTimeout(timer);
    timer = null;
    drag = null;
    picked = null;
    hover = false;
  }

  /** Chữ nằm trong gói; nạp xong thì dựng lại hình, vì lần vẽ đầu có thể dùng nhầm chữ của máy. */
  function loadFonts() {
    const faces = document.fonts;
    if (!faces?.load) return;
    const sample = "AĐẾàặ1";
    Promise.all([`400 20px ${F.WOOD}`, `900 20px ${F.METAL}`, `700 20px ${F.SMALL}`].map((f) => faces.load(f, sample)))
      .then(() => {
        art = new Map();
        redraw();
      })
      .catch((e) => send("log", [`đố chữ: không nạp được chữ: ${e}`]));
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
        loadFonts();
        send("ready");
        start();
        break;
      case "settingsChanged":
        if (drag?.changed) keep();
        settings = d.settings || {};
        applyGeometry(geo);
        schedule(0);
        break;
      case "resize":
        applyGeometry(d.geometry);
        if (geo) reportHits();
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
        if (!interactive) {
          if (drag?.changed) keep();
          drag = null;
          picked = null;
          hover = false;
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
