// Diễn biến một chuyến bay: danh mục kiểm tra, đếm ngược, cất cánh, bay, tới đích. Không biết gì về canvas hay host.
// Thời gian: giây.
(function () {
  "use strict";

  const SWITCHES = 4; // 0 điện · 1 oxy · 2 dầu · 3 lái
  const LIFT = 5;
  const ARRIVE = 8;
  const LOG = 4.5;
  const WINDOW = 1.2; // bấm lệch hơn chừng này thì máy tự làm
  const NOTICE = 3; // đèn báo sáng trước chừng này
  const DRIFT = 4.5;
  const DRIFT_TIME = 7;
  const TAKE_OVER = 40; // giây không ai đụng tới thì tự diễn tập
  const REST = 50; // nghỉ giữa hai chuyến diễn tập

  // order: thứ tự bật công tắc · fly: thời gian bay · burns: hai thao tác phải bấm đúng lúc
  const MISSIONS = [
    { id: "orbit", crew: "turtle", order: [0, 1, 2, 3], fly: 32, burns: [{ at: 7, act: "stage" }, { at: 24, act: "burn" }] },
    { id: "flyby", crew: "rabbit", order: [0, 2, 1, 3], fly: 38, burns: [{ at: 8, act: "stage" }, { at: 19, act: "burn" }] },
    { id: "station", crew: "monkey", order: [0, 3, 1, 2], fly: 34, burns: [{ at: 7, act: "stage" }, { at: 28, act: "brake" }] },
    { id: "comet", crew: "robot", order: [0, 1, 3, 2], fly: 36, burns: [{ at: 8, act: "stage" }, { at: 27, act: "net" }] },
    { id: "splash", crew: "dog", order: [0, 2, 3, 1], fly: 32, burns: [{ at: 7, act: "stage" }, { at: 23, act: "chute" }] },
    { id: "landing", crew: "human", order: [0, 3, 2, 1], fly: 40, burns: [{ at: 8, act: "stage" }, { at: 33, act: "brake" }] },
  ];

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  function createMission({ index = 0, count = 10, autoplay = true, rnd = Math.random } = {}) {
    let idle = Infinity; // vừa mở thì cho xem một chuyến diễn tập
    let wait = 2;
    const events = [];
    const o = {
      index: clamp(Math.floor(index) || 0, 0, MISSIONS.length - 1),
      count,
      autoplay,
      forced: false, // tắt click: luôn tự diễn
      phase: "check", // check → armed → count → lift → fly → arrive → log → check
      t: 0,
      clock: 0,
      on: Array(SWITCHES).fill(false),
      lean: Array(SWITCHES).fill(0), // 0 gạt xuống … 1 gạt lên, để vẽ cần
      cover: 0, // nắp che nút phóng, 1 là mở hẳn
      wrong: { i: -1, t: 9 },
      errors: [], // độ lệch của từng thao tác, có dấu, tính theo WINDOW
      burnedAt: [],
      mine: false,
      get mission() {
        return MISSIONS[o.index];
      },
      get auto() {
        return o.forced || (o.autoplay && idle > TAKE_OVER);
      },
      get next() {
        return o.phase === "check" ? (o.mission.order.find((i) => !o.on[i]) ?? null) : null;
      },
      get cue() {
        if (o.phase !== "fly") return null;
        const b = o.mission.burns[o.errors.length];
        return b && b.at - o.t < NOTICE ? { act: b.act, in: b.at - o.t } : null;
      },
      get score() {
        const e = o.errors.reduce((a, x) => a + Math.abs(x), 0) / o.mission.burns.length;
        return Math.round(100 - 50 * e);
      },
      drift,
      flip,
      press,
      choose,
      touch,
      step,
    };

    /** Độ lệch khỏi đường dự kiến lúc `t` giây sau khi bay: cong ra rồi được sửa về 0. */
    function drift(t) {
      return o.errors.reduce((sum, e, i) => {
        const k = (t - o.burnedAt[i]) / DRIFT_TIME;
        return k > 0 && k < 1 ? sum + e * DRIFT * Math.sin(k * Math.PI) ** 2 : sum;
      }, 0);
    }

    function enter(phase) {
      o.phase = phase;
      o.t = 0;
      events.push({ type: phase });
    }

    function touch() {
      idle = 0;
    }

    function set(i) {
      if (o.phase !== "check" || !(i >= 0 && i < SWITCHES) || o.on[i]) return false;
      if (i !== o.next) {
        o.wrong = { i, t: 0 };
        events.push({ type: "wrong", i });
        return false;
      }
      o.on[i] = true;
      events.push({ type: "switch", i });
      if (o.next === null) enter("armed");
      return true;
    }

    function fire(err) {
      const act = o.mission.burns[o.errors.length].act;
      o.errors.push(err);
      o.burnedAt.push(o.t);
      events.push({ type: "burn", act, err });
    }

    function launch(mine) {
      o.mine = mine;
      o.errors = [];
      o.burnedAt = [];
      enter("count");
    }

    /** Người chơi gạt công tắc. */
    function flip(i) {
      touch();
      return set(i);
    }

    /** Người chơi bấm nút lớn: phóng, hoặc làm thao tác đang chờ. */
    function press() {
      const cue = o.cue;
      touch();
      if (o.phase === "armed") return launch(true), true;
      if (cue && o.mine) return fire(clamp(-cue.in / WINDOW, -1, 1)), true;
      return false;
    }

    /** Chọn chuyến khác, chỉ khi còn ở bệ phóng. */
    function choose(i) {
      touch();
      if (o.phase !== "check" && o.phase !== "armed") return false;
      o.index = ((i % MISSIONS.length) + MISSIONS.length) % MISSIONS.length;
      o.on.fill(false);
      enter("check");
      return true;
    }

    function autopilot(dt) {
      wait -= dt;
      if (wait > 0) return;
      if (o.phase === "check") {
        set(o.next);
        wait = 1.8 + rnd() * 1.2;
      } else if (o.phase === "armed") launch(false);
    }

    function step(dt) {
      o.t += dt;
      o.clock += dt;
      o.wrong.t += dt;
      idle += dt;
      o.lean = o.lean.map((v, i) => v + clamp((o.on[i] ? 1 : 0) - v, -dt * 9, dt * 9));
      const open = o.phase === "armed" || o.phase === "count" ? 1 : ["lift", "fly", "arrive"].includes(o.phase) ? 1 : 0;
      o.cover += clamp(open - o.cover, -dt * 4, dt * 4);
      if (o.auto) autopilot(dt);
      switch (o.phase) {
        case "count":
          if (o.t >= o.count) enter("lift");
          break;
        case "lift":
          if (o.t >= LIFT) enter("fly");
          break;
        case "fly": {
          const b = o.mission.burns[o.errors.length];
          if (b && o.mine && o.t > b.at + WINDOW) fire(1);
          else if (b && !o.mine && o.t >= b.at) fire(0.05 + rnd() * 0.3);
          if (o.t >= o.mission.fly) {
            enter("arrive");
            events.at(-1).mine = o.mine;
            events.at(-1).score = o.score;
            events.at(-1).index = o.index;
          }
          break;
        }
        case "arrive":
          if (o.t >= ARRIVE) enter("log");
          break;
        case "log":
          if (o.t >= LOG) {
            o.index = (o.index + 1) % MISSIONS.length;
            o.on.fill(false);
            wait = o.mine ? 3 : REST;
            enter("check");
          }
          break;
      }
      return events.splice(0);
    }

    return o;
  }

  globalThis.LaunchMission = { createMission, MISSIONS, SWITCHES, LIFT, ARRIVE, LOG, WINDOW, NOTICE };
})();
