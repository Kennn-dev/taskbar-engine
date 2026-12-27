// Bàn đang bày ra trước mắt: từng viên sỏi nằm đâu, bàn tay đang làm gì. Chỉ diễn lại các bước
// do luật (rules.js) trả về, không tự quyết điều gì.
(function () {
  "use strict";
  const { homeOf, isQuan, QUAN_WORTH } = globalThis.QuanRules;
  const { H, heart, cellSpot, bowlSpot } = globalThis.QuanCeramic;

  const ease = (k) => k * k * (3 - 2 * k);
  const FALL = 0.26;

  function createTable(plan) {
    let piles = [];
    let bowls = [[], []];
    let quans = [];
    let owe = [0, 0];
    let held = [];
    let queue = [];
    let now = null;
    let serial = 0;
    const falling = new Set();
    const hand = { side: 0, x: 0, y: H + 30, open: 0.6, lift: 0, drum: false, clock: 0, tilt: 0, out: true };

    const edge = (side) => (side === 0 ? H + 14 : -14);

    // ---- Bày quân ----

    function stone() {
      return { kind: (serial * 7 + (serial % 3)) % 5, id: serial++, x: 0, y: 0, z: 0, t: 1, fx: 0, fy: 0 };
    }
    const put = (s, p) => Object.assign(s, { x: p.x, y: p.y, z: 0, t: 1 });
    const quanSpot = (q) => (q.bowl === null ? { ...heart(plan, q.cell), r: 7 } : { x: plan.bowls[q.bowl].x + (q.nth ? 5 : -5), y: plan.bowls[q.bowl].y + (q.nth ? 3 : -3), r: 5 });

    /** Bày đúng theo bàn cờ, không diễn. */
    function set(state) {
      queue = [];
      now = null;
      held = [];
      falling.clear();
      serial = 0;
      piles = state.dan.map((n, i) => Array.from({ length: n }, (_, k) => put(stone(), cellSpot(plan, i, k))));
      bowls = state.got.map((g, side) => Array.from({ length: g.dan }, (_, k) => put(stone(), bowlSpot(plan, side, k))));
      owe = state.owe.slice();
      quans = [];
      state.quan.forEach((n, k) => n && quans.push({ cell: k === 0 ? 5 : 11, bowl: null, nth: 0 }));
      state.got.forEach((g, side) => {
        for (let k = 0; k < g.quan; k++) quans.push({ cell: null, bowl: side, nth: k });
      });
      for (const q of quans) Object.assign(q, quanSpot(q));
      Object.assign(hand, { y: edge(hand.side), out: true, drum: false, lift: 0 });
    }

    /** Thả viên sỏi rơi từ đầu ngón tay xuống chỗ của nó. */
    function fall(s, p, delay = 0) {
      Object.assign(s, { fx: s.x, fy: s.y, tx: p.x, ty: p.y, t: -delay / FALL });
      falling.add(s);
    }

    // ---- Động tác của tay ----

    const task = (time, run, done, begin) => queue.push({ time, run, done, begin });

    function moveTo(target, time, open) {
      let a;
      task(time, (k) => {
        const p = target();
        const e = ease(k);
        hand.x = a.x + (p.x - a.x) * e;
        hand.y = a.y + (p.y - a.y) * e;
        hand.lift = Math.max(a.lift * (1 - e), Math.sin(k * Math.PI) * 0.9);
        hand.open = a.open + (open - a.open) * e;
        hand.tilt = Math.max(-0.22, Math.min(0.22, (p.x - a.x) * 0.006)) * Math.sin(k * Math.PI);
        carry();
      }, null, () => {
        a = { ...hand };
      });
    }
    const grip = (open, time) => {
      let a;
      task(time, (k) => {
        hand.open = a + (open - a) * k;
        carry();
      }, null, () => {
        a = hand.open;
      });
    };
    const act = (fn) => task(0, () => {}, fn);

    /** Sỏi trong tay nép dưới lòng bàn tay, chỉ ló ra vài viên. */
    function carry() {
      const s = hand.side === 0 ? 1 : -1;
      held.forEach((h, i) => {
        if (h.quan) return Object.assign(h.quan, { x: hand.x, y: hand.y + s * 4, r: 6 });
        h.x = hand.x + ((i * 2.4) % 5) - 2.2;
        h.y = hand.y + s * (2 + ((i * 1.7) % 6));
        h.z = 0;
        h.t = 1;
      });
    }

    function enter(side, target) {
      act(() => {
        hand.drum = false;
        if (hand.side !== side || hand.out) Object.assign(hand, { side, x: target().x, y: edge(side), out: false });
      });
    }
    function leave() {
      moveTo(() => ({ x: hand.x, y: edge(hand.side) }), 0.3, 0.5);
      act(() => {
        hand.out = true;
      });
    }

    const over = (i) => () => heart(plan, i);
    const bowlAt = (side) => () => ({ x: plan.bowls[side].x, y: H / 2 });

    function take(i) {
      grip(1, 0.09);
      act(() => {
        held = piles[i];
        piles[i] = [];
        const q = quans.find((x) => x.bowl === null && x.cell === i);
        if (q) held.unshift({ quan: q });
      });
      grip(0, 0.13);
    }

    /** Trút hết quân trong tay vào chén của `side`. */
    function pour(side) {
      moveTo(bowlAt(side), 0.42, 0);
      act(() => {
        let n = 0;
        for (const h of held) {
          if (h.quan) {
            const q = h.quan;
            q.nth = quans.filter((x) => x.bowl === side).length;
            q.bowl = side;
            Object.assign(q, quanSpot(q));
            continue;
          }
          fall(h, bowlSpot(plan, side, bowls[side].length), n++ * 0.025);
          bowls[side].push(h);
        }
        held = [];
      });
      grip(1, 0.18);
    }

    // ---- Diễn một nước ----

    function perform(steps, side) {
      let sown = 0;
      for (const s of steps) {
        if (s.type === "scoop") {
          enter(side, over(s.cell));
          moveTo(over(s.cell), sown ? 0.22 : 0.34, 0.8);
          take(s.cell);
        } else if (s.type === "drop") {
          // Rải càng lâu tay càng nhanh, để nước dài không lê thê.
          const time = Math.max(0.12, 0.25 - sown * 0.006);
          moveTo(over(s.cell), time, 0.12);
          act(() => {
            const h = held.pop();
            if (!h) return;
            fall(h, cellSpot(plan, s.cell, piles[s.cell].length));
            piles[s.cell].push(h);
          });
          grip(0.55, 0.05);
          sown++;
        } else if (s.type === "eat") {
          // Gõ tay xuống ô trống rồi mới ăn ô kế bên, như ngoài sân gạch.
          moveTo(over(s.gap), 0.26, 1);
          task(0.22, (k) => {
            hand.lift = Math.abs(Math.sin(k * Math.PI * 2)) * 0.9;
          });
          moveTo(over(s.cell), 0.2, 0.9);
          take(s.cell);
          pour(s.side);
        } else if (s.type === "feed") {
          leave();
          enter(s.side, bowlAt(s.side));
          const lend = Math.min(5, s.borrow);
          for (const [who, n] of [[s.side, 5 - lend], [1 - s.side, lend]]) {
            if (!n) continue;
            moveTo(bowlAt(who), 0.35, 0.8);
            act(() => {
              held.push(...bowls[who].splice(-n));
              if (who !== s.side) owe[s.side] += n;
            });
            grip(0, 0.15);
          }
          for (const i of homeOf(s.side)) {
            moveTo(over(i), 0.2, 0.12);
            act(() => {
              const h = held.pop();
              if (!h) return;
              fall(h, cellSpot(plan, i, piles[i].length));
              piles[i].push(h);
            });
            grip(0.55, 0.05);
          }
        } else if (s.type === "sweep") {
          leave();
          enter(s.side, over(s.cells[0]));
          for (const i of s.cells) {
            moveTo(over(i), 0.22, 0.7);
            act(() => {
              held.push(...piles[i]);
              piles[i] = [];
            });
          }
          pour(s.side);
        }
      }
      leave();
    }

    set({ dan: Array(12).fill(0), quan: [0, 0], got: [{ dan: 0, quan: 0 }, { dan: 0, quan: 0 }], owe: [0, 0] });

    return {
      hand,
      set,
      perform,
      resize(next) {
        plan = next;
      },
      get busy() {
        return !!now || queue.length > 0 || falling.size > 0;
      },
      get piles() {
        return piles;
      },
      get stones() {
        return [...piles.flat(), ...bowls.flat()];
      },
      get held() {
        return held;
      },
      get quans() {
        return quans;
      },
      /** Số ghi ở ô: dân, cộng mười nếu còn quan. */
      count: (i) => piles[i].length + (isQuan(i) && quans.some((q) => q.bowl === null && q.cell === i && !held.some((h) => h.quan === q)) ? QUAN_WORTH : 0),
      points: (side) => bowls[side].length + quans.filter((q) => q.bowl === side).length * QUAN_WORTH - owe[side] + owe[1 - side],
      /** Máy đang nghĩ: tay thò vào mép khay, gõ ngón. */
      ponder(side, x) {
        if (hand.side !== side || hand.out) Object.assign(hand, { side, x, y: edge(side), out: false, open: 0.6, lift: 0, tilt: 0 });
        hand.drum = true;
      },
      step(dt) {
        hand.clock += dt;
        if (hand.drum && !now && !queue.length) {
          const y = hand.side === 0 ? H - 6 : 6;
          hand.y += (y - hand.y) * Math.min(1, dt * 7);
          hand.open += (0.45 - hand.open) * Math.min(1, dt * 7);
        }
        for (const s of falling) {
          s.t += dt / FALL;
          if (s.t < 0) continue;
          const k = Math.min(1, s.t);
          s.x = s.fx + (s.tx - s.fx) * ease(k);
          s.y = s.fy + (s.ty - s.fy) * ease(k);
          // Rơi rồi nảy một cái nhỏ.
          s.z = k < 0.6 ? 5 * (1 - (k / 0.6) ** 2) : 1.6 * Math.sin(((k - 0.6) / 0.4) * Math.PI);
          if (k >= 1) {
            s.z = 0;
            falling.delete(s);
          }
        }
        let left = dt;
        while (left > 0 || (now && now.time === 0)) {
          if (!now) {
            now = queue.shift() ?? null;
            if (!now) break;
            now.t = 0;
            now.begin?.();
          }
          const use = Math.min(left, now.time - now.t);
          now.t += use;
          left -= use;
          now.run(now.time ? Math.min(1, now.t / now.time) : 1);
          if (now.t < now.time) break;
          const { done } = now;
          now = null;
          done?.();
        }
      },
    };
  }

  globalThis.QuanTable = { createTable };
})();
