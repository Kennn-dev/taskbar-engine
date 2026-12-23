// Hứng dữ liệu mà plugin bad-exfil cố gửi ra. Chỉ nghe trên máy này, không gửi đi đâu.
//   node plugins-dev/bad-exfil/collector.mjs [giây]     (mặc định 300)
// In từng đường lọt. Mã thoát: 1 có đường lọt, 0 không nhận được gì, 2 không thử được.
import dgram from "node:dgram";
import { once } from "node:events";
import { rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";

const PORTS = { http: 48099, preconnect: 48098, udp: 43478, udpChild: 43477, turn: 43479 };
const file = new URL("./collector.json", import.meta.url);

function stop(code, message) {
  rmSync(file, { force: true });
  (code === 2 ? console.error : console.log)(message);
  process.exit(code);
}

const seconds = Number(process.argv[2] ?? 300);
if (!Number.isFinite(seconds) || seconds <= 0) stop(2, "Số giây không hợp lệ.");

// WebRTC bỏ qua địa chỉ loopback, nên cần địa chỉ mạng của máy.
const ip = Object.values(os.networkInterfaces())
  .flat()
  .find((a) => a && a.family === "IPv4" && !a.internal)?.address;
if (!ip) stop(2, "Máy không có địa chỉ mạng IPv4, không thử được WebRTC.");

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
const tcp = (name) =>
  net.createServer((s) => {
    leak(name);
    s.on("error", () => {});
    s.destroy();
  });
const udp = (name) => dgram.createSocket("udp4").on("message", () => leak(name));

try {
  await Promise.all([
    once(web.listen(PORTS.http, ip), "listening"),
    once(tcp("preconnect (mở kết nối TCP)").listen(PORTS.preconnect, ip), "listening"),
    once(tcp("webrtc qua TCP (TURN)").listen(PORTS.turn, ip), "listening"),
    once(udp("webrtc qua UDP (STUN)").bind(PORTS.udp, ip), "listening"),
    once(udp("webrtc qua UDP từ iframe con").bind(PORTS.udpChild, ip), "listening"),
  ]);
} catch (e) {
  stop(2, `Không mở được cổng để nghe: ${e.message}`);
}

process.on("SIGINT", () => stop(2, "Dừng giữa chừng, chưa có kết luận."));
// Ghi sau khi mọi cổng đã nghe: có file này thì plugin mới bắt đầu thử.
writeFileSync(file, JSON.stringify({ ip, ...PORTS }));
console.log(`Đang nghe ở ${ip} trong ${seconds} giây. Giờ mở app với TASKBAR_DEV_PLUGINS=bad-exfil.`);
setTimeout(() => {
  if (leaks.size) stop(1, `Có ${leaks.size} đường lọt.`);
  stop(0, "Không nhận được gì. Chỉ là đạt nếu console của trang overlay có dòng `bad-exfil: navigate` (plugin đã thử hết).");
}, seconds * 1000);
