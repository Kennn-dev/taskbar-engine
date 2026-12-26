// Bảng giờ tàu. Mọi thứ tính thẳng từ giờ thật (giây trong ngày), không nhớ trạng thái:
// máy ngủ dậy hay chỉnh đồng hồ thì tàu vẫn đứng đúng chỗ của giờ đó.
(function () {
  "use strict";
  const DAY = 86400;
  /** Tàu dừng ga từ giây -30 và lăn bánh đúng giờ ghi trên bảng (giây 0). */
  const STAND = 30;
  const BRAKE = 4;
  const PULL = 3;
  /** Chỉ xét chuyến trong khoảng này quanh giờ chạy. */
  const REACH = 150;

  // Dài của đầu máy và từng toa; `door`: toa có cửa khách.
  const KINDS = {
    local: { stops: true, cars: [{ art: "railcar", len: 36, door: true }, { art: "railcarEnd", len: 36, door: true }] },
    express: { stops: false, speed: 115, cars: [{ art: "bullet", len: 40 }, { art: "bulletCar", len: 32 }, { art: "bulletCar", len: 32 }, { art: "bulletCar", len: 32 }, { art: "bulletEnd", len: 40 }] },
    sleeper: { stops: true, cars: [{ art: "diesel", len: 30 }, { art: "berth", len: 37, door: true }, { art: "berth", len: 37, door: true }, { art: "diner", len: 37 }, { art: "berth", len: 37, door: true }] },
    freight: { stops: false, speed: 40, cars: [{ art: "shunter", len: 26 }, { art: "tank", len: 24 }, { art: "logs", len: 26 }, { art: "box", len: 25 }, { art: "crates", len: 28 }, { art: "tank", len: 24 }, { art: "box", len: 25 }] },
    steam: { stops: true, cars: [{ art: "steamer", len: 32 }, { art: "tender", len: 13 }, { art: "coach", len: 32, door: true }, { art: "coach", len: 32, door: true }, { art: "coach", len: 32, door: true }] },
  };
  const COUPLING = 1.4;
  for (const k of Object.values(KINDS)) {
    let at = 0;
    for (const c of k.cars) {
      c.at = at;
      at += c.len + COUPLING;
    }
    k.length = at - COUPLING;
  }

  const wrap = (v, m) => ((v % m) + m) % m;

  function kindAt(minute, every, weekday) {
    const hour = Math.floor(minute / 60);
    const n = Math.floor(minute / every);
    const weekend = weekday === 0 || weekday === 6;
    // Đầu máy hơi nước: ngày thường ba chuyến, cuối tuần giờ nào cũng có.
    if (minute % 60 === 0 && (hour === 8 || hour === 12 || hour === 17 || (weekend && hour > 8 && hour < 17))) return "steam";
    if (hour >= 23 || hour < 5) return n % 2 ? "freight" : "sleeper";
    if (hour >= 19) return ["sleeper", "local", "express", "sleeper", "local"][n % 5];
    return ["local", "express", "local", "freight", "express"][n % 5];
  }

  /** Chuyến số `n` kể từ nửa đêm; n âm hoặc quá cuối ngày thì sang hôm trước, hôm sau. */
  function trip(n, every, weekday) {
    const perDay = (24 * 60) / every;
    const day = Math.floor(n / perDay);
    const minute = wrap(n, perDay) * every;
    const kind = kindAt(minute, every, wrap(weekday + day, 7));
    return { n, minute, kind, at: n * every * 60, dir: wrap(Math.floor(minute / every), 2) ? -1 : 1, seed: minute + 1 };
  }

  /** Chuyến kế tiếp chưa lăn bánh. */
  function next(sec, every, weekday) {
    return trip(Math.ceil(sec / (every * 60)), every, weekday);
  }

  /** Những chuyến có thể đang ở trong khung hình. `t`: giây so với giờ chạy. */
  function near(sec, every, weekday) {
    const step = every * 60;
    const out = [];
    for (let n = Math.ceil((sec - REACH) / step); n * step <= sec + REACH; n++) {
      const one = trip(n, every, weekday);
      out.push({ ...one, t: sec - one.at });
    }
    return out;
  }

  /** Quãng đường (có dấu) từ chỗ đỗ tới chỗ tàu đang ở, theo chiều chạy. */
  function offset(kind, t, width) {
    const k = KINDS[kind];
    if (!k.stops) return k.speed * Math.max(1, width / 900) * t;
    const top = Math.max(50, width / 14);
    const run = (s, a) => (s < top / a ? (a * s * s) / 2 : top * s - (top * top) / (2 * a));
    if (t < -STAND) return -run(-STAND - t, BRAKE);
    return t > 0 ? run(t, PULL) : 0;
  }

  /** Mũi tàu ở đâu trong khung, và tàu có đang lọt vào khung không. */
  function place(one, stationX, width) {
    const len = KINDS[one.kind].length;
    const d = offset(one.kind, one.t, width);
    const nose = stationX + one.dir * (d + len / 2);
    const tail = nose - one.dir * len;
    return { nose, tail, moved: d, visible: Math.max(nose, tail) > -30 && Math.min(nose, tail) < width + 30, moving: !KINDS[one.kind].stops || one.t < -STAND || one.t > 0 };
  }

  const two = (n) => String(n).padStart(2, "0");
  const clock = (minute) => `${two(Math.floor(minute / 60))}:${two(minute % 60)}`;

  globalThis.TrainTable = { DAY, STAND, KINDS, trip, next, near, offset, place, clock };
})();
