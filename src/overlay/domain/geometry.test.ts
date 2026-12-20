import { describe, expect, it } from "vitest";
import { instanceGeometry } from "./geometry";
import { state } from "./testkit";

describe("instanceGeometry", () => {
  it("full_spans_overlay", () => {
    const g = instanceGeometry({ kind: "full", heightRatio: 2 }, state());
    expect(g).toMatchObject({ left: 0, top: 0, width: 1000, height: 80 });
    expect(g.plugin).toEqual({
      width: 1000,
      height: 80,
      taskbarTop: 40,
      taskbarHeight: 40,
      overflowAllowed: true,
      dpr: 1,
    });
  });

  it("region_fraction", () => {
    const g = instanceGeometry({ kind: "region", from: 0.1, to: 0.4, heightRatio: 2 }, state());
    expect(g.left).toBeCloseTo(100);
    expect(g.width).toBeCloseTo(300);
    expect(g.plugin.width).toBeCloseTo(300);
  });

  it("height_ratio_limits_overflow", () => {
    // Taskbar 40 px, ratio 1.5 → instance cao 60 px: tràn 20 px dù overlay tràn 40 px.
    const g = instanceGeometry({ kind: "full", heightRatio: 1.5 }, state());
    expect(g.height).toBe(60);
    expect(g.top).toBe(20);
    expect(g.plugin.taskbarTop).toBe(20);
    // Ratio 1: chỉ phủ taskbar. Ratio lớn hơn chỗ có: kẹp theo overlay.
    expect(instanceGeometry({ kind: "full", heightRatio: 1 }, state()).plugin.taskbarTop).toBe(0);
    expect(instanceGeometry({ kind: "full", heightRatio: 3 }, state()).height).toBe(80);
  });

  it("dpr_change_resizes", () => {
    const a = instanceGeometry({ kind: "full", heightRatio: 2 }, state());
    const b = instanceGeometry(
      { kind: "full", heightRatio: 2 },
      state({ dpr: 1.5, overlay: { width: 1280, height: 80 } }),
    );
    expect(b.plugin.dpr).toBe(1.5);
    expect(b.width).not.toBe(a.width);
  });

  it("fractional_dpr_covers_taskbar_exactly", () => {
    const st = state({ dpr: 1.25, overlay: { width: 1536, height: 76.8 }, taskbarTop: 38.4, taskbarHeight: 38.4 });
    const g = instanceGeometry({ kind: "full", heightRatio: 1 }, st);
    expect(g.height).toBeCloseTo(38.4);
    expect(g.top).toBeCloseTo(38.4);
    expect(g.plugin.taskbarTop).toBeCloseTo(0);
  });
});
