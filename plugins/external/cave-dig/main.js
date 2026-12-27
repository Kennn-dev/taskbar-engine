// Nối cuộc khai quật với host (postMessage thô, spec mục 9): nhịp vẽ, chuột, các chặng của một cổ vật.
(function () {
  "use strict";
  const Dig = globalThis.CaveDig;
  const { byId, pieces } = globalThis.CaveFinds;
  const { createCave, NICHE, SLAB } = globalThis.CaveScene;
  const { createTroupe } = globalThis.CaveTroupe;
  const { createSave } = globalThis.CaveSave;
  const { H } = Dig;

  /** Đang đào, đang có bụi hay mảnh bay: 30 hình/giây. Chỉ có hình đi lại: 14. */
  const FAST = 33;
  const CALM = 71;
  const MIN_W = NICHE + SLAB + Dig.MIN_COLS;
  const MAX_W = NICHE + SLAB + Dig.MAX_COLS;
  const MAX_DUST = 170;
  const MIN_TEXT = 11;
  const SAVE_AFTER = 1200;
  /** Các chặng sau khi ghép xong, tính bằng giây. */
  const CRUMBLE = 1.9;
  const FEAST = 12;
  const FILL = 2.6;

  const TEXT = {
    vi: { off: "Bật click để đào", newer: "Cần bản plugin mới hơn", unsaved: "Chưa lưu được", chip: "Mẻ rồi! Quét nhẹ thôi", free: "Một mảnh! Kéo sang phiến đá", start: "Kéo để quét, bấm để cuốc", unknown: "Chưa tìm thấy", back: "Bấm để quay lại hố đào" },
    en: { off: "Turn on clicks to dig", newer: "Needs a newer plugin", unsaved: "Couldn't save", chip: "Chipped! Brush gently", free: "A fragment! Drag it to the slab", start: "Drag to brush, click to pick", unknown: "Not found yet", back: "Click to go back to the dig" },
  };

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const cave = createCave(() => document.createElement("canvas"));
  const troupe = createTroupe();

  let geo = null;
  let settings = {};
  let locale = "vi";
  let interactive = false;
  let running = false;
  let timer = null;
  let last = 0;
  let t = 0;
  let unit = 1; // CSS px mỗi ô
  let W = 0;
  let museum = {};
  let latest = null;
  let site = null;
  let newer = false;
  let phase = "dig";
  let t0 = 0; // giây kể từ đầu chặng
  let whole = 0;
  let dust = [];
  let hands = [];
  let flying = []; // mảnh tự bay về phiến đá: { i, x, y, u }
  let grab = null; // { mode: "brush" | "piece" | "ui", ... }
  let mouse = null;
  let bend = 0;
  let hit = 0;
  let note = null;
  let open = false;
  let page = 0;
  let hintIn = 5;
  let dirtyAt = 0;
  let hits = "[]";

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const lang = () => (String(locale).startsWith("vi") ? "vi" : "en");
  const words = () => TEXT[lang()];
  const cols = () => Math.round(cave.digW);
  const seed = () => Math.floor(Math.random() * 4294967296);
  const slab = () => {
    const s = cave.slab();
    return { x: s.x - NICHE, y: s.y };
  };
  function say(text, x = NICHE + cave.digW / 2, y = 16, left = 3) {
    note = { text, x, y, left };
  }

  const save = createSave({
    send,
    now: () => Date.now(),
    log(text) {
      send("log", [`khảo cổ: ${text}`]);
      if (geo) say(words().unsaved);
    },
    onMuseum: (m) => (museum = m),
    onLoad(got) {
      if (got.newer) {
        newer = true;
        site = null;
        reportHits();
        return;
      }
      museum = got.museum || {};
      site = got.site || null;
      if (geo) settle();
      reportHits();
    },
  });

  function put() {
    dirtyAt = 0;
    if (site && !newer) save.put({ museum, site });
  }

  function newest() {
    latest = Object.entries(museum).sort((a, b) => b[1].first - a[1].first)[0]?.[0] ?? null;
  }

  /** Có bản lưu và có kích thước rồi: dựng hố đào cho khớp bề ngang. */
  function settle() {
    if (!site) {
      site = Dig.newSite({ seed: seed(), cols: cols(), find: Dig.nextFind(museum, Math.random, null), first: true });
      if (interactive) say(words().start, undefined, undefined, 6);
      put();
    } else site = Dig.refit(site, cols());
    if (!latest || !museum[latest]) newest();
    troupe.clear();
    whole = 0;
    flying = [];
    enter(site.state === "whole" ? "crumble" : "dig");
    cave.soil(site);
  }

  function applyGeometry(g) {
    if (!g || !(g.taskbarHeight > 0) || !(g.width > 0)) return;
    geo = g;
    const tall = g.taskbarHeight / H;
    // Dải hẹp quá thì thu nhỏ cả cảnh, rộng quá thì chỉ dùng phần bên trái.
    unit = Math.min(tall, g.width / MIN_W);
    W = Math.floor(clamp(g.width / unit, MIN_W, MAX_W));
    const dpr = g.dpr > 0 ? g.dpr : 1;
    const w = Math.max(1, Math.round(W * unit * dpr));
    const h = Math.max(1, Math.round(H * unit * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.top = `${g.taskbarTop + g.taskbarHeight - H * unit}px`;
    canvas.style.width = `${W * unit}px`;
    canvas.style.height = `${H * unit}px`;
    const before = `${cave.digW}`;
    cave.layout(W, canvas.height / H);
    if (site) {
      if (before !== `${cave.digW}`) settle();
      else cave.soil(site);
    }
    page = 0;
    reportHits();
    draw();
  }

  function enter(next) {
    phase = next;
    t0 = 0;
  }

  // ---- Bụi và dấu tay ----------------------------------------------------------------

  const SOILS = [["#4a3022", "#7e4526"], ["#a4512a", "#744028"], ["#4b2e23", "#33221c"]];
  function puff(x, y, n, force = 1) {
    const colors = SOILS[Dig.LAYERS.findIndex((l) => y < l.to)] ?? SOILS[2];
    for (let i = 0; i < n && dust.length < MAX_DUST; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (6 + Math.random() * 22) * force;
      dust.push({ x: x + Math.cos(a) * 3, y: y + Math.sin(a) * 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 14 * force, r: 0.35 + Math.random() * 0.65, left: 0.5 + Math.random() * 0.6, color: colors[i % 2] });
    }
  }

  function stepDust(dt) {
    for (const p of dust) {
      p.left -= dt;
      p.vy += 95 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y > 30.5) {
        p.y = 30.5;
        p.vy *= -0.25;
        p.vx *= 0.6;
      }
    }
    dust = dust.filter((p) => p.left > 0);
  }

  // ---- Đào ---------------------------------------------------------------------------

  function dugUp({ moved, freed }, x, y) {
    if (moved > 0.4) puff(x, y, Math.min(9, 1 + moved * 0.7));
    for (const i of freed) {
      const f = site.frags[i];
      f.pop = 1;
      puff(f.x, f.y, 26, 1.7);
      troupe.gather(f.x, cave.digW);
      if (site.frags.filter((g) => g.state > 0).length === 1) say(words().free);
    }
    if (freed.length) put();
    else if (moved > 0) dirtyAt ||= Date.now();
  }

  function strike(x, y) {
    hit = 1;
    const r = Dig.pick(site, x, y, settings.soil);
    cave.soil(site, x - 9, x + 9);
    troupe.spook(x);
    dugUp(r, x, y);
    if (r.moved > 0.4) puff(x, y, 14, 1.5);
    if (r.chipped >= 0) say(words().chip, NICHE + x, 5);
  }

  function place(i, x, y) {
    const r = Dig.drop(site, i, x, y, slab());
    if (r.fitted) {
      const p = pieces(site.find)[i];
      const at = slab();
      for (let k = 0; k < 14 && dust.length < MAX_DUST; k++) dust.push({ x: at.x + p.cx + (Math.random() - 0.5) * p.hw * 2, y: at.y + p.cy + (Math.random() - 0.5) * p.hh * 2, vx: (Math.random() - 0.5) * 34, vy: -Math.random() * 34, r: 0.5, left: 0.5, color: "#fff3d2" });
      put();
    }
    if (r.done) {
      whole = 0.01;
      const f = byId[site.find];
      say(`${f.name[lang()]} · ${f.age[lang()]}`, NICHE + cave.digW / 2, 9, 3);
      enter("crumble");
      for (let k = 0; k < 3; k++) hands.push({ x: NICHE + cave.digW - 14 - k * 17, y: 9 + (k % 2) * 7, turn: (Math.random() - 0.5) * 0.7, size: 1, t: -k * 0.25, left: 7 });
    }
  }

  /** Đất còn lại rã xuống hết, để lộ cả vách. */
  function crumble(dt) {
    const { soil } = site;
    const w = site.cols;
    for (let i = 0; i < soil.length; i++) if (soil[i] > 0) soil[i] = Math.max(0, soil[i] - dt * (0.35 + Math.random() * 1.1));
    for (let k = 0; k < 5; k++) puff(Math.random() * w, Math.random() * 26, 2, 0.8);
    cave.soil(site);
  }

  function advance(dt) {
    t0 += dt;
    if (whole > 0) whole = Math.min(1, whole + dt * 1.6);
    if (phase === "crumble") {
      crumble(dt);
      if (t0 > CRUMBLE) {
        site.soil.fill(0);
        cave.soil(site);
        troupe.feast(byId[site.find].cast, cave.digW, cave.digW);
        enter("feast");
      }
    } else if (phase === "feast" && t0 > FEAST) {
      const at = slab();
      const xs = byId[site.find].outline.map((p) => Math.abs(p[0]));
      troupe.haul(at.x, at.y + 7, -NICHE / 2 + 2, Math.max(...xs));
      enter("haul");
    } else if (phase === "fill") {
      const u = t0 / FILL;
      // Đất mới tràn từ trái sang phải, dốc như cát đổ.
      cave.soil(site, 0, cave.digW, u >= 1 ? null : (x) => (u * 1.7 - x / cave.digW) * 1.5);
      if (u < 1) puff(clamp(u * 1.5 * cave.digW, 0, cave.digW) - Math.random() * 40, 6 + Math.random() * 14, 3);
      else enter("dig");
    }
  }

  function delivered() {
    museum = Dig.toMuseum(museum, site, Date.now());
    latest = site.find;
    for (let k = 0; k < 16; k++) dust.push({ x: -13 + (Math.random() - 0.5) * 16, y: 13 + (Math.random() - 0.5) * 12, vx: (Math.random() - 0.5) * 30, vy: -Math.random() * 30, r: 0.5, left: 0.7, color: "#ffdf9a" });
    site = Dig.newSite({ seed: seed(), cols: cols(), find: Dig.nextFind(museum, Math.random, site.find) });
    whole = 0;
    enter("fill");
    put();
  }

  // ---- Vẽ ----------------------------------------------------------------------------

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const scale = canvas.height / H;
    const size = Math.max(9, MIN_TEXT / unit);
    if (!site) {
      if (newer) {
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        cave.plate(ctx, words().newer, W / 2, H / 2, size);
      }
      return;
    }
    // Mảnh đang tự bay thì mượn tạm chỗ của nó để vẽ.
    const back = flying.map((f) => {
      const g = site.frags[f.i];
      const old = [g, g.x, g.y];
      const e = f.u * f.u * (3 - 2 * f.u);
      g.x = f.x + (f.tx - f.x) * e;
      g.y = f.y + (f.ty - f.y) * e - Math.sin(e * Math.PI) * 4;
      return old;
    });
    let tag = note;
    const hover = open && mouse ? cave.shelf(page).list.find((it) => Math.abs(it.x - mouse.x) < it.w / 2) : null;
    if (open) {
      tag = null;
      if (hover) {
        const own = museum[hover.id];
        const f = byId[hover.id];
        tag = { text: own ? `${f.name[lang()]} · ${f.age[lang()]}${own.n > 1 ? ` · ×${own.n}` : ""}` : words().unknown, x: hover.x, y: 16, beside: hover.w };
      } else if (mouse && mouse.x < NICHE) tag = { text: words().back, x: NICHE / 2, y: 16, beside: NICHE };
    }
    const digging = mouse && !open && phase === "dig" && mouse.x > NICHE && mouse.x < W - SLAB && grab?.mode !== "piece" && !(grab === null && overPiece());
    cave.frame(ctx, {
      scale, site, phase, t0, t, whole, museum, latest, dust, open, page, hands: hands.filter((h) => h.t > 0),
      actors: troupe.actors, shafts: troupe.shafts, cargo: troupe.cargo,
      held: grab?.mode === "piece" ? grab.i : flying[0]?.i ?? -1,
      hover: hover?.id ?? null, nicheHot: !!mouse && mouse.x < NICHE,
      note: tag, noteSize: size,
      tool: digging && interactive ? { x: mouse.x, y: mouse.y, bend, hit } : null,
    });
    for (const [g, x, y] of back) Object.assign(g, { x, y });
    canvas.style.cursor = !mouse || !interactive ? "" : digging ? "none" : grab?.mode === "piece" ? "grabbing" : mouse.x < NICHE ? "pointer" : overPiece() ? "grab" : "";
  }

  const overPiece = () => (mouse && site && phase === "dig" && !open ? Dig.looseAt(site, mouse.x - NICHE, mouse.y) >= 0 : false);

  // ---- Chuột -------------------------------------------------------------------------

  const spot = (e) => {
    const top = geo.taskbarTop + geo.taskbarHeight - H * unit;
    return { x: e.clientX / unit, y: (e.clientY - top) / unit };
  };
  const live = () => geo && running && interactive && site;

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !live()) return;
    try {
      canvas.setPointerCapture?.(e.pointerId);
    } catch {
      // con trỏ vừa mất: vẫn làm tiếp với sự kiện thường
    }
    mouse = spot(e);
    const from = { x: mouse.x, y: mouse.y, x0: mouse.x, y0: mouse.y, at: performance.now(), far: 0 };
    if (open || mouse.x < NICHE) grab = { mode: "ui", ...from };
    else if (phase === "dig") {
      const i = Dig.looseAt(site, mouse.x - NICHE, mouse.y);
      if (i >= 0 && !flying.some((f) => f.i === i)) grab = { mode: "piece", i, dx: site.frags[i].x + NICHE - mouse.x, dy: site.frags[i].y - mouse.y, ...from };
      else if (mouse.x < W - SLAB) grab = { mode: "brush", ...from };
    }
    wake();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!live()) return;
    const p = spot(e);
    if (mouse) bend = clamp(bend + (p.x - mouse.x) * 0.16, -1.6, 1.6);
    mouse = p;
    if (grab) {
      grab.far = Math.max(grab.far, Math.hypot(p.x - grab.x0, p.y - grab.y0));
      if (grab.mode === "brush" && grab.far > 1.6 && phase === "dig") {
        const [x0, x1] = [grab.x - NICHE, p.x - NICHE];
        const r = Dig.brush(site, x0, grab.y, x1, p.y, settings.soil);
        cave.soil(site, Math.min(x0, x1) - 7, Math.max(x0, x1) + 7);
        troupe.spook(x1);
        dugUp(r, x1, p.y);
        Object.assign(grab, { x: p.x, y: p.y });
      } else if (grab.mode === "piece") {
        const f = site.frags[grab.i];
        f.x = p.x + grab.dx - NICHE;
        f.y = p.y + grab.dy;
        f.turn *= 0.8; // cầm lên thì xoay dần cho ngay
      }
    }
    wake();
  });

  function release() {
    const g = grab;
    grab = null;
    if (!g || !live()) return;
    if (g.mode === "ui") press(g);
    else if (g.mode === "brush" && g.far <= 1.6 && phase === "dig") strike(g.x0 - NICHE, g.y0);
    else if (g.mode === "piece" && site.frags[g.i]?.state === 1) {
      const f = site.frags[g.i];
      if (g.far < 2.5) {
        // Chỉ bấm, không kéo: mảnh tự nhảy về chỗ của nó.
        const p = pieces(site.find)[g.i];
        const at = slab();
        flying.push({ i: g.i, x: f.x, y: f.y, tx: at.x + p.cx, ty: at.y + p.cy, u: 0 });
      } else {
        place(g.i, f.x, f.y);
        put();
      }
    }
    wake();
  }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", () => (grab = null));
  canvas.addEventListener("pointerleave", () => {
    if (!grab) mouse = null;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  /** Bấm ngăn bảo tàng: mở, sang trang, rồi đóng. */
  function press(g) {
    if (!open) {
      if (g.x0 < NICHE) [open, page] = [true, 0];
      return;
    }
    const { pages } = cave.shelf(page);
    if (g.x0 < NICHE || page + 1 >= pages) [open, page] = [false, 0];
    else page++;
  }

  function reportHits() {
    const top = geo ? geo.taskbarTop + geo.taskbarHeight - H * unit : 0;
    const rects = geo && interactive && site && !newer ? [{ x: 0, y: top, w: Math.round(W * unit), h: H * unit }] : [];
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    send("hitRegions", rects);
  }

  // ---- Nhịp --------------------------------------------------------------------------

  function hint(dt) {
    hintIn -= dt;
    if (hintIn > 0 || settings.hints === false || phase !== "dig") return;
    hintIn = 4 + Math.random() * 5;
    const hidden = site.frags.filter((f) => f.state === 0 && f.seen < 0.6);
    const f = hidden[Math.floor(Math.random() * hidden.length)];
    if (!f) return;
    for (let i = 0; i < 9; i++) dust.push({ x: f.x + (Math.random() - 0.5) * 9, y: f.y - 5 + Math.random() * 4, vx: (Math.random() - 0.5) * 5, vy: Math.random() * 3, r: 0.55, left: 0.6 + Math.random() * 0.6, color: "#f0c98c" });
  }

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    const dt = clamp((now - last) / 1000, 0, 0.1);
    last = now;
    t += dt;
    save.pump();
    if (site) {
      advance(dt);
      if (troupe.step(dt, { width: cave.digW, life: phase === "dig" ? Number(settings.life ?? 5) || 0 : 0, mouse: mouse && { x: mouse.x - NICHE } }).arrived) delivered();
      stepDust(dt);
      hint(dt);
      for (const f of site.frags) if (f.pop) f.pop = Math.max(0, f.pop - dt * 1.8);
      for (const h of hands) {
        h.t += dt;
        h.left -= dt;
      }
      hands = hands.filter((h) => h.left > 0);
      for (const f of flying) f.u = Math.min(1, f.u + dt * 1.7);
      const landed = flying.filter((f) => f.u >= 1);
      flying = flying.filter((f) => f.u < 1);
      for (const f of landed) place(f.i, f.tx, f.ty);
      if (dirtyAt && Date.now() - dirtyAt > SAVE_AFTER) put();
    }
    bend *= Math.exp(-dt * 9);
    hit = Math.max(0, hit - dt * 5);
    if (note && (note.left -= dt) <= 0) note = null;
    draw();
    const busy = grab || mouse || dust.length || flying.length || phase !== "dig";
    timer = setTimeout(tick, busy ? FAST : CALM);
  }

  /** Chuột vừa động: đừng chờ hết nhịp chậm. */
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
    if (dirtyAt) put();
    running = false;
    clearTimeout(timer);
    timer = null;
    if (grab?.mode === "piece" && site?.frags[grab.i]?.state === 1) Dig.drop(site, grab.i, -99, 16, slab());
    grab = mouse = null;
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
        if (!interactive && geo) say(words().off, undefined, undefined, 6);
        send("ready");
        start();
        break;
      case "settingsChanged":
        settings = d.settings || {};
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
        if (d.name === "cursor" && d.payload && geo && running && site && !interactive && d.payload.inside && Math.abs(d.payload.vx) > 900) troupe.spook(d.payload.x / unit - NICHE);
        break;
      case "storageResult":
        save.result(m.id, d);
        break;
      case "interactionChanged":
        interactive = !!d.enabled;
        if (!interactive) grab = mouse = null;
        if (geo) reportHits();
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  window.addEventListener("unhandledrejection", (e) => send("error", { message: String(e.reason) }));
})();
