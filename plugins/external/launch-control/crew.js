// Hành khách trên đèn hình cabin: mỗi chuyến một nhân vật, tai, mắt, tay cử động riêng theo diễn biến.
(function () {
  "use strict";
  const { sin, cos, abs } = Math;
  const TAU = Math.PI * 2;

  /** Tai, mõm và nét riêng, gốc ở giữa mặt; `e` là độ rung của tai. */
  const FACES = {
    turtle(pen, e) {
      pen.oval(0, 0.6, 4.4, 3.9);
      pen.line([-1.7, 1.9, 0, 2.8, 1.7, 1.9], 0.7);
      for (const s of [-1, 1]) pen.line([s * 4.2, -0.6, s * 5.8, -1.6 + e], 0.7, 0.7);
      pen.line([-2, -3, 0, -4.4, 2, -3], 0.6, 0.6);
    },
    rabbit(pen, e) {
      pen.oval(0, 1.4, 3.9, 3.6);
      pen.line([-2.4, -1.4, -3.4 - e, -7, -1.4 - e, -7.2, -0.8, -2], 0.8);
      pen.line([2.4, -1.4, 3.2 + e, -4.6, 5.2 + e * 2, -3.4, 1.4, -2], 0.8);
      pen.line([-0.6, 2.2, 0, 2.8, 0.6, 2.2], 0.7);
      pen.line([-0.5, 3.4, -0.5, 4.6, 0.5, 4.6, 0.5, 3.4], 0.6);
    },
    monkey(pen, e) {
      pen.arc(0, 0, 4.5);
      for (const s of [-1, 1]) pen.arc(s * (5.6 + e * 0.2), 0, 1.7, 0, TAU, 0.8);
      pen.oval(0, 2, 2.9, 2, 0.7, 0.8);
      pen.line([-1.6, -4.2, 0, -5.8, 1, -4.4], 0.7);
    },
    robot(pen, e, t) {
      pen.line([-4.4, -3.4, 4.4, -3.4, 4.4, 3.8, -4.4, 3.8, -4.4, -3.4]);
      pen.line([0, -3.4, e * 0.6, -6.4], 0.7);
      pen.dot(e * 0.6, -6.8, 0.7, sin(t * 6) > 0 ? 1 : 0.2);
      for (const x of [-2, -0.7, 0.7, 2]) pen.line([x, 1.8, x, 3], 0.6, 0.8);
    },
    dog(pen, e) {
      pen.oval(0, 0.4, 3.9, 4.2);
      pen.line([-3, -2.6, -5.6 - e * 0.3, -1.4, -5.2 - e * 0.6, 3, -3.6, 1], 0.8);
      pen.line([3, -2.6, 5.6 + e * 0.3, -1.4, 5.2 + e * 0.6, 3, 3.6, 1], 0.8);
      pen.oval(0, 1.5, 1.2, 0.8, 0.8);
      pen.line([0, 2.3, 0, 3], 0.6);
    },
    human(pen) {
      pen.oval(0, 0.3, 3.9, 4.6);
      pen.line([-3.8, -1, -2.4, -3, 1, -2.6, 3.8, -1.4], 0.8);
      pen.line([0, 0, 0.5, 1.2, -0.2, 1.4], 0.6, 0.8);
    },
  };
  const EYES = { turtle: [2.1, -0.4], rabbit: [1.7, 0.5], monkey: [1.6, -0.8], robot: [2, -0.8], dog: [1.7, -0.8], human: [1.6, -0.5] };

  /** `mood`: sleep · wait · push (gia tốc đè) · float · happy */
  function drawCrew(pen, who, mood, t) {
    const jolt = mood === "push" ? 1 : 0;
    const floaty = mood === "float" ? 1 : 0;
    const x = sin(t * 61) * 0.6 * jolt + sin(t * 0.9) * 2.6 * floaty;
    const y = sin(t * 47) * 0.6 * jolt + sin(t * 1.3) * 1.6 * floaty + (mood === "happy" ? -abs(sin(t * 6)) * 1.4 : 0);
    const tilt = floaty * sin(t * 0.6) * 0.35 + (mood === "sleep" ? 0.16 + sin(t * 1.2) * 0.03 : 0);
    const wave = sin(t * 9);
    pen.at(x, y, tilt, () => {
      // Vai, tay
      pen.line([-10, 14, -7.4, 9, 7.4, 9, 10, 14], 0.9);
      if (mood === "happy") {
        pen.line([-8, 10, -11.4, 3, -10 + wave, -3.5], 0.9);
        pen.line([8, 10, 11.4, 3, 10 + wave, -3.5], 0.9);
      } else if (floaty) {
        pen.line([-8, 10, -12, 6 + sin(t * 1.7) * 2, -11, 1 + sin(t * 1.7) * 3], 0.9);
        pen.line([8, 10, 12, 6 + sin(t * 1.4 + 1) * 2, 11.4, 1 + sin(t * 1.4 + 1) * 3], 0.9);
      } else if (mood === "wait") {
        pen.line([8, 10, 11, 5, 9.6, 1], 0.9);
        pen.line([9.6, 1, 9.6, -1.6], 1.1); // giơ ngón cái
        pen.arc(9.6, 1.6, 1.2, 0, TAU, 0.8);
      }
      pen.arc(0, 0, 9.6);
      pen.arc(0, 0, 8.2, 3.5, 4.1, 0.6, 0.7);
      pen.at(0, jolt * 1 + (mood === "sleep" ? 0.8 : 0) + (who === "rabbit" ? 1.4 : 0.2), 0, () => {
        FACES[who](pen, jolt ? sin(t * 53) * 0.8 : sin(t * 2.3) * 0.5, t);
        const [ex, ey] = EYES[who];
        const blink = mood === "sleep" || t % 3.7 < 0.14;
        const look = mood === "wait" ? sin(t * 1.1) * 0.5 : floaty ? sin(t * 0.7) * 0.6 : 0;
        for (const s of [-1, 1]) {
          if (blink) pen.line([s * ex - 0.8, ey, s * ex + 0.8, ey], 0.8);
          else if (jolt) pen.line([s * (ex + 0.8), ey - 0.8, s * (ex - 0.6), ey, s * (ex + 0.8), ey + 0.8], 0.8);
          else if (mood === "happy") pen.arc(s * ex, ey + 0.5, 0.9, Math.PI, TAU, 0.8);
          else pen.dot(s * ex + look, ey, 0.75);
        }
      }, 1.32);
      if (mood === "sleep") {
        const k = (t * 0.4) % 1;
        const z = [6 + k * 5, -4 - k * 6];
        pen.line([z[0], z[1], z[0] + 2, z[1], z[0], z[1] + 2.2, z[0] + 2, z[1] + 2.2], 0.7, 1 - k);
      }
    });
    if (floaty) {
      // Cây bút trôi lơ lửng
      pen.at(-9 + sin(t * 0.5) * 3, -7 + cos(t * 0.8) * 2, t * 0.9, () => pen.line([-2, 0, 2, 0], 1));
    }
  }

  globalThis.LaunchCrew = { drawCrew, FACES };
})();
