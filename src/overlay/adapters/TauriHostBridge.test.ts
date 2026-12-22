import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("../../shared/bindings", () => ({
  commands: {
    storageGet: vi.fn(),
    storageSet: vi.fn(),
    storageRemove: vi.fn(),
  },
}));

import { commands } from "../../shared/bindings";
import { TauriHostBridge } from "./TauriHostBridge";

const get = vi.mocked(commands.storageGet);
const set = vi.mocked(commands.storageSet);
const remove = vi.mocked(commands.storageRemove);

describe("TauriHostBridge storage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("storage_get_missing_key_is_undefined", async () => {
    get.mockResolvedValueOnce({ found: false, value: null });
    get.mockResolvedValueOnce({ found: true, value: null });
    const b = new TauriHostBridge();
    expect(await b.storageGet("a", "k")).toBeUndefined();
    // Giá trị `null` đã lưu vẫn là `null`, không lẫn với "chưa có".
    expect(await b.storageGet("a", "k")).toBeNull();
    expect(get).toHaveBeenCalledWith("a", "k");
  });

  it("storage_set_and_remove_call_rust", async () => {
    set.mockResolvedValue(null);
    remove.mockResolvedValue(null);
    const b = new TauriHostBridge();
    await b.storageSet("a", "k", { x: [1] });
    await b.storageRemove("a", "k");
    expect(set).toHaveBeenCalledWith("a", "k", { x: [1] });
    expect(remove).toHaveBeenCalledWith("a", "k");
  });

  it("storage_error_keeps_app_error_code", async () => {
    set.mockRejectedValueOnce({ code: "StorageQuotaExceeded", detail: "2000000 > 1048576 byte" });
    remove.mockRejectedValueOnce({ code: "InstanceNotFound", detail: null });
    const b = new TauriHostBridge();
    await expect(b.storageSet("a", "k", 1)).rejects.toThrow(
      "StorageQuotaExceeded: 2000000 > 1048576 byte",
    );
    await expect(b.storageRemove("a", "k")).rejects.toThrow(/^InstanceNotFound$/);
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
    const s = b.storageSet("a", "k", 1);
    const g = b.storageGet("a", "k");
    const other = b.storageGet("b", "k"); // instance khác không phải chờ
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
    await expect(b.storageSet("a", "k", 1)).rejects.toThrow("Io: x");
    expect(await b.storageGet("a", "k")).toBe(2);
  });
});
