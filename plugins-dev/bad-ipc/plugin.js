// Plugin hỏng có chủ ý: thử gọi thẳng lệnh của app từ trong iframe. Mọi đường phải thất bại.
// Kết quả gửi về bằng kênh báo lỗi, xem ở tab Dev. postMessage thô, không SDK.
(function () {
  "use strict";
  function send(kind, data) {
    const m = { td: 1, kind };
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }
  const report = (way, result) => send("error", { message: "bad-ipc " + way + ": " + result });
  const timeout = () => new Promise((r) => setTimeout(() => r("im lặng"), 1500));
  async function attempt(way, run) {
    try {
      report(way, await Promise.race([Promise.resolve(run()).then((v) => "LỌT " + JSON.stringify(v)), timeout()]));
    } catch (e) {
      report(way, "bị chặn (" + String((e && e.message) || e).slice(0, 120) + ")");
    }
  }
  // "Im lặng" chưa chắc là không chạy: lệnh này để lại dòng "DAU-VET-IPC" trong log nếu chạy.
  // Trang overlay được phép gọi nó, nên chỉ có lớp cách ly iframe là chặn.
  const MARK = { instanceId: "00000000-0000-4000-8000-000000000000", error: false };
  // Lệnh chỉ đọc: có lọt cũng không hại gì.
  const COMMANDS = ["list_plugins", "read_recent_logs", "get_overlay_state"];
  async function run() {
    const t = window.__TAURI_INTERNALS__;
    report("__TAURI_INTERNALS__", t ? "có" : "không có");
    for (const c of COMMANDS) {
      if (t) await attempt("invoke " + c, () => t.invoke(c, { instanceId: null }));
      await attempt("fetch " + c, () =>
        fetch("http://ipc.localhost/" + c, { method: "POST", body: "{}" }).then((r) => r.text()),
      );
    }
    if (t) await attempt("invoke plugin_log", () => t.invoke("plugin_log", { ...MARK, text: "DAU-VET-IPC invoke" }));
    const w = window.chrome && window.chrome.webview;
    report("chrome.webview", w ? "có" : "không có");
    if (w && t) {
      const key = t.__TAURI_INVOKE_KEY__;
      const raw = { cmd: "plugin_log", callback: 1, error: 2, options: {}, payload: { ...MARK, text: "DAU-VET-IPC raw" }, __TAURI_INVOKE_KEY__: key };
      await attempt("webview.postMessage", () => (w.postMessage(JSON.stringify(raw)), new Promise(() => {})));
      if (t.postMessage) await attempt("internals.postMessage", () => (t.postMessage(raw), new Promise(() => {})));
    }
    report("xong", "");
  }
  window.addEventListener("message", (ev) => {
    if (ev.source !== parent || !ev.data || ev.data.td !== 1) return;
    if (ev.data.kind === "init") {
      send("ready");
      void run();
    }
    if (ev.data.kind === "ping") send("pong");
  });
})();
