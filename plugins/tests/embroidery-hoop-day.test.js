// Mẫu thêu, tiến độ theo giờ, đổi chỉ và bộ sưu tập của khung thêu: thuần dữ liệu.
import { beforeAll, describe, expect, it } from "vitest";

let M, D;
beforeAll(async () => {
  for (const f of ["motifs", "day"]) await import(`../external/embroidery-hoop/${f}.js`);
  [M, D] = [globalThis.HoopMotifs, globalThis.HoopDay];
});
const HOURS = { from: 8, to: 21 };
const at = (d, h = 12, m = 0) => new Date(2026, 11, d, h, m);

it("has 14 motifs that fit the hoop and use only their four spools", () => {
  expect(M.MOTIFS).toHaveLength(14);
  for (const m of M.MOTIFS) {
    expect(m.stitches.length, m.id).toBeGreaterThan(150);
    expect(new Set(m.stitches.map((s) => s.role)).size, m.id).toBe(4);
    expect(m.dyes.every((d) => M.THREADS[d]), m.id).toBe(true);
    for (const s of m.stitches) {
      for (const [x, y] of [[s.x1, s.y1], [s.x2, s.y2]]) {
        expect(Number.isFinite(x + y), m.id).toBe(true);
        // Lòng khung: hình viên thuốc 136 × 30, trừ vành gỗ.
        expect(Math.hypot(Math.max(0, Math.abs(x) - 53), y), `${m.id} ${x},${y}`).toBeLessThan(12.8);
      }
    }
  }
});

describe("a day of sewing", () => {
  it("starts at the first hour, is half done midway, and finishes on time", () => {
    const today = D.turn(D.fresh(), at(27)).today;
    const n = D.total(today);
    expect(D.count(today, at(27, 7, 59), HOURS)).toBe(0);
    expect(D.count(today, at(27, 14, 30), HOURS)).toBe(Math.floor(n / 2));
    expect(D.count(today, at(27, 21), HOURS)).toBe(n);
    expect(D.count(today, at(27, 23), { from: 20, to: 5 })).toBe(n);
  });

  it("counts stitches sewn early, but never past the end", () => {
    let s = D.turn(D.fresh(), at(27));
    s = D.sew(D.sew(s));
    expect(D.count(s.today, at(27, 7), HOURS)).toBe(2);
    for (let i = 0; i < 2000; i++) s = D.sew(s);
    expect(D.count(s.today, at(27, 12), HOURS)).toBe(D.total(s.today));
  });

  it("puts yesterday's piece in the basket and never repeats a motif until all are sewn", () => {
    let s = D.fresh();
    for (let d = 1; d <= 15; d++) s = D.turn(s, at(d));
    expect(s.pieces).toHaveLength(14);
    expect(new Set(s.pieces.map((p) => p.motif)).size).toBe(14);
    expect(D.turn(s, at(15, 23))).toBe(s);
  });

  it("picks the same piece up again when the clock is set back, without duplicates", () => {
    const first = D.turn(D.fresh(), at(26));
    const later = D.turn(first, at(28));
    const back = D.turn(later, at(26));
    expect(back.today.motif).toBe(first.today.motif);
    expect(back.pieces.map((p) => p.day)).toEqual(["2026-12-28"]);
    const again = D.turn(back, at(28));
    expect(again.today).toEqual(later.today);
    expect(again.pieces.map((p) => p.day)).toEqual(["2026-12-26"]);
  });
});

it("changes thread only from the current stitch on, and only for that spool", () => {
  let s = D.turn(D.fresh(), at(27));
  const before = D.colors(s.today);
  s = D.dip(D.dip(s, 1, 40), 1, 40);
  expect(s.today.dye).toHaveLength(1);
  const after = D.colors(s.today);
  const { stitches } = M.BY_ID.get(s.today.motif);
  after.forEach((c, i) => {
    if (i >= 40 && stitches[i].role === 1) expect(c).not.toBe(before[i]);
    else expect(c).toBe(before[i]);
  });
  // Vào giỏ rồi vẫn giữ màu.
  expect(D.colors(D.turn(s, at(28)).pieces[0])).toEqual(after);
});

it("survives any saved junk, and leaves a newer save alone", () => {
  for (const raw of [null, 3, "x", [], { today: 5, pieces: "a" }, { today: { day: "today", motif: "fox" }, pieces: [null, { day: "2026-12-01", motif: "nope" }] }])
    expect(D.parse(raw).state).toEqual(D.fresh());
  expect(D.parse({ schemaVersion: 9 }).newer).toBe(true);
  const odd = { today: { day: "2026-12-27", motif: "fox", extra: -4, dye: [[1, 9, 2], [3, 1, 99], "x", [5, 2, 4]] }, pieces: [{ day: "2026-12-27", motif: "tea" }, { day: "2026-12-26", motif: "tea" }] };
  expect(D.parse(odd).state).toEqual({
    schemaVersion: 1,
    today: { day: "2026-12-27", motif: "fox", extra: 0, dye: [[5, 2, 4]] },
    pieces: [{ day: "2026-12-26", motif: "tea", dye: [] }],
  });
});
