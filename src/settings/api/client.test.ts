import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));
vi.mock("../../shared/bindings", () => ({
  commands: {
    addInstance: vi.fn(() =>
      Promise.reject({ code: "PluginNotFound", detail: null }),
    ),
    updateInstanceValues: vi.fn(),
  },
}));

import { tauriScenesApi, toUiError, UiError } from "./client";
import { commands } from "../../shared/bindings";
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

  it("writes_run_in_call_order_one_at_a_time", async () => {
    // Lệnh Rust chạy trên thread pool không giữ thứ tự: client phải gửi nối tiếp.
    const pending: Array<() => void> = [];
    const update = vi.mocked(commands.updateInstanceValues);
    update.mockImplementation(
      () => new Promise((r) => pending.push(() => r(null))),
    );
    const a = tauriScenesApi.updateInstanceValues("i", { label: "ab" });
    const b = tauriScenesApi.updateInstanceValues("i", { label: "abc" });
    await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 10));
    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0]![1]).toEqual({ label: "ab" });
    pending.shift()!();
    await a;
    await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(2));
    expect(update.mock.calls[1]![1]).toEqual({ label: "abc" });
    pending.shift()!();
    await b;
  });
});
