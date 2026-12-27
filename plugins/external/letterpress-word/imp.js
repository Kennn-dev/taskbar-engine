// Chú quỷ nhỏ học việc ở xưởng in ("printer's devil"). Từng khớp cử động riêng; vẽ như tranh khắc gỗ.
(function () {
  "use strict";

  const UPPER = 10.5;
  const LOWER = 10.5;

  const ease = (t) => t * t * (3 - 2 * t);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /** Khuỷu tay sao cho bàn tay chạm đúng `to`. */
  function elbow(from, to, side) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const d = clamp(Math.hypot(dx, dy), 1, UPPER + LOWER - 0.2);
    const a = Math.atan2(dy, dx);
    const b = Math.acos(clamp((UPPER * UPPER + d * d - LOWER * LOWER) / (2 * UPPER * d), -1, 1)) * side;
    return {
      mid: { x: from.x + Math.cos(a + b) * UPPER, y: from.y + Math.sin(a + b) * UPPER },
      end: { x: from.x + Math.cos(a) * d, y: from.y + Math.sin(a) * d },
    };
  }

  /** Những việc vặt lúc rảnh, mỗi việc dài bao nhiêu mili giây. */
  const HABITS = { wipe: 1500, yawn: 1900, tap: 1600, point: 1700, scratch: 1300 };

  /**
   * Dáng ở thời điểm `t` (ms) của việc `act`. Tọa độ tay tính từ chân chú thợ, y âm là lên trên.
   * `grip`: chỗ tay quay so với chân, khi đang quay máy.
   */
  function pose({ act, t, grip, clock, watch, asleep }) {
    const breath = Math.sin(clock / 620);
    const p = {
      lean: 0, squat: 0, hop: 0, head: 0, look: watch ?? 0, blink: clock % 3900 < 120, mouth: 0,
      near: { x: -6, y: -11 }, far: { x: 6, y: -11 }, toe: 0, tail: Math.sin(clock / 700) * 0.6, paper: false, breath,
    };
    const u = clamp(t / (HABITS[act] || 1000), 0, 1);
    const wave = Math.sin(u * Math.PI);
    switch (act) {
      case "crank":
        p.near = grip;
        p.far = { x: grip.x + 2.5, y: grip.y + 1 };
        p.lean = clamp((grip.x + 17) * -0.34, -5, 5);
        p.squat = clamp((grip.y + 18) * 0.24, -1, 2.6);
        p.look = -1;
        p.head = p.lean * -0.02;
        p.tail = Math.sin(clock / 160);
        break;
      case "wipe":
        p.near = { x: -6 + wave * 4 + Math.sin(u * 14) * 2.6 * wave, y: -11 - wave * 24 };
        p.head = -0.12 * wave;
        p.blink = wave > 0.6;
        break;
      case "yawn":
        p.mouth = wave;
        p.near = { x: -6 - wave * 7, y: -11 - wave * 24 };
        p.far = { x: 6 + wave * 7, y: -11 - wave * 25 };
        p.head = -0.2 * wave;
        p.blink = wave > 0.35;
        break;
      case "tap":
        p.toe = Math.max(0, Math.sin(t / 95)) * 2.4;
        p.near = { x: -1.5, y: -17 };
        p.far = { x: 2, y: -16 };
        p.look = -1;
        break;
      case "point": {
        const k = ease(clamp(wave * 1.8, 0, 1));
        p.near = { x: -6 - k * 16 - Math.max(0, Math.sin(t / 110)) * 2 * k, y: -11 - k * 10 };
        p.look = -1;
        p.lean = -2 * k;
        break;
      }
      case "scratch":
        p.far = { x: 6 + wave * 1.5 + Math.sin(t / 45) * 1.2 * wave, y: -11 - wave * 26 };
        p.head = 0.16 * wave;
        break;
      case "cheer": {
        const j = Math.abs(Math.sin(t / 190));
        p.hop = j * 3.4;
        p.squat = (1 - j) * 1.8;
        p.near = { x: -11 - j * 2, y: -34 - j * 6 };
        p.far = { x: 11 + j * 2, y: -34 - j * 6 };
        p.mouth = 0.6;
        p.tail = Math.sin(t / 90) * 1.3;
        break;
      }
      case "shrug": {
        const k = ease(clamp(Math.sin(clamp(t / 1500, 0, 1) * Math.PI) * 1.6, 0, 1));
        p.near = { x: -6 - k * 11, y: -11 - k * 14 };
        p.far = { x: 6 + k * 11, y: -11 - k * 14 };
        p.head = Math.sin(t / 130) * 0.14 * k;
        p.squat = -k * 0.8;
        break;
      }
      case "read":
        // Đọc tờ giấy vừa in, thỉnh thoảng giở một góc.
        p.near = { x: -8.5, y: -17 + breath * 0.3 };
        p.far = { x: 3.5, y: -17 + breath * 0.3 };
        p.paper = true;
        p.look = -0.5;
        p.head = -0.1;
        p.lean = -0.6;
        break;
    }
    if (asleep) p.blink = true;
    return p;
  }

  function limb(x, a, b, c, w) {
    x.lineWidth = w;
    x.beginPath();
    x.moveTo(a.x, a.y);
    x.lineTo(b.x, b.y);
    x.lineTo(c.x, c.y);
    x.stroke();
  }

  /** Vẽ với chân ở (cx, ground). */
  function paint(x, cx, ground, p, c) {
    x.save();
    x.translate(cx, ground - p.hop);
    x.lineCap = "round";
    x.lineJoin = "round";
    x.strokeStyle = c.ink;
    x.fillStyle = c.ink;
    const hip = { x: p.lean * 0.4, y: -12 + p.squat };
    const chest = { x: p.lean, y: -22 + p.squat - p.breath * 0.25 };
    // Đuôi nhọn vẫy sau lưng.
    x.lineWidth = 1.3;
    const tx = 13 + p.tail * 2;
    const ty = -15 - p.tail * 4;
    x.beginPath();
    x.moveTo(hip.x + 3, hip.y + 1);
    x.bezierCurveTo(hip.x + 10, hip.y + 7, 14, -4, tx, ty);
    x.stroke();
    x.beginPath();
    x.moveTo(tx, ty - 4);
    x.lineTo(tx + 2.8, ty + 0.8);
    x.lineTo(tx - 2.6, ty + 0.6);
    x.closePath();
    x.fill();
    // Tay xa nằm sau thân.
    const back = { x: chest.x + 3.6, y: chest.y + 1.5 };
    // Tay giơ lên thì khuỷu chìa ra ngoài, tay buông thì khuỷu gập về sau.
    const b = elbow(back, p.far, p.far.x < 0 || p.far.y < back.y - 3 ? 1 : -1);
    limb(x, back, b.mid, b.end, 2.5);
    // Chân, có đầu gối và mũi giày.
    for (const s of [-1, 1]) {
      const foot = { x: s * 3.7, y: -1.2 };
      const knee = { x: (hip.x + s * 2.2 + foot.x) / 2 - 0.6 - p.squat * 0.5, y: (hip.y + foot.y) / 2 };
      limb(x, { x: hip.x + s * 2.2, y: hip.y }, knee, foot, 2.7);
      x.beginPath();
      x.ellipse(foot.x - 1.3, -1.1 - (s < 0 ? p.toe * 0.5 : 0), 3.2, 1.5, s < 0 ? p.toe * 0.16 : 0, 0, 7);
      x.fill();
    }
    // Thân.
    x.beginPath();
    x.moveTo(chest.x - 4.6, chest.y);
    x.quadraticCurveTo(chest.x, chest.y - 2.6, chest.x + 4.6, chest.y);
    x.lineTo(hip.x + 4.6, hip.y + 2);
    x.lineTo(hip.x - 4.6, hip.y + 2);
    x.closePath();
    x.fill();
    // Tạp dề đỏ, lệch bản một chút như in chồng màu.
    x.fillStyle = c.red;
    x.beginPath();
    x.moveTo(chest.x - 3.4, chest.y + 2.6);
    x.lineTo(chest.x + 2.2, chest.y + 2.6);
    x.lineTo(hip.x + 3.4, hip.y + 4.6);
    x.lineTo(hip.x - 4.8, hip.y + 4.6);
    x.closePath();
    x.fill();
    x.fillStyle = c.paper;
    x.fillRect(hip.x - 2.4, hip.y - 1.4, 3.4, 0.8);
    head(x, chest, p, c);
    if (p.paper) page(x, p, c);
    // Tay gần nằm trước.
    const front = { x: chest.x - 3.2, y: chest.y + 1.8 };
    const f = elbow(front, p.near, p.near.y < front.y - 3 ? -1 : 1);
    x.strokeStyle = c.paper;
    limb(x, front, f.mid, f.end, 4);
    x.strokeStyle = c.ink;
    limb(x, front, f.mid, f.end, 2.7);
    x.fillStyle = c.ink;
    x.beginPath();
    x.arc(f.end.x, f.end.y, 1.9, 0, 7);
    x.fill();
    x.restore();
  }

  function head(x, chest, p, c) {
    x.save();
    x.translate(chest.x - 0.4, chest.y - 8.6);
    x.rotate(p.head);
    // Tai và sừng.
    for (const s of [-1, 1]) {
      x.fillStyle = c.ink;
      x.beginPath();
      x.moveTo(s * 6, -1);
      x.lineTo(s * 10.6, -3.4);
      x.lineTo(s * 6, 2.6);
      x.closePath();
      x.fill();
      x.fillStyle = c.red;
      x.beginPath();
      x.moveTo(s * 2.4, -6);
      x.quadraticCurveTo(s * 5.6, -8, s * 5, -11.2);
      x.quadraticCurveTo(s * 8, -8, s * 5.8, -3.8);
      x.closePath();
      x.fill();
    }
    x.fillStyle = c.ink;
    x.beginPath();
    x.ellipse(0, 0, 7.6, 7.2, 0, 0, 7);
    x.fill();
    const dx = p.look * 1.5;
    // Mặt khoét sáng như nét dao khắc.
    x.fillStyle = c.sheet;
    for (const s of [-1, 1]) {
      x.beginPath();
      if (p.blink) x.rect(s * 3 + dx - 1.8, -0.9, 3.6, 0.9);
      else x.ellipse(s * 3 + dx, -0.8, 2, 2.5, 0, 0, 7);
      x.fill();
    }
    if (!p.blink) {
      x.fillStyle = "#17120f";
      for (const s of [-1, 1]) {
        x.beginPath();
        x.arc(s * 3 + dx + p.look * 0.8, -0.5, 1.05, 0, 7);
        x.fill();
      }
    }
    if (p.mouth > 0.1) {
      x.fillStyle = c.red;
      x.beginPath();
      x.ellipse(dx * 0.8, 4, 1.8, 0.6 + p.mouth * 1.8, 0, 0, 7);
      x.fill();
    } else {
      x.strokeStyle = c.sheet;
      x.lineWidth = 0.8;
      x.beginPath();
      x.arc(dx * 0.8, 2.6, 2, 0.4, 2.7);
      x.stroke();
    }
    x.restore();
  }

  function page(x, p, c) {
    const y = p.near.y;
    x.beginPath();
    x.moveTo(-9, y - 6);
    x.quadraticCurveTo(-3, y - 7.4 + p.breath * 0.4, 3.6, y - 6);
    x.lineTo(3, y + 3);
    x.quadraticCurveTo(-3, y + 1.8, -8.6, y + 3);
    x.closePath();
    x.fillStyle = c.sheet;
    x.fill();
    x.lineWidth = 0.7;
    x.strokeStyle = "#211b18";
    x.stroke();
    x.fillStyle = "#c5321f";
    x.fillRect(-6.6, y - 4, 7.6, 1.5);
    x.fillStyle = "#211b18";
    x.fillRect(-6.6, y - 1.6, 7.6, 0.7);
    x.fillRect(-6.6, y, 5.4, 0.7);
  }

  globalThis.PressImp = { HABITS, pose, paint };
})();
