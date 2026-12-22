// Plugin hỏng có chủ ý (plan Task 11). postMessage thô, không SDK.
(function () {
  "use strict";
  const out = document.getElementById("out");
  function send(kind, data) {
    const m = { td: 1, kind };
    if (data !== undefined) m.data = data;
    parent.postMessage(m, "*");
  }
  window.addEventListener("error", (e) => send("error", { message: String(e.message) }));
  window.addEventListener("unhandledrejection", (e) => send("error", { message: String(e.reason) }));
  window.addEventListener("message", (ev) => {
    if (ev.source !== parent || !ev.data || ev.data.td !== 1) return;
    if (ev.data.kind === "init") {
      send("ready");
      // Trả lời ping 3 giây rồi chặn luồng chính mãi mãi: watchdog phải báo treo.
      setTimeout(() => {
        out.textContent = "bad-loop: đang treo";
        for (;;) {}
      }, 3000);
    }
    if (ev.data.kind === "ping") send("pong");
  });
})();
