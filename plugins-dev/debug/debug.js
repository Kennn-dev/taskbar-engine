// Plugin gỡ lỗi: chỉ dùng postMessage thô (không SDK), hiện mọi thứ host gửi xuống.
(function () {
  "use strict";
  const out = document.getElementById("out");
  const pic = document.getElementById("pic");
  const box = document.getElementById("box");
  const pausedEl = document.getElementById("paused");

  const st = {
    init: null,
    settings: {},
    geometry: null,
    signals: {},
    paused: false,
    interactive: false,
    fetched: "…",
    storage: "…",
    shared: "…",
    capabilities: [],
    asked: "…",
    msgs: 0,
  };
  let nextId = 1;

  function send(kind, data, id) {
    const m = { td: 1, kind };
    if (id !== undefined) m.id = id;
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }

  function short(v) {
    const s = JSON.stringify(v);
    return s && s.length > 90 ? s.slice(0, 87) + "…" : s;
  }

  function render() {
    const s = st.settings;
    const lines = [];
    if (st.init) {
      lines.push(`id ${st.init.instanceId} · ${st.init.locale} · interactive ${st.interactive} · msgs ${st.msgs}`);
      lines.push(`geometry ${short(st.geometry)}`);
      lines.push(`init.signals ${short(st.init.signals)} · fetch ${st.fetched} · storage ${st.storage} · plugin ${st.shared}`);
      lines.push(`capabilities ${short(st.capabilities)} · request ${st.asked}`);
      const vals = Object.keys(s).map((k) => `${k}=${short(s[k])}`);
      lines.push(`settings ${vals.join(" ")}`);
      if (s.showSignals !== false) {
        for (const name of Object.keys(st.signals)) lines.push(`${name} ${short(st.signals[name])}`);
      }
      if (s.label) lines.unshift(String(s.label));
    } else {
      lines.push("đang chờ init…");
    }
    out.textContent = lines.join("\n");
    out.style.color = s.color || "#00ff88";
    out.style.fontFamily = s.font ? `"${s.font}", monospace` : "monospace";
    if (typeof s.picture === "string" && s.picture) pic.src = s.picture;
    pausedEl.style.display = st.paused ? "block" : "none";
    box.style.display = st.interactive ? "block" : "none";
  }

  function reportBox() {
    // Hiện ô trước khi đo: phần tử `display: none` có kích thước 0.
    box.style.display = st.interactive ? "block" : "none";
    if (!st.interactive) return send("hitRegions", []);
    const r = box.getBoundingClientRect();
    send("hitRegions", [{ x: r.left, y: r.top, w: r.width, h: r.height }]);
  }

  /** Nhờ host làm việc (spec mục 7b). Kết quả hiện ở dòng `request`. */
  function ask(name, args) {
    const id = `r${nextId++}`;
    st.asked = `${name} …`;
    st.askedId = id;
    st.askedName = name;
    send("request", { name, args }, id);
  }

  /** Tiếng "ding" ngắn, tự tính từng mẫu. */
  function ding() {
    const rate = 24000;
    const samples = new Float32Array(rate / 2);
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate;
      samples[i] = Math.sin(2 * Math.PI * 660 * t) * Math.exp(-6 * t) * 0.6;
    }
    ask("audio.play", { samples, sampleRate: rate, voice: "ding" });
  }

  // Bấm ô: phát tiếng. Chuột phải: dừng hoặc chạy nhạc.
  box.addEventListener("click", ding);
  box.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    ask("media.control", { action: "toggle" });
  });

  // Ô kéo được, để thử vùng nhận click (Task 14).
  let drag = null;
  box.addEventListener("pointerdown", (e) => {
    drag = { dx: e.clientX - box.offsetLeft };
    box.setPointerCapture(e.pointerId);
  });
  box.addEventListener("pointermove", (e) => {
    if (!drag) return;
    box.style.left = `${e.clientX - drag.dx}px`;
    reportBox();
  });
  box.addEventListener("pointerup", () => {
    drag = null;
  });

  window.addEventListener("message", (ev) => {
    if (ev.source !== parent) return;
    const m = ev.data;
    if (!m || m.td !== 1 || typeof m.kind !== "string") return;
    st.msgs++;
    const d = m.data || {};
    switch (m.kind) {
      case "init":
        st.init = d;
        st.settings = d.settings || {};
        st.geometry = d.geometry;
        st.interactive = !!d.interactive;
        st.capabilities = d.capabilities || [];
        send("ready");
        // Spec mục 7: plugin đọc được file trong gói của chính nó.
        fetch("data.json")
          .then((r) => r.json())
          .then((j) => {
            st.fetched = j.fetched ? "ok" : "lạ";
            render();
          })
          .catch((e) => {
            st.fetched = "lỗi";
            send("error", { message: `fetch data.json: ${e}` });
            render();
          });
        st.getId = `s${nextId++}`;
        send("storageGet", { key: "runs" }, st.getId);
        // Chỗ lưu chung của plugin: số này còn khi gỡ rồi thêm lại plugin.
        st.sharedId = `s${nextId++}`;
        send("storageGet", { key: "runs", scope: "plugin" }, st.sharedId);
        reportBox();
        send("log", ["debug: init", d.instanceId]);
        break;
      case "settingsChanged":
        st.settings = d.settings || {};
        break;
      case "resize":
        st.geometry = d.geometry;
        reportBox();
        break;
      case "pause":
        st.paused = true;
        break;
      case "resume":
        st.paused = false;
        break;
      case "destroy":
        send("log", ["debug: destroy"]);
        break;
      case "signal":
        if (d && typeof d.name === "string") st.signals[d.name] = d.payload;
        break;
      case "ping":
        send("pong");
        break;
      case "interactionChanged":
        st.interactive = !!d.enabled;
        reportBox();
        break;
      case "capabilitiesChanged":
        st.capabilities = d.capabilities || [];
        break;
      case "result":
        if (m.id === st.askedId) {
          st.asked = `${st.askedName} ${d.ok ? "ok" : d.code} ${d.ok ? (short(d.value) ?? "") : (d.message ?? "")}`;
        }
        break;
      case "storageResult":
        if (m.id === st.sharedId || m.id === st.sharedSetId) {
          const known = d.ok && d.scope === "plugin";
          st.shared = known ? `ok ${st.sharedRuns ?? ""}` : d.ok ? "host cũ" : `lỗi (${d.error})`;
          if (known && m.id === st.sharedId) {
            const runs = (Number(d.value) || 0) + 1;
            st.sharedRuns = runs;
            st.sharedSetId = `s${nextId++}`;
            send("storageSet", { key: "runs", value: runs, scope: "plugin" }, st.sharedSetId);
          }
          break;
        }
        st.storage = d.ok ? `ok ${short(d.value)}` : `lỗi (${d.error})`;
        if (d.ok && m.id === st.getId) {
          send("storageSet", { key: "runs", value: (Number(d.value) || 0) + 1 }, `s${nextId++}`);
        }
        break;
    }
    if (!st.paused || m.kind === "pause") render();
  });

  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  render();
})();
