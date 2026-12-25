import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("../../shared/bindings", () => ({
  commands: {
    pluginLog: vi.fn(async () => null),
    reportSubscriptions: vi.fn(),
    reportHitRegions: vi.fn(),
    storageGet: vi.fn(),
    storageSet: vi.fn(),
    storageRemove: vi.fn(),
  },
}));

import { listen } from "@tauri-apps/api/event";
import { commands } from "../../shared/bindings";
import { TauriHostBridge } from "./TauriHostBridge";

const get = vi.mocked(commands.storageGet);
const set = vi.mocked(commands.storageSet);
const remove = vi.mocked(commands.storageRemove);

it("plugin_log_goes_to_host_as_one_text", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  const b = new TauriHostBridge();
  const loop: Record<string, unknown> = {};
  loop.self = loop;
  b.log("a", "info", ["x", 1, { k: [true] }, null, undefined]);
  b.log("a", "error", [loop]);
  expect(vi.mocked(commands.pluginLog).mock.calls).toEqual([
    ["a", false, 'x 1 {"k":[true]} null undefined'],
    ["a", true, "[object Object]"],
  ]);
  for (let i = 0; i < 200; i++) b.log("a", "info", ["lặp"]);
  expect(vi.mocked(commands.pluginLog).mock.calls.length).toBeLessThan(120);
  b.log("b", "info", ["x".repeat(100_000)]);
  expect(vi.mocked(commands.pluginLog).mock.lastCall![2].length).toBeLessThan(3000);
});

it("reload_event_reaches_callback", async () => {
  const seen: string[] = [];
  await new TauriHostBridge().onPluginReloaded((id) => seen.push(id));
  const [name, cb] = vi.mocked(listen).mock.lastCall!;
  expect(name).toBe("plugin-reloaded");
  cb({ event: name, id: 0, payload: { pluginId: "dev.a" } });
  cb({ event: name, id: 0, payload: null });
  expect(seen).toEqual(["dev.a"]);
});

it("highlight_event_reaches_callback", async () => {
  const seen: Array<string | null> = [];
  await new TauriHostBridge().onHighlight((id) => seen.push(id));
  const [name, cb] = vi.mocked(listen).mock.lastCall!;
  expect(name).toBe("highlight-instance");
  const fire = (payload: unknown) => cb({ event: name, id: 0, payload });
  fire({ instanceId: "a" });
  fire({ instanceId: null });
  expect(seen).toEqual(["a", null]);
});

