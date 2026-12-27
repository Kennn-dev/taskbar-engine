// Nối khung thêu với host (postMessage thô, spec mục 9): nhịp kim, kéo con cò, ống chỉ, giỏ khăn và bấm.
(function () {
  "use strict";
  const { BY_ID, THREADS } = globalThis.HoopMotifs;
  const D = globalThis.HoopDay;
  const T = globalThis.HoopThread;

  const H = 32;
  const FULL = 256;
  const SMALL = 146; // chỗ hẹp thì chỉ còn khung
  const HOOP = { x: 5, y: 1, w: 136, h: 30 };
  const CX = HOOP.x + HOOP.w / 2;
  const CY = H / 2;
  const STORK = 156;
  const SPOOLS = [178, 192, 206, 220];
  const BASKET = 240;
  const RIBBON = { x: 144, w: 83 };

  const BUSY = 40;
  const IDLE = 130;
  const SYNC_EVERY = 60_000;
  const SLOW_MS = 5600; // một mũi theo giờ thật: thong thả cho người ta xem
  const FAST_MS = 480; // mũi bấm thêm hay mũi đuổi giờ
  const SNIP_MS = 1000;
  const TUG_EVERY = 9000;
  const TUG_MS = 1300;
  const SLIDE_MS = 420;
  const VIEW_MS = 9000;
  const SHEEN_EVERY = 14_000;
  const SHEEN_MS = 1500;
  const JUMP = 24; // trễ hơn chừng này mũi (máy vừa mở) thì hiện luôn, không thêu bù từng mũi
  const PLACES = { left: 0.02, center: 0.5, right: 0.81 };
  const FONT = '"Segoe UI", system-ui, "Liberation Sans", sans-serif';

  const TEXT = {
    vi: { stitches: "mũi", secret: "Bí mật", basket: "Giỏ khăn", pieces: "tấm", empty: "chưa có tấm nào", done: "Đã thêu xong" },
    en: { stitches: "stitches", secret: "A surprise", basket: "Basket", pieces: "pieces", empty: "nothing yet", done: "Finished" },
  };

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const layer = document.createElement("canvas"); // vải, khung, các mũi đã nằm yên
  const lctx = layer.getContext("2d");
  const before = document.createElement("canvas"); // tấm vải trước đó, để trượt ra
  const bctx = before.getContext("2d");

  let settings = {};
  let geo = null;
  let locale = "vi";
  let interactive = false;
  let running = false;
  let timer = null;
  let last = 0;
  let clock = 0;
  let synced = -Infinity;
  let state = null;
  let W = FULL;
  let k = 1;
  let left = 0;
  let hits = "[]";
  let mouse = null;
  let clothKey = "";
  let clothOf = ""; // tấm đang nằm trong khung: đổi thì trượt vải
  let drawn = 0; // số mũi đã vẽ trong `layer`
  let dyes = []; // màu từng mũi của tấm hôm nay
  let laid = 0; // số mũi đã thêu tới, theo hình
  let sewing = null; // { t } đang thêu mũi thứ `laid`
  let hurry = 0;
  let snip = 0;
  let tug = 0;
  let tugIn = 3000;
  let slide = 0;
  let sheen = 0;
  let sheenIn = 5000;
  let view = null; // { back, left } đang xem tấm cũ, `back` đếm từ tấm mới nhất
  let clack = 0; // cò nghịch: gõ mỏ, rỉa cánh
  let clackKind = 0;
  let clackIn = 6000;
  const spin = [0, 0, 0, 0]; // ống chỉ còn quay bao lâu
  const turned = [0, 0, 0, 0];
  let bounce = 0;

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }
  const vi = () => String(locale).startsWith("vi");
  const t = (key) => (vi() ? TEXT.vi : TEXT.en)[key];
  const said = (v) => (vi() ? v.vi : v.en);
  const hours = () => ({ from: Number(settings.from ?? 8), to: Number(settings.to ?? 21) });

  const newSave = () =>
    globalThis.HoopSave.createSave({
      send,
      now: () => performance.now(),
      today: () => new Date(),
      log: (text) => send("log", [`khung thêu: ${text}`]),
      onChange,
    });
  let save = newSave();

  const motif = () => BY_ID.get(state.today.motif);
  /** Mũi cần thêu tới; qua nửa đêm mà bản lưu chưa kịp sang ngày thì giữ nguyên. */
  const target = () => (state.today.day === D.dayOf(new Date()) ? D.count(state.today, new Date(), hours()) : laid);

  function onChange(next) {
    const same = state?.today && state.today.day === next.today.day && state.today.motif === next.today.motif;
    if (state && next.pieces.length > state.pieces.length) bounce = 1;
    state = next;
    dyes = D.colors(state.today);
    if (!same) {
      laid = target();
      sewing = null;
      snip = 0;
    }
  }

  // ---- Kích thước -----------------------------------------------------------------------

  const dpr = () => (geo && geo.dpr > 0 ? geo.dpr : 1);

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    const h = Math.max(1, Math.round(g.taskbarHeight * dpr()));
    const full = Math.max(1, Math.floor(g.width * dpr()));
    k = h / H;
    W = full / k >= FULL ? FULL : SMALL;
    // Hẹp hơn cả khung thì thu nhỏ cả tấm cho vừa.
    k = Math.min(k, full / W);
    const w = Math.min(full, Math.round(W * k));
    const at = PLACES[settings.place] ?? PLACES.left;
    left = Math.round(Math.min(Math.max(0, at * full - (at === 0.5 ? w / 2 : at > 0.5 ? w : 0)), full - w));
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    for (const c of [canvas, layer, before]) {
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
    }
    canvas.style.left = `${left / dpr()}px`;
    canvas.style.top = `${g.taskbarTop}px`;
    canvas.style.width = `${w / dpr()}px`;
    canvas.style.height = `${h / dpr()}px`;
    clothKey = "";
    slide = 0;
    draw();
    reportHits();
  }

  // ---- Vải -------------------------------------------------------------------------------

  const viewed = () => (view && state ? state.pieces[state.pieces.length - 1 - view.back] : null);

  function lay(c, s, color, i) {
    if (s.knot) T.knot(c, (s.x1 + s.x2) / 2, s.y1, color);
    else T.stitch(c, s.x1, s.y1, s.x2, s.y2, color, 1.05, i);
  }

  /** Vẽ tấm vải vào lớp tĩnh; cùng tấm mà chỉ thêm mũi thì thêu tiếp lên hình cũ. */
  function drawCloth() {
    const old = viewed();
    const piece = old || state.today;
    const m = BY_ID.get(piece.motif);
    const upTo = old ? m.stitches.length : laid;
    const name = `${piece.day}/${piece.motif}`;
    const key = `${name}|${JSON.stringify(piece.dye)}|${settings.sketch}|${W}|${k}`;
    if (key !== clothKey || upTo < drawn) {
      if (clothOf && clothOf !== name && clothKey) {
        bctx.setTransform(1, 0, 0, 1, 0, 0);
        bctx.clearRect(0, 0, before.width, before.height);
        bctx.drawImage(layer, 0, 0);
        slide = SLIDE_MS;
      }
      [clothKey, clothOf, drawn] = [key, name, 0];
      lctx.setTransform(1, 0, 0, 1, 0, 0);
      lctx.clearRect(0, 0, layer.width, layer.height);
      lctx.setTransform(k, 0, 0, k, 0, 0);
      T.linen(lctx, W, H);
      T.hoopCloth(lctx, HOOP.x, HOOP.y, HOOP.w, HOOP.h, m.cloth);
      T.hoopRing(lctx, HOOP.x, HOOP.y, HOOP.w, HOOP.h);
      if (!old && settings.sketch !== false) {
        lctx.translate(CX, CY);
        for (const s of m.sketch) if (s) T.sketch(lctx, s);
      }
    }
    if (drawn >= upTo) return;
    const color = old ? D.colors(piece) : dyes;
    lctx.setTransform(k, 0, 0, k, CX * k, CY * k);
    for (; drawn < upTo; drawn++) lay(lctx, m.stitches[drawn], color[drawn], drawn);
  }

  // ---- Kim --------------------------------------------------------------------------------

  const ease = (p) => (p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2);
  const mix = (a, b, p) => a + (b - a) * p;
  const part = (p, from, to) => Math.min(1, Math.max(0, (p - from) / (to - from)));
  /** Kim ngả lên hay xuống tùy chỗ, để cả thân kim nằm trong tầm nhìn. */
  const lean = (y) => -(y / 11) * 0.85;

  /** Kim nghỉ cạnh lỗ chỉ `s`, đung đưa nhẹ; thỉnh thoảng kéo căng sợi chỉ. */
  function restAt(s) {
    const pull = tug > 0 ? Math.sin((1 - tug / TUG_MS) * Math.PI) : 0;
    const side = s.x1 > 44 ? -1 : 1;
    const y = s.y1 + (s.y1 > 0 ? -2 : 2);
    return { x: s.x1 + side * (side > 0 ? 3.5 : 14) + side * pull * 5 + Math.sin(clock * 1.1) * 0.5, y: y + Math.sin(clock * 0.8) * 0.5, a: lean(s.y1) + pull * 0.2 + Math.sin(clock * 0.9) * 0.05, sag: 5 * (1 - pull) * (s.y1 > 3 ? -1 : 1) };
  }

  function drawNeedle() {
    const m = motif();
    const s = m.stitches[laid];
    ctx.save();
    ctx.translate(CX, CY);
    if (!s) {
      // Xong việc: kim cài ở mép vải, còn một mẩu chỉ.
      const c = dyes[dyes.length - 1];
      const [ex, ey] = T.eye(52, 5.4, -0.9);
      T.strand(ctx, ex, ey, ex - 6, ey + 3 + Math.sin(clock) * 0.4, 3, c);
      T.needle(ctx, 52, 5.4, -0.9, 2);
      ctx.restore();
      return;
    }
    const color = dyes[laid];
    const p = sewing ? sewing.t / sewing.ms : 0;
    const rest = restAt(s);
    if (snip > 0) {
      ctx.restore();
      return; // chỉ vừa cắt, kim đang ở dưới vải chờ xỏ màu mới
    }
    if (p < 0.3) {
      const q = ease(part(p, 0, 0.3));
      const a = mix(rest.a, lean(s.y2), q);
      const [x, y] = [mix(rest.x, s.x2, q), mix(rest.y, s.y2, q) - Math.sin(q * Math.PI) * 2.5];
      T.strand(ctx, s.x1, s.y1, ...T.eye(x, y, a), rest.sag, color, Math.sin(clock * 1.3) * 0.8);
      T.needle(ctx, x, y, a);
    } else if (p < 0.45) {
      const a = lean(s.y2);
      const d = ease(part(p, 0.3, 0.45)) * 12;
      const [x, y] = [s.x2 - Math.cos(a) * d, s.y2 - Math.sin(a) * d];
      T.strand(ctx, s.x1, s.y1, ...T.eye(x, y, a), rest.sag, color);
      T.needle(ctx, x, y, a, d);
    } else if (p < 0.7) {
      const q = ease(part(p, 0.45, 0.7));
      if (q < 0.97) T.strand(ctx, s.x1, s.y1, s.x2, s.y2, 9 * (1 - q) * Math.sign(rest.sag || 1), color);
      else lay(ctx, s, color, laid);
    } else {
      lay(ctx, s, color, laid);
      const next = m.stitches[laid + 1];
      if (next && dyes[laid + 1] === color) {
        // Kim trồi lên ở lỗ kế tiếp, mũi ra trước, rồi xoay về thế nghỉ.
        const to = restAt(next);
        const up = ease(part(p, 0.7, 0.84));
        const back = ease(part(p, 0.84, 1));
        const a = mix(to.a + Math.PI, to.a, back);
        const d = up * 12;
        const [x0, y0] = [next.x1 - Math.cos(a) * d, next.y1 - Math.sin(a) * d];
        const [x, y] = [mix(x0, to.x, back), mix(y0, to.y, back)];
        if (back) T.strand(ctx, next.x1, next.y1, ...T.eye(x, y, a), to.sag * back, color);
        T.needle(ctx, x, y, a, 0, 12 - d);
      }
    }
    ctx.restore();
  }

  // ---- Đồ nghề ---------------------------------------------------------------------------

  const awake = () => {
    const now = new Date();
    return !!motif().stitches[laid] && now.getHours() >= hours().from;
  };

  function storkPose() {
    if (snip > 0) {
      const p = 1 - snip / SNIP_MS;
      return { open: Math.abs(Math.sin(p * Math.PI * 3)) * 0.7, nod: -0.12, wing: Math.abs(Math.sin(p * Math.PI * 4)) * 0.6, hop: Math.abs(Math.sin(p * Math.PI * 2)) * 1.6 };
    }
    if (clack > 0) {
      const p = 1 - clack / 1600;
      const up = Math.sin(p * Math.PI);
      if (clackKind === 0) return { open: Math.abs(Math.sin(p * Math.PI * 5)) * 0.4, nod: -0.1 * up };
      if (clackKind === 1) return { nod: 0.5 * up, wing: up * (0.5 + Math.sin(p * 40) * 0.12) };
      return { leg: up, nod: 0.12 * Math.sin(p * Math.PI * 2) };
    }
    if (!awake()) return { asleep: true, leg: 1, nod: 0.16 + Math.sin(clock * 0.9) * 0.03 };
    return { nod: Math.sin(clock * 0.7) * 0.05 };
  }

  function drawTools(over) {
    if (W < FULL) return;
    T.stork(ctx, STORK, CY + 1, storkPose());
    const piece = state.today;
    SPOOLS.forEach((x, role) => {
      ctx.save();
      ctx.translate(x, CY);
      ctx.scale(1.38, 1.3);
      T.spool(ctx, 0, 0, THREADS[D.dyeAt(piece, role, laid)], turned[role], over?.spool === role ? 0.9 : 0);
      ctx.restore();
    });
  }

  function drawBasket(over) {
    if (W < FULL) return;
    const lift = over?.basket ? 1 : Math.sin(bounce * Math.PI) * 2.4;
    T.basket(ctx, BASKET, CY + 1, state.pieces.slice(-5).map((p) => THREADS[BY_ID.get(p.motif).dyes[0]]), lift);
  }

  function fitText(text, x, y, max, color, weight) {
    let size = Math.max(11.5, (12 * dpr()) / k);
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = color;
    const set = () => (ctx.font = `${weight} ${size}px ${FONT}`);
    set();
    const wide = ctx.measureText(text).width;
    if (wide > max) size = Math.max((10.5 * dpr()) / k, (size * max) / wide);
    set();
    let s = text;
    while (s.length > 1 && ctx.measureText(s).width > max) s = `${s.slice(0, -2)}…`;
    ctx.fillText(s, x, y);
  }

  function words(over) {
    const old = viewed();
    if (old) {
      const [, m, d] = old.day.split("-").map(Number);
      return [said(BY_ID.get(old.motif)), `${d}/${m} · ${view.back + 1}/${state.pieces.length}`];
    }
    if (over?.basket) return [t("basket"), state.pieces.length ? `${state.pieces.length} ${t("pieces")}` : t("empty")];
    if (!over?.hoop) return null;
    const n = D.total(state.today);
    if (laid >= n) return [said(motif()), t("done")];
    return [settings.sketch === false ? t("secret") : said(motif()), `${laid}/${n} ${t("stitches")}`];
  }

  function drawRibbon(over) {
    // Cò đang cắt chỉ thì để người ta xem cò.
    const w = W >= FULL && (view || snip <= 0) && words(over);
    if (!w) return false;
    T.ribbon(ctx, RIBBON.x, 3.6, RIBBON.w, 24.8);
    fitText(w[0], RIBBON.x + 6, 13.8, RIBBON.w - 12, "#fdf3d8", 600);
    fitText(w[1], RIBBON.x + 6, 25.2, RIBBON.w - 12, "#e6d79f", 400);
    return true;
  }

  function insideHoop(c, run) {
    c.save();
    c.beginPath();
    c.roundRect(HOOP.x + 2, HOOP.y + 2, HOOP.w - 4, HOOP.h - 4, HOOP.h / 2 - 2);
    c.clip();
    run();
    c.restore();
  }

  function draw() {
    if (!geo) return;
    if (state) drawCloth();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!state) return;
    ctx.drawImage(layer, 0, 0);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    if (slide > 0) {
      // Vải mới kéo xuống, vải cũ tuột ra dưới.
      const y = ease(1 - slide / SLIDE_MS) * H;
      insideHoop(ctx, () => {
        ctx.fillStyle = "#e3d6bb";
        ctx.fillRect(HOOP.x, 0, HOOP.w, H);
        for (const [cloth, dy] of [[before, y], [layer, y - H]]) {
          ctx.save();
          ctx.translate(0, dy);
          ctx.beginPath();
          ctx.roundRect(HOOP.x + 2.4, HOOP.y + 2.4, HOOP.w - 4.8, HOOP.h - 4.8, HOOP.h / 2 - 2.4);
          ctx.clip();
          ctx.drawImage(cloth, 0, 0, cloth.width / k, cloth.height / k);
          ctx.restore();
        }
      });
      T.hoopRing(ctx, HOOP.x, HOOP.y, HOOP.w, HOOP.h);
    }
    if (sheen > 0) {
      const x = mix(HOOP.x - 20, HOOP.x + HOOP.w + 10, 1 - sheen / SHEEN_MS);
      insideHoop(ctx, () => {
        ctx.beginPath();
        for (const [a, b] of [[0, 9], [12, 15]]) {
          ctx.moveTo(x + a, H);
          ctx.lineTo(x + a + 9, 0);
          ctx.lineTo(x + b + 9, 0);
          ctx.lineTo(x + b, H);
        }
        ctx.fillStyle = "rgba(255,255,255,0.3)";
        ctx.fill();
      });
    }
    const over = mouse && thingAt(mouse);
    if (!view && slide <= 0) drawNeedle();
    if (!drawRibbon(over)) drawTools(over);
    drawBasket(over);
  }

  // ---- Bấm -------------------------------------------------------------------------------

  /** Những thứ bấm được, theo u. Đang xem khăn cũ thì nhãn che ống chỉ nên bấm vào đó là đóng. */
  function targets() {
    if (!state) return [];
    const hoop = { hoop: true, x: HOOP.x, y: 0, w: HOOP.w, h: H };
    if (W < FULL) return [hoop];
    const basket = { basket: true, x: BASKET - 12, y: 0, w: 25, h: H };
    if (view) return [hoop, basket, { close: true, x: RIBBON.x, y: 0, w: RIBBON.w, h: H }];
    return [hoop, basket, { stork: true, x: STORK - 11, y: 0, w: 22, h: H }, ...SPOOLS.map((x, spool) => ({ spool, x: x - 7, y: 0, w: 14, h: H }))];
  }
  const thingAt = (p) => targets().find((r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) || null;

  function reportHits() {
    const u = k / dpr();
    const rects = interactive && geo ? targets().map((r) => ({ x: left / dpr() + r.x * u, y: geo.taskbarTop + r.y * u, w: r.w * u, h: r.h * u })) : [];
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    send("hitRegions", rects);
  }

  function press(thing) {
    if (thing.basket) {
      const n = state.pieces.length;
      if (!n) clack = 1600;
      else view = { back: view ? (view.back + 1) % n : 0, left: VIEW_MS };
    } else if (view) view = null;
    else if (thing.hoop) {
      if (target() >= D.total(state.today)) sheenIn = 0;
      else {
        hurry++;
        save.edit(D.sew);
      }
    } else if (thing.stork) {
      clackKind = (clackKind + 1) % 3;
      clack = 1600;
    } else if (thing.spool !== undefined) {
      const { spool } = thing;
      // Mũi đang thêu dở giữ màu cũ.
      const at = Math.min(D.total(state.today), laid + (sewing ? 1 : 0));
      spin[spool] = 700;
      save.edit((s) => D.dip(s, spool, at));
    }
  }

  const cell = (e) => ({ x: (e.clientX * dpr() - left) / k, y: ((e.clientY - geo.taskbarTop) * dpr()) / k });
  const usable = () => running && interactive && !!geo;

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !usable()) return;
    mouse = cell(e);
    const thing = thingAt(mouse);
    if (!thing) return;
    press(thing);
    reportHits();
    refresh();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!usable()) return;
    mouse = cell(e);
    canvas.style.cursor = thingAt(mouse) ? "pointer" : "";
    refresh();
  });
  canvas.addEventListener("pointerleave", () => (mouse = null));
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // ---- Nhịp ---------------------------------------------------------------------------------

  const busy = () => !!(sewing || snip > 0 || tug > 0 || slide > 0 || sheen > 0 || clack > 0 || bounce > 0 || spin.some((v) => v > 0));

  /** Có thao tác thì vẽ sớm, không chờ hết nhịp chậm. */
  function refresh() {
    if (!running) return;
    clearTimeout(timer);
    timer = setTimeout(tick, Math.max(0, 16 - (performance.now() - last)));
  }

  function advanceNeedle(dt) {
    const goal = target();
    if (goal - laid > JUMP || goal < laid) {
      laid = goal;
      sewing = null;
      hurry = 0;
    }
    if (snip > 0) {
      snip -= dt;
      return;
    }
    if (!sewing && goal > laid) sewing = { t: 0, ms: hurry > 0 || goal - laid > 1 ? FAST_MS : SLOW_MS };
    if (!sewing) {
      hurry = 0;
      return;
    }
    if (hurry > 0 && sewing.ms === SLOW_MS) sewing = { t: (sewing.t / SLOW_MS) * FAST_MS, ms: FAST_MS };
    sewing.t += dt;
    if (sewing.t < sewing.ms) return;
    sewing = null;
    laid++;
    hurry = Math.max(0, hurry - 1);
    tugIn = TUG_EVERY;
    const next = motif().stitches[laid];
    if (next && dyes[laid] !== dyes[laid - 1]) {
      // Hết màu này: cò cắt chỉ, ống màu mới quay.
      snip = SNIP_MS;
      spin[next.role] = SNIP_MS;
    }
    if (!next) sheenIn = 300;
  }

  function advance(dt) {
    advanceNeedle(dt);
    const down = (v) => Math.max(0, v - dt);
    [tug, slide, sheen, clack] = [tug, slide, sheen, clack].map(down);
    bounce = Math.max(0, bounce - dt / 500);
    spin.forEach((v, i) => {
      if (v <= 0) return;
      turned[i] += dt / 90;
      spin[i] = down(v);
    });
    const working = !!motif().stitches[laid];
    if (working && !sewing && (tugIn -= dt) <= 0) {
      tugIn = TUG_EVERY * (0.7 + Math.random() * 0.6);
      tug = TUG_MS;
    }
    if (!working && !view && (sheenIn -= dt) <= 0) {
      sheenIn = SHEEN_EVERY;
      sheen = SHEEN_MS;
    }
    if (awake() && clack <= 0 && (clackIn -= dt) <= 0) {
      clackIn = 8000 + Math.random() * 9000;
      clackKind = Math.floor(Math.random() * 3);
      clack = 1600;
    }
    if (view) {
      view.left = mouse && thingAt(mouse) ? VIEW_MS : view.left - dt;
      if (view.left <= 0 || !viewed()) view = null;
    }
  }

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    // Máy vừa ngủ dậy hay timer bị bóp: hình không nhảy cóc. Số mũi tính thẳng từ đồng hồ thật.
    const dt = Math.min(200, Math.max(0, now - last));
    last = now;
    clock += dt / 1000;
    const newDay = state && state.today.day !== D.dayOf(new Date());
    if (now - synced >= (!state || newDay ? 1000 : SYNC_EVERY)) {
      synced = now;
      save.sync();
    }
    if (state) advance(dt);
    draw();
    reportHits();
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
    mouse = view = sewing = null;
    hurry = snip = tug = slide = sheen = clack = 0;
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
        state = null;
        clothOf = "";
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
        if (!interactive) mouse = view = null;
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
