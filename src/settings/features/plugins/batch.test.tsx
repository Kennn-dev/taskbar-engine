// @vitest-environment jsdom
// Chọn hoặc thả nhiều file zip một lần.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup } from "@testing-library/react";
import { UiError, type ImportPreview } from "../../api/client";
import { fake, preview, type Fake } from "../../testing/fakeApi";
import { alert, all, click, dialog, q, said, show } from "../../testing/page";
import { isNewer } from "./useInstall";

afterEach(cleanup);

type Package = Partial<ImportPreview> | UiError;

/** Mỗi file `<id>.zip` cho ra một gói; `packages` đổi từng gói hoặc làm nó hỏng. */
async function dropped(packages: Record<string, Package>, f: Fake = fake(1)) {
  await show(f);
  await click("[data-library]");
  const at = (path: string) => path.slice(3, -4);
  vi.mocked(f.api.plugins.previewImport).mockImplementation(async (path) => {
    const p = packages[at(path)]!;
    if (p instanceof UiError) throw p;
    const id = at(path);
    return { ...preview, previewId: `p-${id}`, pluginId: id, name: { vi: id, en: id }, ...p };
  });
  vi.mocked(f.api.plugins.confirmImport).mockImplementation(
    async (id, addToScene) => ({
      pluginId: id.slice(2),
      instanceId: addToScene ? await f.api.scenes.addInstance(id.slice(2)) : null,
      addFailed: false,
    }),
  );
  await act(async () => f.drop(Object.keys(packages).map((id) => `C:/${id}.zip`)));
  return f;
}
const rows = () => all("[data-package]").map((r) => r.dataset.package);
const row = (file: string, sel = "") => `[data-package="${file}.zip"] ${sel}`;
const confirmed = (f: Fake) => vi.mocked(f.api.plugins.confirmImport).mock.calls;

