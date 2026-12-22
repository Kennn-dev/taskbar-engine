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
      // CSP connect-src không cho mạng ngoài (manifest không khai báo network), và
      // cũng không cho đọc file của plugin khác (origin khác).
      const tries = ["https://example.com/", "http://tdp0.localhost/p/manifest.json"];
      for (const url of tries) {
        fetch(url).then(
          () => send("log", ["bad-fetch: KHÔNG bị chặn " + url]),
          (e) => send("error", { message: "bad-fetch bị chặn " + url + ": " + e }),
        );
      }
      out.textContent = "bad-fetch: đã thử";
    }
    if (ev.data.kind === "ping") send("pong");
  });
})();
