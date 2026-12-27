// Hình các đoàn tàu: mảng màu phẳng, hai tông sáng tối, không viền. Mũi tàu ở x = 0, thân kéo về phía âm.
(function () {
  "use strict";
  const { RAIL, CREAM, RED, WARM } = globalThis.TrainLand;
  const TAU = Math.PI * 2;
  const TOP = RAIL - 9.8;
  const FLOOR = RAIL - 1.6;

  function shape(ctx, color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.fill();
  }

  function wheels(ctx, p, xs, r, turn) {
    const y = RAIL - r;
    ctx.fillStyle = p.lit("#1f2a33");
    ctx.beginPath();
    for (const x of xs) {
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, TAU);
    }
    ctx.fill();
    ctx.strokeStyle = p.lit("#b9a888");
    ctx.lineWidth = 0.45;
    ctx.beginPath();
    for (const x of xs) {
      ctx.moveTo(x - Math.cos(turn) * r * 0.8, y - Math.sin(turn) * r * 0.8);
      ctx.lineTo(x + Math.cos(turn) * r * 0.8, y + Math.sin(turn) * r * 0.8);
    }
    ctx.stroke();
  }

  /** Thân toa: hai tông, mái sẫm, gầm xe. `a` là đầu trước, `b` là đuôi (a > b). */
  function hull(ctx, p, a, b, upper, lower, roof) {
    ctx.fillStyle = p.lit("#2b333b");
    ctx.fillRect(b + 1.5, FLOOR - 0.2, a - b - 3, 1);
    ctx.fillStyle = p.lit(upper);
    ctx.fillRect(b, TOP + 1, a - b, FLOOR - TOP - 1);
    ctx.fillStyle = p.lit(lower);
    ctx.fillRect(b, TOP + 5.6, a - b, FLOOR - TOP - 5.6);
    ctx.fillStyle = p.lit(roof);
    ctx.fillRect(b + 0.6, TOP, a - b - 1.2, 1.3);
  }

  const glass = (p) => (p.lamp > 0.4 ? WARM : p.lit("#bfe0dc"));

  /** Khách sau ô kính, mỗi người một kiểu: đọc báo, tựa cửa, vẫy tay, ngủ gật. */
  function guest(ctx, p, x, y, w, h, kind, time) {
    if (kind === 0) return;
    ctx.fillStyle = p.lamp > 0.4 ? "#7a4632" : p.lit("#3c5560");
    const bob = Math.sin(time * 2 + x) * 0.12;
    const cx = x + w / 2;
    ctx.beginPath();
    if (kind === 1) {
      ctx.arc(cx - 0.4, y + 1.2 + bob, 0.75, 0, TAU);
      ctx.rect(cx - 1.3, y + 1.9, 1.7, h - 1.9);
      ctx.fill();
      ctx.fillStyle = CREAM;
      ctx.fillRect(cx + 0.5, y + 1.8 + bob, 1, 1.3);
    } else if (kind === 2) {
      ctx.arc(x + w - 0.9, y + 1.7, 0.8, 0, TAU);
      ctx.rect(x + w - 1.8, y + 2.4, 1.8, h - 2.4);
      ctx.fill();
    } else {
      const wave = Math.sin(time * 6 + x) * 0.6;
      ctx.arc(cx, y + 1.3, 0.75, 0, TAU);
      ctx.rect(cx - 0.8, y + 2, 1.6, h - 2);
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(cx + 0.7, y + 2.3);
      ctx.lineTo(cx + 1.3 + wave * 0.5, y + 0.6);
      ctx.stroke();
    }
  }

  function panes(ctx, p, xs, w, h, o, salt) {
    const y = TOP + 2.3;
    xs.forEach((x, i) => {
      ctx.fillStyle = glass(p);
      ctx.fillRect(x, y, w, h);
      guest(ctx, p, x, y, w, h, (i * 7 + o.seed * 3 + salt) % 4, o.time);
    });
  }

  /** Cửa toa: khi đỗ thì trượt mở, để lộ khoang sáng đèn. */
  function door(ctx, p, x, o, color) {
    const w = 3.2;
    const y = TOP + 1.8;
    const h = FLOOR - y;
    ctx.fillStyle = p.lamp > 0.4 ? "#ffe9b0" : p.lit("#31464f");
    ctx.fillRect(x - w / 2, y, w, h);
    ctx.fillStyle = p.lit(color);
    ctx.fillRect(x - w / 2 - o.open * w * 0.46, y, w / 2, h);
    ctx.fillRect(x + o.open * w * 0.46, y, w / 2, h);
  }

  const bogies = (a, b) => [a - 4, a - 7.2, b + 7.2, b + 4];
  const row = (from, n, step) => Array.from({ length: n }, (_, i) => from - i * step);

  const ART = {
    railcar(ctx, p, a, b, o) {
      hull(ctx, p, a - 1.4, b, CREAM, "#d9692f", "#8b4a2c");
      shape(ctx, p.lit("#d9692f"), [[a - 1.6, TOP + 5.6], [a, TOP + 6.4], [a, FLOOR], [a - 1.6, FLOOR]]);
      shape(ctx, p.lit("#4d8d99"), [[a - 4.6, TOP + 2], [a - 1.6, TOP + 2], [a - 0.8, TOP + 5], [a - 4.6, TOP + 5]]);
      panes(ctx, p, [...row(a - 9.4, 2, 4.2), ...row(a - 24, 3, 4.2)], 3, 3, o, 1);
      door(ctx, p, (a + b) / 2, o, "#b8521f");
      wheels(ctx, p, bogies(a, b), 1.45, o.turn);
    },
    railcarEnd(ctx, p, a, b, o) {
      hull(ctx, p, a, b + 1.4, CREAM, "#d9692f", "#8b4a2c");
      shape(ctx, p.lit("#4d8d99"), [[b + 1.2, TOP + 2], [b + 4.4, TOP + 2], [b + 4.4, TOP + 5], [b + 0.8, TOP + 5]]);
      panes(ctx, p, [...row(a - 5, 3, 4.2), ...row(a - 24, 2, 4.2)], 3, 3, o, 2);
      door(ctx, p, (a + b) / 2, o, "#b8521f");
      wheels(ctx, p, bogies(a, b), 1.45, o.turn);
    },
    bullet(ctx, p, a, b, o) {
      const nose = (color, y0, y1, reach) => shape(ctx, p.lit(color), [[b, y0], [a - 15, y0], [a - reach, (y0 + y1) / 2], [a, y1], [b, y1]]);
      ctx.fillStyle = p.lit("#2b333b");
      ctx.fillRect(b + 1.5, FLOOR - 0.2, a - b - 4, 1);
      nose("#e9efe9", TOP + 0.4, FLOOR, 6);
      shape(ctx, p.lit("#9fb7b8"), [[b, TOP + 6.4], [a - 3, TOP + 6.6], [a, FLOOR], [b, FLOOR]]);
      ctx.fillStyle = p.lit("#17707f");
      ctx.fillRect(b, TOP + 5.4, a - b - 5, 1.2);
      shape(ctx, p.lit("#24424d"), [[a - 14.6, TOP + 1.6], [a - 11.5, TOP + 1.6], [a - 7.4, TOP + 4], [a - 13, TOP + 4]]);
      panes(ctx, p, row(a - 19.4, 5, 3.9), 2.7, 2.4, { ...o, seed: 0 }, 0);
      wheels(ctx, p, [a - 13, a - 16, b + 7, b + 4], 1.3, o.turn);
    },
    bulletCar(ctx, p, a, b, o) {
      hull(ctx, p, a, b, "#e9efe9", "#9fb7b8", "#c3d0cd");
      ctx.fillStyle = p.lit("#17707f");
      ctx.fillRect(b, TOP + 5.4, a - b, 1.2);
      panes(ctx, p, row(a - 5, 7, 3.9), 2.7, 2.4, o, 3);
      wheels(ctx, p, bogies(a, b), 1.3, o.turn);
    },
    bulletEnd(ctx, p, a, b, o) {
      ctx.save();
      ctx.translate(a + b, 0);
      ctx.scale(-1, 1);
      ART.bullet(ctx, p, a, b, o);
      ctx.restore();
    },
    diesel(ctx, p, a, b, o) {
      hull(ctx, p, a - 3, b, "#1f4e79", "#173a5c", "#122c47");
      shape(ctx, p.lit("#1f4e79"), [[a - 3.2, TOP + 1], [a - 1.6, TOP + 2], [a, TOP + 5.6], [a - 3.2, TOP + 5.6]]);
      shape(ctx, p.lit("#173a5c"), [[a - 3.2, TOP + 5.6], [a, TOP + 5.6], [a, FLOOR], [a - 3.2, FLOOR]]);
      ctx.fillStyle = p.lit("#e8b04a");
      ctx.fillRect(b, TOP + 5.2, a - b, 0.9);
      shape(ctx, glass(p), [[a - 5.6, TOP + 2.2], [a - 2.2, TOP + 2.2], [a - 0.9, TOP + 4.8], [a - 5.6, TOP + 4.8]]);
      ctx.fillStyle = p.lit("#122c47");
      for (const x of row(a - 10, 6, 2.6)) ctx.fillRect(x, TOP + 2.4, 1.6, 2.2);
      wheels(ctx, p, [a - 4, a - 7, a - 10, b + 10, b + 7, b + 4], 1.45, o.turn);
    },
    berth(ctx, p, a, b, o) {
      hull(ctx, p, a, b, "#1f4e79", "#173a5c", "#122c47");
      ctx.fillStyle = p.lit("#e8b04a");
      ctx.fillRect(b, TOP + 5.7, a - b, 0.7);
      const y = TOP + 2.2;
      [...row(a - 5.4, 3, 4.6), ...row(a - 24.4, 3, 4.6)].forEach((x, i) => {
        // Khoang ngủ: khuya dần thì từng rèm kéo xuống, đèn tắt.
        const mood = (i * 5 + o.seed * 7 + Math.round(-a)) % 6;
        const asleep = o.late ? mood < 4 : mood < 1;
        ctx.fillStyle = asleep ? p.lit("#3a6b93") : glass(p);
        ctx.fillRect(x, y, 3.2, 3);
        if (asleep) return;
        guest(ctx, p, x, y, 3.2, 3, 1 + (mood % 3), o.time);
        if (mood === 5) {
          ctx.fillStyle = p.lit("#c8432f");
          ctx.fillRect(x, y, 3.2, 1.2);
        }
      });
      door(ctx, p, (a + b) / 2, o, "#285f91");
      wheels(ctx, p, bogies(a, b), 1.45, o.turn);
    },
    diner(ctx, p, a, b, o) {
      hull(ctx, p, a, b, "#1f4e79", "#173a5c", "#122c47");
      ctx.fillStyle = p.lit("#e8b04a");
      ctx.fillRect(b, TOP + 5.7, a - b, 0.7);
      ctx.fillStyle = glass(p);
      for (const x of row(a - 11, 3, 10.4)) {
        ctx.fillStyle = glass(p);
        ctx.fillRect(x, TOP + 2, 8.4, 3.4);
        guest(ctx, p, x, TOP + 2.4, 3, 3, 2, o.time);
        guest(ctx, p, x + 4.8, TOP + 2.4, 3, 3, 1, o.time);
        ctx.fillStyle = RED;
        ctx.fillRect(x + 3.6, TOP + 3.6, 1, 1.8);
      }
      wheels(ctx, p, bogies(a, b), 1.45, o.turn);
    },
    shunter(ctx, p, a, b, o) {
      hull(ctx, p, a, b, "#3d6b4f", "#2d5240", "#22402f");
      shape(ctx, p.lit("#3d6b4f"), [[a - 9.5, TOP + 1], [a - 9.5, TOP - 1.2], [a - 17, TOP - 1.2], [a - 17, TOP + 1]]);
      ctx.fillStyle = glass(p);
      ctx.fillRect(a - 16, TOP - 0.2, 5.6, 2.6);
      ctx.fillStyle = p.lit("#e8b04a");
      for (let i = 0; i < 3; i++) shape(ctx, p.lit("#e8b04a"), [[a - 0.2 - i * 2, FLOOR], [a - 1.2 - i * 2, FLOOR], [a - 0.2 - i * 2, FLOOR - 2.4], [a + 0 - i * 2, FLOOR - 2.4]]);
      wheels(ctx, p, bogies(a, b), 1.45, o.turn);
    },
    tank(ctx, p, a, b, o) {
      flat(ctx, p, a, b);
      ctx.fillStyle = p.lit("#c9cfc4");
      ctx.beginPath();
      ctx.roundRect(b + 1, TOP + 1.6, a - b - 2, 6, 3);
      ctx.fill();
      ctx.fillStyle = p.lit("#8d9a97");
      ctx.beginPath();
      ctx.roundRect(b + 1, TOP + 4.8, a - b - 2, 2.8, [0, 0, 2.6, 2.6]);
      ctx.fill();
      ctx.fillRect((a + b) / 2 - 1.6, TOP + 0.6, 3.2, 1.4);
      wheels(ctx, p, bogies(a, b), 1.45, o.turn);
    },
    logs(ctx, p, a, b, o) {
      flat(ctx, p, a, b);
      for (const [y, inset] of [[FLOOR - 2, 1], [FLOOR - 4, 2], [FLOOR - 6, 3]]) {
        ctx.fillStyle = p.lit("#a3693f");
        ctx.fillRect(b + inset, y, a - b - inset * 2, 1.8);
        ctx.fillStyle = p.lit("#e7bd86");
        ctx.beginPath();
        ctx.arc(a - inset, y + 0.9, 0.9, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = p.lit("#2b333b");
      for (const x of [b + 5, a - 6]) ctx.fillRect(x, TOP + 1.6, 0.8, 7);
      wheels(ctx, p, bogies(a, b), 1.45, o.turn);
    },
    box(ctx, p, a, b, o) {
      hull(ctx, p, a, b, "#a5452f", "#8c3827", "#6d2b20");
      ctx.fillStyle = p.lit("#6d2b20");
      ctx.fillRect((a + b) / 2 - 3.4, TOP + 1.6, 6.8, FLOOR - TOP - 1.6);
      ctx.fillStyle = p.lit("#b9553c");
      ctx.fillRect((a + b) / 2 - 2.8, TOP + 2.2, 5.6, FLOOR - TOP - 2.6);
      wheels(ctx, p, bogies(a, b), 1.45, o.turn);
    },
    crates(ctx, p, a, b, o) {
      flat(ctx, p, a, b);
      [["#2f7f93", 0], ["#e0a03c", 1]].forEach(([color, i]) => {
        const x = b + 1 + i * 13.2;
        ctx.fillStyle = p.lit(color);
        ctx.fillRect(x, TOP + 1.6, 12.6, FLOOR - TOP - 1.6);
        ctx.fillStyle = p.lit("#23404a");
        ctx.globalAlpha = 0.25;
        for (let k = 1; k < 6; k++) ctx.fillRect(x + k * 2.1, TOP + 2.4, 0.7, FLOOR - TOP - 3.2);
        ctx.globalAlpha = 1;
      });
      wheels(ctx, p, bogies(a, b), 1.45, o.turn);
    },
    steamer(ctx, p, a, b, o) {
      const dark = p.lit("#223a35");
      const mid = p.lit("#2f5a4c");
      ctx.fillStyle = dark;
      ctx.fillRect(b, FLOOR - 1.8, a - b - 1, 1.8);
      // Nồi hơi, vòm hơi, ống khói loe.
      ctx.fillStyle = mid;
      ctx.beginPath();
      ctx.roundRect(b + 9, TOP + 1.8, a - b - 11, 5.4, [0, 2.4, 2.4, 0]);
      ctx.fill();
      ctx.fillStyle = dark;
      ctx.fillRect(b + 9, TOP + 5.2, a - b - 11.4, 2);
      ctx.fillRect(a - 4.6, TOP + 1.8, 2.4, 5.4);
      shape(ctx, dark, [[a - 7.6, TOP + 2], [a - 8.4, TOP - 2.6], [a - 4.4, TOP - 2.6], [a - 5.2, TOP + 2]]);
      ctx.fillStyle = p.lit("#e8b04a");
      ctx.fillRect(a - 8.6, TOP - 2.8, 4.4, 0.8);
      ctx.fillRect(a - 12.4, TOP + 1.8, 0.7, 5.4);
      ctx.fillRect(a - 17.6, TOP + 1.8, 0.7, 5.4);
      ctx.beginPath();
      ctx.arc(a - 15, TOP + 1.9, 1.5, Math.PI, 0);
      ctx.fill();
      // Buồng lái có bác tài và ánh lửa lò.
      ctx.fillStyle = mid;
      ctx.fillRect(b, TOP - 0.4, 9.4, FLOOR - TOP);
      ctx.fillStyle = p.lit(RED);
      ctx.fillRect(b - 0.8, TOP - 1.2, 11, 1.2);
      ctx.fillStyle = p.lamp > 0.3 ? "#ff9d4d" : p.lit("#f0c890");
      ctx.fillRect(b + 2, TOP + 1, 5, 3.4);
      ctx.fillStyle = p.lit("#3b2a26");
      const lean = Math.sin(o.time * 1.6) * 0.3;
      ctx.beginPath();
      ctx.arc(b + 5 + lean, TOP + 2.4, 1, 0, TAU);
      ctx.rect(b + 4, TOP + 3.2, 2.2, 1.2);
      ctx.fill();
      // Lưỡi gạt trước mũi.
      shape(ctx, p.lit(RED), [[a - 2.4, FLOOR - 1.4], [a, RAIL - 0.4], [a - 3.6, RAIL - 0.4]]);
      const big = [b + 6, b + 12, b + 18];
      wheels(ctx, p, big, 2.5, o.turn * 0.6);
      wheels(ctx, p, [a - 7.4, a - 4.6], 1.3, o.turn);
      // Tay biên nối ba bánh lớn, lên xuống theo vòng quay.
      const cx = Math.cos(o.turn * 0.6) * 1.4;
      const cy = Math.sin(o.turn * 0.6) * 1.4;
      ctx.strokeStyle = p.lit("#e6d3ac");
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(big[0] + cx, RAIL - 2.5 + cy);
      ctx.lineTo(big[2] + cx, RAIL - 2.5 + cy);
      ctx.lineTo(a - 7 + cx * 0.3, RAIL - 3);
      ctx.stroke();
    },
    tender(ctx, p, a, b, o) {
      ctx.fillStyle = p.lit("#2f5a4c");
      ctx.fillRect(b, TOP + 2.6, a - b, FLOOR - TOP - 2.6);
      ctx.fillStyle = p.lit("#1c2326");
      ctx.beginPath();
      ctx.moveTo(b + 0.8, TOP + 2.8);
      ctx.lineTo(b + 3, TOP + 0.8);
      ctx.lineTo(b + 6, TOP + 1.6);
      ctx.lineTo(b + 9, TOP + 0.6);
      ctx.lineTo(a - 0.8, TOP + 2.8);
      ctx.fill();
      ctx.fillStyle = p.lit("#e8b04a");
      ctx.fillRect(b, TOP + 6, a - b, 0.6);
      wheels(ctx, p, [a - 3, (a + b) / 2, b + 3], 1.5, o.turn);
    },
    coach(ctx, p, a, b, o) {
      hull(ctx, p, a, b, "#8f2f35", "#74252d", "#4d1a22");
      ctx.fillStyle = p.lit("#e8b04a");
      ctx.fillRect(b, TOP + 5.7, a - b, 0.6);
      panes(ctx, p, [...row(a - 5, 3, 4), ...row(a - 21.4, 3, 4)], 2.8, 3, o, 1);
      door(ctx, p, (a + b) / 2, o, "#a63c40");
      wheels(ctx, p, bogies(a, b), 1.45, o.turn);
    },
  };

  function flat(ctx, p, a, b) {
    ctx.fillStyle = p.lit("#39444c");
    ctx.fillRect(b, FLOOR - 0.8, a - b, 1.4);
  }

  /** Khói tính từ chỗ ống khói đã ở lúc nhả ra, nên khói nằm lại phía sau khi tàu chạy. */
  function smoke(ctx, p, one, noseAt, dir, t) {
    const running = t > 0 || t < -globalThis.TrainTable.STAND;
    const gap = running ? 0.28 : 0.9;
    ctx.fillStyle = p.lit("#f4ead2");
    const first = Math.floor(t / gap) * gap;
    for (let i = 0; i < 11; i++) {
      const born = first - i * gap;
      const age = t - born;
      const life = age / (11 * gap);
      const x = noseAt(born) - dir * 6.4 - age * 1.6 + Math.sin(born * 9) * 0.6;
      ctx.globalAlpha = (1 - life) * 0.9;
      ctx.beginPath();
      ctx.arc(x, TOP - 4 - Math.sqrt(age) * 4.6, 1 + Math.min(3.4, age * 1.7), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, p, one, spot, o, noseAt) {
    const kind = globalThis.TrainTable.KINDS[one.kind];
    if (one.kind === "steam") smoke(ctx, p, one, noseAt, one.dir, one.t);
    ctx.save();
    ctx.translate(spot.nose, 0);
    ctx.scale(one.dir, 1);
    // Đêm: đèn pha rọi trước mũi, ánh đèn cửa sổ hắt xuống nền.
    if (p.lamp > 0.3) {
      ctx.fillStyle = "#ffe9a8";
      ctx.globalAlpha = 0.18 * p.lamp;
      shape(ctx, "#ffe9a8", [[-0.6, FLOOR - 3.4], [46, FLOOR - 8], [46, RAIL + 1.4], [-0.6, FLOOR - 1.6]]);
      ctx.globalAlpha = 1;
    }
    // Khuya hay không là theo giờ ghi trên vé, để đèn không tắt phụt ngay lúc đồng hồ điểm 23:00.
    const all = { ...o, seed: one.seed, late: one.minute >= 23 * 60 || one.minute < 5 * 60 };
    for (const c of kind.cars) {
      ART[c.art](ctx, p, -c.at, -c.at - c.len, all);
      if (c.at > 0) {
        ctx.fillStyle = p.lit("#2b333b");
        ctx.fillRect(-c.at - 0.3, FLOOR - 1.6, 2, 0.9);
      }
    }
    ctx.fillStyle = p.lamp > 0.3 ? "#fff6cf" : p.lit(CREAM);
    ctx.beginPath();
    ctx.arc(-0.8, FLOOR - 2.6, 0.9, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#ff4a3a";
    ctx.fillRect(-kind.length - 0.2, FLOOR - 3, 0.9, 1.2);
    ctx.restore();
  }

  globalThis.TrainArt = { draw, ART };
})();
