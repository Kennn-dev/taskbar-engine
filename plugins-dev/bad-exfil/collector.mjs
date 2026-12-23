// Hứng dữ liệu mà plugin bad-exfil cố gửi ra. Chỉ nghe trên máy này, không gửi đi đâu.
//   node plugins-dev/bad-exfil/collector.mjs [giây]     (mặc định 60)
// In từng đường lọt; hết giờ thì thoát mã 1 nếu có đường lọt, mã 0 nếu không.
import dgram from "node:dgram";
import { rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";

const PORTS = { http: 48099, preconnect: 48098, udp: 43478, turn: 43479 };
const seconds = Number(process.argv[2] ?? 60);
const file = new URL("./collector.json", import.meta.url);

// WebRTC bỏ qua địa chỉ loopback, nên cần địa chỉ mạng của máy.
const ip = Object.values(os.networkInterfaces())
  .flat()
  .find((a) => a && a.family === "IPv4" && !a.internal)?.address;
if (!ip) {
  console.error("Máy không có địa chỉ mạng IPv4, không thử được WebRTC.");
  process.exit(2);
}

const leaks = new Set();
const leak = (what) => {
  if (!leaks.has(what)) console.log(`LỌT: ${what}`);
  leaks.add(what);
};

const web = http.createServer((q, r) => {
  leak(`http ${q.url}`);
  r.setHeader("Access-Control-Allow-Origin", "*");
  r.end("ok");
});
web.on("upgrade", (q, s) => {
  leak(`websocket ${q.url}`);
  s.destroy();
});
web.listen(PORTS.http, ip);
const tcp = (port, name) =>
  net
    .createServer((s) => {
      leak(name);
      s.on("error", () => {});
      s.destroy();
    })
    .listen(port, ip);
tcp(PORTS.preconnect, "preconnect (mở kết nối TCP)");
tcp(PORTS.turn, "webrtc qua TCP (TURN)");
dgram.createSocket("udp4").on("message", () => leak("webrtc qua UDP (STUN)")).bind(PORTS.udp, ip);

writeFileSync(file, JSON.stringify({ ip, ...PORTS }));
console.log(`Đang nghe ở ${ip} trong ${seconds} giây. Giờ mở app với plugin bad-exfil.`);
setTimeout(() => {
  rmSync(file, { force: true });
  console.log(leaks.size ? `Có ${leaks.size} đường lọt.` : "Không đường nào lọt.");
  process.exit(leaks.size ? 1 : 0);
}, seconds * 1000);
