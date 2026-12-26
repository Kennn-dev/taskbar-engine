// Chỗ đặt bảng chăm sóc, nút và bãi phân (panel.js). Bảng tính bằng CSS px, bãi phân bằng ô.
import { beforeAll, expect, it } from "vitest";

let P;
beforeAll(async () => {
  await import("../external/virtual-pet/panel.js");
  P = globalThis.PetPanel;
});
const well = { phase: "alive", sick: false };
const sick = { phase: "alive", sick: true };
const dead = { phase: "dead" };
const at = (over) => P.layout({ x: 200, width: 700, bar: 32, unit: 2, nameW: 30, view: well, ...over });
const inside = (p, width) => {
  expect(p.left).toBeGreaterThanOrEqual(0);
  expect(p.left + p.w).toBeLessThanOrEqual(width);
  for (const b of p.buttons) {
    expect(b.x).toBeGreaterThanOrEqual(p.left);
    expect(b.x + b.w).toBeLessThanOrEqual(p.left + p.w);
  }
};

it("has buttons as tall as the taskbar allows", () => {
  expect(at({ bar: 32 }).buttons[0]).toMatchObject({ w: 28, h: 28 });
  expect(at({ bar: 48 }).buttons[0]).toMatchObject({ w: 40, h: 40 });
  expect(at({ bar: 80 }).buttons[0]).toMatchObject({ w: 40, h: 40 });
});

it("stays within the taskbar, so a maximized window never cuts it", () => {
  for (const bar of [28, 32, 38.4, 40, 48, 60]) {
    for (const view of [well, sick, dead]) {
      const p = at({ bar, view });
      expect(p.up).toBeGreaterThanOrEqual(0);
      expect(p.up + p.h).toBeLessThanOrEqual(bar);
      for (const b of p.buttons) expect(b.up + b.h).toBeLessThanOrEqual(p.up + p.h);
    }
  }
});

it("puts name, hearts and buttons side by side without overlap", () => {
  const p = at({ view: sick });
  expect(p.name.x).toBeGreaterThan(p.left);
  expect(p.hearts.x).toBeGreaterThanOrEqual(p.name.x + p.name.w);
  expect(p.buttons[0].x).toBeGreaterThanOrEqual(p.hearts.x + p.hearts.w);
  for (let i = 1; i < 3; i++) expect(p.buttons[i].x).toBeGreaterThanOrEqual(p.buttons[i - 1].x + 28);
});

it("opens beside the pet: right first, then left", () => {
  expect(at({ x: 200 }).left).toBe(220);
  const p = at({ x: 650 });
  expect(p.left + p.w).toBe(630);
});

it("keeps every button inside, however narrow", () => {
  for (let width = 28; width <= 400; width++) {
    for (const view of [well, sick, dead]) {
      for (const x of [0, width / 2, width]) {
        const p = at({ x, width, view });
        expect(p.buttons.length).toBeGreaterThan(0);
        if (width >= 40) inside(p, width);
      }
    }
  }
});

it("drops the name first, then the hearts, and keeps the medicine to the last", () => {
  const full = at({ view: sick });
  const noName = at({ view: sick, width: full.w - 1 });
  expect(noName).toMatchObject({ name: null });
  expect(noName.hearts).not.toBeNull();
  const bare = at({ view: sick, width: noName.w - 1 });
  expect(bare).toMatchObject({ name: null, hearts: null });
  expect(bare.buttons.map((b) => b.act)).toEqual(["feed", "stroke", "cure"]);
  expect(at({ view: sick, width: 40 }).buttons.map((b) => b.act)).toEqual(["cure"]);
});

it("offers only a new egg on the stone", () => {
  const p = at({ view: dead });
  expect(p.buttons.map((b) => b.act)).toEqual(["begin"]);
  expect(p.hearts).toBeNull();
});

it("grows a small target around its middle and keeps it inside the strip", () => {
  expect(P.atLeast({ x: 100, y: 80, w: 8, h: 9 }, 24, { left: 0, right: 240, bottom: 89 })).toEqual({ x: 92, y: 65, w: 24, h: 24 });
  expect(P.atLeast({ x: 2, y: 80, w: 8, h: 9 }, 24, { left: 0, right: 240, bottom: 89 }).x).toBe(0);
  expect(P.atLeast({ x: 230, y: 80, w: 8, h: 9 }, 24, { left: 0, right: 240, bottom: 89 }).x).toBe(216);
  expect(P.atLeast({ x: 10, y: 40, w: 30, h: 49 }, 24, { left: 0, right: 240, bottom: 89 })).toEqual({ x: 10, y: 40, w: 30, h: 49 });
});

it("always leaves a mess that can be cleaned", () => {
  for (let width = 10; width <= 240; width++) expect(P.poopSpots(4, width).length).toBeGreaterThan(0);
  expect(P.poopSpots(4, 240)).toHaveLength(4);
  expect(P.poopSpots(0, 240)).toHaveLength(0);
});
