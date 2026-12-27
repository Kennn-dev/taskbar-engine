// Người dẫn chương trình: khi nào diễn, đang ở tích nào, chuyển cảnh ra sao. Không vẽ, không biết host.
(function () {
  "use strict";
  const { SCENES, INTRO, DEEP, intro, pond } = globalThis.PuppetScenes;

  const DIVE = 0.7; // giây để mọi con rối lặn xuống khi đổi cảnh giữa chừng
  const LATE = 120; // trễ quá chừng này giây thì bỏ suất đó

  /** Suất diễn thứ mấy trong ngày, và đã bắt đầu được mấy giây. `every` là phút giữa hai suất. */
  function slotOf(date, every) {
    const seconds = date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds();
    const n = Math.floor(seconds / (every * 60));
    return { key: `${date.toDateString()}#${n}`, n, late: seconds - n * every * 60 };
  }

  /** Giờ của suất kế tiếp, dạng "9:30". */
  function nextTime(date, every) {
    const next = (slotOf(date, every).n + 1) * every;
    return `${Math.floor(next / 60) % 24}:${String(next % 60).padStart(2, "0")}`;
  }

  function createShow({ every = 60 } = {}) {
    let mode = "pond"; // pond | intro | scene | dive
    let t = 0;
    let idle = 0; // đồng hồ riêng của ao, không về 0 sau mỗi suất
    let scene = 0;
    let from = null; // cảnh đang lặn xuống
    let then = null;
    let seen = null;

    const begin = (n) => {
      scene = ((n % SCENES.length) + SCENES.length) % SCENES.length;
      mode = "intro";
      t = 0;
    };
    /** Con rối đang có mặt lặn xuống, rồi mới sang cảnh mới. */
    function change(next) {
      if (mode === "dive") return void (then = next);
      from = { mode, t, idle, scene };
      then = next;
      mode = "dive";
      t = 0;
    }
    const cast = (m, at, n, S) => (m === "pond" ? pond(at.idle, S) : m === "intro" ? intro(at.t, S) : SCENES[n].play(at.t, S));

    return {
      get mode() { return mode; },
      get scene() { return scene; },
      get playing() { return mode === "intro" || mode === "scene" || (mode === "dive" && then !== null); },
      set every(n) {
        if (n === every) return;
        every = n;
        seen = null; // đổi lịch thì không diễn bù suất vừa qua
      },
      /** Gọi diễn ngay: đang diễn thì sang tích kế tiếp. */
      call() {
        const next = mode === "dive" && then !== null ? then : mode === "pond" || mode === "dive" ? scene : scene + 1;
        change(next % SCENES.length);
      },
      stop() {
        if (mode !== "pond") change(null);
      },
      step(dt, date) {
        t += dt;
        idle += dt;
        if (mode === "intro" && t >= INTRO) [mode, t] = ["scene", 0];
        else if (mode === "scene" && t >= SCENES[scene].seconds) {
          mode = "pond";
          t = 0;
          scene = (scene + 1) % SCENES.length;
        } else if (mode === "dive" && t >= DIVE) {
          if (then === null) [mode, t] = ["pond", 0];
          else begin(then);
          from = then = null;
        }
        if (!every) return;
        const slot = slotOf(date, every);
        if (slot.key === seen) return;
        // Lần đầu mở app chỉ diễn nếu vừa đúng giờ.
        const due = slot.late < (seen === null ? 20 : LATE);
        seen = slot.key;
        if (due && mode === "pond") change(slot.n % SCENES.length);
      },
      /** Diễn viên đang có trên sân khấu rộng `S`. */
      actors(S) {
        if (mode !== "dive") {
          // Suất vừa xong thì ao đông dần trở lại, không hiện ra đột ngột.
          const list = cast(mode, { t, idle }, scene, S);
          const k = mode === "pond" ? Math.max(0, 1 - t / 1.2) : 0;
          return k > 0 ? sink(list, k) : list;
        }
        return sink(cast(from.mode, from, from.scene, S), Math.min(1, t / DIVE));
      },
    };
  }

  const sink = (list, k) => list.map((a) => ({ ...a, y: a.y + DEEP * 1.5 * k * k }));

  globalThis.PuppetShow = { createShow, slotOf, nextTime };
})();
