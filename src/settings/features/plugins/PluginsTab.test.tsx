// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { PluginsTab } from "./PluginsTab";
import {
  UiError,
  type ImportPreview,
  type Plugin,
  type PluginsApi,
} from "../../api/client";

afterEach(cleanup);

const snow: Plugin = {
  id: "nhat.snow",
  name: { vi: "Tuyết", en: "Snow" },
  version: "1.0.0",
  source: "installed",
  interactive: false,
  layouts: ["full"],
  defaultRegion: null,
  settings: [],
};

const preview: ImportPreview = {
  previewId: "preview-1",
  pluginId: "nhat.snow",
  name: { vi: "Tuyết", en: "Snow" },
  author: "Nhat",
  version: "1.1.0",
  currentVersion: null,
  capabilities: [
    { kind: "signal", name: "audio" },
    { kind: "signal", name: "la.lung" },
    { kind: "network", host: "api.example.com" },
    { kind: "interactive" },
  ],
  hasPreset: false,
};

type Drop = (paths: string[]) => void;

function fakeApi(over: Partial<PluginsApi> = {}) {
  const drop: { fire: Drop } = { fire: () => {} };
  const api: PluginsApi = {
    getLanguage: vi.fn(async () => "vi" as const),
    listPlugins: vi.fn(async () => [snow]),
    listSignals: vi.fn(async () => [
      {
        name: "audio",
        permissionLabel: { vi: "Nghe mức âm thanh", en: "Hear audio level" },
        maxRateHz: 60,
      },
    ]),
    pickPackage: vi.fn(async () => "C:/a.zip"),
    previewImport: vi.fn(async () => preview),
    confirmImport: vi.fn(async () => ({
      pluginId: "nhat.snow",
      instanceId: null,
      presetFailed: false,
    })),
    cancelImport: vi.fn(async () => {}),
    removePlugin: vi.fn(async () => {}),
    countInstances: vi.fn(async () => 0),
    exportPlugin: vi.fn(async () => {}),
    onChanged: () => () => {},
    onFilesDropped: (cb) => {
      drop.fire = cb;
      return () => {};
    },
    ...over,
  };
  return { api, drop };
}

async function click(el: Element) {
  await act(async () => {
    fireEvent.click(el);
  });
}

async function open(api: PluginsApi) {
  render(<PluginsTab api={api} />);
  await screen.findByText("Tuyết");
}

async function openDialog(api: PluginsApi) {
  await open(api);
  await click(screen.getByText("Cài từ file zip…"));
  return screen.findByRole("dialog");
}

