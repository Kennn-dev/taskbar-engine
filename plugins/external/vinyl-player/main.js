// Nối máy hát với host (postMessage thô, spec mục 9), vẽ lên canvas và nhận click.
(function () {
  "use strict";
  const { createDeck, ARM } = globalThis.VinylDeck;
  const hifi = globalThis.VinylHifi;

  /** ~30 hình/giây: đủ mượt cho đĩa quay 33⅓ vòng/phút. */
  const TICK = 33;
  const WORDS = {
    vi: { idle: "Chưa có bài nào", hint: "Mở nhạc là đĩa quay", ear: "Đang có nhạc", earHint: "33⅓ vòng/phút", untitled: "Bài không tên" },
    en: { idle: "Nothing playing", hint: "Play a song to spin it", ear: "Playing", earHint: "33⅓ rpm", untitled: "Untitled" },
  };
  /** Chữ dài hơn mặt số: đứng yên cho người ta đọc, trôi một vòng, rồi lại đứng yên. */
  const SCROLL = { wait: 4000, speed: 20, gap: 28 };

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const cabinet = document.createElement("canvas");
  const deck = createDeck();

  let geo = null;
  let settings = {};
  let words = WORDS.vi;
  let interactive = false;
  let capabilities = [];
  let at = null;
  let unit = 1; // pixel CSS mỗi ô
  let left = 0;
  let strip = null;
  let stripKey = "";
  let scroll = 0;
  let scrollWait = 0;
  let light = 0;
  let coverUrl = null;
  let coverImage = null;
  let timer = null;
  let running = false;
  let last = 0;
  let hits = "";
  let requests = 0;

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }

  const dpr = () => (geo && geo.dpr > 0 ? geo.dpr : 1);
  const look = () => ({
    wood: settings.wood,
    lamp: /^#[0-9a-f]{6}/i.test(settings.lamp) ? settings.lamp.slice(0, 7) : "#ffb347",
  });
  const controllable = () => interactive && capabilities.includes("media.control");

  // ---- bố trí ----

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    unit = Math.max(0.1, g.taskbarHeight / hifi.H);
    at = hifi.layout(g.width / unit, settings.meters !== false);
    // Vùng hẹp hơn cả máy nhỏ nhất: thu nhỏ cho vừa bề ngang.
    if (at.width * unit > g.width) unit = Math.max(0.1, g.width / at.width);
    const k = unit * dpr();
    const spare = Math.max(0, g.width - at.width * unit);
    left = Math.round({ center: spare / 2, right: spare }[settings.align] || 0);
    const w = Math.max(1, Math.ceil(at.width * k));
    const h = Math.max(1, Math.round(hifi.H * k));
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.left = `${left}px`;
    canvas.style.top = `${g.taskbarTop + g.taskbarHeight - h / dpr()}px`;
    canvas.style.width = `${w / dpr()}px`;
    canvas.style.height = `${h / dpr()}px`;

    cabinet.width = w;
    cabinet.height = h;
    const c = cabinet.getContext("2d");
    c.setTransform(k, 0, 0, k, 0, 0);
    hifi.drawCabinet(c, at, look());
    stripKey = "";
    draw();
    sendHits();
  }

  function applySettings(s) {
    settings = s || {};
    applyGeometry(geo);
  }

  function sendHits() {
    if (!geo || !at) return;
    const top = geo.taskbarTop + geo.taskbarHeight - hifi.H * unit;
    const rect = (r) => ({ x: left + r.x * unit, y: top + r.y * unit, w: r.w * unit, h: r.h * unit });
    // Mặt máy đặc ruột, nhưng chỉ đĩa và phím là bấm được: chỗ khác để click đi qua.
    const rects = controllable()
      ? [rect({ x: at.disc.x - 40, y: at.disc.y - 12, w: 80, h: 25 }), ...Object.values(at.key).map(rect)]
      : [];
    const text = JSON.stringify(rects);
    if (text === hits) return;
    hits = text;
    send("hitRegions", rects);
  }

  // ---- chữ và ảnh bìa ----

  function caption() {
    const song = deck.song();
    if (song) return [song.title || words.untitled, song.artist || ""];
    return deck.playing() ? [words.ear, words.earHint] : [words.idle, words.hint];
  }

  /** Vẽ sẵn một dòng chữ có quầng sáng: tô bóng mỗi khung hình thì tốn, chép ảnh thì không. */
  function line(text, size, color, glow) {
    const k = unit * dpr();
    const c = document.createElement("canvas");
    const g = c.getContext("2d");
    const font = `600 ${size}px "Dial", "Segoe UI", sans-serif`;
    g.font = font;
    const w = Math.ceil(Math.min(1200, g.measureText(text).width || 0)) + 3;
    const h = size * 1.5;
    c.width = Math.max(1, Math.ceil(w * k));
    c.height = Math.max(1, Math.ceil(h * k));
    g.setTransform(k, 0, 0, k, 0, 0);
    g.font = font;
    g.textBaseline = "alphabetic";
    g.shadowColor = glow || "transparent";
    g.shadowBlur = glow ? 2.5 * k : 0;
    g.fillStyle = color;
    g.fillText(text, 1, size * 1.08);
    return { canvas: c, w: c.width / k, h: c.height / k };
  }

  function makeStrip() {
    if (!at.dial) return;
    const [title, artist] = caption();
    const lamp = look().lamp;
    const key = `${title}\n${artist}\n${lamp}\n${at.dial.w}\n${unit * dpr()}`;
    if (key === stripKey) return;
    stripKey = key;
    const top = line(title, 11.5, "#fff1d6", lamp);
    strip = {
      title: top,
      artist: artist ? line(artist, 8.8, lamp, null) : null,
      loop: top.w <= at.dial.w - 14 ? 0 : top.w + SCROLL.gap,
    };
    scroll = 0;
    scrollWait = SCROLL.wait;
  }

  function loadCover() {
    const url = deck.state.cover;
    if (url === coverUrl) return;
    coverUrl = url;
    coverImage = null;
    if (!url) return;
    const img = new Image();
    img.onload = () => {
      if (coverUrl !== url) return;
      coverImage = img;
      if (running) draw();
    };
    img.src = url;
  }

  // ---- vẽ ----

  function draw() {
    if (!geo || !at) return;
    makeStrip();
    loadCover();
    const k = unit * dpr();
    const s = deck.state;
    const g = ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(cabinet, 0, 0);
    g.setTransform(k, 0, 0, k, 0, 0);
    hifi.drawStrobe(g, at, s.angle);
    // Đĩa ló ra từ sau bìa, rồi mới nằm lên trên mâm.
    hifi.drawRecord(g, at, s);
    hifi.drawSleeve(g, at, s, coverImage);
    hifi.drawArm(g, at, s, ARM.end);
    const now = Date.now();
    const on = s.status !== "stopped" || deck.playing();
    hifi.drawDial(g, at, look(), { strip, scroll, light, pixel: k, needle: on ? deck.progress(now) : null });
    hifi.drawMeters(g, at, look(), s, light);
    const ok = controllable();
    hifi.drawKeys(g, at, look(), s, {
      playing: deck.playing(),
      can: { prev: ok && deck.can("prev"), play: ok && deck.can("play"), next: ok && deck.can("next") },
    });
  }

  /** Đèn sáng dần khi có nhạc, và tắt dần. */
  const lamp = () => (deck.playing() ? 1 : deck.state.status === "paused" ? 0.55 : 0.18);

  function stepLook(dt) {
    const want = lamp();
    light = Math.abs(want - light) < 0.01 ? want : light + (want - light) * Math.min(1, dt / 350);
    if (!strip || !strip.loop || !deck.playing()) return;
    if (scrollWait > 0) {
      scrollWait -= dt;
      return;
    }
    scroll += (SCROLL.speed * dt) / 1000;
    if (scroll >= strip.loop) {
      scroll = 0;
      scrollWait = SCROLL.wait * 2;
    }
  }

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    const dt = Math.min(100, now - last);
    last = now;
    deck.step(dt, Date.now());
    stepLook(dt);
    draw();
    // Máy đứng yên thì không hẹn giờ nữa: không tốn gì cho tới khi có tín hiệu mới.
    if (deck.busy() || light !== lamp()) timer = setTimeout(tick, TICK);
  }

  function wake() {
    if (!running || timer !== null) return;
    last = performance.now();
    timer = setTimeout(tick, TICK);
  }

  function start() {
    running = true;
    wake();
  }

  function stop() {
    running = false;
    clearTimeout(timer);
    timer = null;
  }

  // ---- click ----

  function partAt(ev) {
    if (!at || !controllable()) return null;
    const x = ev.offsetX / unit;
    const y = ev.offsetY / unit;
    for (const [part, k] of Object.entries(at.key)) {
      if (x >= k.x && x < k.x + k.w && y >= k.y - 3 && y < k.y + k.h + 1) return part;
    }
    const dx = (x - at.disc.x) / 40;
    const dy = (y - at.disc.y) / 12.5;
    return dx * dx + dy * dy <= 1 ? "record" : null;
  }

  canvas.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    const part = partAt(ev);
    if (!part) return;
    const action = deck.press(part);
    if (action) send("request", { name: "media.control", args: { action } }, `m${++requests}`);
    wake();
  });
  canvas.addEventListener("pointermove", (ev) => {
    canvas.style.cursor = partAt(ev) ? "pointer" : "default";
  });
  canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());

  // ---- tin nhắn ----

  function setCapabilities(list) {
    capabilities = Array.isArray(list) ? list : [];
    sendHits();
    if (geo) draw();
  }

  function onSignal(name, p) {
    if (name === "media.nowPlaying") deck.setMedia(p);
    else if (name === "audio") deck.setAudio(p);
    else return;
    wake();
  }

  window.addEventListener("message", (ev) => {
    if (ev.source !== parent) return;
    const m = ev.data;
    if (!m || m.td !== 1 || typeof m.kind !== "string") return;
    const d = m.data || {};
    switch (m.kind) {
      case "init":
        words = String(d.locale || "vi").startsWith("vi") ? WORDS.vi : WORDS.en;
        interactive = d.interactive === true;
        capabilities = Array.isArray(d.capabilities) ? d.capabilities : [];
        settings = d.settings || {};
        applyGeometry(d.geometry);
        send("ready");
        start();
        break;
      case "settingsChanged":
        applySettings(d.settings);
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
        onSignal(d.name, d.payload);
        break;
      case "interactionChanged":
        interactive = d.enabled === true;
        setCapabilities(capabilities);
        break;
      case "capabilitiesChanged":
        setCapabilities(d.capabilities);
        break;
      case "result":
        if (d.ok === false) {
          deck.refuse();
          wake();
        }
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  // Phông trong gói tải sau khung hình đầu: vẽ lại chữ khi nó tới.
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load('600 12px "Dial"', "Aa"), document.fonts.load('600 12px "Dial"', "ăạ")])
      .then(() => {
        stripKey = "";
        if (running) draw();
      })
      .catch(() => {});
  }

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  window.addEventListener("unhandledrejection", (e) => send("error", { message: String(e.reason) }));
})();
