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
  let n = 0;
  window.addEventListener("message", (ev) => {
    if (ev.source !== parent || !ev.data || ev.data.td !== 1) return;
    if (ev.data.kind === "init") {
      send("ready");
      // Vẫn trả lời ping, nhưng ném lỗi chưa bắt 2 lần mỗi giây: quá 20 lỗi/phút.
      setInterval(() => {
        n++;
        out.textContent = "bad-errors: " + n;
        setTimeout(() => {
          throw new Error("bad-errors #" + n);
        }, 0);
      }, 500);
    }
    if (ev.data.kind === "ping") send("pong");
  });
})();
