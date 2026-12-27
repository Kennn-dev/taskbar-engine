// Nối cỗ máy với host (postMessage thô, spec mục 9): kích thước, bấm và kéo, lưu, nhịp vẽ.
(function () {
  "use strict";
  const { createMachine } = globalThis.ChainMachine;
  const B = globalThis.ChainBrass;

  const IDLE_MS = 5000; // lúc nghỉ chỉ thỉnh thoảng rỉ chút hơi
  const FIRST_RUN = 2500; // mới thêm vào thì tự chạy một lượt để giới thiệu
  /** Vùng bấm của mỗi bộ phận chỉ rộng chừng này (u); phần còn lại vẫn bấm xuyên xuống taskbar. */
  const GRIP = 40;
  const DRAG_FROM = 4;
  const MIN_TEXT = 12;
  const FONT = '"Segoe UI", system-ui, sans-serif';
  const KEY = "machine";

  const TEXT = {
    vi: {
      pull: "Gạt cần", hint: "kéo để dời, bấm để đổi", off: "Bật cho phép click để gạt cần",
      domino: "Domino", loop: "Vòng nhào lộn", cradle: "Con lắc Newton", sling: "Máy ném đá", screw: "Trục vít", lift: "Thang đối trọng",
    },
    en: {
      pull: "Pull the lever", hint: "drag to move, click to change", off: "Turn on clicks to pull the lever",
      domino: "Dominoes", loop: "Loop", cradle: "Newton's cradle", sling: "Trebuchet", screw: "Screw lift", lift: "Counterweight lift",
    },
  };

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const puff = B.makePuff(document.createElement("canvas"));
  const layers = new Map(); // hình đứng yên của từng loại bộ phận

  let settings = {};
  let geo = null;
  let locale = "vi";
  let interactive = false;
  let running = false;
  let frame = 0;
  let timer = null;
  let last = 0;
  let k = 1; // pixel màn hình cho mỗi u
  let machine = null;
  let built = "";
  let saved = null; // { order, runs }; null: chưa đọc xong
  let loaded = false;
  let nextRun = Infinity;
  let hover = null; // "lever" hoặc một bộ phận
  let press = null; // { unit, x, from, moved }
  let hits = "[]";

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }
  const t = (key) => (String(locale).startsWith("vi") ? TEXT.vi : TEXT.en)[key];
  const between = (v, a, b, fallback) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : fallback);
  const dpr = () => (geo && geo.dpr > 0 ? geo.dpr : 1);
  /** CSS px của instance → u. */
  const toU = (px) => (px * dpr()) / k;

  // ---- Lưu -------------------------------------------------------------------------

  function store() {
    if (!loaded) return; // chưa đọc xong thì đừng ghi đè bản cũ
    saved = { schemaVersion: 1, order: machine.order, runs: machine.runs };
    send("storageSet", { key: KEY, value: saved }, "set");
  }

  function onStorage(id, d) {
    if (id === "set") {
      if (!d.ok) send("log", ["cỗ máy: không lưu được cách xếp máy"]);
      return;
    }
    if (id !== "get" || loaded) return;
    if (!d.ok) return send("log", ["cỗ máy: không đọc được bản lưu, lần này không ghi đè"]);
    loaded = true;
    const v = d.value;
    if (!v || typeof v !== "object") return;
    saved = { order: Array.isArray(v.order) ? v.order : undefined, runs: Number.isInteger(v.runs) && v.runs >= 0 ? v.runs : 0 };
    built = "";
    applyGeometry(geo);
  }

  // ---- Kích thước ---------------------------------------------------------------------

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    const h = Math.max(1, Math.round(g.taskbarHeight * dpr()));
    const w = Math.max(1, Math.round(g.width * dpr()));
    k = h / B.H;
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.top = `${g.taskbarTop}px`;
    canvas.style.width = `${w / dpr()}px`;
    canvas.style.height = `${h / dpr()}px`;
    assemble();
    redraw();
  }

  function assemble() {
    const parts = Math.round(between(settings.parts, 1, 12, 6));
    const key = JSON.stringify([canvas.width, canvas.height, parts, settings.place]);
    if (machine) machine.steam = between(settings.steam, 0, 10, 6) / 10;
    if (key === built) return;
    built = key;
    layers.clear();
    hover = press = null;
    machine = createMachine({
      width: canvas.width / k, parts, place: settings.place,
      order: machine && !saved ? machine.order : saved?.order,
      count: saved?.runs ?? machine?.runs ?? 0,
      steam: between(settings.steam, 0, 10, 6) / 10,
    });
    machine.onDone = store;
  }

  const autoMs = () => (Number(settings.auto) > 0 ? Number(settings.auto) * 60_000 : Infinity);

  // ---- Vẽ -------------------------------------------------------------------------------

  function layer(part, side) {
    const id = `${part.type}${part.type === "tube" ? Math.round(part.w) : ""}${side}`;
    let c = layers.get(id);
    if (c) return c;
    c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(part.w * k));
    c.height = canvas.height;
    const x = c.getContext("2d");
    x.setTransform(k, 0, 0, k, 0, 0);
    B[side](x, part);
    layers.set(id, c);
    return c;
  }

  // Mỗi khung hình chỉ vẽ lại những đoạn có gì đổi: thường là một, hai bộ phận trong cả dây chuyền.
  let looks = new Map();
  let smoky = []; // đoạn có hơi nước và tia lửa ở khung trước, phải lau đi

  /** Dấu nhận dạng hình của một bộ phận: mọi con số trong trạng thái của nó. */
  function look(v) {
    if (typeof v === "number") return Math.round(v * 50);
    if (!v || typeof v !== "object") return v === true ? 1 : 0;
    let s = "";
    for (const key in v) if (typeof v[key] !== "function") s += `${look(v[key])},`;
    return s;
  }

  function dirty() {
    const spots = [...machine.puffs.map((q) => [q.x - q.r - 1, q.x + q.r + 1]), ...machine.sparks.map((s) => [s.x - 11, s.x + 11])];
    const list = [...spots, ...smoky];
    smoky = spots;
    const seen = new Map();
    for (const u of machine.line) {
      const now = `${u.x}|${look(u.part)}`;
      seen.set(u, now);
      // Nới hai bên vì bi lăn qua mép, tay đòn và vòng sóng chuông thò ra ngoài một chút.
      if (looks.get(u) !== now) list.push([u.x - 6, u.x + u.part.w + 6]);
    }
    looks = seen;
    list.sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const [a, b] of list) {
      const end = out[out.length - 1];
      if (end && a <= end[1]) end[1] = Math.max(end[1], b);
      else out.push([a, b]);
    }
    return out;
  }

  let captioned = "";
  function draw(all = false) {
    if (!geo || !machine) return;
    const text = caption();
    const note = text ? `${text.text}|${text.x}` : "";
    let ranges = dirty();
    if (all || note || captioned || machine.line.some((u) => u.held || u.x !== u.to)) ranges = [[0, canvas.width / k]];
    captioned = note;
    if (!ranges.length) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    for (const r of ranges) {
      r[0] = Math.floor(r[0] * k);
      r[1] = Math.ceil(r[1] * k);
      ctx.clearRect(r[0], 0, r[1] - r[0], canvas.height);
      ctx.rect(r[0], 0, r[1] - r[0], canvas.height);
    }
    ctx.clip();
    const units = machine.line.slice().sort((a, b) => !!a.held - !!b.held);
    for (const u of units) {
      const at = Math.round(u.x * k);
      if (!ranges.some((r) => at - 6 * k < r[1] && at + (u.part.w + 6) * k > r[0])) continue;
      // Bộ phận đang cầm trên tay thì nhấc lên khỏi bệ.
      const up = u.held ? -Math.round(1.6 * k) : 0;
      ctx.setTransform(1, 0, 0, 1, at, up);
      ctx.drawImage(layer(u.part, "paintBack"), 0, 0);
      ctx.setTransform(k, 0, 0, k, at, up);
      B.paintLive(ctx, u.part);
      ctx.setTransform(1, 0, 0, 1, at, up);
      ctx.drawImage(layer(u.part, "paintFront"), 0, 0);
    }
    ctx.setTransform(k, 0, 0, k, 0, 0);
    B.paintPuffs(ctx, machine.puffs, puff);
    B.paintSparks(ctx, machine.sparks);
    if (text) B.plaque(ctx, text.text, text.x, Math.max((MIN_TEXT * dpr()) / k, 11.5), FONT, canvas.width / k);
    ctx.restore();
  }

  /** Lời nhắc đang cần hiện, và chỗ đặt nó. */
  function caption() {
    if (machine.state !== "ready" || press?.moved) return null;
    let text = "";
    let x = 0;
    if (hover === "lever") {
      text = t("pull");
      x = machine.line[0].x + 28;
    } else if (hover) {
      text = `${t(hover.part.type)}: ${t("hint")}`;
      x = hover.x + (hover.part.w + GRIP) / 2 + 2; // đứng cạnh, không che bộ phận
    } else if (!interactive && machine.runs === 0) {
      text = t("off");
      x = machine.line[0].x + 28;
    }
    return text ? { text, x } : null;
  }

  function redraw() {
    draw(true);
    reportHits();
  }

  // ---- Bấm và kéo ---------------------------------------------------------------------------

  /** Các vùng bấm, đơn vị u: cần gạt trước, rồi phần giữa của từng bộ phận. */
  function zones() {
    if (!machine) return [];
    const lever = { unit: "lever", x: machine.line[0].x, w: 24 };
    const parts = machine.state === "ready" ? machine.movable().map((u) => ({ unit: u, x: u.x + (u.part.w - GRIP) / 2, w: GRIP })) : [];
    return [lever, ...parts];
  }

  function reportHits() {
    const u = k / dpr();
    const rects = interactive && geo ? zones().map((z) => ({ x: z.x * u, y: geo.taskbarTop, w: z.w * u, h: geo.taskbarHeight })) : [];
    const key = JSON.stringify(rects);
    if (key === hits || press) return; // đang kéo thì chuột đã được giữ sẵn
    hits = key;
    send("hitRegions", rects);
  }

  function find(e) {
    const x = toU(e.clientX);
    const y = e.clientY - geo.taskbarTop;
    if (y < 0 || y > geo.taskbarHeight) return null;
    return zones().find((z) => x >= z.x && x <= z.x + z.w)?.unit ?? null;
  }

  function start() {
    if (!machine.pull()) return;
    hover = null;
    nextRun = performance.now() + autoMs();
    wake();
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !running || !interactive || !geo) return;
    const unit = find(e);
    if (!unit) return;
    if (unit === "lever") return start();
    canvas.setPointerCapture?.(e.pointerId);
    press = { unit, x: toU(e.clientX), from: unit.x, moved: false };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!running || !interactive || !geo) return;
    if (press) {
      const dx = toU(e.clientX) - press.x;
      if (Math.abs(dx) > DRAG_FROM) press.moved = true;
      if (press.moved) machine.drag(press.unit, press.from + dx);
      wake();
      return;
    }
    const now = find(e);
    canvas.style.cursor = now === "lever" ? "pointer" : now ? "grab" : "";
    if (now !== hover) {
      hover = now;
      wake();
    }
  });
  function release(click) {
    if (!press) return;
    const { unit, moved } = press;
    press = null;
    if (moved) machine.drop(unit);
    else if (click) machine.swap(unit);
    if (moved || click) store();
    wake();
  }
  canvas.addEventListener("pointerup", () => release(true));
  for (const type of ["pointercancel", "lostpointercapture"]) canvas.addEventListener(type, () => release(false));
  canvas.addEventListener("pointerleave", () => {
    if (press) return;
    hover = null;
    wake();
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // ---- Nhịp --------------------------------------------------------------------------------------

  function tick() {
    frame = 0;
    if (!running || !machine) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    machine.step(dt);
    draw();
    reportHits();
    if (machine.moving) wake();
    else rest();
  }

  function wake() {
    if (!running || frame) return;
    clearTimeout(timer);
    timer = null;
    // Vừa đứng yên xong thì khung đầu tiên không tính quãng nghỉ.
    last = Math.max(last, performance.now() - 17);
    frame = requestAnimationFrame(tick);
  }

  /** Không có gì động thì ngừng vẽ, chờ tới lượt rỉ hơi hoặc giờ tự chạy. */
  function rest() {
    clearTimeout(timer);
    const now = performance.now();
    timer = setTimeout(() => {
      timer = null;
      if (performance.now() >= nextRun && !press) start();
      else machine.breathe();
      if (machine.moving) wake();
      else rest();
    }, Math.max(50, Math.min(IDLE_MS, nextRun - now)));
  }

  function resume() {
    if (running) return;
    running = true;
    last = performance.now();
    if (nextRun < last) nextRun = last + FIRST_RUN;
    wake();
  }

  function stop() {
    running = false;
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = 0;
    timer = null;
    hover = null;
    release(false);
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
        nextRun = settings.auto === "off" ? Infinity : performance.now() + FIRST_RUN;
        resume();
        break;
      case "settingsChanged": {
        const before = settings.auto;
        settings = d.settings || {};
        if (settings.auto !== before) nextRun = performance.now() + autoMs();
        applyGeometry(geo);
        if (running) rest(), wake();
        break;
      }
      case "resize":
        applyGeometry(d.geometry);
        wake();
        break;
      case "pause":
      case "destroy":
        stop();
        break;
      case "resume":
        resume();
        break;
      case "storageResult":
        onStorage(m.id, d);
        break;
      case "interactionChanged":
        interactive = !!d.enabled;
        if (!interactive) {
          hover = null;
          release(false);
        }
        if (geo) redraw();
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
})();
