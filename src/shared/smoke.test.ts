import { describe, expect, it } from "vitest";

// Smoke test của Task 1: vitest chạy được và đọc được mã TS trong src/.
describe("scaffold", () => {
  it("vitest runs TypeScript from src/", async () => {
    const overlay = await import("../overlay/constants");
    expect(overlay.OVERLAY_READY).toBe("overlay-ready");
  });
});
