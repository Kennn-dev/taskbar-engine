import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: vi.fn() }));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));
vi.mock("../../shared/bindings", () => ({
  commands: {
    addInstance: vi.fn(() =>
      Promise.reject({ code: "PluginNotFound", detail: null }),
    ),
    updateInstanceValues: vi.fn(),
    confirmImport: vi.fn(async () => ({})),
    removePlugin: vi.fn(async () => null),
    exportPlugin: vi.fn(async () => null),
    exportInstance: vi.fn(async () => null),
    reorderInstances: vi.fn(async () => null),
    setInstanceLayout: vi.fn(async () => null),
    setInstanceOpacity: vi.fn(async () => null),
    setInstanceInteractive: vi.fn(async () => null),
    setInstanceSound: vi.fn(async () => null),
    retryInstance: vi.fn(async () => null),
    highlightInstance: vi.fn(async () => null),
    createScene: vi.fn(async () => "s2"),
    renameScene: vi.fn(async () => null),
    setSceneAvatar: vi.fn(async () => null),
    deleteScene: vi.fn(async () => null),
    setActiveScene: vi.fn(async () => null),
    updateGlobal: vi.fn(async () => null),
    resetInstanceValues: vi.fn(async () => null),
    undoInstanceChange: vi.fn(async () => null),
    getBackupStatus: vi.fn(async () => ({ canGoBack: true })),
    takeRestoreOutcome: vi.fn(async () => "restored"),
    createBackup: vi.fn(async () => null),
    previewBackup: vi.fn(async () => ({ previewId: "b" })),
    cancelBackupPreview: vi.fn(async () => null),
    restoreBackup: vi.fn(async () => null),
    undoRestore: vi.fn(async () => null),
  },
}));

