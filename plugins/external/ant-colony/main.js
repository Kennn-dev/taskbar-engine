// Nối đàn kiến với host (postMessage thô, spec mục 9), vẽ lên canvas, lưu trang vở và nhận click.
(function () {
  "use strict";
  const pen = globalThis.AntPen;
  const { H } = globalThis.AntColony;

  /** Nhịp vẽ (ms) lúc thong thả và lúc tất bật. Nét vẽ tay nên ít hình mỗi giây vẫn đẹp. */
  const TICK_CALM = 66;
  const TICK_BUSY = 40;
  /** Phần nhìn thấy phía trên mép giấy, nơi kiến đi ra ngoài (ô). */
  const ABOVE = 11;
  const SAVE_EVERY = 15000;
  const TURN = 1500;
  const KEY = "nest";
  const MOODS = {
    vi: { free: "tự do", list: [[0.2, "ngủ gật"], [0.38, "thong thả"], [0.6, "chăm chỉ"], [0.85, "tất bật"], [2, "cuống lên!"]] },
    en: { free: "carefree", list: [[0.2, "dozing"], [0.38, "easy"], [0.6, "at work"], [0.85, "busy"], [2, "panic!"]] },
  };

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const back = document.createElement("canvas"); // giấy
  const nest = document.createElement("canvas"); // đất, hang, kho
  const old = document.createElement("canvas"); // trang vừa lật
  const colony = globalThis.AntColony.createColony(1 + Math.floor(Math.random() * 1e9));

  let geo = null;
  let settings = {};
  let moods = MOODS.vi;
  let interactive = false;
  let dark = true;
  let unit = 1;
  let above = 0; // ô
  let nestKey = "";
  let turning = 0;
  let timer = null;
  let running = false;
  let last = 0;
  let loaded = false;
  let savedAt = 0;
  let savedText = "";
  let shownCpu = null;
  let shownAt = 0;
  let hits = "";
  let requests = 0;
  let asked = null;
  const queen = { on: "A", d: 0, dir: 1, face: 1, phase: 0, speed: 0, size: 1, pose: "stand", carry: null, fall: null, wave: 0 };

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }

  const dpr = () => (geo && geo.dpr > 0 ? geo.dpr : 1);
  const paper = () => settings.paper !== false;
  const ink = () => pen.INKS[pen.inkName(settings.ink, colony.world.page)][paper() || !dark ? 0 : 1];
  /** Màu của những chỗ chừa trắng trong nét mực. */
  const gap = () => (paper() ? "#faf7ec" : dark ? "#20232a" : "#eef1f5");

  function size(c, w, h) {
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
  }

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    unit = Math.max(0.1, g.taskbarHeight / H);
    above = Math.min(ABOVE, Math.max(0, g.taskbarTop / unit));
    const k = unit * dpr();
    const w = Math.max(1, Math.round(g.width * dpr()));
    const h = Math.max(1, Math.round((H + above) * k));
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    size(canvas, w, h);
    canvas.style.top = `${g.taskbarTop + g.taskbarHeight - h / dpr()}px`;
    canvas.style.width = `${g.width}px`;
    canvas.style.height = `${h / dpr()}px`;
    colony.resize(g.width / unit);
    size(back, w, h);
    turning = 0;
    drawBack();
    nestKey = "";
    draw();
    sendHits();
  }

  function applySettings(s) {
    settings = s || {};
    applyGeometry(geo);
  }

  function setup(c) {
    const g = c.getContext("2d");
    const k = unit * dpr();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(k, 0, 0, k, 0, above * k);
    return g;
  }

  function drawBack() {
    const g = setup(back);
    if (paper()) pen.drawPaper(g, geo.width / unit, colony.world.margin);
  }

  /** Hang chỉ đổi khi có con gặm thêm đất hay cất thêm bánh, nên giữ sẵn thành ảnh. */
  function drawNest() {
    const key = `${colony.world.revision}|${ink()}|${canvas.width}x${canvas.height}`;
    if (key === nestKey) return;
    nestKey = key;
    size(nest, canvas.width, canvas.height);
    const g = setup(nest);
    pen.drawSoil(g, colony, ink(), geo.width / unit);
    pen.drawWalls(g, colony, ink());
    pen.drawStuff(g, colony, ink());
  }

  function mood() {
    const load = colony.load();
    if (!load) return moods.free;
    return moods.list.find(([to]) => colony.activity < to)[1];
  }

  /** Ghi chú viết tay ở lề. Số đổi mỗi 2 giây cho dễ đọc. */
  function drawNote(g) {
    if (settings.note === false || !colony.world.margin) return;
    const load = colony.load();
    if (load && Date.now() - shownAt > 2000) {
      shownCpu = Math.round(load.cpu * 100);
      shownAt = Date.now();
    }
    const word = mood();
    g.fillStyle = ink();
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    g.save();
    g.translate(colony.world.margin / 2 - 0.5, 0);
    g.rotate(-0.045);
    const font = (px) => `${px}px "Hand", "Segoe Print", cursive`;
    if (load && shownCpu !== null) {
      g.font = font(15.5);
      g.fillText(`${shownCpu}%`, 0, 15.5);
    } else {
      g.font = font(12);
      g.fillText(`tr. ${colony.world.page}`, 0, 14.5);
    }
    g.font = font(10.5);
    g.fillText(word, 0, 27.5);
    g.restore();
  }

  function drawLife(g) {
    const [color, blank] = [ink(), gap()];
    for (const k of colony.crumbs) pen.crumb(g, k.x, k.y, 1.8, k.turn, color);
    for (const a of colony.ants) {
      // Ra khỏi tờ giấy thì có viền giấy quanh nét mực, để thấy được trên hình nền tối.
      const out = paper() && colony.pose(a).y < 2;
      g.shadowColor = out ? "#fffdf6" : "transparent";
      g.shadowBlur = out ? 1.6 * unit * dpr() : 0;
      pen.drawAnt(g, colony, a, color, blank, false);
    }
    g.shadowColor = "transparent";
    g.shadowBlur = 0;
    // Kiến chúa vẽ sau cùng: thợ đi ngang thì khuất sau lưng.
    const { world } = colony;
    if (world.queen < world.dug - 14) {
      queen.d = colony.curves().A.find(world.queen + 6, (p) => p[1] > 14);
      queen.pose = colony.activity > 0.5 ? "sniff" : "stand";
      pen.drawAnt(g, colony, queen, color, blank, true);
    }
    pen.drawDust(g, colony, color);
  }

  function draw() {
    if (!geo) return;
    drawNest();
    const k = unit * dpr();
    const g = ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(back, 0, 0);
    g.drawImage(nest, 0, 0);
    g.setTransform(k, 0, 0, k, 0, above * k);
    drawNote(g);
    drawLife(g);
    if (turning > 0) drawTurn(g, k);
  }

  /** Lật trang: nếp gấp chạy từ phải sang trái, trang cũ cuộn theo, trang mới lộ ra phía sau. */
  function drawTurn(g, k) {
    const t = 1 - turning / TURN;
    const e = t * t * (3 - 2 * t);
    const w = geo.width / unit;
    const fold = w * (1 - e);
    const curl = Math.min(46, w - fold, fold + 46);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    const px = Math.round(fold * k);
    // Trang cũ còn nằm lại bên trái nếp gấp.
    g.clearRect(0, 0, px, canvas.height);
    if (px > 0) g.drawImage(old, 0, 0, px, canvas.height, 0, 0, px, canvas.height);
    g.setTransform(k, 0, 0, k, 0, above * k);
    const shade = g.createLinearGradient(fold, 0, fold + 16, 0);
    shade.addColorStop(0, "rgba(30,30,50,0.35)");
    shade.addColorStop(1, "rgba(30,30,50,0)");
    g.fillStyle = shade;
    if (paper()) g.fillRect(fold, 0.6, 16, H);
    const sheet = g.createLinearGradient(fold - curl, 0, fold, 0);
    sheet.addColorStop(0, "#d9d3c1");
    sheet.addColorStop(0.35, "#fffdf6");
    sheet.addColorStop(0.8, "#ece6d4");
    sheet.addColorStop(1, "#bdb6a2");
    g.fillStyle = sheet;
    g.beginPath();
    g.moveTo(fold, 0.6);
    g.lineTo(fold - curl + 3, -Math.min(above, 2.5));
    g.lineTo(fold - curl, H);
    g.lineTo(fold, H);
    g.closePath();
    g.fill();
    g.restore();
  }

  colony.onPage = () => {
    // `canvas` lúc này còn nguyên khung hình cuối của trang cũ.
    size(old, canvas.width, canvas.height);
    const g = old.getContext("2d");
    g.clearRect(0, 0, old.width, old.height);
    g.drawImage(canvas, 0, 0);
    turning = TURN;
    drawBack();
    save();
  };

  // ---- lưu ----

  function save() {
    if (!loaded) return;
    savedAt = Date.now();
    const value = colony.save();
    const text = JSON.stringify(value);
    if (text === savedText) return;
    savedText = text;
    send("storageSet", { key: KEY, value }, `s${++requests}`);
  }

  // ---- vòng lặp ----

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const now = performance.now();
    const dt = Math.min(100, now - last);
    last = now;
    queen.wave += (dt / 1000) * (2 + colony.activity * 5);
    colony.step(dt);
    if (turning > 0) turning = Math.max(0, turning - dt);
    draw();
    if (Date.now() - savedAt > SAVE_EVERY || Date.now() < savedAt) save();
    const calm = colony.activity < 0.35 && colony.crumbs.length === 0 && turning === 0;
    timer = setTimeout(tick, calm ? TICK_CALM : TICK_BUSY);
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    timer = setTimeout(tick, TICK_BUSY);
  }

  function stop() {
    if (running) save();
    running = false;
    clearTimeout(timer);
    timer = null;
  }

  // ---- click ----

  const feeding = () => interactive && settings.crumbs !== false;

  function sendHits() {
    if (!geo) return;
    const { door, dug } = colony.world;
    const rect = { x: door * unit, y: geo.taskbarTop, w: Math.max(1, (dug - door) * unit), h: geo.taskbarHeight };
    const rects = feeding() ? [paper() ? { ...rect, x: 0, w: geo.width } : rect] : [];
    const text = JSON.stringify(rects);
    if (text === hits) return;
    hits = text;
    send("hitRegions", rects);
  }

  canvas.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0 || !feeding() || !geo || ev.offsetY / unit < above) return;
    colony.drop(ev.offsetX / unit);
  });
  canvas.addEventListener("pointermove", () => {
    canvas.style.cursor = feeding() ? "pointer" : "default";
  });
  canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());

  // ---- tin nhắn ----

  function onSignal(name, p) {
    if (name === "sys.load") {
      const first = colony.load() === null;
      colony.setLoad(p);
      if (first) shownAt = 0;
    } else if (name === "system" && p) {
      dark = p.theme !== "light";
      if (geo) {
        nestKey = "";
        draw();
      }
    }
  }

  window.addEventListener("message", (ev) => {
    if (ev.source !== parent) return;
    const m = ev.data;
    if (!m || m.td !== 1 || typeof m.kind !== "string") return;
    const d = m.data || {};
    switch (m.kind) {
      case "init":
        moods = String(d.locale || "vi").startsWith("vi") ? MOODS.vi : MOODS.en;
        interactive = d.interactive === true;
        settings = d.settings || {};
        applyGeometry(d.geometry);
        asked = `g${++requests}`;
        send("storageGet", { key: KEY }, asked);
        send("ready");
        start();
        break;
      case "storageResult":
        if (m.id !== asked || loaded) break;
        // Đọc lỗi thì không ghi đè: có thể bản lưu vẫn còn đó.
        if (d.ok === false) break;
        loaded = true;
        savedAt = Date.now();
        colony.restore(d.value);
        if (geo) applyGeometry(geo);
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
        sendHits();
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  window.addEventListener("unhandledrejection", (e) => send("error", { message: String(e.reason) }));
})();
