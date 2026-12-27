// Tám tích trò và cảnh ao lúc nghỉ. Mỗi cảnh là một hàm thuần: cho giây thứ `t` và bề ngang sân
// khấu `S`, trả về danh sách diễn viên (xa vẽ trước). x = 0 là mép mành thủy đình, y = 0 là mặt nước.
(function () {
  "use strict";
  const { props } = globalThis.Puppets;

  const DEEP = 27; // chìm chừng này là khuất hẳn
  const OFF = -20; // sau mành

  const clamp = (n) => Math.min(1, Math.max(0, n));
  const soft = (n) => { const k = clamp(n); return k * k * (3 - 2 * k); };
  /** 0 → 1 trong khoảng từ `a` tới `b`. */
  const during = (t, a, b) => soft((t - a) / (b - a));
  /** Giá trị đi qua các mốc [giây, giá trị]. */
  function track(t, keys) {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [t1, v1] = keys[i];
      const [t0, v0] = keys[i - 1];
      if (t <= t1) return v0 + (v1 - v0) * soft((t - t0) / (t1 - t0));
    }
    return keys.at(-1)[1];
  }
  /** Đang đi sang trái thì -1. */
  const facing = (t, keys, still = 1) => {
    const d = track(t + 0.05, keys) - track(t - 0.05, keys);
    return Math.abs(d) < 0.02 ? still : Math.sign(d);
  };
  /** Trồi lên lúc `a`, lặn xuống lúc `b`. */
  const rise = (t, a, b, slow = 1.1) => DEEP * (1 - during(t, a, a + slow) + during(t, b, b + slow));
  const bob = (t, k = 0) => Math.sin(t * 2.6 + k) * 0.6;
  const blink = (t, k = 0) => (t + k * 1.7) % 3.4 < 0.14;
  const pop = (t, at, len) => (t > at && t < at + len ? Math.sin(((t - at) / len) * Math.PI) : 0);

  /** Nước bắn lên ở `x` lúc `at`. */
  function burst(t, at, x, n = 7, power = 1) {
    const age = t - at;
    if (age <= 0 || age > 1) return [];
    const out = [];
    for (let i = 0; i < n; i++) {
      const spread = (i / (n - 1) - 0.5) * 2;
      const vy = -(26 + ((i * 37) % 11)) * power;
      const y = vy * age + 62 * age * age;
      if (y < 2) out.push({ kind: "drop", x: x + spread * 13 * age * power, y, r: 1.1 - age * 0.5 });
    }
    return out;
  }

  const person = (dress, x, y, more) => ({ kind: "person", dress, x, y, ...more });
  /** Vẫy: tay lên xuống theo nhịp. */
  const wave = (t, speed = 7) => [4.5 + Math.sin(t * speed) * 1.6, -4.5];

  // ---- Chú Tễu mở màn ---------------------------------------------------------------

  const INTRO = 7;
  function intro(t, S) {
    const home = Math.min(S * 0.3, 90);
    const keys = [[0, OFF], [1.8, home], [5, home], [6.8, OFF]];
    const talking = t > 1.9 && t < 4.9;
    const laugh = talking ? Math.abs(Math.sin(t * 8)) : 0;
    return [person("teu", track(t, keys), bob(t), {
      dir: facing(t, keys), lean: Math.sin(t * 5) * 0.07, head: Math.sin(t * 4) * 0.16, mouth: laugh, blink: blink(t),
      hands: talking ? [[-5, 1 + Math.sin(t * 6)], [5, -3 + Math.sin(t * 3) * 2]] : [[-4, 4 + Math.sin(t * 9)], [4, 3 - Math.sin(t * 9)]],
      prop: props.fan(during(t, 2, 2.6) - during(t, 4.4, 5), -0.3 + Math.sin(t * 7) * 0.4),
    })];
  }

  // ---- 1. Múa rồng ------------------------------------------------------------------

  function dragon(t, S, k, color, fin, end) {
    const LINKS = 10;
    const head = (u) => {
      const go = during(u, 0, 7);
      const w = 0.62;
      const free = S * (0.5 + 0.36 * Math.sin(w * (u - 2) + k));
      const x = OFF + (free - OFF) * go;
      const y = -6 + Math.sin(u * 2.1 + k * 1.3) * 8;
      return [x, y];
    };
    // Các khúc cách đều nhau dọc đường đầu rồng vừa đi qua, nhanh hay chậm cũng không rời ra.
    const spots = [head(t)];
    for (let u = t, went = 0; spots.length <= LINKS; u -= 0.02) {
      const [a, b] = [head(u), head(u - 0.02)];
      went += Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), 0.05);
      while (went >= spots.length * 5.4 && spots.length <= LINKS) spots.push(b);
    }
    // Lặn thì cả mình cùng chìm, không chờ đuôi.
    const at = (i) => [spots[i][0], spots[i][1] + DEEP * 1.35 * during(t, end, end + 1.6)];
    const out = [];
    for (let i = LINKS; i >= 1; i--) {
      const [x, y] = at(i);
      const [px, py] = at(i - 1);
      const angle = Math.atan2(py - y, px - x);
      const left = Math.abs(angle) > Math.PI / 2;
      const base = { x, y, dir: left ? -1 : 1, tilt: left ? angle - Math.PI : angle, color, fin };
      out.push(i === LINKS ? { ...base, kind: "dragonTail" } : { ...base, kind: "dragonPart", r: 3.3 - i * 0.14 });
    }
    const [x, y] = at(0);
    const [nx, ny] = head(t + 0.08);
    const dir = nx < x ? -1 : 1;
    // Phun nước ba lần.
    const jaw = Math.max(pop(t, 8 + k, 2.4), pop(t, 16 + k, 2.4), pop(t, 24 + k, 2.4));
    for (let i = 0; i < 16; i++) {
      const born = Math.floor(t * 18 - i) / 18;
      const age = t - born;
      const open = Math.max(pop(born, 8 + k, 2.4), pop(born, 16 + k, 2.4), pop(born, 24 + k, 2.4));
      if (open < 0.35 || age > 0.85) continue;
      const [bx, by] = head(born);
      const way = head(born + 0.08)[0] < bx ? -1 : 1;
      const yy = by - 1 - 20 * age + 58 * age * age;
      if (yy < 2) out.push({ kind: "drop", x: bx + way * (7 + 40 * age), y: yy, r: 0.8 + age * 0.7 });
    }
    out.push({ kind: "dragonHead", x, y, dir, tilt: Math.max(-0.6, Math.min(0.6, Math.atan2(ny - spots[0][1], Math.abs(nx - x)))) * dir, jaw, color, fin, t });
    return out;
  }
  function dragons(t, S) {
    const pearl = rise(t, 4, 30);
    return [
      { kind: "pearl", x: S * (0.5 + 0.2 * Math.sin(t * 0.9)), y: -11 + Math.sin(t * 2.3) * 4 + pearl, t },
      ...dragon(t, S, 0, "#e9ae34", "#c63f28", 31),
      ...dragon(t - 1.2, S, 2.4, "#5b8f55", "#e9ae34", 30.4),
    ];
  }

  // ---- 2. Cày cấy -------------------------------------------------------------------

  function farming(t, S) {
    const keys = [[0, OFF - 18], [11, S * 0.82], [12.4, S * 0.82], [22, S * 0.24], [23.4, S * 0.24], [32, S * 0.7]];
    const x = track(t, keys);
    // Quay đầu: trâu, cày và người vòng qua nhau chứ không đổi chỗ tức thì.
    const way = track(t, [[10.6, 1], [12.4, -1], [21.6, -1], [23.4, 1]]);
    const dir = way < 0 ? -1 : 1;
    const down = DEEP * during(t, 31, 32.6);
    const step = x * 0.32;
    const out = [];
    // Mạ mọc theo tay người cấy.
    for (let i = 0; i < 9; i++) {
      const born = 9 + i * 2;
      const sx = S * 0.3 + (i * S * 0.6) / 9;
      if (t > born) out.push({ kind: "sprout", x: sx, y: -1 + DEEP * during(t, 31.5 + i * 0.08, 32.4 + i * 0.08), k: during(t, born, born + 1.2) });
    }
    for (let i = 0; i < 2; i++) {
      const born = 7 + i * 1.2;
      const px = S * (0.36 + i * 0.3) + track(t, [[9, 0], [26, S * 0.22]]);
      const bend = 0.5 + 0.5 * Math.sin(t * 2.4 + i * 2);
      out.push(person("planter", px, rise(t, born, 30.5 + i * 0.3) + bob(t, i), {
        lean: bend * 0.55, head: -bend * 0.2, blink: blink(t, i),
        hands: [[-1 + bend * 3, 6], [3.4 + bend * 1.6, 3 + bend * 4]], prop: props.seedling(),
      }));
    }
    const whip = Math.max(pop(t, 5, 0.7), pop(t, 14.5, 0.7), pop(t, 19, 0.7), pop(t, 26, 0.7));
    out.push({ kind: "buffalo", x: x + way * 12, y: down + bob(t) * 0.6, dir, step, nod: Math.sin(step * 0.8) * 0.14 });
    out.push({ kind: "plough", x: x - way * 9, y: down, dir, step });
    out.push(person("farmer", x - way * 17, down + bob(t, 2), {
      dir, lean: 0.12 + Math.sin(step) * 0.05, mouth: whip, blink: blink(t, 2),
      hands: [[3.6, 5], [4.6, 1 - whip * 7]], prop: props.stick(0.9 - whip * 1.3, 10, 0.7),
    }));
    return out;
  }

  // ---- 3. Câu ếch -------------------------------------------------------------------

  const HOPS = [[6.6, 0.56, 0.74], [12.6, 0.74, 0.5], [18.6, 0.5, 0.68]];
  function frogs(t, S) {
    const man = [[0, OFF], [3.4, S * 0.38], [5.4, S * 0.48], [8.4, S * 0.48], [11.4, S * 0.66], [14, S * 0.66], [17.4, S * 0.58], [20, S * 0.58], [25.4, S * 0.58], [29.6, OFF]];
    const x = track(t, man);
    const lift = Math.max(...[5.4, 11.4, 17.4].map((a) => during(t, a, a + 0.7) * (1 - during(t, a + 1.1, a + 1.3))));
    const slam = Math.max(...[6.7, 12.7, 18.7].map((a) => (t > a && t < a + 1.2 ? 1 : 0)));
    let fx = S * 0.56;
    let fy = rise(t, 2, 99);
    let jump = 0;
    let dir = -1;
    for (const [at, from, to] of HOPS) {
      const k = clamp((t - at) / 0.8);
      if (k > 0) {
        fx = S * (from + (to - from) * k);
        fy = -Math.sin(k * Math.PI) * 17;
        jump = Math.sin(k * Math.PI);
        dir = k < 1 ? Math.sign(to - from) : -Math.sign(to - from);
      }
    }
    // Cú cuối: ếch nhảy lên đầu ông câu, ngồi đó đi về luôn.
    const top = clamp((t - 21.4) / 0.9);
    if (top > 0) {
      fx = S * 0.68 + (x - S * 0.68) * top;
      fy = -16.6 * top - Math.sin(top * Math.PI) * 5;
      jump = Math.sin(top * Math.PI);
      dir = top < 1 ? -1 : facing(t, man, -1);
    }
    const puzzled = t > 22.4 && t < 25.4;
    const out = [
      { kind: "pad", x: S * 0.56, y: rise(t, 1.6, 29) },
      { kind: "pad", x: S * 0.72, y: rise(t, 1.9, 29.2) },
    ];
    const hands = puzzled ? [[-5, -1 + Math.sin(t * 5)], [5, -1 - Math.sin(t * 5)]] : [[1 + lift * 2, 3 - lift * 8], [4.6, 2 - lift * 9 + slam * 3]];
    const guy = person("elder", x, bob(t) + 2.6 * top, {
      dir: puzzled ? (Math.sin(t * 2.4) > 0 ? 1 : -1) : facing(t, man), lean: slam * 0.4 - lift * 0.1, head: Math.sin(t * 2) * 0.08,
      mouth: Math.max(slam * 0.6, puzzled ? 0.8 : 0), blink: blink(t), hands, prop: t < 20.4 ? props.trap(-0.2 - lift * 0.2) : undefined,
    });
    const hero = { kind: "frog", x: fx, y: fy, dir, jump, tilt: jump * -0.3 * dir, croak: clamp(Math.sin(t * 5)) * (jump ? 0 : 1) };
    out.push(guy, hero);
    for (const [at, from, to] of HOPS) out.push(...burst(t, at, S * from, 5, 0.7), ...burst(t, at + 0.8, S * to, 7, 0.8), ...burst(t, at + 0.15, S * from, 6, 0.6));
    return out;
  }

  // ---- 4. Cáo bắt vịt ---------------------------------------------------------------

  function foxes(t, S) {
    const tree = S * 0.84;
    const fox = [[4, S + 24], [7, S * 0.62], [8.2, S * 0.62], [10, S * 0.34], [11, S * 0.4], [15.6, tree - 7]];
    const got = t > 10 && t < 23.4;
    const climb = during(t, 15.8, 17.4) * (1 - during(t, 23, 23.5));
    const fall = t > 23 ? clamp((t - 23) / 0.7) : 0;
    const fx = track(t, fox) + fall * 7 + Math.max(0, t - 24.4) * 14;
    const out = [{ kind: "palm", x: tree, y: rise(t, 1.5, 29.6), t, shake: pop(t, 18, 5) }];
    for (let i = 0; i < 4; i++) {
      const taken = i === 0 && got;
      if (taken) continue;
      const scare = during(t, 8.4, 9.2) * (1 - during(t, 25, 27));
      const lane = S * (0.32 + i * 0.09);
      const keys = [[0, OFF - i * 9], [4 + i * 0.5, lane], [8.4, lane + 6], [10.6, S * (0.08 + i * 0.09)], [25, S * (0.1 + i * 0.09)], [28.6, OFF - 8 + i * 4]];
      let x = track(t, keys);
      let y = bob(t, i) * 0.7;
      if (i === 0 && t >= 23.4) {
        const k = clamp((t - 23.4) / 0.8);
        x = track(t, [[23.4, tree - 14], [24.2, S * 0.66], [28.6, OFF - 8]]);
        y = k < 1 ? -9 * (1 - k) - Math.sin(k * Math.PI) * 6 : y;
      }
      out.push({ kind: "duck", x, y, dir: facing(t, keys, i % 2 ? 1 : -1), neck: Math.sin(t * 3 + i) * 0.2, flap: scare * Math.abs(Math.sin(t * 17 + i)), quack: scare * Math.abs(Math.sin(t * 12 + i)) * 1.4 });
    }
    const hunt = (dress, start, stop, k) => {
      const keys = [[start, OFF], [start + 4.6, stop], [25.4, stop], [28.8, OFF]];
      const beat = t > 17 && t < 23 ? Math.abs(Math.sin(t * 6 + k)) : 0;
      return person(dress, track(t, keys), bob(t, k), {
        dir: facing(t, keys), lean: 0.12 + beat * 0.12, mouth: t > 11 && t < 24 ? Math.abs(Math.sin(t * 7 + k)) : t > 24.4 ? 0.8 : 0, blink: blink(t, k),
        hands: [[-3, 3 - beat * 4], [4.8, -1 - beat * 5]], prop: props.stick(0.9 - beat * 1.1, 11),
      });
    };
    out.push(hunt("woman", 11.6, tree - 42, 0), hunt("elder", 12.4, tree - 27, 1.7));
    if (t > 4) {
      const running = Math.abs(track(t + 0.05, fox) - track(t - 0.05, fox)) > 0.05 || t > 24.4;
      out.push({
        kind: "fox", x: fx - climb * 1, y: -climb * 7 + (fall < 1 ? -7 * Math.max(0, during(t, 23, 23.1)) * (1 - fall * fall) : 0) + DEEP * during(t, 26, 27),
        dir: t < 10 ? -1 : 1, tilt: -climb * 0.9, step: running ? t * 13 : 0, nod: Math.sin(t * 3) * 0.1,
        bite: got ? { flap: Math.abs(Math.sin(t * 15)), quack: Math.abs(Math.sin(t * 9)) } : null,
      });
    }
    out.push(...burst(t, 10, S * 0.34, 7, 0.8), ...burst(t, 23.6, tree, 11, 1.1), ...burst(t, 24.2, S * 0.66, 7, 0.8));
    return out;
  }

  // ---- 5. Múa phượng ----------------------------------------------------------------

  function phoenixes(t, S) {
    const mid = S * 0.52;
    const nest = during(t, 13, 15) * (1 - during(t, 26, 28));
    const bird = (side, color, wing) => {
      const turn = Math.sin(t * 0.8) * (1 - nest);
      const free = mid + side * turn * S * 0.3;
      const k = during(t, side > 0 ? 0 : 1, side > 0 ? 4 : 5);
      const px = OFF + (free * (1 - nest) + (mid - side * 21) * nest - OFF) * k;
      const speed = Math.cos(t * 0.8) * side * (1 - nest);
      const facingMid = nest > 0.5 ? side : t < 3 ? 1 : speed < 0 ? -1 : 1;
      return {
        kind: "phoenix", x: px, y: -1 - Math.abs(Math.sin(t * 1.6 + side)) * 4 * (1 - nest) + bob(t, side) + DEEP * 1.25 * during(t, 29, 30.4), dir: facingMid, color, wing, t,
        flap: Math.abs(Math.sin(t * (nest > 0.5 ? 2.4 : 5) + side)) * 0.9, neck: Math.sin(t * 2.2 + side) * 0.2 + nest * (0.25 + 0.15 * Math.sin(t * 4)),
      };
    };
    const open = during(t, 19, 20.4);
    return [
      bird(1, "#c63f28", "#5b8f55"),
      { kind: "egg", x: mid + (t > 17 && t < 19 ? Math.sin(t * 34) * 0.7 : 0), y: rise(t, 14.4, 28), open, t },
      bird(-1, "#e9ae34", "#c63f28"),
      ...burst(t, 14.6, mid, 6, 0.6),
    ];
  }

  // ---- 6. Lê Lợi trả gươm ------------------------------------------------------------

  function sword(t, S) {
    const keys = [[0, OFF - 26], [7, S * 0.4], [22, S * 0.44], [31, OFF - 26]];
    const x = track(t, keys);
    const gone = t > 17.6;
    const raise = during(t, 11, 12.6) - during(t, 14.6, 16.8) * 0.75;
    const bow = pop(t, 18.6, 3);
    const rowing = t < 7 || t > 22 ? t * 4.4 : 0.6;
    const turtleX = track(t, [[7, S * 0.8], [12, S * 0.7], [16.6, S * 0.44 + 27], [17.8, S * 0.44 + 27], [21, S * 0.72]]);
    const crew = [
      { kind: "person", dress: "guard", x: -9, lean: Math.sin(rowing) * 0.12, blink: blink(t, 1), hands: [[1, 2], [4, 3 + Math.sin(rowing) * 1.6]] },
      {
        kind: "person", dress: "king", x: 6, lean: bow * 0.4 + raise * -0.05, head: raise * -0.1, blink: blink(t), mouth: pop(t, 9, 1.8) * Math.abs(Math.sin(t * 9)),
        hands: [[-3, 3 - bow * 2], gone ? [3 + bow * 2, 4 - bow * 5] : [5.6, 3 - raise * 4.4]],
        prop: gone ? undefined : props.sword(0.5 + during(t, 14.6, 16.8) * 1.1 - raise * 0.3),
      },
    ];
    const boat = { kind: "boat", x, y: 1 + bob(t) * 0.7, dir: 1, scale: 0.9, size: 17, color: "#94603a", crew, oars: [-10], oar: rowing, tilt: Math.sin(t * 1.4) * 0.03 };
    const back = t > 19;
    const turtle = {
      kind: "turtle", x: turtleX, y: rise(t, 6.6, 21.4, 1.6) + bob(t, 1), dir: back ? 1 : -1, step: t * 3, sword: gone,
      raise: 0.25 + during(t, 12, 16.4) * 0.45 + Math.sin(t * 2) * 0.06,
    };
    return [boat, turtle, ...burst(t, 7.2, S * 0.8, 9, 0.9), ...burst(t, 22.2, S * 0.72, 9, 1)];
  }

  // ---- 7. Đua thuyền ----------------------------------------------------------------

  function race(t, S) {
    const goal = S * 0.88;
    const team = (k, dress, color, trim, y, keys) => {
      const x = track(t, keys);
      const win = k === 1 && t > 21;
      const beat = t < 21.4 ? t * 6.4 + k * 1.3 : 0.4;
      const crew = [-13, -4.6, 3.8].map((cx, i) => ({
        kind: "person", dress, x: cx, lean: win ? 0 : Math.sin(beat) * 0.26, blink: blink(t, i + k), mouth: win ? 1 : Math.max(0, Math.sin(beat)) * 0.7,
        hands: win ? [[-6, -4 + Math.sin(t * 9 + i) * 1.6], [6, -4 + Math.sin(t * 9 + i + 1) * 1.6]] : [[2, 3 + Math.sin(beat)], [4.4, 3.4 + Math.sin(beat) * 1.4]],
      }));
      return { kind: "boat", x, y: y + bob(t, k) * 0.6 + DEEP * during(t, 27, 28.6), scale: 0.86, size: 20, color, trim, crew, oars: [-15, -6.6, 1.8], oar: beat };
    };
    return [
      { kind: "flag", x: goal + 6, y: rise(t, 1, 27) , t },
      team(0, "blue", "#5b8f55", "#fdf6e3", -2, [[1, OFF - 24], [6, S * 0.3], [12, S * 0.55], [17, S * 0.62], [21.4, S * 0.72]]),
      team(1, "red", "#c63f28", "#e9ae34", 1.5, [[2.6, OFF - 24], [7, S * 0.2], [13, S * 0.4], [17, S * 0.62], [21, goal - 20]]),
    ];
  }

  // ---- 8. Đánh vật ------------------------------------------------------------------

  function wrestling(t, S) {
    const mid = S * 0.56;
    const near = during(t, 7, 9) * (1 - during(t, 11, 12)) + during(t, 14, 15.4);
    const gap = 26 - near * 17;
    const circle = Math.sin(t * 1.2) * 5 * (1 - near);
    const shove = near * Math.sin(t * 5) * 1.6;
    const flip = clamp((t - 19) / 1.2);
    const down = t > 20.2;
    const wrestler = (side, dress) => {
      const start = side < 0 ? 0.4 : 1.6;
      const home = mid + side * (gap / 2) + circle + shove;
      let x = OFF + (home - OFF) * during(t, start, start + 4);
      let y = bob(t, side);
      let tilt = 0;
      let hands = near > 0.5 ? [[5, -1 + Math.sin(t * 6)], [6.4, 1 - Math.sin(t * 6)]] : [[4 + Math.sin(t * 5), -3], [6, -1 + Math.cos(t * 5) * 2]];
      let mouth = near * Math.abs(Math.sin(t * 7)) * 0.6;
      const loser = side > 0;
      if (loser && flip > 0) {
        // Bị quật qua đầu, ngã ngửa xuống nước rồi ngoi lên chịu thua.
        x += -30 * soft(flip);
        y = -Math.sin(flip * Math.PI) * 12;
        tilt = -flip * Math.PI * 1.5;
        if (down) {
          y = DEEP * (1 - during(t, 21.8, 23)) + bob(t);
          tilt = 0;
          hands = [[3, 3], [4, 3]];
          x = mid + gap / 2 - 30;
        }
      }
      if (!loser && down) {
        hands = [[-6, -4 + Math.sin(t * 9)], [6, -4 - Math.sin(t * 9)]];
        mouth = 1;
      }
      return person(dress, x, y + DEEP * during(t, 26.6, 28), {
        dir: loser && down ? 1 : -side, tilt, mouth, hands, blink: loser && down ? t % 0.6 < 0.3 : blink(t, side), lean: down ? (loser ? pop(t, 23.4, 2) * 0.5 : 0) : 0.16 + near * 0.12,
      });
    };
    const fast = near > 0.5 ? 11 : 6;
    const l = Math.max(0, Math.sin(t * fast));
    const r = Math.max(0, -Math.sin(t * fast));
    const drumX = S * 0.88;
    return [
      person("elder", drumX + 1, rise(t, 1, 26.8) - 2, { dir: -1, head: Math.sin(t * fast) * 0.1, mouth: t > 20.2 && t < 24 ? 1 : 0, blink: blink(t, 3), hands: [[2, 2 - l * 5], [6, 2 - r * 5]], prop: props.drumstick(0.7) }),
      { kind: "drum", x: drumX - 8, y: rise(t, 1, 26.8), hit: Math.max(l, r) },
      wrestler(1, "blue"),
      wrestler(-1, "red"),
      ...burst(t, 20.1, mid - 24, 13, 1.2),
      ...burst(t, 22, mid - 22, 7, 0.7),
    ];
  }

  // ---- Ao lúc nghỉ ------------------------------------------------------------------

  /** Vòng lặp dài, các con đi theo chu kỳ lệch nhau nên ít khi trùng lại. */
  function pond(t, S) {
    const out = [];
    for (const [k, bx] of [[0, 0.93], [1, 0.965]]) out.push({ kind: "lotus", x: S * bx, y: k * 1.5, sway: Math.sin(t * 0.9 + k * 2) * 0.5, bloom: 0.6 + 0.4 * Math.sin(t * 0.13 + k) });
    // Trẻ chăn trâu thổi sáo đi ngang, mỗi 95 giây một lần.
    const u = t % 95;
    if (u > 38 && u < 84) {
      const keys = [[38, OFF - 16], [58, S * 0.55], [64, S * 0.55], [84, OFF - 16]];
      const x = track(u, keys);
      const dir = facing(u, keys, u < 61 ? 1 : -1);
      const step = x * 0.32;
      out.push({ kind: "buffalo", x, y: bob(t) * 0.5, dir, step, nod: Math.sin(t * 1.3) * 0.12 });
      out.push(person("boy", x - dir * 1.5, -8.4 + bob(t) * 0.5, { dir, scale: 0.62, head: Math.sin(t * 1.7) * 0.12, blink: blink(t), hands: [[3.6, -2], [5, -2.4 + Math.sin(t * 6) * 0.4]], prop: props.flute() }));
      for (let i = 0; i < 3; i++) {
        const a = (t * 0.45 + i / 3) % 1;
        const y = -19 - a * 7;
        out.push({ kind: "note", x: x + dir * (9 + a * 12) + Math.sin(a * 9) * 1.5, y, fade: Math.sin(a * Math.PI) });
      }
    }
    // Đàn vịt bơi quanh, thỉnh thoảng chúi đầu.
    for (let i = 0; i < 3; i++) {
      const w = 0.085;
      const a = t * w - i * 0.16;
      const x = S * (0.52 + 0.33 * Math.sin(a * 2));
      const dive = pop((t + i * 7) % 19, 6, 1.8);
      const small = i > 0;
      out.push({ kind: "duck", x, y: bob(t, i) * 0.5 + (small ? 1 : 0), dir: Math.cos(a * 2) < 0 ? -1 : 1, color: small ? "#e9ae34" : "#fdf6e3", wing: small ? "#c63f28" : "#5b8f55", neck: dive * 1.5 + Math.sin(t * 2 + i) * 0.1, tilt: 0, flap: pop((t + i * 5) % 23, 11, 1.2) * Math.abs(Math.sin(t * 15)) });
    }
    // Cá chép quẫy.
    const f = t % 17;
    if (f > 9 && f < 10.4) {
      const k = (f - 9) / 1.4;
      const x0 = S * (0.3 + 0.5 * ((Math.floor(t / 17) * 0.37) % 1));
      out.push({ kind: "fish", x: x0 + k * 26, y: 6 - Math.sin(k * Math.PI) * 20, tilt: -0.9 + k * 1.8, step: t * 14 });
      out.push(...burst(f, 9.1, x0, 6, 0.7), ...burst(f, 10.2, x0 + 24, 6, 0.6));
    }
    const d = t * 0.21;
    out.push({ kind: "dragonfly", x: S * (0.6 + 0.3 * Math.sin(d * 1.7)) + Math.sin(t * 2.2) * 4, y: -15 + Math.sin(d * 5) * 4, dir: Math.cos(d * 1.7) < 0 ? -1 : 1, t });
    // Chú Tễu thò đầu ra ngó.
    const p = t % 61;
    if (p > 20 && p < 27) out.push(person("teu", -7 + 13 * (during(p, 20, 21) - during(p, 25.6, 26.6)), bob(t), { lean: 0.3, head: Math.sin(p * 2.2) * 0.25, blink: blink(p), mouth: pop(p, 23, 1.6), hands: [[-3, 4], wave(p)] }));
    return out;
  }

  const SCENES = [
    { name: { vi: ["MÚA", "RỒNG"], en: ["DRAGON", "DANCE"] }, seconds: 33.5, play: dragons },
    { name: { vi: ["CÀY", "CẤY"], en: ["PLOUGH", "& PLANT"] }, seconds: 33.5, play: farming },
    { name: { vi: ["ÚP", "ẾCH"], en: ["CATCH", "THE FROG"] }, seconds: 30.6, play: frogs },
    { name: { vi: ["CÁO", "BẮT VỊT"], en: ["FOX &", "DUCKS"] }, seconds: 31, play: foxes },
    { name: { vi: ["MÚA", "PHƯỢNG"], en: ["PHOENIX", "DANCE"] }, seconds: 31, play: phoenixes },
    { name: { vi: ["LÊ LỢI", "TRẢ GƯƠM"], en: ["RETURN", "THE SWORD"] }, seconds: 31.2, play: sword },
    { name: { vi: ["ĐUA", "THUYỀN"], en: ["BOAT", "RACE"] }, seconds: 29, play: race },
    { name: { vi: ["ĐÁNH", "VẬT"], en: ["WRESTLING", "MATCH"] }, seconds: 28.4, play: wrestling },
  ];

  globalThis.PuppetScenes = { SCENES, INTRO, DEEP, intro, pond, burst };
})();
