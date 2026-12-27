// Nối đàn với host (postMessage thô, spec mục 9 và mục 7b): vòng đời, chuột, và nhờ host phát tiếng.
(function () {
  "use strict";
  const Sound = globalThis.StringSound;
  const { createStrings, phrase } = globalThis.StringBoard;
  const stage = globalThis.StringStage.createStage();
  const board = createStrings(onPluck);
  const voices = Sound.createVoices();

  /** Host nhận tối đa 30 yêu cầu mỗi giây: chừa lại một ít. */
  const MAX_PER_SECOND = 26;
  const MUTE_MS = 1400;
  const FIDGET_MIN = 5000;
  const FIDGET_SPREAD = 7000;
  /** Bước mô phỏng dài nhất (giây): máy khựng thì chậm lại chứ không giật. */
  const MAX_STEP = 0.05;

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");

  let geo = null;
  let settings = {};
  let interactive = false;
  let caps = [];
  let light = false;
  let paused = true;
  let raf = 0;
  let last = 0;
  let idle = null; // hẹn giờ cho cử động lúc vắng
  let tune = []; // hẹn giờ các nốt vũ công tự chơi
  let muteUntil = -Infinity;
  let calls = [];
  let seq = 0;
  let hits = "";

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }

  const dpr = () => (geo.dpr > 0 ? geo.dpr : 1);
  const tuning = () => String(settings.tuning ?? "major5");
  const number = (v, d) => (Number.isFinite(v) ? v : d);

  // ---- tiếng ----

  function onPluck(i, loud) {
    const s = board.list[i];
    stage.note(s.x, loud, board.high(s));
    play(i, loud);
    wake();
  }

  function play(i, loud) {
    const volume = Math.min(1, Math.max(0, number(settings.volume, 60) / 100));
    if (volume === 0) return;
    if (!caps.includes("audio.play")) return showMute();
    const now = performance.now();
    calls = calls.filter((t) => now - t < 1000);
    if (calls.length >= MAX_PER_SECOND) return;
    calls.push(now);
    const midi = Sound.midiOf(tuning(), i, settings.transpose);
    const samples = voices.get(midi, settings.timbre);
    send("request", {
      name: "audio.play",
      args: { samples, sampleRate: Sound.RATE, volume: volume * (0.3 + 0.7 * loud), voice: `s${i}` },
    }, `p${++seq}`);
  }

  function showMute() {
    muteUntil = performance.now() + MUTE_MS;
  }

  function stopTune() {
    tune.forEach(clearTimeout);
    tune = [];
  }

  /** Vũ công tự chơi một câu, gảy từng dây như có người. */
  function perform() {
    stopTune();
    const steps = Sound.TUNINGS[tuning()]?.steps.length ?? 5;
    for (const { at, i } of phrase(board.list.length, steps)) {
      tune.push(setTimeout(() => board.strike(i, 0.4, board.reach() * 0.7, 0.75), at * 1000));
    }
  }

  // ---- vẽ: chỉ chạy khi có gì đó đang động ----

  function draw() {
    if (!geo) return;
    const k = dpr();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const paper = settings.paper === "none" && light ? "noneLight" : settings.paper;
    stage.draw(ctx, board, {
      theme: paper,
      isRoot: (i) => Sound.isRoot(tuning(), i),
      mute: performance.now() < muteUntil,
    });
  }

  function frame() {
    raf = 0;
    if (paused || !geo) return;
    const now = performance.now();
    const dt = Math.min(MAX_STEP, Math.max(0, (now - last) / 1000));
    last = now;
    board.step(dt);
    stage.step(dt);
    draw();
    // Dây đang bị giữ yên thì không cần vẽ lại; chuột nhích là `wake`.
    const moving = board.list.some((s) => s.amp > 0) || stage.busy || now < muteUntil;
    if (moving) raf = requestAnimationFrame(frame);
    else rest();
  }

  function wake() {
    if (paused || !geo || raf) return;
    clearTimeout(idle);
    idle = null;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function rest() {
    clearTimeout(idle);
    idle = setTimeout(() => {
      idle = null;
      stage.fidget();
      wake();
    }, FIDGET_MIN + Math.random() * FIDGET_SPREAD);
  }

  function halt() {
    paused = true;
    cancelAnimationFrame(raf);
    raf = 0;
    clearTimeout(idle);
    idle = null;
    stopTune();
    board.cancel();
  }

  // ---- host ----

  function relayout() {
    const { x0, x1 } = stage.layout(geo.width, geo.taskbarHeight);
    board.layout(x0, x1, geo.taskbarHeight, number(settings.strings, 14));
  }

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    const w = Math.max(1, Math.round(g.width * dpr()));
    const h = Math.max(1, Math.round(g.taskbarHeight * dpr()));
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.top = `${g.taskbarTop}px`;
    canvas.style.width = `${g.width}px`;
    canvas.style.height = `${g.taskbarHeight}px`;
    relayout();
    sendHits();
    draw();
  }

  function sendHits() {
    if (!geo) return;
    const rects = interactive ? [{ x: 0, y: geo.taskbarTop, w: geo.width, h: geo.taskbarHeight }] : [];
    const key = JSON.stringify(rects);
    if (key === hits) return;
    hits = key;
    send("hitRegions", rects);
  }

  const HANDLERS = {
    init(d) {
      settings = d.settings || {};
      interactive = d.interactive === true;
      caps = Array.isArray(d.capabilities) ? d.capabilities : [];
      paused = false;
      hits = "";
      applyGeometry(d.geometry);
      send("ready");
      rest();
    },
    settingsChanged(d) {
      const before = settings;
      settings = d.settings || {};
      if (settings.tuning !== before.tuning) stopTune();
      if (!geo) return;
      if (settings.strings !== before.strings) {
        stopTune();
        relayout();
      }
      draw();
    },
    resize: (d) => applyGeometry(d.geometry),
    pause: halt,
    resume() {
      if (!paused) return;
      paused = false;
      draw();
      wake();
    },
    destroy: halt,
    ping: () => send("pong"),
    signal(d) {
      if (d.name !== "system" || !d.payload) return;
      light = d.payload.theme === "light";
      if (settings.paper === "none") draw();
    },
    interactionChanged(d) {
      interactive = d.enabled === true;
      if (!interactive) {
        board.cancel();
        stopTune();
        draw();
      }
      sendHits();
    },
    capabilitiesChanged(d) {
      caps = Array.isArray(d.capabilities) ? d.capabilities : [];
    },
    result(d) {
      // Bị từ chối (tắt tiếng, chưa rê chuột…): báo bằng hình, đừng im lặng khó hiểu.
      if (d.ok === false && (d.code === "denied" || d.code === "unsupported" || d.code === "unavailable")) {
        showMute();
        wake();
      }
    },
  };

  window.addEventListener("message", (e) => {
    const m = e.data;
    if (e.source !== parent || !m || m.td !== 1 || typeof m.kind !== "string") return;
    if (Object.hasOwn(HANDLERS, m.kind)) HANDLERS[m.kind](m.data || {});
  });
  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  window.addEventListener("unhandledrejection", (e) => send("error", { message: String(e.reason) }));

  // ---- chuột ----

  const usable = () => interactive && !paused && geo;

  canvas.addEventListener("pointerdown", (e) => {
    if (!usable() || e.button !== 0) return;
    stopTune();
    if (stage.onDancer(e.offsetX)) return perform();
    canvas.setPointerCapture?.(e.pointerId);
    board.down(e.offsetX, e.offsetY);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!usable()) return;
    canvas.style.cursor = stage.onDancer(e.offsetX) ? "pointer" : board.holding ? "grabbing" : "grab";
    board.move(e.offsetX, e.offsetY, (e.buttons & 1) === 1, settings.hover === true);
    if (board.busy) wake();
  });
  canvas.addEventListener("pointerup", () => {
    if (usable()) board.up();
  });
  canvas.addEventListener("pointercancel", () => {
    board.cancel();
    draw();
  });
  canvas.addEventListener("pointerleave", () => board.leave());
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
})();
