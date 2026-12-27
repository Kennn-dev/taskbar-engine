// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup } from "@testing-library/react";
import { UiError, type ImportDone, type Plugin } from "../../api/client";
import { debug, fake, preview, type Fake } from "../../testing/fakeApi";
import {
  alert,
  all,
  ask,
  click,
  dialog,
  inRow,
  q,
  said,
  show,
  type,
} from "../../testing/page";
import { plain } from "./Library";

afterEach(cleanup);

const snow: Plugin = {
  ...debug,
  id: "nhat.snow",
  name: { vi: "Tuyết", en: "Snow" },
  version: "1.0.0",
};
const cards = () => all("[data-plugin]").map((c) => c.dataset.plugin);
const card = (id: string, sel: string) => `[data-plugin="${id}"] ${sel}`;

/** Thư viện có `debug` (đang dùng) và `snow` (chưa dùng). */
async function library(f: Fake = fake(1)) {
  if (f.plugins.length === 1) f.plugins = [debug, snow];
  await show(f);
  await click("[data-library]");
  return f;
}
async function openPreview(over: Partial<typeof preview> = {}, f?: Fake) {
  const g = await library(f);
  vi.mocked(g.api.plugins.previewImport).mockResolvedValue({
    ...preview,
    ...over,
  });
  await click("[data-install]");
  return g;
}

describe("Thư viện", () => {
  it("filters_count_every_scene", async () => {
    const f = fake(1);
    f.book.scenes.push({ id: "s2", name: "Đêm", avatar: null, pluginIds: ["nhat.snow"] });
    f.plugins = [debug, snow, { ...snow, id: "x.free" }];
    await library(f);
    const count = (id: string) => q(`[data-filter="${id}"] span`).textContent;
    expect(["all", "used", "free"].map(count)).toEqual(["3", "2", "1"]);
    await click('[data-filter="free"]');
    expect(cards()).toEqual(["x.free"]);
  });

  it("search_ignores_accents_and_case", async () => {
    expect(plain(" Đêm Tuyết ")).toBe("dem tuyet");
    await library();
    await type("[data-search]", "TUYET");
    expect(cards()).toEqual(["nhat.snow"]);
    await type("[data-search]", "đua xe");
    expect(q("[data-no-result]").textContent).toContain("đua xe");
    await click("[data-no-result] button");
    expect(cards()).toEqual(["dev.debug", "nhat.snow"]);
  });

  it("card_adds_or_opens_what_is_already_in_the_scene", async () => {
    const f = await library();
    await click(card("nhat.snow", "[data-use]"));
    expect(f.api.scenes.addInstance).toHaveBeenCalledWith("nhat.snow");
    expect(q("[data-editor]").dataset.editor).toBe("new1");
    expect(said()).toContain("Đã thêm Tuyết vào Mặc định");
    await click("[data-library]");
    await click(card("dev.debug", "[data-use]"));
    expect(q("[data-editor]").dataset.editor).toBe("i0");
    expect(f.api.scenes.addInstance).toHaveBeenCalledTimes(1);
  });

  it("failed_add_stays_and_shows_why", async () => {
    const f = await library();
    vi.mocked(f.api.scenes.addInstance).mockRejectedValueOnce(
      new UiError("PluginNotFound", "Không tìm thấy plugin."),
    );
    await click(card("nhat.snow", "[data-use]"));
    expect(alert()).toBe("Không tìm thấy plugin.");
    expect(q("[data-library-page]")).not.toBeNull();
  });
});

