// Nối ga tàu với host (postMessage thô, spec mục 9), giữ đồng hồ và xếp thứ tự các lớp hình.
(function () {
  "use strict";
  const HIGH = 32;
  /** Tàu đang chạy trong khung thì ~30 hình/giây; ga vắng thì ~15. */
  const RUNNING = 33;
  const QUIET = 66;

  const { DAY, KINDS, STAND, near, next, place } = globalThis.TrainTable;
  const { at: lightAt, hourFor } = globalThis.TrainLight;
  const land = globalThis.TrainLand;
  const folk = globalThis.TrainFolk;

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const back = document.createElement("canvas");
  const front = document.createElement("canvas");

  let geo = null;
  let a = null;
  let p = null;
  let k = 1;
  let locale = "vi";
  let set = { station: "", every: 5, light: "auto", board: true, frame: true };
  let painted = "";
  let running = false;
  let timer = null;
  /** Đồng hồ: giây trong ngày và thứ, tính từ mốc `performance.now()`. */
  let base = null;

  function send(kind, data) {
    parent.postMessage(data === undefined ? { td: 1, kind } : { td: 1, kind, data }, "*");
  }

  function setClock(sec, weekday) {
    base = { sec, weekday, at: performance.now() };
  }
  function now() {
    if (!base) {
      const d = new Date();
      setClock(d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000, d.getDay());
    }
    const sec = base.sec + (performance.now() - base.at) / 1000;
    const days = Math.floor(sec / DAY);
    return { sec: sec - days * DAY, weekday: (((base.weekday + days) % 7) + 7) % 7 };
  }
  function onTime(t) {
    if (!t || ![t.hour, t.minute, t.second, t.weekday].every(Number.isFinite)) return;
    const sec = t.hour * 3600 + t.minute * 60 + t.second;
    const have = now();
    // Tín hiệu chỉ có giây chẵn: lệch dưới hơn một giây là bình thường, đừng kéo tàu giật lùi.
    const gap = have.sec - sec;
    if (gap < -0.3 || gap > 1.4 || have.weekday !== t.weekday) setClock(sec, t.weekday);
  }

  /** Vẽ lại hai tấm nền đứng yên khi sang phút khác, đổi cỡ hay đổi tùy chỉnh. */
  function scenery(sec) {
    const hour = hourFor(set.light, Math.floor(sec / 60) / 60);
    const key = [hour, canvas.width, canvas.height, a.width, set.station].join("|");
    if (key === painted) return;
    painted = key;
    p = lightAt(hour);
    for (const c of [back, front]) {
      c.width = canvas.width;
      c.height = canvas.height;
    }
    const b = back.getContext("2d");
    b.setTransform(k, 0, 0, k, 0, 0);
    land.backdrop(b, a, p, hour, set.station);
    const f = front.getContext("2d");
    f.setTransform(k, 0, 0, k, 0, 0);
    land.foreground(f, a, p);
  }

  const layer = (c) => ctx.drawImage(c, 0, 0, a.width, HIGH);

  /** Trả về true khi có tàu đang chạy trong khung. */
  function draw() {
    const { sec, weekday } = now();
    const time = sec;
    scenery(sec);
    const trains = near(sec, set.every, weekday);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, a.width, HIGH, 2.4);
    ctx.clip();
    layer(back);
    // Mây, sao nằm trước núi một chút cũng được: áp phích không cần đúng xa gần.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, a.width, 15);
    ctx.clip();
    folk.heavens(ctx, p, a, time, sec);
    ctx.restore();
    station();
    folk.boat(ctx, p, a, time, sec);
    folk.clockHands(ctx, a, p, sec);
    if (set.board) folk.board(ctx, p, a, next(sec, set.every, weekday), sec, locale);
    let moving = false;
    for (const one of trains) {
      const spot = place(one, a.station, a.width);
      if (!spot.visible) continue;
      moving ||= spot.moving;
      const open = Math.min(1, Math.max(0, (one.t + STAND - 0.6) / 0.9), Math.max(0, (-2 - one.t) / 0.9));
      const noseAt = (t) => place({ ...one, t }, a.station, a.width).nose;
      globalThis.TrainArt.draw(ctx, p, one, spot, { time, turn: spot.moved / 1.45, open: KINDS[one.kind].stops ? open : 0 }, noseAt);
    }
    layer(front);
    folk.posts(ctx, p, a, trains, time);
    folk.people(ctx, p, a, trains, sec, time);
    ctx.restore();
    if (set.frame) {
      ctx.strokeStyle = p.lit(land.CREAM);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(0.6, 0.6, a.width - 1.2, HIGH - 1.2, 2);
      ctx.stroke();
    }
    return moving;

    /** Nhà ga đứng trước mây: chép lại đúng phần nhà ga từ tấm nền. */
    function station() {
      const x = a.station - 6.4;
      ctx.drawImage(back, x * k, 0, 12.8 * k, 15 * k, x, 0, 12.8, 15);
    }
  }

  function applyGeometry(g) {
    if (!g) return;
    geo = g;
    const dpr = g.dpr > 0 ? g.dpr : 1;
    const w = Math.max(1, Math.round(g.width * dpr));
    const h = Math.max(1, Math.round(g.taskbarHeight * dpr));
    // Gán kích thước là xóa trắng canvas: chỉ làm khi thật sự đổi.
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.top = `${g.taskbarTop}px`;
    canvas.style.width = `${g.width}px`;
    canvas.style.height = `${g.taskbarHeight}px`;
    k = h / HIGH;
    a = land.plan(w / k);
    draw();
  }

  function applySettings(s) {
    const v = s || {};
    const every = Number(v.every);
    set = {
      station: typeof v.station === "string" ? v.station.trim().slice(0, 16) : "",
      every: [2, 5, 10, 20].includes(every) ? every : 5,
      light: typeof v.light === "string" ? v.light : "auto",
      board: v.board !== false,
      frame: v.frame !== false,
    };
    if (geo) draw();
  }

  function tick() {
    timer = null;
    if (!running || !geo) return;
    const moving = draw();
    timer = setTimeout(tick, moving ? RUNNING : QUIET);
  }
  function start() {
    if (running) return;
    running = true;
    timer = setTimeout(tick, RUNNING);
  }
  function stop() {
    running = false;
    clearTimeout(timer);
    timer = null;
    // Lúc dừng máy có thể ngủ, và `performance.now()` có thể đứng: chạy lại thì hỏi giờ từ đầu.
    base = null;
  }

  window.addEventListener("message", (ev) => {
    if (ev.source !== parent) return;
    const m = ev.data;
    if (!m || m.td !== 1 || typeof m.kind !== "string") return;
    const d = m.data || {};
    switch (m.kind) {
      case "init":
        locale = d.locale || "vi";
        applySettings(d.settings);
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
        if (d.name === "time") onTime(d.payload);
        break;
      case "ping":
        send("pong");
        break;
    }
  });

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  window.addEventListener("unhandledrejection", (e) => send("error", { message: String(e.reason) }));
})();
