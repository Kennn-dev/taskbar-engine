// Nối bản đồ sao với host (postMessage thô, spec mục 9), vẽ lên canvas, nhận bấm để nối sao và xoay trời.
(function () {
  "use strict";
  const S = globalThis.StarSky;
  const G = globalThis.StarGame;
  const E = globalThis.StarEngrave;
  const { FIGURES } = globalThis.StarFigures;

  const H = 32;
  const MIN_WIDTH = 150;
  const CART = 116; // khung tên bên trái, có mặt trăng
  const MID = H / 2;
  /** Lúc yên chỉ vài hình mỗi giây; có gì đang cử động mới vẽ dày hơn. */
  const IDLE = 200;
  const BUSY = 45;
  const SYNC_EVERY = 60_000;
  const REACH = 7.5; // bấm cách sao chừng này vẫn trúng
  const LINK_MS = 380;
  const CARVE_MS = 5200;
  const ALIVE_MS = 4200;
  const ALIVE_EVERY = 24_000;
  const BACK_AFTER = 20_000; // xoay trời xong để yên thì về lại giờ thật
  const PICK_FOR = 15_000;
  const COMET_EVERY = 9 * 60_000;
  const COMET_MS = 2600;
  const PLACES = { left: 0.02, center: 0.5, right: 0.81 };
  const FONT = '"Palatino Linotype", "Book Antiqua", Georgia, "Liberation Serif", serif';

  const TEXT = {
    vi: { signs: "chòm sao", all: "Đủ cả bầu trời", unknown: "Chưa khắc", join: "nối các sao lại", off: "cần bật click", sun: "Mặt trời", sunAt: "chỗ thật hôm nay", lit: "sáng" },
    en: { signs: "found", all: "The whole sky", unknown: "Not engraved", join: "link its stars", off: "turn on clicks", sun: "The Sun", sunAt: "its true place", lit: "lit" },
  };

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const still = document.createElement("canvas"); // nền và mọi thứ đang đứng yên
  const sctx = still.getContext("2d");

  let settings = {};
  let geo = null;
  let locale = "vi";
  let interactive = false;
  let running = false;
  let timer = null;
  let last = 0;
  let clock = 0; // giây kể từ khi chạy, cho mọi cử động
  let synced = -Infinity;
  let state = G.fresh();
  let W = 440;
  let k = 1;
  let left = 0;
  let stillKey = "";
  let hits = "[]";
  let mouse = null;
  let spin = 0; // người dùng xoay trời đi bao xa so với giờ thật, theo u
  let spinTo = null;
  let spinIdle = 0;
  let drag = null; // { x, spin, moved }
  let press = null; // sao đang giữ chuột
  let picked = null; // { id, star, left }
  let miss = null; // { id, a, b, t } nét nối sai, rung rồi tan
  const cutting = []; // { id, edge, a, b, t }
  let carve = null; // { id, t } đang khắc hình
  let alive = null; // { id, t }
  let aliveIn = 6000;
  let comet = null;
  let cometIn = COMET_EVERY / 3;
  let twinkle = [];

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }
  const vi = () => String(locale).startsWith("vi");
  const t = (key) => (vi() ? TEXT.vi : TEXT.en)[key];
  const said = (v) => (vi() ? v.vi : v.en);

  const newSave = () => G.createSave({
    send,
    now: () => performance.now(),
    log: (text) => send("log", [`bản đồ sao: ${text}`]),
    onChange: (next) => {
      state = next;
      stillKey = "";
    },
  });
  let save = newSave();

  // ---- Kích thước và chỗ trên trời ------------------------------------------------------

  const dpr = () => (geo && geo.dpr > 0 ? geo.dpr : 1);
  const cart = () => (W >= 260 ? CART : 30);
  const skyFrom = () => cart() + 4;
  const skyMid = () => (skyFrom() + W - 4) / 2;

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    const h = Math.max(1, Math.round(g.taskbarHeight * dpr()));
    const full = Math.max(1, Math.floor(g.width * dpr()));
    k = h / H;
    const wanted = Math.min(1000, Math.max(300, Number(settings.length) || 440));
    W = Math.max(MIN_WIDTH, Math.min(wanted, Math.floor(full / k)));
    const w = Math.min(full, Math.round(W * k));
    const at = PLACES[settings.place] ?? PLACES.left;
    left = Math.round(Math.min(Math.max(0, at * full - (at === 0.5 ? w / 2 : at > 0.5 ? w : 0)), full - w));
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    for (const c of [canvas, still]) {
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
    }
    canvas.style.left = `${left / dpr()}px`;
    canvas.style.top = `${g.taskbarTop}px`;
    canvas.style.width = `${w / dpr()}px`;
    canvas.style.height = `${h / dpr()}px`;
    stillKey = "";
    draw();
    reportHits();
  }

  const noon = () => S.along(S.starHour(Date.now(), -new Date().getTimezoneOffset()));
  /** Chỗ vẽ của một điểm trên dải trời: tây bên phải, nên giờ trôi thì sao đi sang phải. */
  const placeOf = (along) => skyMid() + S.arc(noon() + spin, along);
  /** Tâm chòm bám đúng pixel, để nét khắc không nhòe khi trôi. */
  const snap = (x) => Math.round(x * k) / k;

  function onSky() {
    const half = (W - skyFrom()) / 2 + 30;
    const here = noon() + spin;
    return S.SIGNS.map((sign) => ({ sign, x: S.arc(here, sign.along) }))
      .filter((o) => Math.abs(o.x) < half)
      .map((o) => ({ sign: o.sign, x: snap(skyMid() + o.x) }));
  }

  const skin = () => {
    const h = new Date().getHours();
    const night = settings.skin === "plate" || (settings.skin !== "paper" && (h >= 18 || h < 6));
    return night ? E.SKINS.plate : E.SKINS.paper;
  };

  // ---- Vẽ --------------------------------------------------------------------------------

  const moving = (id) => alive?.id === id || carve?.id === id;

  function drawSign(c, { sign, x }, look, opt) {
    c.save();
    c.translate(x, MID);
    const have = !!state.found[sign.id];
    let tip = null;
    if (have) tip = E.figure(c, FIGURES[sign.id], look, { px: k, ...opt });
    if (!have || opt?.lines) {
      sign.edges.forEach(([a, b], i) => {
        if (G.linked(state, sign.id, i) && !cutting.some((q) => q.id === sign.id && q.edge === i)) {
          c.globalAlpha = opt?.lines ?? 1;
          E.link(c, sign.stars[a], sign.stars[b], look.hot);
          c.globalAlpha = 1;
        }
      });
    }
    for (const s of sign.extra) E.star(c, s.x, s.y, s.mag + 0.8, look);
    for (const s of sign.stars) E.star(c, s.x, s.y, have ? s.mag + 1.2 : s.mag, look);
    c.restore();
    return tip;
  }

  /** Thước chia độ ở hai mép, đen trắng xen kẽ, trôi cùng bầu trời. */
  function drawScale(c, look) {
    const here = noon() + spin;
    const step = 9;
    c.save();
    c.beginPath();
    c.rect(skyFrom(), 0, W - skyFrom() - 2.4, H);
    c.clip();
    c.fillStyle = look.ink;
    // Số vạch chẵn trên cả vòng trời để chỗ giáp vòng không lệch nhịp.
    const n = Math.round(S.AROUND / step / 2) * 2;
    for (let i = 0; i < n; i++) {
      const x = skyMid() + S.arc(here, (i * S.AROUND) / n);
      if (x < skyFrom() - step || x > W || i % 2) continue;
      c.fillRect(x, 1.6, S.AROUND / n, 1);
      c.fillRect(x, H - 2.6, S.AROUND / n, 1);
    }
    c.restore();
    c.strokeStyle = look.ink;
    c.lineWidth = 0.5;
    c.strokeRect(skyFrom() - 0.2, 1.4, W - skyFrom() - 2, H - 2.8);
    // Chính nam: chòm nào ở đây là đang lên cao nhất.
    c.fillStyle = look.hot;
    for (const [y, d] of [[1.4, 1], [H - 1.4, -1]]) {
      c.beginPath();
      c.moveTo(skyMid() - 2.4, y);
      c.lineTo(skyMid() + 2.4, y);
      c.lineTo(skyMid(), y + d * 3.2);
      c.fill();
    }
  }

  /** Lưới trời: các cung kinh tuyến cong và đường hoàng đạo uốn sóng, nét rất mảnh. */
  function drawGrid(c, look) {
    const here = noon() + spin;
    c.beginPath();
    for (let i = 0; i < 24; i++) {
      const x = skyMid() + S.arc(here, (i * S.AROUND) / 24);
      if (x < skyFrom() - 20 || x > W + 20) continue;
      const bend = ((x - skyMid()) / W) * 14;
      c.moveTo(x, 2.6);
      c.quadraticCurveTo(x + bend, MID, x, H - 2.6);
    }
    c.lineWidth = 0.4;
    c.strokeStyle = look.soft;
    c.globalAlpha = 0.45;
    c.stroke();
    c.beginPath();
    for (let x = skyFrom(); x < W; x += 3) c.lineTo(x, MID - 4 - Math.sin(((here - (x - skyMid())) / S.AROUND) * Math.PI * 2) * 6);
    c.setLineDash([2.4, 1.6]);
    c.stroke();
    c.setLineDash([]);
    c.globalAlpha = 1;
  }

  function drawStill(look, list) {
    const key = `${list.map((o) => `${o.sign.id}${o.x.toFixed(2)}${moving(o.sign.id) ? "*" : ""}`)}|${snap(noon() + spin).toFixed(2)}|${look.ground}|${W}|${k}|${cutting.length}|${JSON.stringify(state.links)}|${G.foundCount(state)}`;
    if (key === stillKey) return;
    stillKey = key;
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, still.width, still.height);
    sctx.setTransform(k, 0, 0, k, 0, 0);
    E.ground(sctx, W, H, look);
    drawScale(sctx, look);
    sctx.save();
    clipSky(sctx);
    drawGrid(sctx, look);
    for (const o of list) if (!moving(o.sign.id)) drawSign(sctx, o, look);
    sctx.restore();
  }

  function clipSky(c) {
    c.beginPath();
    c.rect(skyFrom(), 1.6, W - skyFrom() - 2.4, H - 3.2);
    c.clip();
  }

  function fitText(text, x, y, max, color, weight, style = "") {
    let size = Math.max(12.5, (12 * dpr()) / k);
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = color;
    const set = () => (ctx.font = `${style} ${weight} ${size}px ${FONT}`);
    set();
    const wide = ctx.measureText(text).width;
    if (wide > max) size = Math.max((11 * dpr()) / k, (size * max) / wide);
    set();
    let s = text;
    while (s.length > 1 && ctx.measureText(s).width > max) s = `${s.slice(0, -2)}…`;
    ctx.fillText(s, x, y);
  }

  /** Hai dòng trong khung tên: thứ đang trỏ vào, đang chọn, hoặc trăng đêm nay. */
  function words(list, m) {
    const over = carve ? S.BY_ID.get(carve.id) : picked ? S.BY_ID.get(picked.id) : mouse && signAt(mouse, list);
    if (over) return state.found[over.id] ? [vi() ? over.vi : over.latin, vi() ? over.latin : over.en] : [t("unknown"), t("join")];
    if (mouse && mouse.x >= skyFrom() && Math.abs(mouse.x - placeOf(S.along(m.ra))) < 7) return [said(S.phaseName(m.age)), `${Math.round(m.lit * 100)}% ${t("lit")}`];
    if (mouse && mouse.x >= skyFrom() && Math.abs(mouse.x - placeOf(S.along(S.sun(Date.now()).ra))) < 8) return [t("sun"), t("sunAt")];
    const n = G.foundCount(state);
    const low = !interactive && !n ? t("off") : n === S.SIGNS.length ? t("all") : `${n}/${S.SIGNS.length} ${t("signs")}`;
    return [said(S.phaseName(m.age)), low];
  }

  function drawCart(look, list, m) {
    // Trăng chớp mắt thỉnh thoảng.
    E.moon(ctx, 16, MID, 11, m.age, look, clock % 7 > 6.8 ? 1 : 0);
    if (cart() < CART) return;
    const [a, b] = words(list, m);
    fitText(a, 31, 14.4, cart() - 33, look.ink, 700);
    fitText(b, 31, 27, cart() - 33, look.hot, 400, "italic");
  }

  function drawComet(look) {
    const p = comet.t / COMET_MS;
    const x = skyFrom() + (W - skyFrom()) * (0.1 + p * 0.8);
    const y = 6 + p * 15;
    ctx.globalAlpha = Math.sin(p * Math.PI);
    ctx.strokeStyle = look.ink;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (const [d, l] of [[-0.24, 13], [-0.12, 19], [0, 24], [0.12, 18], [0.24, 12]]) {
      const a = Math.PI + 0.12 + d * 0.7;
      const flick = l + Math.sin(clock * 20 + d * 30) * 2;
      ctx.moveTo(x + Math.cos(a) * 3, y + Math.sin(a) * 3);
      ctx.lineTo(x + Math.cos(a) * flick, y + Math.sin(a) * flick);
    }
    ctx.stroke();
    E.star(ctx, x, y, 0.4, look, 0.4);
    ctx.globalAlpha = 1;
  }

  function draw() {
    if (!geo) return;
    const look = skin();
    const list = onSky();
    const m = S.moon(Date.now());
    drawStill(look, list);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(still, 0, 0);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.save();
    clipSky(ctx);
    let tool = null;

    const sunX = placeOf(S.along(S.sun(Date.now()).ra));
    if (Math.abs(sunX - skyMid()) < W) E.sun(ctx, sunX, MID - 5, 4.2, look, Math.floor(clock * 2) * 0.06);

    for (const o of list) {
      if (!moving(o.sign.id)) continue;
      const done = carve?.id === o.sign.id ? carve.t / CARVE_MS : 1;
      // Vào ra nhịp cử động từ từ, để hình không giật về chỗ cũ.
      const live = alive?.id === o.sign.id ? Math.min(1, alive.t / 500, (ALIVE_MS - alive.t) / 500) : 0;
      const tip = drawSign(ctx, o, look, { done, t: clock, live, lines: done < 1 ? 1 - done : undefined });
      if (tip) tool = { x: o.x + tip[0], y: MID + tip[1] };
    }

    const at = (o, i) => ({ x: o.x + o.sign.stars[i].x, y: MID + o.sign.stars[i].y });
    for (const q of cutting) {
      const o = list.find((c) => c.sign.id === q.id);
      if (!o) continue;
      const [a, b] = [at(o, q.a), at(o, q.b)];
      const p = Math.min(1, q.t / LINK_MS);
      E.link(ctx, a, b, look.hot, p, 1.1);
      tool = { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p };
    }
    if (miss) {
      const o = list.find((c) => c.sign.id === miss.id);
      if (o) {
        const sway = Math.sin(miss.t / 22) * 1.4 * (1 - miss.t / 420);
        ctx.globalAlpha = 1 - miss.t / 420;
        ctx.setLineDash([1.6, 1.6]);
        E.link(ctx, { x: at(o, miss.a).x, y: at(o, miss.a).y + sway }, { x: at(o, miss.b).x, y: at(o, miss.b).y - sway }, look.soft);
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
    }
    for (const w of twinkle) {
      const o = list.find((c) => c.sign.id === w.id);
      if (o && !moving(w.id)) E.star(ctx, at(o, w.star).x, at(o, w.star).y, o.sign.stars[w.star].mag, look, Math.sin((w.t / 900) * Math.PI) * 0.7);
    }
    const over = mouse && !drag?.moved ? starAt(mouse, list) : null;
    if (over) E.star(ctx, over.x, over.y, over.sign.stars[over.star].mag - 0.6, look, 0.5, look.hot);
    if (picked) {
      const o = list.find((c) => c.sign.id === picked.id);
      if (o) {
        const from = at(o, picked.star);
        if (settings.hints !== false) {
          for (const n of G.nextStars(state, o.sign, picked.star)) {
            const s = at(o, n);
            ctx.beginPath();
            ctx.arc(s.x, s.y, 3.6 + Math.sin(clock * 6) * 0.8, 0, Math.PI * 2);
            ctx.lineWidth = 0.6;
            ctx.strokeStyle = look.hot;
            ctx.stroke();
          }
        }
        E.star(ctx, from.x, from.y, o.sign.stars[picked.star].mag - 0.8, look, 0.6 + Math.sin(clock * 5) * 0.2, look.hot);
        if (mouse && mouse.x > skyFrom()) {
          const to = over && over.sign === o.sign && over.star !== picked.star ? over : mouse;
          ctx.setLineDash([1.8, 1.4]);
          E.link(ctx, from, to, look.hot, 1, 0.7);
          ctx.setLineDash([]);
          tool = tool || { x: mouse.x, y: mouse.y };
        }
      }
    }
    const moonX = placeOf(S.along(m.ra));
    E.moon(ctx, moonX, MID - 4, 5, m.age, look);
    if (comet) drawComet(look);
    if (tool) E.burin(ctx, tool.x, tool.y, Math.sin(clock * 26) * 0.05);
    ctx.restore();
    drawCart(look, list, m);
  }

  // ---- Bấm ----------------------------------------------------------------------------------

  /** Sao gần con trỏ nhất trong các chòm chưa khắc xong. */
  function starAt(p, list = onSky()) {
    let best = null;
    let near = REACH;
    for (const o of list) {
      if (state.found[o.sign.id]) continue;
      o.sign.stars.forEach((s, star) => {
        const [x, y] = [o.x + s.x, MID + s.y];
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < near && x > skyFrom() && x < W - 2) [near, best] = [d, { sign: o.sign, star, x, y }];
      });
    }
    return best;
  }

  const signAt = (p, list = onSky()) => (p.x < skyFrom() ? null : list.find((o) => Math.abs(p.x - o.x) < o.sign.w / 2 + 3)?.sign || null);

  function tap(at) {
    const { sign, star } = at;
    spinIdle = 0;
    if (picked && picked.id === sign.id && picked.star !== star) {
      const edge = G.edgeOf(sign, picked.star, star);
      const { state: next, result } = G.connect(state, sign.id, edge, Date.now());
      if (result === "no") miss = { id: sign.id, a: picked.star, b: star, t: 0 };
      if (result === "link" || result === "done") {
        cutting.push({ id: sign.id, edge, a: picked.star, b: star, t: 0 });
        state = next;
        save.put(next);
        if (result === "done") {
          picked = null;
          alive = null;
          carve = { id: sign.id, t: -LINK_MS };
          return;
        }
      }
    }
    // Sao đã hết nét để nối thì thôi không giữ nữa.
    picked = G.nextStars(state, sign, star).length ? { id: sign.id, star, left: PICK_FOR } : null;
  }

  /** Bấm khung tên: xoay trời tới chòm kế tiếp chưa khắc; đủ rồi thì lần lượt mọi chòm. */
  function seek() {
    const here = noon() + spin;
    const open = S.SIGNS.filter((s) => !state.found[s.id]);
    const ahead = (open.length ? open : S.SIGNS)
      .map((s) => S.wrap(s.along - here, S.AROUND))
      .filter((d) => d > 6 && d < S.AROUND - 6);
    if (!ahead.length) return;
    spinTo = spin + Math.min(...ahead);
    spinIdle = 0;
    picked = null;
  }

  function wake(id) {
    if (carve || (alive && alive.id === id)) return;
    alive = { id, t: 0 };
    aliveIn = ALIVE_EVERY;
  }

  const cell = (e) => ({ x: (e.clientX * dpr() - left) / k, y: ((e.clientY - geo.taskbarTop) * dpr()) / k });
  const usable = () => running && interactive && !!geo;

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !usable()) return;
    mouse = cell(e);
    if (mouse.x < skyFrom()) seek();
    else {
      const at = starAt(mouse);
      if (at) {
        press = at;
        tap(at);
      } else {
        const sign = signAt(mouse);
        if (sign && state.found[sign.id]) wake(sign.id);
        drag = { x: mouse.x, spin, moved: false };
        spinTo = null;
      }
    }
    refresh();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!usable()) return;
    mouse = cell(e);
    if (drag) {
      if (Math.abs(mouse.x - drag.x) > 3) drag.moved = true;
      if (drag.moved) {
        spin = drag.spin + (mouse.x - drag.x);
        spinIdle = 0;
        picked = null;
      }
    } else if (press) {
      // Giữ chuột kéo từ sao này sang sao kia cũng nối được.
      const at = starAt(mouse);
      if (at && at.sign === press.sign && at.star !== press.star && Math.hypot(at.x - mouse.x, at.y - mouse.y) < 4) {
        press = at;
        tap(at);
      }
    }
    const list = onSky();
    const sign = signAt(mouse, list);
    canvas.style.cursor = drag?.moved ? "grabbing" : mouse.x < skyFrom() || starAt(mouse, list) || (sign && state.found[sign.id]) ? "pointer" : "grab";
    if (sign && state.found[sign.id] && !drag?.moved) wake(sign.id);
    refresh();
  });
  const release = () => {
    drag = null;
    press = null;
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("pointerleave", () => {
    mouse = null;
    release();
  });
  canvas.addEventListener("wheel", (e) => {
    if (!usable()) return;
    spin += Math.sign(e.deltaY || e.deltaX) * -24;
    spinTo = null;
    spinIdle = 0;
    picked = null;
    refresh();
  }, { passive: true });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  /** Bản đồ che kín phần taskbar dưới nó, nên cả tấm nhận click. */
  function reportHits() {
    const u = k / dpr();
    const rects = interactive && geo ? [{ x: left / dpr(), y: geo.taskbarTop, w: W * u, h: H * u }] : [];
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    send("hitRegions", rects);
  }

  // ---- Nhịp ---------------------------------------------------------------------------------

  const busy = () => !!(cutting.length || carve || alive || miss || comet || picked || spinTo !== null || drag?.moved || twinkle.length);

  /** Có thao tác thì vẽ sớm, không chờ hết nhịp chậm. */
  function refresh() {
    if (!running) return;
    clearTimeout(timer);
    timer = setTimeout(tick, Math.max(0, 16 - (performance.now() - last)));
  }

  function advance(dt) {
    for (const q of cutting) q.t += dt;
    while (cutting.length && cutting[0].t >= LINK_MS) cutting.shift();
    if (miss && (miss.t += dt) > 420) miss = null;
    if (picked && (picked.left -= dt) <= 0) picked = null;
    if (carve && (carve.t += dt) >= CARVE_MS) {
      alive = { id: carve.id, t: 0 }; // khắc xong thì hình cựa mình
      carve = null;
    }
    if (alive && (alive.t += dt) >= ALIVE_MS) alive = null;
    for (const w of twinkle) w.t += dt;
    twinkle = twinkle.filter((w) => w.t < 900);

    if (spinTo !== null) {
      spin += (spinTo - spin) * Math.min(1, dt / 220);
      if (Math.abs(spinTo - spin) < 0.4) {
        spin = spinTo;
        spinTo = null;
      }
    } else if (spin !== 0 && !drag && !picked && !carve) {
      spinIdle += mouse ? 0 : dt;
      if (spinIdle > BACK_AFTER) {
        spin = S.arc(spin, 0);
        spinTo = 0;
        spinIdle = 0;
      }
    }

    aliveIn -= dt;
    if (aliveIn <= 0 && !alive && !carve) {
      aliveIn = ALIVE_EVERY;
      const have = onSky().filter((o) => state.found[o.sign.id] && o.x > skyFrom() + 10 && o.x < W - 10);
      if (have.length) alive = { id: have[Math.floor(Math.random() * have.length)].sign.id, t: 0 };
    }
    if (comet && (comet.t += dt) > COMET_MS) comet = null;
    cometIn -= dt;
    if (cometIn <= 0) {
      cometIn = COMET_EVERY * (0.6 + Math.random() * 0.8);
      comet = { t: 0 };
    }
    if (!twinkle.length && Math.random() < dt / 5000) {
      const o = onSky()[Math.floor(Math.random() * onSky().length)];
      if (o) twinkle.push({ id: o.sign.id, star: Math.floor(Math.random() * o.sign.stars.length), t: 0 });
    }
  }

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    // Máy vừa ngủ dậy hay timer bị bóp: hình không nhảy cóc. Giờ sao tính thẳng từ đồng hồ thật.
    const dt = Math.min(250, Math.max(0, now - last));
    last = now;
    clock += dt / 1000;
    if (now - synced >= SYNC_EVERY) {
      synced = now;
      save.sync();
    }
    advance(dt);
    draw();
    timer = setTimeout(tick, busy() ? BUSY : IDLE);
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    synced = -Infinity;
    clearTimeout(timer);
    timer = setTimeout(tick, 0);
  }

  function stop() {
    running = false;
    clearTimeout(timer);
    timer = null;
    mouse = drag = press = picked = miss = alive = carve = comet = null;
    cutting.length = 0;
    twinkle = [];
    spin = 0;
    spinTo = null;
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
        state = G.fresh();
        save = newSave();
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
        if (!interactive) mouse = drag = press = picked = null;
        reportHits();
        draw();
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
})();