describe("thông tin và gỡ", () => {
  it("info_offers_another_copy_and_sharing_the_original", async () => {
    const f = await library();
    await click(card("dev.debug", "[data-info]"));
    expect(dialog().textContent).toContain("Phiên bản 0.1.0, tác giả Nhat");
    expect(dialog().textContent).toContain("Không cần quyền nào");
    await click("[data-add-again]");
    expect(f.api.scenes.addInstance).toHaveBeenCalledWith("dev.debug");
    expect(dialog()).toBeNull();
    await click("[data-info]");
    await click("[data-share-raw]");
    expect(f.api.plugins.exportPlugin).toHaveBeenCalledWith(
      "dev.debug",
      "dev.debug-0.1.0.zip",
    );
    expect(said()).toContain("bản gốc");
  });

  it("builtin_cannot_be_uninstalled", async () => {
    const f = fake(1);
    f.plugins = [{ ...debug, source: "builtin" }, snow];
    await library(f);
    await click(card("dev.debug", "[data-info]"));
    expect(q("[data-uninstall]")).toBeNull();
    expect(dialog().textContent).toContain("Có sẵn trong app");
  });

  it("uninstall_counts_uses_in_every_scene_and_keeps_data", async () => {
    const f = fake(2);
    f.book.scenes.push({ id: "s2", name: "Đêm", avatar: null, pluginIds: ["dev.debug"] });
    await library(f);
    await click(card("dev.debug", "[data-info]"));
    await click("[data-uninstall]");
    expect(dialog()).toBeNull();
    expect(ask().textContent).toContain("3 chỗ đang dùng");
    await click("[data-ask-no]");
    expect(f.api.plugins.removePlugin).not.toHaveBeenCalled();
    await click(card("dev.debug", "[data-info]"));
    await click("[data-uninstall]");
    await click("[data-ask-yes]");
    expect(f.api.plugins.removePlugin).toHaveBeenCalledWith(
      "dev.debug",
      false,
    );
    expect(ask()).toBeNull();
    expect(said()).toContain("khỏi máy");
  });

  it("erasing_data_is_a_separate_choice", async () => {
    const f = await library();
    await click(card("nhat.snow", "[data-info]"));
    await click("[data-uninstall]");
    expect(ask().textContent).toContain("Chưa cảnh nào");
    expect(q("[data-ask-yes]").textContent).toBe("Gỡ");
    await click("[data-erase]");
    expect(ask().textContent).toContain("không lấy lại được");
    expect(q("[data-ask-yes]").textContent).toBe("Gỡ và xóa dữ liệu");
    await click("[data-ask-yes]");
    expect(f.api.plugins.removePlugin).toHaveBeenCalledWith("nhat.snow", true);
    expect(said()).toContain("xóa dữ liệu");
  });

  it("copy_hiding_a_builtin_goes_back_to_it", async () => {
    const f = fake(1);
    f.plugins = [{ ...debug, hidesBuiltin: true }, snow];
    await library(f);
    await click(card("dev.debug", "[data-info]"));
    expect(q("[data-uninstall]").textContent).toContain("bản có sẵn");
    await click("[data-uninstall]");
    expect(ask().textContent).toContain("chạy thay");
    expect(ask().textContent).not.toContain("ngừng hiện");
  });
});