describe("TauriHostBridge storage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("storage_get_missing_key_is_undefined", async () => {
    get.mockResolvedValueOnce({ found: false, value: null });
    get.mockResolvedValueOnce({ found: true, value: null });
    const b = new TauriHostBridge();
    expect(await b.storageGet("instance", "a", "k")).toBeUndefined();
    // Giá trị `null` đã lưu vẫn là `null`, không lẫn với "chưa có".
    expect(await b.storageGet("instance", "a", "k")).toBeNull();
    expect(get).toHaveBeenCalledWith("instance", "a", "k");
  });

  it("storage_set_and_remove_call_rust", async () => {
    set.mockResolvedValue(null);
    remove.mockResolvedValue(null);
    const b = new TauriHostBridge();
    await b.storageSet("instance", "a", "k", { x: [1] });
    await b.storageRemove("instance", "a", "k");
    expect(set).toHaveBeenCalledWith("instance", "a", "k", { x: [1] });
    expect(remove).toHaveBeenCalledWith("instance", "a", "k");
  });

  it("storage_scope_passed_to_rust", async () => {
    set.mockResolvedValue(null);
    get.mockResolvedValue({ found: true, value: 1 });
    const b = new TauriHostBridge();
    await b.storageSet("plugin", "a", "k", 1);
    await b.storageGet("plugin", "a", "k");
    expect(set).toHaveBeenCalledWith("plugin", "a", "k", 1);
    expect(get).toHaveBeenCalledWith("plugin", "a", "k");
  });

  it("storage_error_keeps_app_error_code", async () => {
    set.mockRejectedValueOnce({ code: "StorageQuotaExceeded", detail: "2000000 > 1048576 byte" });
    remove.mockRejectedValueOnce({ code: "InstanceNotFound", detail: null });
    const b = new TauriHostBridge();
    await expect(b.storageSet("instance", "a", "k", 1)).rejects.toThrow(
      "StorageQuotaExceeded: 2000000 > 1048576 byte",
    );
    await expect(b.storageRemove("instance", "a", "k")).rejects.toThrow(/^InstanceNotFound$/);
  });

  it("storage_calls_run_in_order_per_instance", async () => {
    // Lệnh Rust chạy trên thread pool không giữ thứ tự: bridge phải gửi nối tiếp.
    const order: string[] = [];
    let release: () => void = () => {};
    set.mockImplementationOnce(
      () =>
        new Promise((r) => {
          release = () => {
            order.push("set-done");
            r(null);
          };
        }),
    );
    get.mockImplementation(async () => {
      order.push("get");
      return { found: true, value: 1 };
    });
    const b = new TauriHostBridge();
    const s = b.storageSet("instance", "a", "k", 1);
    const g = b.storageGet("instance", "a", "k");
    const other = b.storageGet("instance", "b", "k"); // instance khác không phải chờ
    await other;
    expect(order).toEqual(["get"]);
    release();
    await Promise.all([s, g]);
    expect(order).toEqual(["get", "set-done", "get"]);
  });

  it("storage_failure_does_not_block_next_call", async () => {
    set.mockRejectedValueOnce({ code: "Io", detail: "x" });
    get.mockResolvedValueOnce({ found: true, value: 2 });
    const b = new TauriHostBridge();
    await expect(b.storageSet("instance", "a", "k", 1)).rejects.toThrow("Io: x");
    expect(await b.storageGet("instance", "a", "k")).toBe(2);
  });
});

describe("TauriHostBridge signals", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("report_subscriptions_calls_rust", () => {
    vi.mocked(commands.reportSubscriptions).mockResolvedValue(undefined);
    new TauriHostBridge().reportSubscriptions(["cursor", "time"]);
    expect(commands.reportSubscriptions).toHaveBeenCalledWith(["cursor", "time"]);
  });

  it("report_subscriptions_error_is_logged_not_thrown", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(commands.reportSubscriptions).mockRejectedValue(new Error("x"));
    new TauriHostBridge().reportSubscriptions([]);
    await new Promise((r) => setTimeout(r, 0));
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });

  it("on_signal_forwards_name_and_payload", async () => {
    let handler: ((e: { payload: unknown }) => void) | undefined;
    vi.mocked(listen).mockImplementation(async (name, cb) => {
      expect(name).toBe("signal");
      handler = cb as unknown as (e: { payload: unknown }) => void;
      return () => {};
    });
    const got: Array<[string, unknown]> = [];
    await new TauriHostBridge().onSignal((n, p) => got.push([n, p]));
    handler!({ payload: { name: "time", payload: { hour: 9 } } });
    handler!({ payload: { nope: 1 } }); // sai dạng: bỏ qua
    expect(got).toEqual([["time", { hour: 9 }]]);
  });
});

describe("TauriHostBridge hit regions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("report_hit_regions_calls_rust_and_logs_errors", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(commands.reportHitRegions).mockRejectedValue(new Error("x"));
    const regions = [{ instanceId: "a", rects: [{ x: 1, y: 2, w: 3, h: 4 }] }];
    new TauriHostBridge().reportHitRegions(regions);
    expect(commands.reportHitRegions).toHaveBeenCalledWith(regions);
    await new Promise((r) => setTimeout(r, 0));
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });

  it("on_capture_target_forwards_id_or_null", async () => {
    let handler: ((e: { payload: unknown }) => void) | undefined;
    vi.mocked(listen).mockImplementation(async (name, cb) => {
      expect(name).toBe("capture-target");
      handler = cb as unknown as (e: { payload: unknown }) => void;
      return () => {};
    });
    const got: Array<string | null> = [];
    await new TauriHostBridge().onCaptureTarget((id) => got.push(id));
    handler!({ payload: { instanceId: "a" } });
    handler!({ payload: { instanceId: null } });
    handler!({ payload: null });
    expect(got).toEqual(["a", null, null]);
  });
});