describe("PluginsTab", () => {
  it("permission_labels_from_descriptors", async () => {
    const { api } = fakeApi();
    const dialog = await openDialog(api);
    const items = [...dialog.querySelectorAll("li")].map((l) => l.textContent);
    expect(items).toEqual([
      "Nghe mức âm thanh",
      // Tín hiệu tùy chọn app chưa biết: hiện tên thô, không giấu.
      "la.lung",
      "Kết nối tới: api.example.com",
      "Nhận click và kéo chuột",
    ]);
    expect(dialog.textContent).toContain("Nhat");
    expect(dialog.textContent).toContain("1.1.0");
    expect(dialog.textContent).not.toContain("cập nhật từ");
  });

  it("plugin_without_permissions_says_so", async () => {
    const { api } = fakeApi({
      previewImport: vi.fn(async () => ({ ...preview, capabilities: [] })),
    });
    const dialog = await openDialog(api);
    expect(dialog.textContent).toContain("Không cần quyền nào");
  });

  it("update_shows_version_change", async () => {
    const { api } = fakeApi({
      previewImport: vi.fn(async () => ({
        ...preview,
        currentVersion: "1.0.0",
      })),
    });
    const dialog = await openDialog(api);
    expect(dialog.textContent).toContain("cập nhật từ 1.0.0");
    await click(screen.getByText("Cập nhật"));
    expect(api.confirmImport).toHaveBeenCalledWith("preview-1");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.listPlugins).toHaveBeenCalledTimes(2);
  });

  it("preset_is_announced_before_install", async () => {
    const { api } = fakeApi({
      previewImport: vi.fn(async () => ({ ...preview, hasPreset: true })),
    });
    const dialog = await openDialog(api);
    expect(dialog.textContent).toContain("thêm vào cảnh đang chạy");
  });

  it("cancel_discards_preview", async () => {
    const { api } = fakeApi();
    await openDialog(api);
    await click(screen.getByText("Hủy"));
    expect(api.cancelImport).toHaveBeenCalledWith("preview-1");
    expect(api.confirmImport).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("error_code_message_shown", async () => {
    const { api } = fakeApi({
      previewImport: vi.fn(async () => {
        throw new UiError("ZipTooLarge", "Gói plugin quá lớn.");
      }),
    });
    await open(api);
    await click(screen.getByText("Cài từ file zip…"));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Gói plugin quá lớn.",
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("failed_confirm_closes_dialog_and_shows_error", async () => {
    // Rust đã bỏ preview, bấm lại chỉ ra "hết hạn": đóng hộp thoại, giữ lỗi thật.
    const { api } = fakeApi({
      confirmImport: vi.fn(async () => {
        throw new UiError("Io", "Lỗi đọc hoặc ghi file.");
      }),
    });
    await openDialog(api);
    await click(screen.getByText("Cài đặt"));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Lỗi đọc hoặc ghi file.",
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("picker_cancelled_does_nothing", async () => {
    const { api } = fakeApi({ pickPackage: vi.fn(async () => null) });
    await open(api);
    await click(screen.getByText("Cài từ file zip…"));
    expect(api.previewImport).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("dropped_zip_opens_preview_and_replaces_the_old_one", async () => {
    let n = 0;
    const { api, drop } = fakeApi({
      previewImport: vi.fn(async () => ({
        ...preview,
        previewId: `preview-${++n}`,
      })),
    });
    const onAttention = vi.fn();
    render(<PluginsTab api={api} onAttention={onAttention} />);
    await screen.findByText("Tuyết");
    await act(async () => drop.fire(["C:/anh.png", "C:/x.ZIP"]));
    expect(api.previewImport).toHaveBeenLastCalledWith("C:/x.ZIP");
    // Đang ở tab khác thì app chuyển sang tab Plugin.
    expect(onAttention).toHaveBeenCalled();
    await act(async () => drop.fire(["C:/y.zip"]));
    expect(api.cancelImport).toHaveBeenCalledWith("preview-1");
    await click(screen.getByText("Cài đặt"));
    expect(api.confirmImport).toHaveBeenCalledWith("preview-2");
  });

  it("dropping_other_files_explains", async () => {
    const { api, drop } = fakeApi();
    await open(api);
    await act(async () => drop.fire(["C:/anh.png"]));
    expect(api.previewImport).not.toHaveBeenCalled();
    expect((await screen.findByRole("alert")).textContent).toContain(".zip");
  });

  it("busy_ignores_second_action_and_says_so_on_drop", async () => {
    let finish = () => {};
    const { api, drop } = fakeApi({
      confirmImport: vi.fn(
        () =>
          new Promise<{
            pluginId: string;
            instanceId: null;
            presetFailed: boolean;
          }>((r) => {
            finish = () =>
              r({ pluginId: "x.y", instanceId: null, presetFailed: false });
          }),
      ),
    });
    await openDialog(api);
    const install = screen.getByText("Cài đặt");
    // Hai cú bấm trong cùng một lượt, trước khi nút kịp bị khóa.
    await act(async () => {
      install.click();
      install.click();
    });
    expect(api.confirmImport).toHaveBeenCalledTimes(1);
    await act(async () => drop.fire(["C:/b.zip"]));
    expect(api.previewImport).toHaveBeenCalledTimes(1);
    expect((await screen.findByRole("alert")).textContent).toContain("Đang bận");
    await act(async () => finish());
  });

  it("dropping_a_package_closes_the_remove_question", async () => {
    const { api, drop } = fakeApi();
    await open(api);
    await click(document.querySelector("[data-remove]")!);
    await screen.findByRole("alertdialog");
    await act(async () => drop.fire(["C:/b.zip"]));
    await screen.findByRole("dialog");
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("preset_failure_says_plugin_is_installed", async () => {
    const { api } = fakeApi({
      confirmImport: vi.fn(async () => ({
        pluginId: "nhat.snow",
        instanceId: null,
        presetFailed: true,
      })),
    });
    await openDialog(api);
    await click(screen.getByText("Cài đặt"));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Đã cài plugin, nhưng",
    );
  });

  it("remove_confirm_shows_affected_count", async () => {
    const { api } = fakeApi({ countInstances: vi.fn(async () => 3) });
    await open(api);
    await click(document.querySelector("[data-remove]")!);
    expect(api.removePlugin).not.toHaveBeenCalled();
    const ask = await screen.findByRole("alertdialog");
    expect(ask.textContent).toContain("3");
    await click(screen.getByText("Hủy"));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(api.removePlugin).not.toHaveBeenCalled();

    await click(document.querySelector("[data-remove]")!);
    await screen.findByRole("alertdialog");
    await click(document.querySelector("[data-confirm-remove]")!);
    expect(api.removePlugin).toHaveBeenCalledWith("nhat.snow");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("builtin_plugin_is_labelled_and_has_no_remove_button", async () => {
    const { api } = fakeApi({
      listPlugins: vi.fn(async () => [{ ...snow, source: "builtin" }]),
    });
    await open(api);
    expect(screen.getByText("(có sẵn)")).toBeTruthy();
    expect(document.querySelector("[data-remove]")).toBeNull();
    expect(document.querySelector("[data-export]")).not.toBeNull();
  });

  it("export_uses_id_and_version_as_file_name", async () => {
    const { api } = fakeApi();
    await open(api);
    await click(document.querySelector("[data-export]")!);
    expect(api.exportPlugin).toHaveBeenCalledWith(
      "nhat.snow",
      "nhat.snow-1.0.0.zip",
    );
  });
});
