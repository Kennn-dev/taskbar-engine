import { describe, expect, it } from "vitest";
import { toUiError } from "./client";

describe("client", () => {
  it("error_code_translated", () => {
    const e = toUiError({ code: "PluginNotFound", detail: "x.y" }, "vi");
    expect(e.code).toBe("PluginNotFound");
    expect(e.message).toBe("Không tìm thấy plugin.");
    expect(
      toUiError({ code: "PluginNotFound", detail: null }, "en").message,
    ).toBe("Plugin not found.");
    // Lỗi lạ (không phải AppError) vẫn có thông báo chung.
    expect(toUiError(new Error("boom"), "vi").code).toBe("Unknown");
  });
});
