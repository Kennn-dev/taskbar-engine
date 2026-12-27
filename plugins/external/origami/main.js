// Nối origami với host (postMessage thô, spec mục 9): kích thước, bấm chuột, lưu số con đã gấp, nhịp vẽ.
(function () {
  "use strict";
  const { createScene, box } = globalThis.OrigamiScene;
  const P = globalThis.OrigamiPaper;

  const TICK = 1000 / 40;
  const GRIP = 30; // bề ngang vùng bấm quanh tờ giấy (u)
  const MIN_TEXT = 12;
  const FONT = '"Segoe UI", system-ui, sans-serif';
  const KEY = "folded";

  const TEXT = {
    vi: {
      crane: "Hạc", rabbit: "Thỏ", butterfly: "Bướm", penguin: "Chim cánh cụt", caterpillar: "Sâu đo",
      nth: "con thứ", change: "bấm để đổi", fast: "bấm để gấp nhanh", gold: "giấy vàng",
    },
    en: {
      crane: "Crane", rabbit: "Rabbit", butterfly: "Butterfly", penguin: "Penguin", caterpillar: "Inchworm",
      nth: "no.", change: "click to change", fast: "click to fold faster", gold: "gold paper",
    },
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
  let k = 1; // pixel màn hình cho mỗi u
  let scene = null;
  let built = "";
  let loaded = false;
  let hover = false;
  let hits = "[]";
  let inked = []; // những đoạn đã vẽ ở khung trước, phải lau đi

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }
  const t = (key) => (String(locale).startsWith("vi") ? TEXT.vi : TEXT.en)[key];
  const between = (v, a, b, fallback) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : fallback);
  const dpr = () => (geo && geo.dpr > 0 ? geo.dpr : 1);

  function onStorage(id, d) {
    if (id === "set") {
      if (!d.ok) send("log", ["origami: không lưu được số con đã gấp"]);
      return;
    }
    if (id !== "get" || loaded) return;
    if (!d.ok) return send("log", ["origami: không đọc được bản lưu, lần này không ghi đè"]);
    loaded = true;
    const n = d.value?.count;
    if (Number.isInteger(n) && n > 0 && scene) scene.made += n;
  }

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    const h = Math.max(1, Math.round(g.taskbarHeight * dpr()));
    const w = Math.max(1, Math.round(g.width * dpr()));
    k = h / P.H;
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.top = `${g.taskbarTop}px`;
    canvas.style.width = `${w / dpr()}px`;
    canvas.style.height = `${h / dpr()}px`;
    const key = JSON.stringify([w, h, settings.place]);
    if (key !== built) {
      built = key;
      scene = createScene({ width: w / k, place: settings.place, count: scene?.made ?? 0 });
      scene.onDone = (count) => {
        if (loaded) send("storageSet", { key: KEY, value: { schemaVersion: 1, count } }, "set");
      };
      hover = false;
    }
    scene.options = {
      animal: settings.animal ?? "mix",
      rest: between(settings.rest, 1, 3600, 20),
      speed: between(settings.speed, 1, 10, 5),
    };
    redraw();
  }

  // ---- Vẽ ----------------------------------------------------------------------------

  function caption() {
    if (!hover || !scene.next) return "";
    if (scene.state === "fold") return `${t(scene.next.id)}: ${t("fast")}`;
    if (scene.state !== "rest") return "";
    return `${t(scene.next.id)}, ${scene.gold ? t("gold") : `${t("nth")} ${scene.made + 1}`}: ${t("change")}`;
  }

  function draw() {
    if (!geo || !scene) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const [a, b] of inked) ctx.clearRect(Math.floor(a * k), 0, Math.ceil((b - a) * k) + 1, canvas.height);
    inked = [];
    ctx.setTransform(k, 0, 0, k, 0, 0);
    for (const item of scene.items()) {
      const b = box(item.shape);
      // Nới rộng cho phần xoay nghiêng và phần giấy nhô về phía người xem.
      const half = Math.max(b.x1 - b.x0, b.y1 - b.y0) * item.view.s * 0.75 + 8;
      inked.push([item.x - half, item.x + half]);
      P.shadow(ctx, item);
      P.paint(ctx, item, settings.paper);
    }
    const text = caption();
    if (text) {
      const side = scene.home < canvas.width / k / 2 ? 1 : -1;
      inked.push(P.label(ctx, text, scene.home + side * 18, side, Math.max((MIN_TEXT * dpr()) / k, 11.5), FONT, canvas.width / k));
    }
  }

  function redraw() {
    inked = [[0, canvas.width / k]];
    draw();
    reportHits();
  }

  // ---- Bấm chuột ---------------------------------------------------------------------------

  function grip() {
    const u = k / dpr();
    const w = GRIP * u;
    return { x: Math.max(0, scene.home * u - w / 2), y: geo.taskbarTop, w, h: geo.taskbarHeight };
  }

  function reportHits() {
    // Con vật đi ngang icon thì không chặn click; chỉ chỗ đặt tờ giấy mới nhận.
    const rects = interactive && geo && scene && scene.state !== "gone" ? [grip()] : [];
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    send("hitRegions", rects);
  }

  const over = (e) => {
    if (!interactive || !geo || !scene || scene.state === "gone") return false;
    const g = grip();
    return e.clientX >= g.x && e.clientX <= g.x + g.w && e.clientY >= g.y && e.clientY <= g.y + g.h;
  };

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !running || !over(e)) return;
    if (scene.click()) schedule(0);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!running) return;
    const now = over(e);
    canvas.style.cursor = now ? "pointer" : "";
    if (now === hover) return;
    hover = now;
    draw();
  });
  canvas.addEventListener("pointerleave", () => {
    hover = false;
    if (running) draw();
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // ---- Nhịp ------------------------------------------------------------------------------------

  function tick() {
    timer = null;
    if (!running || !scene) return;
    const now = performance.now();
    const passed = Math.max(0, now - last) / 1000;
    last = now;
    // Tờ giấy nằm chờ thì cả quãng chờ là một bước; lúc đang diễn thì hình không nhảy cóc.
    const quiet = scene.quiet;
    if (quiet > 0) scene.skip(Math.min(passed, quiet));
    scene.step(quiet > 0 ? 0 : Math.min(0.1, passed));
    draw();
    reportHits();
    schedule(scene.quiet > 0 ? scene.quiet * 1000 + 1 : TICK);
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = running ? setTimeout(tick, ms) : null;
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    schedule(0);
  }

  function stop() {
    // Ghi nhận quãng đã chờ, để chuyển cảnh liên tục thì tờ giấy vẫn tới lượt gấp.
    if (running && scene?.quiet > 0) scene.skip((performance.now() - last) / 1000);
    running = false;
    clearTimeout(timer);
    timer = null;
    hover = false;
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
        hits = "[]";
        applyGeometry(d.geometry);
        send("storageGet", { key: KEY }, "get");
        send("ready");
        start();
        break;
      case "settingsChanged":
        settings = d.settings || {};
        applyGeometry(geo);
        if (running) schedule(0);
        break;
      case "resize":
        applyGeometry(d.geometry);
        if (running) schedule(0);
        break;
      case "pause":
      case "destroy":
        stop();
        break;
      case "resume":
        start();
        break;
      case "storageResult":
        onStorage(m.id, d);
        break;
      case "interactionChanged":
        interactive = !!d.enabled;
        if (!interactive) hover = false;
        if (geo) redraw();
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
})();
