// Con phố: nhà nào đứng đâu, xe và người đi thế nào. Không biết gì về canvas hay host.
// Đơn vị: phố luôn cao 32; bề ngang tính theo cùng tỉ lệ.
(function () {
  "use strict";
  const HIGH = 32;
  const CURB = 27;
  const LOTS = ["tower", "sign", "steps", "cinema", "palm", "slant", "sign", "tower", "arcade", "sign", "steps", "palm", "sign", "slant"];
  const SIGNS = ["cocktail", "flamingo", "ramen", "sax", "dancer"];
  const CARS = ["coupe", "open", "van", "bike"];

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /** Dãy số ngẫu nhiên cố định: đổi cỡ rồi về lại thì phố vẫn như cũ. */
  function seeded(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function house(kind, x, r, signIndex, signWidth) {
    const b = { kind, x, w: 0, floors: [], hue: Math.floor(r() * 3), seed: Math.floor(r() * 1e6), side: r() < 0.5 ? -1 : 1, stretch: 9 };
    const floors = (n, w, h, shrink = 0) => {
      b.w = w;
      for (let i = 0; i < n; i++) b.floors.push({ w: w - i * shrink, h, lift: 0, shift: 0 });
    };
    if (kind === "tower") floors(3 + Math.floor(r() * 2), 13 + Math.floor(r() * 3), 4.4);
    else if (kind === "steps") floors(4, 20, 4.4, 4);
    else if (kind === "slant") floors(3, 15 + Math.floor(r() * 3), 4.6);
    else if (kind === "arcade") floors(2, 22, 5.4);
    else if (kind === "cinema") floors(2, Math.max(30, signWidth + 8), 4.6);
    else if (kind === "sign") {
      floors(1, 19, 6);
      b.sign = SIGNS[signIndex % SIGNS.length];
    } else b.w = 11;
    return b;
  }

  function createStreet() {
    let random = Math.random;
    let settings = { traffic: 2, people: true };
    let signWidth = 24;
    let beats = 0;
    let claps = 0;
    let nextCar = 0.5;
    let nextStretch = 4;
    let nextFlicker = 2;
    const s = {
      HIGH,
      CURB,
      width: 0,
      time: 0,
      houses: [],
      cars: [],
      people: [],
      stars: [],
      /** Mặt trời: 0 là lặn gần hết, 1 là lên cao. */
      sun: 0.25,
      sunX: 0,
      lean: 0,
      flicker: { house: -1, left: 0 },
      windows: 0,
      resize,
      configure,
      step,
      floorTop,
    };

    function build() {
      const r = seeded(1984);
      s.houses = [];
      s.stars = [];
      let x = 6;
      let sign = 0;
      for (let i = 0; x < s.width - 8; i++) {
        const kind = LOTS[i % LOTS.length];
        const b = house(kind, x, r, sign, signWidth);
        if (x + b.w > s.width - 4) break;
        if (kind === "sign") sign++;
        s.houses.push(b);
        x += b.w + 2 + Math.floor(r() * 2);
      }
      // Chỗ thừa ở cuối chia đều vào các khe, để phố kín từ đầu tới cuối.
      const spare = Math.max(0, s.width - 6 - x + 2);
      const gaps = Math.max(1, s.houses.length - 1);
      s.houses.forEach((b, i) => (b.x += (spare * i) / gaps));
      for (let i = 0; i < s.width / 14; i++) s.stars.push({ x: r() * s.width, y: 1 + r() * 11, phase: r() * 6.28 });
      // Mặt trời mọc sau hàng cọ gần giữa phố nhất, chỗ không có nhà che.
      const middle = (b) => Math.abs(b.x + b.w / 2 - s.width / 2);
      const palm = s.houses.filter((b) => b.kind === "palm").sort((a, b) => middle(a) - middle(b))[0];
      s.sunX = palm ? palm.x + palm.w / 2 : s.width / 2;
      placePeople();
    }

    function placePeople() {
      s.people = [];
      if (!settings.people || s.width < 60) return;
      const add = (kind, x, hue) => s.people.push({ kind, x, hue, dir: 1, phase: hue * 2 + s.people.length });
      const at = (part) => Math.max(18, part * s.width);
      add("boombox", at(0.2), 1);
      add("dancer", at(0.2) + 18, 0);
      if (s.width > 160) add("skater", at(0.7), 2);
      if (s.width > 380) add("dancer", at(0.78), 1);
      if (s.width > 900) {
        add("dancer", at(0.42), 2);
        add("dancer", at(0.42) + 14, 0);
        add("dancer", at(0.93), 2);
      }
    }

    function resize(width, wordWidth) {
      const w = Math.max(1, width);
      const sw = Math.max(0, wordWidth || 0);
      if (w === s.width && sw === signWidth) return;
      s.width = w;
      signWidth = sw;
      build();
      s.cars = s.cars.filter((c) => c.x > -40 && c.x < w + 40);
    }

    function configure(v) {
      const n = Number(v && v.traffic);
      const people = !v || v.people !== false;
      const changed = people !== settings.people;
      settings = { traffic: clamp(Number.isFinite(n) ? n : 2, 0, 5), people };
      if (settings.traffic === 0) s.cars = [];
      if (changed && s.width) placePeople();
    }

    /** Tầng thứ i cách nóc tầng dưới bao xa khi cú nhún chạy từ dưới lên. */
    function bump(since, i, power) {
      const u = (since - i * 0.045) / 0.3;
      return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) * (1 - u * 0.4) * power * 1.9;
    }

    function dance(dt, music) {
      const target = music.playing ? (music.beats % 2 ? 1 : -1) : Math.sin(s.time * 0.7) * 0.18;
      s.lean += (target - s.lean) * Math.min(1, dt * (music.playing ? 11 : 2));
      nextStretch -= dt;
      if (nextStretch <= 0 && s.houses.length) {
        // Lúc yên tĩnh, thỉnh thoảng một tòa nhà vươn vai.
        nextStretch = 3 + random() * 5;
        if (!music.playing) s.houses[Math.floor(random() * s.houses.length)].stretch = 0;
      }
      s.houses.forEach((b, n) => {
        b.stretch += dt * 0.45;
        const strong = (n + music.beats) % 2 === 0 ? 1 : 0.5;
        b.floors.forEach((f, i) => {
          const live = music.sinceBeat < 1 ? bump(music.sinceBeat, i, music.power * strong) : 0;
          f.lift = Math.max(live, bump(b.stretch, i, 0.7));
          f.shift = s.lean * b.side * i * (0.35 + 0.35 * music.energy);
        });
      });
    }

    function floorTop(b, i) {
      let y = CURB;
      for (let k = 0; k <= i; k++) y -= b.floors[k].h + b.floors[k].lift;
      return y;
    }

    function drive(dt, music) {
      nextCar -= dt;
      const room = Math.max(1, Math.round((settings.traffic * s.width) / 420));
      if (settings.traffic > 0 && nextCar <= 0 && s.width > 60) {
        nextCar = (1.5 + random() * 4) * (2.4 / (settings.traffic + 0.4));
        if (s.cars.length < room) {
          const dir = random() < 0.5 ? 1 : -1;
          s.cars.push({
            kind: CARS[Math.floor(random() * CARS.length)],
            dir,
            x: dir > 0 ? -26 : s.width + 26,
            speed: 34 + random() * 26,
            hue: Math.floor(random() * 3),
            roll: 0,
            front: { y: 0, v: 0 },
            rear: { y: 0, v: 0 },
          });
        }
      }
      const pace = 0.75 + music.energy * 0.6;
      for (const c of s.cars) {
        const d = c.speed * pace * dt;
        c.x += d * c.dir;
        c.roll += d / 1.7;
        for (const k of ["front", "rear"]) {
          const leg = c[k];
          leg.v += (-leg.y * 210 - leg.v * 13) * dt;
          leg.y = clamp(leg.y + leg.v * dt, -0.6, 3);
        }
      }
      s.cars = s.cars.filter((c) => (c.dir > 0 ? c.x < s.width + 28 : c.x > -28));
    }

    function hop(music) {
      // Giảm xóc bơm hơi: nhịp lẻ nhấc đầu xe, nhịp chẵn nhấc đuôi.
      for (const c of s.cars) (music.beats % 2 ? c.front : c.rear).v += 34 * music.power;
    }

    function walk(dt, music) {
      for (const m of s.people) {
        if (m.kind !== "skater") continue;
        m.x += m.dir * dt * (11 + music.energy * 14);
        if (m.x > s.width - 16) m.dir = -1;
        if (m.x < 16) m.dir = 1;
      }
    }

    function step(dt, music) {
      s.time += dt;
      dance(dt, music);
      if (music.beats !== beats) {
        beats = music.beats;
        hop(music);
      }
      drive(dt, music);
      walk(dt, music);
      // Tiếng gõ làm các cửa sổ đổi chỗ sáng; lúc yên tĩnh thì vài giây mới có nhà bật tắt đèn.
      if (music.claps !== claps) {
        claps = music.claps;
        s.windows++;
      } else if (!music.playing && Math.floor(s.time / 5) !== Math.floor((s.time - dt) / 5)) s.windows++;
      const target = music.playing ? 0.3 + music.energy * 0.7 : 0.25;
      s.sun += (target - s.sun) * Math.min(1, dt * 0.5);
      s.flicker.left -= dt;
      nextFlicker -= dt;
      if (nextFlicker <= 0 && s.houses.length) {
        nextFlicker = 2 + random() * 4;
        s.flicker = { house: Math.floor(random() * s.houses.length), left: 0.5 };
      }
    }

    s.useRandom = (f) => (random = f);
    return s;
  }

  globalThis.NeonStreet = { createStreet, seeded };
})();
