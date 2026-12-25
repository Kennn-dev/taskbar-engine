// Chỗ đặt bảng chăm sóc, nút và bãi phân (panel.js).
import { beforeAll, expect, it } from "vitest";

let P;
beforeAll(async () => {
  await import("../external/virtual-pet/panel.js");
  P = globalThis.PetPanel;
});
const sick = { phase: "alive", sick: true };

it("keeps every button inside the strip, however narrow", () => {
  for (let width = 20; width <= 240; width++) {
    for (const view of [sick, { phase: "alive", sick: false }, { phase: "dead" }]) {
      for (const x of [0, width / 2, width]) {
        const p = P.layout({ x, width, view });
        expect(p.buttons.length).toBeGreaterThan(0);
        expect(p.left).toBeGreaterThanOrEqual(0);
        for (const b of p.buttons) {
          expect(b.x).toBeGreaterThanOrEqual(p.left);
          expect(b.x + b.w).toBeLessThanOrEqual(width);
        }
      }
    }
  }
});

it("drops the hearts first and keeps the medicine to the last", () => {
  expect(P.layout({ x: 100, width: 240, view: sick })).toMatchObject({ info: true });
  const small = P.layout({ x: 30, width: 60, view: sick });
  expect(small.info).toBe(false);
  expect(small.buttons.map((b) => b.act)).toEqual(["feed", "stroke", "cure"]);
  expect(P.layout({ x: 10, width: 24, view: sick }).buttons.map((b) => b.act)).toEqual(["cure"]);
});

it("always leaves a mess that can be cleaned", () => {
  for (let width = 10; width <= 240; width++) expect(P.poopSpots(4, width).length).toBeGreaterThan(0);
  expect(P.poopSpots(4, 240)).toHaveLength(4);
  expect(P.poopSpots(0, 240)).toHaveLength(0);
});