import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  tauriBackupApi,
  tauriGlobalApi,
  tauriPluginsApi,
  tauriScenesApi,
  toUiError,
  UiError,
} from "./client";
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

  it("scene_and_global_calls_reach_their_commands", async () => {
    const full = { kind: "full" as const, heightRatio: 1 };
    const s = tauriScenesApi;
    await s.reorderInstances(["b", "a"]);
    expect(commands.reorderInstances).toHaveBeenCalledWith(["b", "a"]);
    await s.setInstanceLayout("a", full);
    expect(commands.setInstanceLayout).toHaveBeenCalledWith("a", full);
    await s.setInstanceOpacity("a", 0.5);
    expect(commands.setInstanceOpacity).toHaveBeenCalledWith("a", 0.5);
    await s.setInstanceInteractive("a", true);
    expect(commands.setInstanceInteractive).toHaveBeenCalledWith("a", true);
    await s.setInstanceSound("a", false);
    expect(commands.setInstanceSound).toHaveBeenCalledWith("a", false);
    await s.retryInstance("a");
    expect(commands.retryInstance).toHaveBeenCalledWith("a");
    await s.highlightInstance(null);
    expect(commands.highlightInstance).toHaveBeenCalledWith(null);
    expect(await s.createScene("X")).toBe("s2");
    await s.renameScene("s2", "Y");
    expect(commands.renameScene).toHaveBeenCalledWith("s2", "Y");
    await s.setSceneAvatar("s2", null);
    expect(commands.setSceneAvatar).toHaveBeenCalledWith("s2", null);
    await s.setActiveScene("s2");
    expect(commands.setActiveScene).toHaveBeenCalledWith("s2");
    await s.deleteScene("s2");
    expect(commands.deleteScene).toHaveBeenCalledWith("s2");
    await tauriGlobalApi.updateGlobal({ autostart: true });
    expect(commands.updateGlobal).toHaveBeenCalledWith({ autostart: true });
    await s.resetInstanceValues("a");
    expect(commands.resetInstanceValues).toHaveBeenCalledWith("a");
    await s.undoInstanceChange("a");
    expect(commands.undoInstanceChange).toHaveBeenCalledWith("a");
  });

  it("export_asks_where_and_does_nothing_when_cancelled", async () => {
    vi.mocked(save).mockResolvedValueOnce(null);
    expect(await tauriPluginsApi.exportPlugin("a.b", "a.b-1.zip")).toBe(false);
    expect(commands.exportPlugin).not.toHaveBeenCalled();
    vi.mocked(save).mockResolvedValueOnce("C:/x.zip");
    expect(await tauriPluginsApi.exportPlugin("a.b", "a.b-1.zip")).toBe(true);
    expect(vi.mocked(save).mock.lastCall![0]!.defaultPath).toBe("a.b-1.zip");
    expect(commands.exportPlugin).toHaveBeenCalledWith("a.b", "C:/x.zip");
  });

  it("install_remove_export_wait_for_earlier_writes", async () => {
    // Export phải có giá trị vừa sửa, và plugin không bị thay giữa lúc đóng gói.
    let release = () => {};
    vi.mocked(commands.updateInstanceValues).mockImplementationOnce(
      () => new Promise((r) => (release = () => r(null))),
    );
    vi.mocked(commands.exportPlugin).mockClear();
    vi.mocked(save).mockResolvedValue("C:/x.zip");
    const all = [
      tauriScenesApi.updateInstanceValues("i", { a: 1 }),
      tauriPluginsApi.confirmImport("p", true),
      tauriPluginsApi.removePlugin("a.b", false),
      tauriPluginsApi.exportPlugin("a.b", "f.zip"),
      tauriScenesApi.exportInstance("i", "f.zip"),
      tauriBackupApi.create("b.zip"),
      tauriBackupApi.restore("b"),
    ];
    await new Promise((r) => setTimeout(r, 10));
    const later = [
      commands.confirmImport,
      commands.removePlugin,
      commands.exportPlugin,
      commands.exportInstance,
      commands.createBackup,
      commands.restoreBackup,
    ];
    for (const c of later) expect(c).not.toHaveBeenCalled();
    release();
    await Promise.all(all);
    for (const c of later) expect(c).toHaveBeenCalledTimes(1);
  });

  it("backup_and_plugin_calls_reach_their_commands", async () => {
    vi.mocked(open).mockResolvedValueOnce(["D:/a.zip", "D:/b.zip"]);
    expect(await tauriPluginsApi.pickPackages()).toEqual(["D:/a.zip", "D:/b.zip"]);
    expect(vi.mocked(open).mock.lastCall?.[0]).toMatchObject({ multiple: true });
    vi.mocked(open).mockResolvedValueOnce(null);
    expect(await tauriPluginsApi.pickPackages()).toEqual([]);
    vi.mocked(open).mockResolvedValueOnce("D:/b.zip");
    expect(await tauriBackupApi.pick()).toBe("D:/b.zip");
    expect((await tauriBackupApi.preview("D:/b.zip")).previewId).toBe("b");
    expect(commands.previewBackup).toHaveBeenCalledWith("D:/b.zip");
    await tauriBackupApi.cancelPreview("b");
    expect(commands.cancelBackupPreview).toHaveBeenCalledWith("b");
    await tauriBackupApi.restore("b");
    expect(commands.restoreBackup).toHaveBeenCalledWith("b");
    await tauriBackupApi.goBack();
    expect(commands.undoRestore).toHaveBeenCalled();
    expect((await tauriBackupApi.getStatus()).canGoBack).toBe(true);
    expect(await tauriBackupApi.takeOutcome()).toBe("restored");
    vi.mocked(save).mockResolvedValueOnce("C:/x.zip");
    expect(await tauriBackupApi.create("x.zip")).toBe(true);
    expect(commands.createBackup).toHaveBeenCalledWith("C:/x.zip");
    await tauriPluginsApi.confirmImport("p", true);
    expect(commands.confirmImport).toHaveBeenCalledWith("p", true);
    await tauriPluginsApi.removePlugin("a.b", false);
    expect(commands.removePlugin).toHaveBeenCalledWith("a.b", false);
  });

  it("only_real_drops_are_reported_and_listener_is_removed", async () => {
    const off = vi.fn();
    let fire: (e: unknown) => void = () => {};
    vi.mocked(getCurrentWebview).mockReturnValue({
      onDragDropEvent: async (cb: (e: unknown) => void) => {
        fire = cb;
        return off;
      },
    } as unknown as ReturnType<typeof getCurrentWebview>);
    const got = vi.fn();
    const stop = tauriPluginsApi.onFilesDropped(got);
    fire({ payload: { type: "over" } });
    fire({ payload: { type: "drop", paths: ["C:/a.zip"] } });
    expect(got.mock.calls).toEqual([[["C:/a.zip"]]]);
    stop();
    await vi.waitFor(() => expect(off).toHaveBeenCalled());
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
