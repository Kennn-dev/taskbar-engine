import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));
vi.mock("../../shared/bindings", () => ({
  commands: {
    addInstance: vi.fn(() =>
      Promise.reject({ code: "PluginNotFound", detail: null }),
    ),
  },
}));

import { tauriScenesApi, toUiError, UiError } from "./client";
import { setLang } from "../i18n";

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

  it("api_rejects_with_ui_error_in_current_language", async () => {
    setLang("en");
    const err = await tauriScenesApi
      .addInstance("x.y")
      .catch((e: unknown) => e);
    setLang("vi");
    expect(err).toBeInstanceOf(UiError);
    expect((err as UiError).code).toBe("PluginNotFound");
    expect((err as UiError).message).toBe("Plugin not found.");
  });
});
