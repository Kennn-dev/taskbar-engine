// Vẽ bức tường ở trạng thái đã lát xong. wall.js lấy từng mảnh của hình này để lật.
(function () {
  "use strict";
  const { H, noise, lattices, lozenges, ticks } = globalThis.ZelligeTiles;
  const { GLAZES, PATTERNS, shade } = globalThis.ZelligeGlaze;
  const FONT = '"Reem Zellige", "Segoe UI", sans-serif';

  const SLOT = 16.4; // mỗi chữ số một chỗ cố định, để phút đổi thì chỉ chữ số đổi bị lật
  const COLON = 8;

  function trace(ctx, pts) {
    ctx.beginPath();
    pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }

  /** Một viên gạch men: lõm nhẹ, đậm nhạt mỗi viên một khác, vài viên bắt sáng. */
  function drawTile(ctx, t, color, seed) {
    const n = noise(seed + t.x * 3.1 + t.y * 7.7);
    trace(ctx, t.pts);
    ctx.fillStyle = shade(color, (n - 0.5) * 0.24);
    ctx.fill();
    ctx.stroke();
    // Nửa trên của viên hứng sáng.
    const lit = t.pts.map(([x, y]) => [t.x + (x - t.x) * 0.62 - 0.12, t.y + (y - t.y) * 0.62 - 0.22]);
    trace(ctx, lit);
    ctx.fillStyle = `rgba(255,255,255,${0.05 + noise(n * 91) * 0.13})`;
    ctx.fill();
    if (noise(n * 57) > 0.86) {
      ctx.fillStyle = "rgba(255,255,255,.75)";
      ctx.beginPath();
      ctx.ellipse(t.x - 0.5, t.y - 0.6, 0.62, 0.3, -0.6, 0, 7);
      ctx.fill();
    }
  }

  function startTiles(ctx, glaze) {
    ctx.strokeStyle = glaze.grout;
    ctx.lineWidth = 0.42;
    ctx.lineJoin = "round";
  }

  /** Dải đếm giây: viên nào tới lượt thì đổi màu. */
  const tickColor = (t, look, glaze) => (t.i <= look.second ? glaze.done : glaze.todo);
  const tickKey = (t, look) => `${look.glaze}/${t.i <= look.second}`;

  /** Vị trí từng chữ của giờ trong mảng số: [chữ, tâm x, bề ngang]. */
  function timeSlots(zone, text) {
    const total = SLOT * 4 + COLON;
    let x = zone.x + (zone.w - total) / 2;
    return [...text].map((ch, k) => {
      const w = k === 2 ? COLON : SLOT;
      x += w;
      return { ch, x: x - w / 2, w };
    });
  }

  function createMosaic(makeCanvas) {
    const mask = makeCanvas();
    const maskCtx = mask.getContext("2d");

    /** Chữ cắt từ gạch: lát cả mảng bằng màu số, rồi chỉ giữ phần nằm trong nét chữ. */
    function letters(ctx, zone, tiles, glaze, scale, print) {
      if (mask.width !== ctx.canvas.width) mask.width = ctx.canvas.width;
      if (mask.height !== ctx.canvas.height) mask.height = ctx.canvas.height;
      const m = maskCtx;
      m.setTransform(1, 0, 0, 1, 0, 0);
      m.clearRect(0, 0, mask.width, mask.height);
      m.setTransform(scale, 0, 0, scale, 0, 0);
      m.fillStyle = "#000";
      print(m, "fillText");
      m.globalCompositeOperation = "source-atop";
      startTiles(m, glaze);
      m.strokeStyle = shade(glaze.ink, 0.22);
      m.lineWidth = 0.28;
      for (const t of tiles) drawTile(m, t, glaze.ink, 40);
      m.globalCompositeOperation = "source-over";
      // Đường vữa ôm quanh nét chữ.
      ctx.strokeStyle = glaze.grout;
      ctx.lineWidth = 1.1;
      ctx.lineJoin = "round";
      print(ctx, "strokeText");
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(mask, 0, 0);
      ctx.restore();
    }

    function printer(size, y, words) {
      return (c, how) => {
        c.font = `700 ${size}px ${FONT}`;
        c.textAlign = "center";
        c.textBaseline = "alphabetic";
        for (const w of words) c[how](w.ch, w.x, y);
      };
    }

    /** Hai ngôi sao nhỏ làm dấu hai chấm. */
    function colon(ctx, zone, slot, glaze) {
      for (const k of [-1, 1]) {
        const y = zone.y + zone.h / 2 + k * 4.6;
        const pts = Array.from({ length: 16 }, (_, i) => {
          const a = (i * Math.PI) / 8;
          const r = i % 2 ? 2 : 2.7;
          return [slot.x + Math.cos(a) * r, y + Math.sin(a) * r];
        });
        ctx.strokeStyle = glaze.grout;
        ctx.lineWidth = 1;
        trace(ctx, pts);
        ctx.stroke();
        ctx.fillStyle = glaze.done;
        ctx.fill();
      }
    }

    return {
      /**
       * `look`: { glaze, pattern, time: "21:04", date: "T7 27", second }. Trả về danh sách gạch,
       * mỗi viên kèm `key`: hai lần vẽ mà `key` khác nhau thì viên đó phải lật.
       */
      paint(ctx, plan, look, scale) {
        const glaze = GLAZES[look.glaze];
        const all = [];
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.fillStyle = glaze.grout;
        ctx.beginPath();
        ctx.roundRect(0, 0, plan.w, H, 3.5);
        ctx.fill();
        plan.zones.forEach((zone, z) => {
          let tiles;
          let color;
          let key;
          if (zone.kind === "field") {
            const p = PATTERNS[look.pattern];
            tiles = lattices[p.lattice](zone);
            color = (t) => glaze.tiles[p.pick(t)];
            key = () => `${look.glaze}/${look.pattern}`;
          } else if (zone.kind === "ticks") {
            tiles = ticks(zone);
            color = (t) => tickColor(t, look, glaze);
            key = (t) => tickKey(t, look);
          } else {
            tiles = lozenges(zone);
            color = () => glaze.ground;
            const slots = zone.kind === "time" ? timeSlots(zone, look.time) : [];
            key = (t) => {
              const s = slots.find((q) => t.x >= q.x - q.w / 2 && t.x < q.x + q.w / 2);
              return `${look.glaze}/${zone.kind === "date" ? look.date : (s?.ch ?? "")}`;
            };
          }
          startTiles(ctx, glaze);
          // Sau chữ thì đường vữa nhạt đi, để số nổi hẳn lên.
          if (zone.kind === "time" || zone.kind === "date") ctx.strokeStyle = shade(glaze.ground, look.glaze === "night" ? -0.45 : -0.17);
          tiles.forEach((t) => drawTile(ctx, t, color(t), z * 13));
          if (zone.kind === "time") {
            const slots = timeSlots(zone, look.time);
            const digits = slots.filter((s) => s.ch !== ":" && s.ch !== " ");
            const size = zone.h > 27 ? 30 : 27.5;
            letters(ctx, zone, tiles, glaze, scale, printer(size, zone.y + zone.h / 2 + size * 0.335, digits));
            colon(ctx, zone, slots[2], glaze);
          } else if (zone.kind === "date") {
            letters(ctx, zone, tiles, glaze, scale, printer(18, zone.y + zone.h / 2 + 6.2, [{ ch: look.date, x: zone.x + zone.w / 2 }]));
          }
          tiles.forEach((t, k) => all.push({ ...t, id: `${z}:${k}`, zone: zone.kind, key: key(t) }));
        });
        return all;
      },
      /** Chỉ giây đổi: vẽ lại đúng những viên của dải giây đổi màu, còn lại giữ nguyên. */
      second(ctx, tiles, look, scale) {
        const glaze = GLAZES[look.glaze];
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        startTiles(ctx, glaze);
        return tiles.map((t) => {
          if (t.zone !== "ticks" || t.key === tickKey(t, look)) return t;
          drawTile(ctx, t, tickColor(t, look, glaze), 26);
          return { ...t, key: tickKey(t, look) };
        });
      },
    };
  }

  globalThis.ZelligeMosaic = { createMosaic, trace, timeSlots };
})();