describe("cài nhiều file zip", () => {
  it("lists_every_package_with_its_permissions_then_installs_all", async () => {
    const f = await dropped({ a: {}, b: { capabilities: [] }, c: {} });
    expect(rows()).toEqual(["a.zip", "b.zip", "c.zip"]);
    expect(q(row("a", ".warn")).textContent).toContain("api.example.com");
    expect(q(row("b")).textContent).toContain("Không cần quyền nào");
    expect(q("[data-install-only]").textContent).toBe("Cài 3 plugin");
    await click("[data-install-only]");
    expect(confirmed(f)).toEqual([["p-a", false], ["p-b", false], ["p-c", false]]);
    expect(dialog()).toBeNull();
    expect(said()).toBe("Đã cài 3 plugin.");
    expect(q("[data-library-page]")).not.toBeNull();
  });

  it("picker_can_return_many", async () => {
    const f = await dropped({ a: {}, b: {} });
    await click("[data-cancel]");
    vi.mocked(f.api.plugins.pickPackages).mockResolvedValueOnce(["C:/a.zip", "C:/b.zip"]);
    await click("[data-install]");
    expect(rows()).toEqual(["a.zip", "b.zip"]);
  });

  it("one_zip_among_other_files_keeps_the_single_dialog", async () => {
    const f = await dropped({ a: {} });
    await act(async () => f.drop(["C:/a.zip", "C:/anh.png"]));
    expect(rows()).toEqual([]);
    expect(dialog().textContent).toContain("Cài a?");
  });

  it("one_zip_holding_many_packages_opens_as_a_list", async () => {
    const f = await dropped({ a: {}, b: {} });
    vi.mocked(f.api.plugins.listInnerPackages).mockImplementation(async (path) =>
      path === "C:/bo.zip"
        ? [
            { index: 2, name: "bo/x-1.zip" },
            { index: 5, name: "bo/y-1.zip" },
          ]
        : [],
    );
    vi.mocked(f.api.plugins.previewImport).mockImplementation(async (_, inner) => ({
      ...preview,
      previewId: `p-${inner}`,
      pluginId: `x.${inner}`,
    }));
    await act(async () => f.drop(["C:/bo.zip", "C:/a.zip"]));
    expect(rows()).toEqual(["x-1.zip", "y-1.zip", "a.zip"]);
    await click("[data-install-only]");
    expect(confirmed(f).map(([id]) => id)).toEqual(["p-2", "p-5", "p-null"]);
  });

  it("a_file_that_cannot_be_opened_is_listed_without_a_preview", async () => {
    const f = await dropped({ a: {}, b: {} });
    vi.mocked(f.api.plugins.previewImport).mockClear();
    vi.mocked(f.api.plugins.listInnerPackages).mockRejectedValueOnce(
      new UiError("TooManyPackages", "Quá nhiều plugin."),
    );
    await act(async () => f.drop(["C:/bo.zip", "C:/a.zip"]));
    expect(q(row("bo")).textContent).toContain("Quá nhiều plugin.");
    expect(f.api.plugins.previewImport).toHaveBeenCalledTimes(1);
  });

  it("unticked_packages_are_discarded", async () => {
    const f = await dropped({ a: {}, b: {} });
    await click(row("a", "input"));
    expect(q("[data-install-only]").textContent).toBe("Cài 1 plugin");
    await click("[data-install-only]");
    expect(confirmed(f)).toEqual([["p-b", false]]);
    expect(f.api.plugins.cancelImport).toHaveBeenCalledWith("p-a");
  });

  it("tick_all_clears_and_restores", async () => {
    await dropped({ a: {}, b: {} });
    await click("[data-tick-all]");
    expect(q<HTMLButtonElement>("[data-install-only]").disabled).toBe(true);
    await click("[data-tick-all]");
    expect(q("[data-install-only]").textContent).toBe("Cài 2 plugin");
  });

  it("add_all_skips_updates_and_what_the_scene_already_has", async () => {
    const f = await dropped({
      a: {},
      b: { currentVersion: "1.0.0" },
      "dev.debug": {},
    });
    expect(q(row("b")).textContent).toContain("Từ phiên bản 1.0.0 lên 1.1.0");
    await click("[data-install-add]");
    expect(confirmed(f)).toEqual([["p-a", true], ["p-b", false], ["p-dev.debug", false]]);
    expect(said()).toBe("Đã cài 2 plugin, cập nhật 1 plugin.");
    expect(q("[data-editor]").dataset.editor).toBe("new1");
  });

  it("bad_files_are_explained_and_do_not_block_the_rest", async () => {
    const f = await dropped({ a: {}, b: new UiError("ZipInvalid", "Bị hỏng."), c: {} });
    expect(q(row("b")).textContent).toContain("Bị hỏng.");
    expect(q(row("b", "input"))).toBeNull();
    await click("[data-install-only]");
    expect(confirmed(f)).toHaveLength(2);
    expect(dialog()).toBeNull();
  });

  it("only_bad_files_offers_to_pick_again", async () => {
    const bad = new UiError("ZipInvalid", "Bị hỏng.");
    const f = await dropped({ a: bad, b: bad });
    expect(q("[data-install-only]")).toBeNull();
    vi.mocked(f.api.plugins.pickPackages).mockResolvedValueOnce([]);
    await click("[data-pick-other]");
    expect(rows()).toEqual(["a.zip", "b.zip"]);
    await click("[data-cancel]");
    expect(dialog()).toBeNull();
  });

  it("failed_installs_stay_listed_with_the_reason", async () => {
    const f = await dropped({ a: {}, b: {}, c: {} });
    vi.mocked(f.api.plugins.confirmImport).mockRejectedValueOnce(
      new UiError("Io", "Lỗi ghi file."),
    );
    await click("[data-install-only]");
    expect(confirmed(f)).toHaveLength(3);
    expect(rows()).toEqual(["a.zip"]);
    expect(q(row("a")).textContent).toContain("Lỗi ghi file.");
    expect(said()).toBe("Đã cài 2 plugin.");
  });

  it("not_added_to_scene_is_explained", async () => {
    const f = await dropped({ a: {}, b: {} });
    vi.mocked(f.api.plugins.confirmImport).mockResolvedValue({
      pluginId: "a", instanceId: null, addFailed: true,
    });
    await click("[data-install-add]");
    expect(alert()).toContain("2 plugin đã cài nhưng không thêm được");
    expect(q("[data-library-page]")).not.toBeNull();
  });

  it("same_plugin_twice_keeps_only_the_newest", async () => {
    const f = await dropped({
      x9: { pluginId: "x", version: "1.9.0" },
      x10: { pluginId: "x", version: "1.10.0" },
      x2: { pluginId: "x", version: "1.2.0" },
    });
    expect(all("[data-package] input")).toHaveLength(1);
    expect(q(row("x10", "input"))).not.toBeNull();
    await click("[data-install-only]");
    expect(confirmed(f)).toEqual([["p-x10", false]]);
    expect(f.api.plugins.cancelImport).toHaveBeenCalledWith("p-x9");
    expect(f.api.plugins.cancelImport).toHaveBeenCalledWith("p-x2");
  });

  it("setups_of_the_same_plugin_are_all_kept_and_added", async () => {
    const art = { pluginId: "x", hasPreset: true };
    const f = await dropped({ one: art, two: art, plain: { pluginId: "x" } });
    expect(all("[data-package] input")).toHaveLength(3);
    await click(row("plain", "input"));
    await click("[data-install-add]");
    expect(confirmed(f)).toEqual([["p-one", true], ["p-two", true]]);
    expect(said()).toBe("Đã cài 1 plugin.");
  });

  it("only_setups_of_installed_plugins_can_only_be_added", async () => {
    const art = { pluginId: "x", currentVersion: "1.1.0", hasPreset: true, setupOnly: true };
    const f = await dropped({ one: art, two: art });
    expect(dialog().textContent).toContain("Thêm 2 bản của người gửi");
    expect(q("[data-install-only]")).toBeNull();
    await click("[data-install-add]");
    expect(confirmed(f)).toEqual([["p-one", true], ["p-two", true]]);
    expect(said()).toBe("Đã thêm 2 bản vào Mặc định.");
  });

  it("cancel_discards_every_preview", async () => {
    const f = await dropped({ a: {}, b: {} });
    await click("[data-cancel]");
    expect(f.api.plugins.cancelImport).toHaveBeenCalledTimes(2);
    expect(confirmed(f)).toEqual([]);
    expect(dialog()).toBeNull();
  });

  it("shows_progress_and_cannot_be_closed_while_installing", async () => {
    const f = await dropped({ a: {}, b: {} });
    let finish = () => {};
    vi.mocked(f.api.plugins.confirmImport).mockImplementationOnce(
      () => new Promise((r) => {
        finish = () => r({ pluginId: "a", instanceId: null, addFailed: false });
      }),
    );
    await click("[data-install-only]");
    expect(q("[data-progress]").textContent).toBe("Đang cài 1/2…");
    await click(".round-close");
    expect(dialog()).not.toBeNull();
    await act(async () => finish());
    expect(dialog()).toBeNull();
    expect(confirmed(f)).toHaveLength(2);
  });
});

it("isNewer_follows_semver", () => {
  expect(isNewer("1.10.0", "1.9.0")).toBe(true);
  expect(isNewer("1.0.0", "1.0.0")).toBe(false);
  expect(isNewer("1.0.0", "1.0.0-beta.2")).toBe(true);
  expect(isNewer("1.0.0-beta.10", "1.0.0-beta.2")).toBe(true);
  expect(isNewer("1.0.0-beta", "1.0.0")).toBe(false);
});
