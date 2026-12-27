// Con chim ghé đậu: bay tới, nhảy nhót, ngó nghiêng, rỉa lông rồi bay đi. Không vẽ gì ở đây.
(function () {
  "use strict";

  const between = (r, a, b) => a + r() * (b - a);

  function createBird(random = Math.random) {
    /** mode: away | come | sit | leave */
    const b = { mode: "away", x: 0, y: 0, dir: 1, wing: 0, fold: 0, head: 0, headTo: 0, peck: 0, hop: 0, tail: 0, perch: null, left: between(random, 12, 40), act: 1, t: 0 };

    function fly(dt, tx, ty, speed) {
      const [dx, dy] = [tx - b.x, ty - b.y];
      const d = Math.hypot(dx, dy);
      const go = Math.min(d, speed * Math.min(1, 0.25 + d / 26) * dt);
      if (d > 0.01) {
        b.x += (dx / d) * go;
        b.y += (dy / d) * go;
      }
      if (Math.abs(dx) > 1) b.dir = Math.sign(dx);
      b.wing += dt * 15;
      return d - go;
    }

    return {
      state: b,
      get seen() { return b.mode !== "away"; },
      /** `spots()`: các nút đậu được; `at(spot)`: chỗ nút đó lúc này (gió lay thì chim lay theo). */
      step(dt, { on, width, spots, at }) {
        b.t += dt;
        if (b.mode === "away") {
          if (!on) return;
          b.left -= dt;
          if (b.left > 0) return;
          const list = spots();
          if (!list.length) return void (b.left = 10);
          b.perch = list[Math.floor(random() * list.length)];
          const side = random() < 0.5 ? -1 : 1;
          Object.assign(b, { mode: "come", x: side < 0 ? -10 : width + 10, y: between(random, 4, 9), fold: 0 });
          return;
        }
        const spot = b.perch === null ? null : at(b.perch);
        if (b.mode !== "leave" && (!spot || !on)) return this.scare(width);
        if (b.mode === "come") {
          const d = fly(dt, spot.x, spot.y, 62);
          if (d < 0.4) Object.assign(b, { mode: "sit", left: between(random, 14, 45), act: 1 });
          return;
        }
        if (b.mode === "leave") {
          b.fold = Math.max(0, b.fold - dt * 7);
          fly(dt, b.toX, -8, 70);
          if (b.x < -9 || b.x > width + 9 || b.y < -7) Object.assign(b, { mode: "away", left: between(random, 50, 200), perch: null });
          return;
        }
        // Đang đậu.
        b.fold = Math.min(1, b.fold + dt * 5);
        b.hop = Math.max(0, b.hop - dt * 4);
        b.peck = Math.max(0, b.peck - dt);
        b.tail *= Math.exp(-dt * 5);
        b.head += (b.headTo - b.head) * Math.min(1, dt * 14);
        b.x = spot.x;
        b.y = spot.y - Math.sin(b.hop * Math.PI) * 1.6;
        b.act -= dt;
        b.left -= dt;
        if (b.left <= 0) return this.scare(width);
        if (b.act > 0) return;
        const r = random();
        b.act = between(random, 0.5, 2.4);
        if (r < 0.45) b.headTo = between(random, -0.6, 0.6);
        else if (r < 0.62) b.dir = -b.dir;
        else if (r < 0.8) b.peck = 0.9;
        else if (r < 0.92) b.hop = 1;
        b.tail = 1;
      },
      scare(width) {
        if (b.mode === "away" || b.mode === "leave") return;
        b.toX = random() < 0.5 ? -20 : width + 20;
        b.mode = "leave";
      },
      /** Gọi chim tới sớm. */
      call(seconds) { if (b.mode === "away") b.left = Math.min(b.left, seconds); },
    };
  }

  globalThis.BonsaiBird = { createBird };
})();
