// Hòn đảo: dựng các khối, cho chúng sống theo cảnh thời tiết, và vẽ. Không biết host.
(function () {
  "use strict";
  const { rgb, mix, css, seeded, solid, cone, blob, createScene } = globalThis.IslandPoly;
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  /** Mọi khối đặt theo ô: taskbar cao 32 ô. Mặt biển ở hàng 25. */
  const BASE = 32;
  const SEA_Y = 25;
  const TILT = 0.36;
  /** Đảo và thuyền rộng chừng này ô: chỗ hẹp hơn thì thu nhỏ lại. */
  const SPAN = 138;

  const C = {
    sand: rgb("#ecd08f"), grassA: rgb("#7fc04f"), grassB: rgb("#5fa845"), rockA: rgb("#8f8a86"), rockB: rgb("#716e74"),
    foot: rgb("#5b8f4a"), snow: rgb("#dfe8f8"), wall: rgb("#f3e6cf"), roof: rgb("#d5533c"), wood: rgb("#7a4f35"),
    mill: rgb("#f0ece2"), sail: rgb("#ffffff"), pineA: rgb("#2f8a57"), pineB: rgb("#256f4b"), palmA: rgb("#46b05a"), palmB: rgb("#2f9150"),
    boat: rgb("#c8452f"), cloth: rgb("#fdf6e3"), skin: rgb("#f0b98d"), coat: rgb("#f2b01e"), brolly: rgb("#d92f5c"),
    cloud: rgb("#ffffff"), storm: rgb("#5d6579"), gull: rgb("#ffffff"), smoke: rgb("#dfe3ea"),
  };

  /** Màu trời theo độ cao mặt trời: [up, đỉnh trời, chân trời]. */
  const SKY = [
    [-1, [14, 20, 50], [38, 48, 96]],
    [-0.22, [26, 30, 72], [72, 62, 118]],
    [-0.04, [66, 62, 124], [214, 112, 112]],
    [0.12, [92, 124, 190], [255, 178, 112]],
    [0.35, [70, 148, 224], [176, 220, 242]],
    [1, [52, 138, 224], [160, 214, 244]],
  ];
  function skyAt(up) {
    let i = 0;
    while (i < SKY.length - 2 && up > SKY[i + 1][0]) i++;
    const t = clamp((up - SKY[i][0]) / (SKY[i + 1][0] - SKY[i][0]));
    return [mix(SKY[i][1], SKY[i + 1][1], t), mix(SKY[i][2], SKY[i + 1][2], t)];
  }

  // ---- các khối đứng yên ----

  function ground() {
    const r = seeded(7);
    const N = 14;
    const rings = [[0.5, 3.4], [0.82, 2.4], [1, -0.6]];
    const v = [[0, 3.8, 0]];
    for (const [k, h] of rings) {
      for (let i = 0; i < N; i++) {
        const a = (i / N) * TAU;
        const j = 0.93 + r() * 0.14;
        v.push([Math.cos(a) * 44 * k * j, h + (h > 0 ? r() * 0.7 : 0), Math.sin(a) * 15 * k * j]);
      }
    }
    const f = [];
    const at = (ring, i) => 1 + ring * N + (i % N);
    for (let i = 0; i < N; i++) {
      f.push([0, at(0, i), at(0, i + 1), i % 2 ? C.grassA : C.grassB]);
      for (let k = 0; k < 2; k++) {
        const [p, q] = k === 0 ? [C.grassB, C.grassA] : [C.sand, C.sand];
        f.push([at(k, i), at(k + 1, i), at(k, i + 1), p], [at(k, i + 1), at(k + 1, i), at(k + 1, i + 1), q]);
      }
    }
    return solid(v, f);
  }

  function mountain(x, y, z, r, h, seed) {
    const rnd = seeded(seed);
    const N = 7;
    const v = [];
    for (const [k, up] of [[1, 0], [0.56, 0.5]]) {
      for (let i = 0; i < N; i++) {
        const a = (i / N) * TAU + 0.3;
        const j = 0.86 + rnd() * 0.28;
        v.push([x + Math.cos(a) * r * k * j, y + h * (up + (up ? (rnd() - 0.5) * 0.14 : 0)), z + Math.sin(a) * r * 0.6 * k * j]);
      }
    }
    v.push([x + (rnd() - 0.5) * 2, y + h, z]);
    const f = [];
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      f.push([i, j, N + i, C.foot], [j, N + j, N + i, i % 2 ? C.rockB : C.foot], [N + i, N + j, 2 * N, i % 2 ? C.rockA : C.rockB, { peak: 1 }]);
    }
    return solid(v, f);
  }

  function box(x, y, z, w, h, d, color) {
    const v = [];
    for (const dz of [-1, 1]) for (const [dx, dy] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) v.push([x + (dx * w) / 2, y + dy * h, z + (dz * d) / 2]);
    const q = (a, b, c, e) => [[a, b, c, color], [a, c, e, color]];
    return solid(v, [...q(4, 5, 6, 7), ...q(0, 1, 2, 3), ...q(1, 5, 6, 2), ...q(0, 4, 7, 3), ...q(3, 2, 6, 7)]);
  }
  function roof(x, y, z, w, h, d) {
    const [a, b] = [w / 2, d / 2];
    const v = [[x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b], [x - a * 0.8, y + h, z], [x + a * 0.8, y + h, z]];
    const R = C.roof;
    return solid(v, [[0, 1, 5, R], [0, 5, 4, R], [2, 3, 4, R], [2, 4, 5, R], [1, 2, 5, R], [3, 0, 4, R]]);
  }

  const BODY = {
    ground: ground(),
    peaks: [mountain(-15, 2.4, -4, 14, 18, 3), mountain(-29, 1.6, -2, 10, 10, 11)],
    tower: cone(9, 3, -2, 3.4, 2.1, 10, 6, (i) => (i % 2 ? C.mill : C.wall), 1, 0.3),
    cap: cone(9, 13, -2, 2.9, 0, 3.2, 6, () => C.roof, 1, 0.3),
    house: box(24, 2.6, 1, 9, 4.6, 6, C.wall),
    roof: roof(24, 7.2, 1, 11, 4, 8),
    chimney: box(27, 8.6, -0.5, 1.6, 3.4, 1.6, C.rockB),
    hull: solid([[-6, 1.8, 0], [6.5, 2.2, 0], [4, -0.8, 0], [-4, -0.8, 0], [0, 1.6, 2.4], [0, 1.6, -2.4]], [
      [0, 4, 3, C.boat], [4, 2, 3, C.boat], [4, 1, 2, C.boat], [0, 5, 3, C.boat], [5, 2, 3, C.boat], [5, 1, 2, C.boat], [0, 1, 4, C.wood], [0, 1, 5, C.wood],
    ]),
  };
  const PLANTS = [[-1, 3.2, 5, 1], [2.5, 3.3, -5, 1.15], [16, 3, 4.5, 0.85], [34, 2, -2, 0.95], [-37, 1.2, 3, 0.8], [-7, 3, 7, 0.75]];

  function pine(x, y, z, s) {
    return [
      cone(x, y, z, 0.7 * s, 0.7 * s, 2 * s, 4, () => C.wood),
      cone(x, y + 1.6 * s, z, 3.5 * s, 0, 5 * s, 6, (i) => (i % 2 ? C.pineA : C.pineB)),
      cone(x, y + 4.4 * s, z, 2.6 * s, 0, 4.8 * s, 6, (i) => (i % 2 ? C.pineB : C.pineA), 1, 0.5),
    ];
  }
  function palm(x, y, z, s) {
    const top = y + 7.4 * s;
    const leaves = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.4;
      const [cx, cz] = [Math.cos(a), Math.sin(a)];
      const color = i % 2 ? C.palmA : C.palmB;
      leaves.push({
        v: [[x, top, z], [x + cx * 2.8 * s - cz * 1.1 * s, top + 0.9 * s, z + cz * 2.8 * s + cx * 1.1 * s], [x + cx * 2.8 * s + cz * 1.1 * s, top + 0.9 * s, z + cz * 2.8 * s - cx * 1.1 * s], [x + cx * 5.2 * s, top - 1.6 * s, z + cz * 5.2 * s]],
        f: [[0, 1, 2, color], [1, 3, 2, color]],
      });
    }
    return [cone(x, y, z, 0.8 * s, 0.5 * s, 7.4 * s, 4, (i) => (i % 2 ? C.wood : C.sand)), ...leaves];
  }
  const TREES = { pine: PLANTS.map((p) => pine(...p)), palm: PLANTS.map((p) => palm(...p)) };

  // ---- cảnh sống ----

  /** Chỗ câu cá và cửa nhà của người giữ đảo (trục x). */
  const SHORE = 40;
  const DOOR = 28;

  function createIsland(random = Math.random) {
    const world = createScene();
    const back = document.createElement("canvas"); // trời đã vẽ sẵn, chỉ vẽ lại khi đổi màu
    let backKey = "";
    let W = 230;
    let H = BASE;
    let k = 1;
    let scale = 1;
    let dpr = 1;
    let edge = [];
    let scene = null;
    let white = null;
    let time = 0;
    let blades = 0;
    let look = 0; // người xem đang nhìn lệch bao nhiêu (theo chuột)
    let lookTo = 0;
    let gust = 0;
    let flash = 0;
    let nextFlash = 3;
    let bolt = null;
    let clouds = [];
    let flakes = [];
    let puffs = [];
    let puffIn = 0;
    const man = { x: SHORE, out: 1, step: 0, wait: 0, fish: -1, nextFish: 12 };

    const half = () => W / 2 / scale + 16;

    function layout(width, height, ratio) {
      W = width;
      H = height;
      k = H / BASE;
      dpr = ratio;
      scale = Math.min(k, W / SPAN);
      // Hai đầu là mép pha lê gãy khúc, không phải khung chữ nhật.
      const r = seeded(21);
      const side = (x, dir) => [0, 0.34, 0.7, 1].map((v, i) => [x + dir * (i % 2 ? 1 : 5 + r() * 5) * k, v * H]);
      edge = [...side(0, 1), ...side(W, -1).reverse()];
      back.width = Math.max(1, Math.round(W * dpr));
      back.height = Math.max(1, Math.round(H * dpr));
      backKey = "";
      clouds = [];
      if (scene) stock();
    }

    /** `sudden`: đổi nơi hay đổi cài đặt, tuyết phủ (hay tan) ngay chứ không chờ. */
    function setScene(s, sudden = false) {
      const first = !scene;
      scene = s;
      if (first || sudden) white = s.white;
      if (first) {
        man.x = goal();
        man.out = indoors() ? 0 : 1;
      }
      stock();
    }

    /** Đủ số mây và bông tuyết cho cảnh hiện tại. */
    function stock() {
      const want = Math.round(1 + scene.cloud * (2 + W / 60));
      while (clouds.length < want) {
        const s = 0.75 + random() * 0.5;
        const wide = half() * 2;
        clouds.push({
          x: -half() + ((clouds.length + 0.2 + random() * 0.6) / want) * wide,
          y: 13.5 + random() * 3.5, z: -14 - random() * 6, s, pace: 0.7 + random() * 0.6,
          parts: [blob(0, 0, 0, 7 * s, 2.7 * s, 3 * s, C.cloud), blob(-5.5 * s, -0.8 * s, 1, 4.4 * s, 1.9 * s, 2.2 * s, C.cloud), blob(5 * s, -0.6 * s, 1, 5 * s, 2.1 * s, 2.4 * s, C.cloud)],
        });
      }
      clouds.length = Math.min(clouds.length, want);
      const snow = scene.snow > 0 ? Math.round(6 + scene.snow * 10) : 0;
      while (flakes.length < snow) flakes.push({ x: random() * W, y: random() * H, r: 0.6 + random() * 0.7, p: random() * TAU });
      flakes.length = snow;
    }

    const late = () => scene.hour >= 22.5 || scene.hour < 5.5;
    const indoors = () => scene.storm || late();
    /** Mưa thì đứng gần nhà che ô, trời đẹp thì ra bờ câu cá. */
    const goal = () => (indoors() ? DOOR : scene.rain > 0 || scene.snow > 0 ? 33 : SHORE);

    function step(dt) {
      if (!scene) return;
      time += dt;
      // Gió thổi từng cơn quanh mức thật.
      gust = scene.wind * (0.75 + 0.35 * Math.sin(time * 0.9) + 0.2 * Math.sin(time * 2.3 + 1));
      blades += dt * (0.35 + 9 * gust) * scene.blow;
      look += (lookTo - look) * Math.min(1, dt * 4);
      white += clamp(scene.white - white, -dt * 0.05, dt * 0.05);

      const h = half();
      for (const c of clouds) {
        c.x += dt * scene.blow * (0.7 + 13 * scene.wind) * c.pace;
        if (c.x > h) c.x = -h;
        if (c.x < -h) c.x = h;
      }
      for (const f of flakes) {
        f.y += dt * (5 + f.r * 4) * k;
        f.x += dt * (scene.blow * 16 * gust + 3 * Math.sin(time * 1.5 + f.p)) * k;
        if (f.y > H) f.y = -2;
        f.x = (f.x + W) % W;
      }

      // Khói bếp: có người ở nhà hay trời lạnh thì nhóm lửa.
      puffIn -= dt;
      if (puffIn <= 0) {
        puffIn = 0.8;
        if (man.out < 0.5 || (scene.temp !== null && scene.temp < 18)) puffs.push({ x: 27, y: 12.4, age: 0 });
      }
      for (const p of puffs) {
        p.age += dt;
        p.x += dt * scene.blow * (0.6 + 12 * gust);
        p.y += dt * (2.6 - 1.6 * gust);
      }
      puffs = puffs.filter((p) => p.age < 2.8);

      if (scene.storm) {
        flash = Math.max(0, flash - dt * 3.2);
        nextFlash -= dt;
        if (nextFlash <= 0) {
          nextFlash = 3 + random() * 7;
          flash = 1;
          const x = (0.15 + random() * 0.7) * W;
          bolt = [0, 1, 2, 3, 4].map((i) => [x + (i % 2 ? 4 : -3) * k + i * 1.5 * k, (4 + i * 4.6) * k]);
        }
      } else flash = 0;

      live(dt);
    }

    function live(dt) {
      const to = goal();
      const at = Math.abs(to - man.x) < 0.2;
      if (!at && (man.out < 1 || (indoors() && man.x < DOOR + 0.2))) man.out = Math.min(1, man.out + dt * 2);
      else if (!at) {
        man.x += clamp(to - man.x, -dt * 5, dt * 5);
        man.step += dt * 11;
        man.fish = -1;
      } else {
        man.step = 0;
        man.out = clamp(man.out + (indoors() ? -dt : dt) * 2);
      }
      if (at && to === SHORE) {
        man.nextFish -= dt;
        if (man.nextFish <= 0) {
          man.nextFish = 16 + random() * 24;
          man.fish = 0;
        }
      }
      if (man.fish >= 0 && (man.fish += dt / 1.3) > 1) man.fish = -1;
    }

    // ---- vẽ ----

    function lighting() {
      const up = scene.up;
      const day = clamp((up + 0.12) / 0.4);
      const gold = clamp(1 - Math.abs(up - 0.08) / 0.25);
      const dull = 1 - 0.55 * scene.cloud * (scene.rain > 0 || scene.storm ? 1 : 0.6);
      let sun = mix([0.16, 0.2, 0.34], [0.72, 0.68, 0.6], day);
      sun = mix(sun, [0.95, 0.5, 0.28], gold * 0.6).map((v) => v * dull);
      const ambient = mix([0.38, 0.44, 0.66], [0.5, 0.54, 0.6], day).map((v) => v * (1 + white * 0.1) + flash * 0.5);
      const x = (scene.path - 0.5) * 1.7;
      const y = 0.45 + 0.5 * Math.abs(up);
      const l = Math.hypot(x, y, 0.75);
      return { sun, ambient, dir: [x / l, y / l, 0.75 / l], day };
    }

    function colors() {
      const [top, low] = skyAt(scene.up);
      const day = clamp((scene.up + 0.15) / 0.4);
      const grey = mix([30, 34, 50], [142, 152, 168], day);
      const g = clamp(scene.cloud * 0.55 + (scene.rain > 0 ? 0.25 : 0) + (scene.storm ? 0.2 : 0) + scene.fog * 0.5);
      const dark = scene.storm ? 0.62 : 1;
      return [mix(top, grey, g).map((v) => v * dark), mix(low, grey.map((v) => v * 1.18), g).map((v) => v * dark)];
    }

    function outline(c) {
      c.beginPath();
      for (const [x, y] of edge) c.lineTo(x, y);
      c.closePath();
    }

    function sunXY() {
      return [W * (0.1 + 0.8 * scene.path), (SEA_Y - 1 - 20 * Math.abs(scene.up)) * k];
    }

    /** Nền trời: lưới tam giác, mỗi mặt lệch sáng một chút, ấm dần về phía mặt trời. */
    function sky(top, low) {
      const key = [...top, ...low, scene.path * 60].map((v) => v | 0).join();
      if (key === backKey) return;
      backKey = key;
      const c = back.getContext("2d");
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, W, H);
      const r = seeded(5);
      const cols = Math.max(2, Math.round(W / (17 * k)));
      const rows = 3;
      const p = [];
      for (let j = 0; j <= rows; j++) {
        for (let i = 0; i <= cols; i++) {
          const inner = j > 0 && j < rows ? 1 : 0;
          p.push([((i + (i > 0 && i < cols ? (r() - 0.5) * 0.7 : 0)) * W) / cols, ((j + (inner ? (r() - 0.5) * 0.5 : 0)) * (SEA_Y + 2) * k) / rows]);
        }
      }
      const [sx, sy] = sunXY();
      const warm = scene.up > -0.2 ? clamp(0.9 - Math.abs(scene.up - 0.1)) * (1 - scene.cloud * 0.7) : 0;
      const face = (a, b, d) => {
        const x = (p[a][0] + p[b][0] + p[d][0]) / 3;
        const y = (p[a][1] + p[b][1] + p[d][1]) / 3;
        const near = Math.exp(-((x - sx) ** 2 + (y - sy) ** 2 * 2) / (2 * (34 * k) ** 2));
        const base = mix(mix(top, low, clamp(y / (SEA_Y * k)) ** 1.2), [255, 226, 160], near * warm * 0.7);
        const m = 0.93 + r() * 0.14;
        c.fillStyle = c.strokeStyle = css(base.map((v) => Math.min(255, v * m)));
        c.beginPath();
        for (const i of [a, b, d]) c.lineTo(p[i][0], p[i][1]);
        c.closePath();
        c.fill();
        c.stroke();
      };
      c.lineWidth = 0.6;
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const a = j * (cols + 1) + i;
          const d = a + cols + 1;
          if ((i + j) % 2) face(a, a + 1, d), face(a + 1, d + 1, d);
          else face(a, a + 1, d + 1), face(a, d + 1, d);
        }
      }
    }

    function heaven(c) {
      const clear = 1 - scene.cloud * 0.85;
      if (scene.up < -0.1 && clear > 0.2) {
        const r = seeded(33);
        const n = Math.round(W / 13);
        for (let i = 0; i < n; i++) {
          const x = r() * W;
          const y = (1.5 + r() * 15) * k;
          const s = (0.5 + r() * 0.7) * k * (0.8 + 0.35 * Math.sin(time * (0.6 + r()) + i * 2));
          c.globalAlpha = clear * clamp(-scene.up * 3);
          c.fillStyle = "#fff6d8";
          c.beginPath();
          c.moveTo(x, y - s * 1.6);
          c.lineTo(x + s, y);
          c.lineTo(x, y + s * 1.6);
          c.lineTo(x - s, y);
          c.fill();
        }
      }
      const [x, y] = sunXY();
      c.globalAlpha = clamp(1.15 - scene.cloud * (scene.rain > 0 || scene.storm ? 1.1 : 0.5));
      if (scene.up > -0.05) {
        const N = 9;
        const R = 5 * k;
        for (let i = 0; i < N; i++) {
          const a = (i / N) * TAU + time * 0.05;
          const b = ((i + 1) / N) * TAU + time * 0.05;
          c.fillStyle = scene.up < 0.2 ? ["#ff9a4a", "#ffb35c", "#ff8840"][i % 3] : ["#ffd84f", "#ffe680", "#ffcb38"][i % 3];
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
          c.lineTo(x + Math.cos(b) * R, y + Math.sin(b) * R);
          c.fill();
        }
      } else moon(c, x, y, 4.2 * k);
      c.globalAlpha = 1;
    }

    /** Trăng khuyết tròn theo ngày thật. */
    function moon(c, x, y, R) {
      const N = 10;
      const waxing = scene.moon < 0.5;
      const bulge = Math.cos(scene.moon * TAU); // 1 trăng non, −1 trăng tròn
      const dir = waxing ? 1 : -1;
      c.fillStyle = "rgba(190,200,235,0.22)";
      c.beginPath();
      for (let i = 0; i < N * 2; i++) c.lineTo(x + Math.cos((i / N) * Math.PI) * R, y + Math.sin((i / N) * Math.PI) * R);
      c.fill();
      c.fillStyle = "#f3efdc";
      c.beginPath();
      for (let i = 0; i <= N; i++) c.lineTo(x + dir * Math.sin((i / N) * Math.PI) * R, y - Math.cos((i / N) * Math.PI) * R);
      for (let i = N; i >= 0; i--) c.lineTo(x + dir * bulge * Math.sin((i / N) * Math.PI) * R, y - Math.cos((i / N) * Math.PI) * R);
      c.fill();
    }

    /** Biển: lưới tam giác nhấp nhô, gió lớn thì sóng cao. */
    function sea(c, low, light) {
      const cold = (white > 0.5 ? 0.25 : 0) + (scene.storm ? 0.4 : scene.rain > 0 ? 0.22 : scene.fog * 0.35);
      const deep = mix(mix([18, 34, 74], [28, 132, 176], light.day), low, 0.18 + cold);
      const pale = mix(mix([40, 62, 110], [92, 204, 214], light.day), low, 0.25 + cold);
      const high = (0.5 + 2 * gust) * k;
      const step = 13 * k;
      const cols = Math.ceil(W / step) + 1;
      const ys = [SEA_Y - 1.6, SEA_Y + 1, SEA_Y + 4, BASE + 1.5].map((v) => v * k);
      const wave = (i, j) => (j === 0 ? 0 : Math.sin(time * (1.1 + gust) + i * 1.7 + j * 2.1) * high * (0.4 + j * 0.25));
      const at = (i, j) => [(i - (j % 2 ? 0.5 : 0)) * step, ys[j] + (j < 3 ? wave(i, j) : 0)];
      c.lineWidth = 0.6;
      const face = (a, b, d, t) => {
        c.fillStyle = c.strokeStyle = css(mix(deep, pale, clamp(t)));
        c.beginPath();
        c.moveTo(a[0], a[1]);
        c.lineTo(b[0], b[1]);
        c.lineTo(d[0], d[1]);
        c.closePath();
        c.fill();
        c.stroke();
      };
      for (let j = 0; j < 3; j++) {
        for (let i = 0; i <= cols; i++) {
          const [a, b, d, e] = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)];
          const lift = (Math.sin(time * 0.9 + i * 1.3 + j * 2) + 1) / 2;
          face(a, b, d, 0.62 - j * 0.16 + lift * 0.4);
          face(b, e, d, 0.4 - j * 0.14 + lift * 0.28);
        }
      }
    }

    /** Tuyết phủ mặt hướng lên; chỏm núi trắng trước, rồi tới mái nhà và cây. */
    const snowy = (color, n, opt) => {
      const need = opt?.peak ? 0.12 : 0.45;
      const t = clamp((white - need) / 0.3) * clamp((n[1] + (opt?.peak ? 0.5 : 0.05)) * 2.2);
      return t > 0 ? mix(color, C.snow, t) : color;
    };

    function solids(light) {
      const yaw = 0.1 * Math.sin(time * 0.16) + look * 0.28;
      world.begin({ x: W * 0.43 - (scale < k ? 6 * scale : 0), y: SEA_Y * k, scale, yaw, tilt: TILT }, light);
      const tint = white > 0.1 ? snowy : null;

      for (const cl of clouds) {
        const dark = scene.storm ? 0.95 : scene.rain > 0 || scene.snow > 0 ? 0.25 + 0.45 * Math.max(scene.rain, scene.snow * 0.5) : 0;
        const shade = () => mix(C.cloud, C.storm, dark);
        cl.parts.forEach((m, i) => world.add(m, { order: -60, tint: shade, move: (p) => [p[0] + cl.x, p[1] + cl.y + 0.3 * Math.sin(time * 0.7 + i * 2 + cl.s * 9), p[2] + cl.z] }));
      }

      world.add(BODY.ground, { order: -14, tint });
      for (const m of BODY.peaks) world.add(m, { order: -6, tint });
      world.add(BODY.tower, { tint });
      world.add(BODY.cap, { tint, order: 0.5 });
      world.add(BODY.house, { tint });
      world.add(BODY.roof, { tint, order: 1.5 });
      world.add(BODY.chimney, { order: 0.4 });
      windows(light);
      mill();

      TREES[scene.palms ? "palm" : "pine"].forEach((parts, i) => {
        const [x, y] = PLANTS[i];
        const sway = scene.blow * (gust * 4.2 + (0.25 + gust) * 0.9 * Math.sin(time * (2.2 + gust * 4) + i * 1.9));
        // Gốc đứng yên, càng lên ngọn càng cong.
        const move = (p) => {
          const h = (p[1] - y) / 9;
          const bend = sway * Math.max(0, h) ** 1.6;
          const flap = scene.palms ? Math.sin(time * (3 + gust * 7) + p[2] + p[0]) * (0.15 + gust * 0.8) * clamp(Math.abs(p[0] - x) / 4) : 0;
          return [p[0] + bend, p[1] - Math.abs(bend) * 0.18 + flap, p[2]];
        };
        parts.forEach((m, j) => world.add(m, { move, tint, order: j * 0.4, both: scene.palms && j > 0 }));
      });

      boat();
      keeper();
      gulls();
      for (const p of puffs) {
        const s = 0.7 + p.age * 0.8;
        world.add(blob(p.x, p.y, -0.5, s, s, s, C.smoke), { order: 3 });
      }
    }

    function windows(light) {
      const on = light.day < 0.55 || scene.storm;
      const glow = on ? { glow: [255, 214, 110] } : undefined;
      const dark = rgb("#4a6b86");
      const pane = (x, y, w, h) => world.add({ v: [[x, y, 4.1], [x + w, y, 4.1], [x + w, y + h, 4.1], [x, y + h, 4.1]], f: [[0, 1, 2, dark, glow], [0, 2, 3, dark, glow]] }, { order: 2 });
      pane(20.6, 4, 2.2, 2.2);
      world.add({ v: [[26, 2.6, 4.1], [28.2, 2.6, 4.1], [28.2, 6.2, 4.1], [26, 6.2, 4.1]], f: [[0, 1, 2, C.wood], [0, 2, 3, C.wood]] }, { order: 2 });
      world.add({ v: [[8, 7, 1.4], [10, 7, 1.4], [9, 9.4, 1.4]], f: [[0, 1, 2, dark, glow]] }, { order: 2 });
    }

    function mill() {
      const [hx, hy, hz] = [9, 13.2, 1.6];
      for (let i = 0; i < 4; i++) {
        const a = blades + (i * TAU) / 4;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const at = (r, o, z = 0) => [hx + c * r - s * o, hy + s * r + c * o, hz + z];
        world.add({
          v: [at(0.6, 0), at(8.2, 0), at(8.2, 2.3, 0.6), at(2, 2, 0.6), at(8.6, -0.35), at(0.4, -0.35)],
          f: [[0, 1, 2, C.sail], [0, 2, 3, C.cloth], [5, 4, 1, C.wood], [5, 1, 0, C.wood]],
        }, { order: 6, both: true });
      }
      world.add(blob(hx, hy, hz + 0.6, 0.9, 0.9, 0.9, C.roof), { order: 6.5 });
    }

    function boat() {
      const roll = Math.sin(time * (1.1 + gust)) * (0.06 + 0.22 * gust);
      const lift = Math.sin(time * (1.2 + gust) + 1) * (0.3 + 1.1 * gust);
      const [c, s] = [Math.cos(roll), Math.sin(roll)];
      const move = (p) => [63 + p[0] * c - p[1] * s, lift + 0.4 + p[0] * s + p[1] * c, 6 + p[2]];
      world.add(BODY.hull, { move, order: 2, both: true });
      // Gió mạnh thì buồm phồng về phía gió thổi, giông thì cuốn buồm.
      const belly = scene.blow * (0.6 + 2.6 * gust);
      const sail = scene.storm ? 0.25 : 1;
      world.add({
        v: [[-0.4, 1.5, 0], [0.4, 1.5, 0], [0, 13, 0], [0.5, 3, 0], [5.6 * sail, 3.2, 0], [0.4, 12.4, 0], [2.4 * sail + belly * 0.5, 6.5, 1.4], [-0.5, 3, 0], [-3.8 * sail, 3.2, 0], [-0.4, 10.5, 0]],
        f: [[0, 1, 2, C.wood], [3, 4, 6, C.cloth], [4, 5, 6, C.sail], [5, 3, 6, C.sail], [7, 8, 9, C.coat]],
      }, { move, order: 3, both: true });
    }

    function keeper() {
      if (man.out <= 0.02) return;
      const m = man;
      const fishing = m.x > SHORE - 0.3 && m.step === 0;
      const y = m.x > 36 ? 1.6 - (m.x - 36) * 0.12 : 2.6;
      const z = 6.5;
      const s = m.out;
      const leg = Math.sin(m.step) * 1.1;
      const bob = Math.abs(Math.cos(m.step)) * 0.35;
      const put = (mesh, o) => world.add(mesh, { order: 5 + o, both: true });
      for (const d of [-1, 1]) {
        const x = m.x + d * 0.6;
        put({ v: [[x - 0.45, y + 2 * s, z], [x + 0.45, y + 2 * s, z], [x + d * leg, y, z]], f: [[0, 1, 2, C.pineB]] }, 0);
      }
      put(cone(m.x, y + 1.6 * s + bob, z, 1.7 * s, 0.7 * s, 3.4 * s, 5, () => C.coat), 0.2);
      put(blob(m.x, y + 6.1 * s + bob, z, 1.25 * s, 1.25 * s, 1.25 * s, C.skin), 0.4);
      const wet = scene.rain > 0 || scene.snow > 0;
      if (wet) {
        const tip = scene.blow * -1.6 * gust; // nghiêng ô chắn gió
        const top = y + 8.4 * s;
        put({ v: [[m.x + 0.9, y + 4 * s, z + 1], [m.x + 1.2, y + 4 * s, z + 1], [m.x + 0.4 + tip, top + 1.4, z + 1]], f: [[0, 1, 2, C.wood]] }, 0.6);
        put(cone(m.x + 0.3 + tip, top, z, 4.3 * s, 0, 2.6 * s, 7, (i) => (i % 2 ? C.brolly : C.cloth)), 1);
      } else {
        // Mũ rơm.
        put(cone(m.x, y + 6.7 * s + bob, z, 2.1 * s, 0, 1.5 * s, 6, () => C.sand), 0.8);
      }
      if (fishing) {
        const pull = m.fish >= 0 ? Math.sin(Math.min(1, m.fish * 2) * Math.PI) * 2.6 : 0.25 * Math.sin(time * 1.4);
        const tip = [m.x + 6.5, y + 7 + pull, z];
        put({ v: [[m.x + 1, y + 3.4, z], [m.x + 1.2, y + 4, z], tip], f: [[0, 1, 2, C.wood]] }, 0.6);
        const end = m.fish >= 0 ? [tip[0] - m.fish * 4, y + 9 * Math.sin(m.fish * Math.PI) - 1, z] : [tip[0] + 0.6, -0.6 + 0.3 * Math.sin(time * 2), z];
        put({ v: [tip, [tip[0] + 0.25, tip[1], z], end], f: [[0, 1, 2, C.cloth]] }, 0.6);
        if (m.fish >= 0) {
          const w = Math.sin(time * 26) * 0.7;
          const [fx, fy] = end;
          put({ v: [[fx - 1.6, fy, z], [fx, fy + 0.9, z], [fx + 1.4, fy, z], [fx, fy - 0.9, z], [fx + 2.5, fy + 1 + w, z], [fx + 2.5, fy - 1 + w, z]], f: [[0, 1, 2, C.cloud], [0, 2, 3, C.brolly], [2, 4, 5, C.brolly]] }, 1.2);
        }
      }
      if (scene.up < -0.05) {
        // Đèn bão lúc đi đêm.
        world.add({ v: [[m.x - 2.6, y + 2.2, z + 1], [m.x - 1.2, y + 2.2, z + 1], [m.x - 1.9, y + 4, z + 1]], f: [[0, 1, 2, C.coat, { glow: [255, 220, 120] }]] }, { order: 6, both: true });
      }
    }

    function gulls() {
      if (scene.up < -0.05 || scene.rain > 0.3 || scene.storm || scene.snow > 0 || scene.fog > 0) return;
      for (const [r, y, sp, ph] of [[26, 17, 0.34, 0], [18, 21, -0.27, 2.4]]) {
        const a = time * sp + ph;
        const x = 34 + Math.cos(a) * r;
        const z = 4 + Math.sin(a) * 6;
        const h = y + Math.sin(a * 2.3) * 1.5;
        const dir = -Math.sin(a) * Math.sign(sp);
        // Vỗ cánh từng đợt rồi lượn.
        const flap = Math.sin(time * 9 + ph) * (Math.sin(time * 0.8 + ph) > -0.2 ? 1.7 : 0.25) + 0.5;
        world.add({
          v: [[x + dir * 1.4, h, z], [x - dir * 1.4, h + 0.2, z], [x + 0.2, h + flap, z + 3.4], [x - 0.2, h + flap, z - 3.4], [x - 3.2, h + flap * 1.1, z], [x + 3.2, h + flap * 1.1, z]],
          f: [[0, 1, 4, C.gull], [0, 1, 5, C.gull]],
        }, { order: 8, both: true });
      }
    }

    function weatherFront(c) {
      if (scene.rain > 0) {
        const n = Math.round((W / 5.5 / k) * (0.35 + scene.rain));
        const slant = scene.blow * (0.12 + 0.75 * gust);
        const r = seeded(77);
        c.strokeStyle = "rgba(206,232,255,0.72)";
        c.lineWidth = 0.8 * k;
        c.beginPath();
        for (let i = 0; i < n; i++) {
          const fall = 46 + r() * 22;
          const y = (((r() * 40 + time * fall) % 40) - 6) * k;
          const x = (((r() * W + slant * y) % W) + W) % W;
          const l = (2.6 + 3 * scene.rain) * k;
          c.moveTo(x, y);
          c.lineTo(x + slant * l, y + l);
        }
        c.stroke();
      }
      if (flakes.length) {
        c.fillStyle = "#ffffff";
        c.beginPath();
        for (const f of flakes) {
          const s = f.r * k;
          c.moveTo(f.x, f.y - s);
          c.lineTo(f.x + s, f.y);
          c.lineTo(f.x, f.y + s);
          c.lineTo(f.x - s, f.y);
        }
        c.fill();
      }
      if (scene.fog > 0) {
        const tone = css(mix([70, 78, 104], [226, 232, 238], clamp((scene.up + 0.15) / 0.4)));
        c.fillStyle = tone;
        for (let i = 0; i < 7; i++) {
          const w = (90 + i * 22) * k;
          const x = ((((i * 71 * k + scene.blow * time * (2 + i) * k) % (W + w)) + W + w) % (W + w)) - w;
          const y = (6 + i * 3.4) * k;
          c.globalAlpha = 0.42;
          c.beginPath();
          c.moveTo(x, y + 3 * k);
          c.lineTo(x + w * 0.25, y - 1.5 * k);
          c.lineTo(x + w * 0.7, y - 0.6 * k);
          c.lineTo(x + w, y + 2.4 * k);
          c.lineTo(x + w * 0.6, y + 5 * k);
          c.lineTo(x + w * 0.2, y + 4.6 * k);
          c.fill();
        }
        c.globalAlpha = 1;
      }
    }

    function lightning(c) {
      if (flash < 0.35 || !bolt) return;
      c.strokeStyle = "#fff7c4";
      c.lineWidth = 1.6 * k;
      c.lineJoin = "miter";
      c.beginPath();
      for (const [x, y] of bolt) c.lineTo(x, y);
      c.stroke();
    }

    function write(c, text) {
      if (!text) return;
      c.font = `600 ${Math.round(13 * k)}px "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif`;
      c.textAlign = "right";
      c.textBaseline = "alphabetic";
      c.lineJoin = "round";
      c.lineWidth = 2.6 * k;
      c.strokeStyle = "rgba(18,34,66,0.62)";
      c.fillStyle = "#ffffff";
      const x = W - 11 * k;
      c.strokeText(text, x, 14.5 * k);
      c.fillText(text, x, 14.5 * k);
    }

    /** Vẽ vào hệ CSS px; trả về số tam giác của các khối (để đo). */
    function draw(c, text) {
      if (!scene) return 0;
      const light = lighting();
      const [top, low] = colors();
      sky(top, low);
      c.save();
      outline(c);
      c.clip();
      c.drawImage(back, 0, 0, W, H);
      if (flash > 0) {
        c.fillStyle = `rgba(214,222,255,${(flash * 0.5).toFixed(3)})`;
        c.fillRect(0, 0, W, H);
      }
      heaven(c);
      lightning(c);
      sea(c, low, light);
      solids(light);
      const n = world.flush(c);
      weatherFront(c);
      write(c, text);
      c.restore();
      return n;
    }

    return {
      layout, setScene, step, draw,
      /** −1 … 1: chuột ở bên trái hay phải đảo; 0 khi không có chuột. */
      lookAt: (v) => (lookTo = clamp(v, -1, 1)),
      man,
      get flakes() { return flakes.length; },
      get clouds() { return clouds.length; },
    };
  }

  globalThis.WeatherIsland = { createIsland, skyAt };
})();