describe("cài từ file zip", () => {
  it("permissions_are_named_and_risky_ones_stand_out", async () => {
    await openPreview();
    const items = all(".permissions li");
    expect(items.map((l) => l.textContent)).toEqual([
      "Nghe mức âm thanh",
      // Tín hiệu app chưa biết: hiện tên thô, không giấu.
      "la.lung",
      "Kết nối tới api.example.com",
      "Nhận click và kéo chuột",
    ]);
    expect(items.map((l) => l.className)).toEqual(["", "", "warn", ""]);
    expect(dialog().textContent).toContain("Phiên bản 1.1.0, tác giả Nhat");
  });

  it("install_and_add_selects_the_new_one", async () => {
    const f = await openPreview();
    vi.mocked(f.api.plugins.confirmImport).mockImplementation(async () => ({
      pluginId: "nhat.snow",
      instanceId: await f.api.scenes.addInstance("nhat.snow"),
      addFailed: false,
    }));
    await click("[data-install-add]");
    expect(f.api.plugins.confirmImport).toHaveBeenCalledWith("preview-1", true);
    expect(q("[data-editor]").dataset.editor).toBe("new1");
    expect(said()).toContain("Đã thêm Tuyết");
  });

  it("install_only_skips_the_senders_settings", async () => {
    const f = await openPreview({ hasPreset: true });
    expect(dialog().textContent).toContain("tùy chỉnh của người gửi");
    await click("[data-install-only]");
    expect(f.api.plugins.confirmImport).toHaveBeenCalledWith(
      "preview-1",
      false,
    );
    expect(q("[data-library-page]")).not.toBeNull();
    expect(said()).toBe("Đã cài Tuyết.");
  });

  it("setup_of_an_installed_plugin_is_only_added", async () => {
    const f = await openPreview({
      currentVersion: "1.1.0",
      hasPreset: true,
      setupOnly: true,
    });
    expect(dialog().textContent).toContain("Máy bạn đã có plugin này");
    expect(dialog().textContent).not.toContain("Từ phiên bản");
    expect(q("[data-install-only]")).toBeNull();
    vi.mocked(f.api.plugins.confirmImport).mockImplementation(async () => ({
      pluginId: "nhat.snow",
      instanceId: await f.api.scenes.addInstance("nhat.snow"),
      addFailed: false,
    }));
    await click("[data-install-add]");
    expect(f.api.plugins.confirmImport).toHaveBeenCalledWith("preview-1", true);
    expect(q("[data-editor]").dataset.editor).toBe("new1");
    expect(said()).toContain("Đã thêm Tuyết");
  });

  it("update_carrying_a_setup_can_add_it_too", async () => {
    const f = await openPreview({ currentVersion: "1.0.0", hasPreset: true });
    expect(q("[data-install-only]").textContent).toBe("Chỉ cập nhật");
    await click("[data-install-add]");
    expect(f.api.plugins.confirmImport).toHaveBeenCalledWith("preview-1", true);
  });

  it("update_marks_new_permissions_and_does_not_add", async () => {
    const f = await openPreview({
      currentVersion: "1.0.0",
      newCapabilities: [{ kind: "network", host: "api.example.com" }],
    });
    expect(dialog().textContent).toContain("Từ phiên bản 1.0.0 lên 1.1.0");
    expect(
      all(".permissions li").map((l) => l.querySelector(".badge") !== null),
    ).toEqual([false, false, true, false]);
    expect(q("[data-install-add]")).toBeNull();
    await click("[data-install-only]");
    expect(f.api.plugins.confirmImport).toHaveBeenCalledWith(
      "preview-1",
      false,
    );
    expect(said()).toContain("Đã cập nhật Tuyết lên 1.1.0");
    expect(dialog()).toBeNull();
  });

  it("cancel_discards_preview", async () => {
    const f = await openPreview();
    await click("[data-cancel]");
    expect(f.api.plugins.cancelImport).toHaveBeenCalledWith("preview-1");
    expect(f.api.plugins.confirmImport).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });

  it("bad_file_says_why_and_lets_pick_another", async () => {
    const f = await library();
    vi.mocked(f.api.plugins.previewImport).mockRejectedValueOnce(
      new UiError("ZipTooLarge", "Gói plugin quá lớn."),
    );
    await click("[data-install]");
    expect(ask().textContent).toContain("a.zip");
    expect(ask().textContent).not.toContain("Tải về");
    expect(ask().textContent).toContain("Gói plugin quá lớn.");
    await click("[data-ask-yes]");
    expect(ask()).toBeNull();
    expect(dialog().textContent).toContain("Cài Tuyết?");
  });

  it("failed_install_closes_dialog_and_shows_error", async () => {
    // Rust đã bỏ bản xem trước, bấm lại chỉ ra "hết hạn": đóng hộp thoại, giữ lỗi thật.
    const f = await openPreview();
    vi.mocked(f.api.plugins.confirmImport).mockRejectedValueOnce(
      new UiError("Io", "Lỗi đọc hoặc ghi file."),
    );
    await click("[data-install-only]");
    expect(alert()).toBe("Lỗi đọc hoặc ghi file.");
    expect(dialog()).toBeNull();
  });

  it("installed_but_not_added_is_explained", async () => {
    const f = await openPreview();
    vi.mocked(f.api.plugins.confirmImport).mockResolvedValueOnce({
      pluginId: "nhat.snow",
      instanceId: null,
      addFailed: true,
    });
    await click("[data-install-add]");
    expect(alert()).toContain("Đã cài plugin, nhưng");
  });

  it("picker_cancelled_does_nothing", async () => {
    const f = await library();
    vi.mocked(f.api.plugins.pickPackages).mockResolvedValueOnce([]);
    await click("[data-install]");
    expect(f.api.plugins.previewImport).not.toHaveBeenCalled();
    expect(alert()).toBeNull();
  });

  it("dropped_zip_replaces_the_open_preview_and_other_dialogs", async () => {
    let n = 0;
    const f = await library();
    vi.mocked(f.api.plugins.previewImport).mockImplementation(async () => ({
      ...preview,
      previewId: `preview-${++n}`,
    }));
    await click(card("nhat.snow", "[data-info]"));
    await click("[data-uninstall]");
    await act(async () => f.drop(["C:/x.zip"]));
    expect(ask()).toBeNull();
    await act(async () => f.drop(["C:/y.zip"]));
    expect(f.api.plugins.cancelImport).toHaveBeenCalledWith("preview-1");
    await click("[data-install-only]");
    expect(f.api.plugins.confirmImport).toHaveBeenCalledWith(
      "preview-2",
      false,
    );
  });

  it("dropping_other_files_explains", async () => {
    const f = await library();
    await act(async () => f.drop(["C:/anh.png"]));
    expect(f.api.plugins.previewImport).not.toHaveBeenCalled();
    expect(alert()).toContain(".zip");
  });

  it("busy_ignores_second_click_and_says_so_on_drop", async () => {
    const f = await openPreview();
    let finish = (_: ImportDone) => {};
    vi.mocked(f.api.plugins.confirmImport).mockImplementation(
      () => new Promise((r) => (finish = r)),
    );
    // Hai cú bấm trong cùng một lượt, trước khi nút kịp bị khóa.
    await act(async () => {
      q("[data-install-only]").click();
      q("[data-install-only]").click();
    });
    expect(f.api.plugins.confirmImport).toHaveBeenCalledTimes(1);
    await act(async () => f.drop(["C:/b.zip"]));
    expect(f.api.plugins.previewImport).toHaveBeenCalledTimes(1);
    expect(alert()).toContain("Đang bận");
    await act(async () =>
      finish({ pluginId: "x.y", instanceId: null, addFailed: false }),
    );
    expect(q(inRow("i0", "[data-select]"))).toBeNull();
  });
});
