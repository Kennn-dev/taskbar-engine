// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react";
import {
  UiError,
  type DevApi,
  type LogLine,
  type Plugin,
  type SceneBook,
} from "../../api/client";
import { DevTab } from "./DevTab";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const plugin = (id: string, source: string): Plugin => ({
  author: null,
  description: null,
  icon: null,
  capabilities: [],
  hidesBuiltin: false,
  id,
  name: { vi: id, en: id },
  version: "1.0.0",
  source,
  interactive: false,
  layouts: ["full"],
  defaultRegion: null,
  settings: [],
});
const book = {
  language: "vi",
  instances: [
    { id: "i1", pluginId: "dev.a" },
    { id: "i2", pluginId: "x.b" },
  ],
} as unknown as SceneBook;
const line = (message: string): LogLine => ({
  time: "2026-12-23T00:00:00Z",
  level: "INFO",
  message,
});

function fakeApi(over: Partial<DevApi> = {}): DevApi {
  return {
    getSceneBook: vi.fn(async () => book),
    listPlugins: vi.fn(async () => [
      plugin("dev.a", "dev"),
      plugin("x.b", "installed"),
    ]),
    pickFolder: vi.fn(async () => "C:/p"),
    loadDevPlugin: vi.fn(async () => "dev.a"),
    readRecentLogs: vi.fn(async (id: string | null) => [
      line(id ? `log của ${id}` : "log chung"),
    ]),
    openLogFolder: vi.fn(async () => {}),
    openOverlayDevtools: vi.fn(async () => {}),
    copyText: vi.fn(async () => {}),
    onChanged: () => () => {},
    ...over,
  };
}
const q = (sel: string) => document.querySelector(sel) as HTMLElement;
const click = (sel: string) =>
  act(async () => {
    fireEvent.click(q(sel));
  });
async function show(api = fakeApi()) {
  const view = render(<DevTab api={api} visible />);
  await waitFor(() => expect(q("[data-logs]").textContent).not.toBe(""));
  return { api, view };
}

describe("DevTab", () => {
  it("dev_tab_shows_logs_for_selected_instance", async () => {
    const { api } = await show();
    expect(q("[data-logs]").textContent).toContain("log chung");
    await act(async () => {
      fireEvent.change(q("[data-log-of]"), { target: { value: "i1" } });
    });
    expect(api.readRecentLogs).toHaveBeenLastCalledWith("i1");
    await waitFor(() =>
      expect(q("[data-logs]").textContent).toContain("log của i1"),
    );
    expect(q("[data-logs]").textContent).not.toContain("log chung");
  });

  it("copy_logs_puts_text_on_clipboard", async () => {
    const { api } = await show();
    await click("[data-copy-logs]");
    expect(api.copyText).toHaveBeenCalledWith(
      "2026-12-23T00:00:00Z INFO log chung",
    );
    await waitFor(() =>
      expect(q('[role="status"]').textContent).toBe("Đã copy"),
    );
  });

  it("late_answer_for_another_instance_is_ignored", async () => {
    let slow = (_: LogLine[]) => {};
    const { api } = await show();
    vi.mocked(api.readRecentLogs).mockImplementationOnce(
      () => new Promise((r) => (slow = r)),
    );
    const choose = (value: string) =>
      act(async () => {
        fireEvent.change(q("[data-log-of]"), { target: { value } });
      });
    await choose("i1");
    await choose("i2");
    await act(async () => slow([line("log của i1")]));
    expect(q("[data-logs]").textContent).toContain("log của i2");
  });

  it("load_folder_lists_dev_plugins_and_shows_errors", async () => {
    const { api } = await show();
    expect(q("[data-dev-plugins]").textContent).toContain("dev.a");
    expect(q("[data-dev-plugins]").textContent).not.toContain("x.b");
    await click("[data-load-folder]");
    expect(api.loadDevPlugin).toHaveBeenCalledWith("C:/p");
    vi.mocked(api.loadDevPlugin).mockRejectedValueOnce(
      new UiError("ManifestInvalid", "Manifest hỏng."),
    );
    await click("[data-load-folder]");
    expect(q('[role="alert"]').textContent).toBe("Manifest hỏng.");
    // Người dùng bấm Hủy.
    vi.mocked(api.pickFolder).mockResolvedValueOnce(null);
    await click("[data-load-folder]");
    expect(api.loadDevPlugin).toHaveBeenCalledTimes(2);
  });

  it("opens_log_folder_and_devtools", async () => {
    const { api } = await show();
    await click("[data-open-logs]");
    expect(api.openLogFolder).toHaveBeenCalled();
    await click("[data-devtools]");
    expect(api.openOverlayDevtools).toHaveBeenCalled();
  });

  describe("tự làm mới", () => {
    beforeEach(() => vi.useFakeTimers());
    it("polls_only_while_visible", async () => {
      const api = fakeApi();
      const tick = (ms: number) =>
        act(async () => {
          await vi.advanceTimersByTimeAsync(ms);
        });
      const view = render(<DevTab api={api} visible={false} />);
      await tick(10_000);
      expect(api.readRecentLogs).not.toHaveBeenCalled();
      view.rerender(<DevTab api={api} visible />);
      await tick(5000);
      const n = vi.mocked(api.readRecentLogs).mock.calls.length;
      expect(n).toBeGreaterThanOrEqual(3);
      view.rerender(<DevTab api={api} visible={false} />);
      await tick(10_000);
      expect(api.readRecentLogs).toHaveBeenCalledTimes(n);
    });

    it("read_error_goes_away_and_reads_do_not_overlap", async () => {
      const api = fakeApi();
      const tick = (ms: number) =>
        act(async () => {
          await vi.advanceTimersByTimeAsync(ms);
        });
      vi.mocked(api.readRecentLogs).mockRejectedValueOnce(
        new UiError("Io", "Không đọc được."),
      );
      render(<DevTab api={api} visible />);
      await tick(0);
      expect(q('[role="alert"]').textContent).toBe("Không đọc được.");
      let done = (_: LogLine[]) => {};
      vi.mocked(api.readRecentLogs).mockImplementationOnce(
        () => new Promise((r) => (done = r)),
      );
      await tick(9000);
      expect(api.readRecentLogs).toHaveBeenCalledTimes(2);
      await act(async () => done([line("xong")]));
      expect(q('[role="alert"]')).toBeNull();
      expect(q("[data-logs]").textContent).toContain("xong");
    });
  });
});
