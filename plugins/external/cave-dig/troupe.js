// Đàn hình vẽ sống trên vách: đi lại, gặm cỏ, sợ cái chổi, mừng khi lộ mảnh vỡ, nhảy múa khi ghép xong,
// rồi hai người khiêng cổ vật về bảo tàng. Chỉ quyết định ai ở đâu làm gì; vẽ ở figures.js.
(function () {
  "use strict";

  const GROUND = 30;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function createTroupe(random = Math.random) {
    const between = (a, b) => a + random() * (b - a);
    const chance = (p) => random() < p;
    const pick = (list) => list[Math.floor(random() * list.length)];
    let actors = [];
    let shafts = []; // giáo đang bay
    let cargo = null;
    let next = 0.5;
    let show = null; // { cast, x, t, wave }

    const make = (kind, x, dir, more = {}) => {
      const a = { kind, x, y: GROUND, dir, phase: between(0, 6), t: between(0, 9), speed: 1, pace: 9, shown: 0, mode: "cross", left: between(3, 9), scale: 1, ...more };
      actors.push(a);
      return a;
    };
    const human = (x, dir, more = {}) =>
      make("person", x, dir, { pose: "go", pace: 7, paint: pick(["black", "red", "black"]), hat: pick(["bun", "", "feathers"]), prop: chance(0.6) ? "spear" : "", ...more });

    function wander(w) {
      const dir = chance(0.5) ? 1 : -1;
      const x = dir > 0 ? -14 : w + 14;
      const kind = pick(["person", "deer", "deer", "bison", "horse", "mammoth", "person"]);
      if (kind === "person") {
        human(x, dir);
        if (chance(0.5)) human(x - dir * 10, dir);
      } else {
        make(kind, x, dir, { pace: { deer: 7, bison: 5, horse: 7.5, mammoth: 4.5 }[kind] });
        if (chance(0.4)) make(kind, x - dir * 15, dir, { pace: 7, scale: 0.62 });
      }
    }

    /** Có tiếng động ở x: ai ở gần thì bỏ chạy. */
    function spook(x) {
      for (const a of actors) {
        if (a.mode === "flee" || a.mode === "show" || a.mode === "haul" || Math.abs(a.x - x) > 20) continue;
        a.mode = "flee";
        a.dir = a.x < x ? -1 : 1;
        a.wait = a.kind === "person" ? 0.45 : 0.1;
        a.left = between(2, 3.5);
      }
    }

    /** Một mảnh vừa lộ ra ở x: người chạy tới chỉ trỏ. */
    function gather(x, w) {
      const people = actors.filter((a) => a.kind === "person" && a.mode !== "haul" && a.mode !== "show");
      while (people.length < 2) {
        const side = people.length ? 1 : -1;
        people.push(human(clamp(x + side * 34, -8, w + 8), -side));
      }
      people.slice(0, 3).forEach((a, i) => Object.assign(a, { mode: "come", to: x + (i % 2 ? 1 : -1) * (13 + i * 3), face: x, left: 3.2 }));
    }

    function feast(cast, x, w) {
      show = { cast, x: clamp(x, 40, w), w, t: 0, next: 0 };
      actors = actors.filter((a) => a.shown > 0.2);
      for (const a of actors) Object.assign(a, { mode: "flee", dir: a.x < w / 2 ? -1 : 1, wait: 0, left: 9 });
      const at = (kind, dx, more) => make(kind, x + dx, 1, { mode: "show", home: x + dx, ...more });
      const dancer = (dx, more = {}) => at("person", dx, { role: "dance", pose: "dance", beat: 0, paint: "black", hat: "bun", skirt: true, ...more });
      const many = clamp(Math.floor((w - 40) / 21), 3, 16); // đủ người đứng dọc cả vách
      if (cast === "dance") for (let i = 0; i < many; i++) dancer(-24 - i * 21, { skirt: i % 2 === 0, paint: i % 2 ? "red" : "black" });
      if (cast === "music") {
        at("person", -36, { role: "play", pose: "play", prop: "flute", paint: "black", hat: "feathers" });
        for (let i = 0; i < many - 1; i++) dancer(-56 - i * 21, { slow: 0.6, paint: i % 3 ? "black" : "red" });
        for (let i = 0; i < 3; i++) at("bird", -44 - i * 26, { role: "fly", y: 9 + (i % 2) * 3, scale: 0.72, pace: 8 });
      }
      if (cast === "birds") {
        for (let i = 0; i < many; i++) dancer(-24 - i * 21, { hat: "feathers", paint: i % 2 ? "black" : "red" });
        for (let i = 0; i < many * 0.7; i++) at("bird", -20 - i * 33, { role: "fly", y: 6 + (i % 3) * 2.4, scale: 0.8, pace: 13 });
      }
      if (cast === "mask") {
        at("person", -40, { role: "shaman", pose: "dance", hat: "mask", paint: "black", scale: 1.12, skirt: true });
        for (let i = 0; i < many - 2; i++) at("person", -66 - i * 16, { role: "awe", pose: "scared", hat: "bun", paint: i % 2 ? "black" : "red" });
      }
      if (cast === "herd") for (let i = 0; i < 6; i++) make("horse", w * 0.4 - i * 29, 1, { mode: "show", role: "run", pace: 42 - i, speed: 2, scale: i === 3 ? 0.65 : 0.95 });
      if (cast === "hunt") {
        for (let i = 0; i < 2; i++) make(i ? "deer" : "bison", w * 0.42 - i * 24, 1, { mode: "show", role: "prey", pace: 26, speed: 2 });
        for (let i = 0; i < 4; i++) human(w * 0.42 - 68 - i * 13, 1, { mode: "show", role: "hunter", prop: "spear", pace: 25, speed: 2, hat: i ? "" : "feathers", wait2: 1.2 + i * 1.1 });
      }
      if (cast === "mammoths") {
        for (let i = 0; i < 4; i++) make("mammoth", w * 0.45 - i * 34, 1, { mode: "show", role: "run", pace: 17, speed: 1.15, scale: [1, 0.55, 0.95, 0.5][i], y: GROUND });
      }
      if (cast === "sabre") {
        for (let i = 0; i < 4; i++) human(w * 0.5 + i * 10, 1, { mode: "show", role: "chased", pace: 24, speed: 2, prop: i > 1 ? "spear" : "" });
        make("sabre", w * 0.5 - 40, 1, { mode: "show", role: "chaser", pace: 25, speed: 2, gape: 1, scale: 1.3 });
      }
      if (cast === "shoal") for (let i = 0; i < 13; i++) make("fish", w * 0.4 - i * 15, 1, { mode: "show", role: "swim", lane: 7 + ((i * 7) % 18), pace: 21 + (i % 3), scale: 0.62 + ((i * 5) % 4) * 0.13, paint: pick(["red", "ochre", "black"]) });
      if (cast === "ammonites") for (let i = 0; i < 6; i++) at("ammonite", -24 - i * (w / 6.5), { role: "jet", lane: 10 + ((i * 5) % 12), scale: 0.65 + (i % 3) * 0.18, paint: i % 2 ? "ochre" : "red", dir: i % 2 ? 1 : -1 });
      if (cast === "trilobites") for (let i = 0; i < 10; i++) at("trilobite", -20 - i * (w / 10.6), { role: "crawl", lane: 7 + ((i * 7) % 19), scale: 0.55 + (i % 3) * 0.18, pace: 6 + (i % 4), turn: 0, dir: i % 3 ? 1 : -1 });
    }

    /** Hai người tới nhấc cổ vật ở (x, y) đem về `to`. */
    function haul(x, y, to, half) {
      show = null;
      for (const a of actors) if (a.mode === "show") Object.assign(a, { mode: "flee", dir: a.kind === "ammonite" ? a.dir : a.x < x / 2 ? -1 : 1, wait: 0, left: 8 });
      const reach = clamp(half, 8, 20) * 0.62;
      const crew = [-1, 1].map((s, i) => human(x + s * (reach + 26), -s, { mode: "haul", role: s, prop: "", hat: i ? "bun" : "feathers", paint: i ? "red" : "black", speed: 2, pace: 22 }));
      cargo = { x, y, to, tilt: 0, reach, crew, stage: "fetch", t: 0 };
    }

    function stepCargo(dt) {
      const c = cargo;
      c.t += dt;
      const ready = c.crew.every((a) => Math.abs(a.x - (c.x + a.role * c.reach)) < 0.8);
      if (c.stage === "fetch") {
        for (const a of c.crew) {
          const goal = c.x + a.role * c.reach;
          const d = goal - a.x;
          a.dir = Math.sign(d) || -1;
          a.x += clamp(d, -a.pace * dt, a.pace * dt);
          a.phase += dt * 11;
          a.pose = ready ? "carry" : "go";
        }
        if (ready) Object.assign(c, { stage: "lift", t: 0 });
      } else if (c.stage === "lift") {
        for (const a of c.crew) Object.assign(a, { dir: -1, pose: "carry", speed: 0.4 });
        c.y += (GROUND - 15.6 - c.y) * Math.min(1, dt * 5);
        if (c.t > 0.9) Object.assign(c, { stage: "walk", t: 0 });
      } else if (c.stage === "walk") {
        const v = Math.min(23, 6 + c.t * 9);
        c.x -= v * dt;
        for (const a of c.crew) {
          a.x = c.x + a.role * c.reach;
          a.speed = 1;
          a.phase += dt * v * 0.42;
        }
        // Cổ vật đung đưa theo bước chân của hai người.
        c.y = GROUND - 15.6 - Math.abs(Math.sin(c.crew[0].phase)) * 0.7;
        c.tilt = Math.sin(c.crew[0].phase) * 0.06;
        if (c.x <= c.to) {
          for (const a of c.crew) Object.assign(a, { mode: "cheer", pose: "cheer", left: 2.2 });
          cargo = null;
          return true;
        }
      }
      return false;
    }

    function act(a, dt, w, mouse) {
      if (a.mode === "flee") {
        if (a.wait > 0) {
          a.wait -= dt;
          if (a.kind === "person") a.pose = "scared";
          return;
        }
        a.pose = "go";
        a.speed = 2;
        a.x += a.dir * dt * (a.kind === "person" ? 25 : a.kind === "mammoth" ? 17 : 34);
        a.left -= dt;
        if (a.left <= 0 && a.x > 0 && a.x < w) Object.assign(a, { mode: "cross", speed: 1, left: between(2, 5) });
      } else if (a.mode === "come") {
        const d = a.to - a.x;
        if (Math.abs(d) > 1) {
          a.pose = "go";
          a.speed = Math.abs(d) > 12 ? 2 : 1;
          a.dir = Math.sign(d);
          a.x += clamp(d, -(a.speed > 1 ? 26 : 9) * dt, (a.speed > 1 ? 26 : 9) * dt);
        } else {
          a.dir = Math.sign(a.face - a.x) || 1;
          a.pose = a.left > 1.6 ? "point" : "cheer";
          a.speed = 0;
          a.left -= dt;
          if (a.left <= 0) Object.assign(a, { mode: "cross", left: 4 });
        }
      } else if (a.mode === "cheer") {
        a.speed = 0;
        a.left -= dt;
        if (a.left <= 0) Object.assign(a, { mode: "cross", dir: -1, left: 9 });
      } else if (a.mode === "rest") {
        a.speed = Math.max(0, a.speed - dt * 3);
        a.pose = "stand";
        if (a.kind !== "person" && a.kind !== "sabre") a.graze = Math.min(1, (a.graze || 0) + dt * 1.4) * (Math.sin(a.t * 0.8) > 0.75 ? 0.6 : 1);
        if (mouse && a.kind === "person") a.dir = mouse.x > a.x ? 1 : -1;
        if (a.kind === "mammoth") a.trunk = 0.5 + 0.5 * Math.sin(a.t);
        a.left -= dt;
        if (a.left <= 0) Object.assign(a, { mode: "cross", left: between(4, 9) });
      } else if (a.mode === "cross") {
        a.pose = "go";
        a.graze = Math.max(0, (a.graze || 0) - dt * 2);
        a.speed = Math.min(1, a.speed + dt * 2);
        if (a.graze < 0.2) a.x += a.dir * a.pace * dt * a.speed * (a.scale < 0.8 ? 0.95 : 1);
        a.left -= dt;
        if (a.left <= 0 && a.x > 12 && a.x < w - 12) Object.assign(a, { mode: "rest", left: between(2.5, 7) });
      } else if (a.mode === "show") perform(a, dt, w);
    }

    function perform(a, dt, w) {
      const t = show ? show.t : 0;
      const roam = () => {
        a.x += a.dir * a.pace * dt;
        if (a.x > w + 30) a.x = -24;
        if (a.x < -30) a.x = w + 24;
      };
      if (a.role === "dance" || a.role === "shaman") {
        // Cả hàng nhích qua nhích lại cùng nhịp, người sau trễ hơn người trước một chút.
        const sway = Math.sin(t * 0.9 * (a.slow || 1));
        a.x = a.home + sway * (a.role === "shaman" ? 14 : 6);
        a.dir = Math.cos(t * 0.9 * (a.slow || 1)) > 0 ? 1 : -1;
        a.phase = t * 6.4 * (a.slow || 1) - a.home * 0.045;
        a.speed = 0;
      } else if (a.role === "awe") {
        const near = Math.sin(t * 0.9) < -0.2;
        a.pose = near ? "scared" : "cheer";
        a.dir = 1;
        a.x = a.home - (near ? 3 : 0);
      } else if (a.role === "fly" || a.role === "run") {
        roam();
        if (a.role === "fly") a.phase += dt * 2;
        if (a.kind === "mammoth") a.trunk = 0.5 + 0.5 * Math.sin(a.t * 1.4);
      } else if (a.role === "swim") {
        roam();
        a.y = a.lane + Math.sin(t * 1.3 + a.lane) * 2.6;
        a.turn = Math.cos(t * 1.3 + a.lane) * 0.16;
      } else if (a.role === "jet") {
        const push = Math.max(0, Math.sin(a.phase * 0.5)) ** 3;
        a.phase += dt * 1.5;
        a.x -= a.dir * (2 + push * 17) * dt;
        a.y = a.lane + Math.sin(t * 0.9 + a.home) * 2.5 - push * 1.4;
        a.turn = Math.sin(t * 0.7 + a.home) * 0.25;
        if (a.x < 6) a.dir = -1;
        if (a.x > w - 6) a.dir = 1;
      } else if (a.role === "crawl") {
        const stop = Math.sin(a.t * 0.9 + a.home) > 0.72;
        a.speed = stop ? 0.15 : 1;
        a.turn = Math.sin(a.t * 0.6 + a.home) * 0.5;
        a.x += Math.cos(a.turn) * a.dir * a.pace * a.speed * dt;
        a.y = clamp(a.lane + Math.sin(a.t * 0.6 + a.home) * 3, 6, 27);
        if (a.x > w - 5) a.dir = -1;
        if (a.x < 5) a.dir = 1;
      } else if (a.role === "prey" || a.role === "chased" || a.role === "chaser") {
        // Nửa sau thì đổi vai: người quay lại đuổi hổ.
        const turned = show && show.cast === "sabre" && t > 5.2;
        a.dir = turned ? -1 : 1;
        if (turned && a.role === "chaser") a.gape = 0;
        roam();
      } else if (a.role === "hunter") {
        a.wait2 -= dt;
        if (a.wait2 < 0 && a.pose !== "throw") Object.assign(a, { pose: "throw", act: 0, thrown: false });
        if (a.pose === "throw") {
          a.speed = 0;
          a.act += dt * 2.2;
          if (a.act > 0.6 && !a.thrown) {
            a.thrown = true;
            shafts.push({ x: a.x + 4, y: a.y - 13, vx: 62, vy: -13, left: 4 });
          }
          if (a.act > 1.3) Object.assign(a, { pose: "go", speed: 2, wait2: between(1.6, 3.4), thrown: false });
        } else roam();
      }
    }

    function step(dt, { width, life = 5, mouse = null }) {
      const w = width;
      if (show) show.t += dt;
      else {
        next -= dt * (0.25 + life / 5);
        if (next <= 0 && life > 0 && actors.length < 2 + life * 0.5) {
          wander(w);
          next = between(4, 10);
        }
      }
      for (const a of actors) {
        a.t += dt;
        a.shown = Math.min(1, a.shown + dt * 2.5);
        const rate = { bird: 8, fish: 7, trilobite: 6, ammonite: 1.5 }[a.kind] ?? (a.speed > 1 ? 11 : 5.2) * (a.kind === "mammoth" ? 0.7 : 1) * (a.scale < 0.8 ? 1.3 : 1);
        if (a.mode !== "haul" && a.role !== "dance" && a.role !== "shaman" && a.speed > 0.05) a.phase += dt * rate;
        act(a, dt, w, mouse);
      }
      for (const s of shafts) {
        s.left -= dt;
        if (s.stuck) continue;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 26 * dt;
        if (s.y > GROUND - 3) s.stuck = true;
      }
      shafts = shafts.filter((s) => s.left > 0);
      const arrived = cargo ? stepCargo(dt) : false;
      actors = actors.filter((a) => a.mode === "show" || a.mode === "haul" || (a.x > -140 && a.x < w + 50 && !(a.dir < 0 && a.x < -16) && !(a.dir > 0 && a.x > w + 16)));
      return { arrived };
    }

    return {
      step, spook, gather, feast, haul,
      clear() {
        actors = [];
        shafts = [];
        cargo = show = null;
      },
      get actors() { return actors; },
      get shafts() { return shafts; },
      get cargo() { return cargo; },
    };
  }

  globalThis.CaveTroupe = { createTroupe, GROUND };
})();
