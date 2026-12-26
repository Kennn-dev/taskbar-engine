// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup } from "@testing-library/react";
import { UiError } from "./api/client";
import { setLang } from "./i18n";
import { bookOf, debug, fake } from "./testing/fakeApi";
import {
  alert,
  click,
  dialog,
  layers,
  press,
  q,
  said,
  settle,
  show,
  type,
} from "./testing/page";
import { NOTICE_MS } from "./ui/useNotice";

afterEach(() => {
  cleanup();
  setLang("vi");
  vi.useRealTimers();
});

it("language_loaded_later_is_used_everywhere", async () => {
  const f = fake();
  f.book.language = "en";
  await show(f);
  expect(document.body.textContent).toContain("Library");
  expect(document.body.textContent).not.toContain("Thư viện");
  expect(document.documentElement.lang).toBe("en");
});

it("first_run_greets_and_suggests_builtin_plugins", async () => {
  const f = fake();
  f.book.firstRun = true;
  f.plugins = [debug, { ...debug, id: "a.builtin", source: "builtin" }];
  await show(f);
  expect(q("[data-empty]").textContent).toContain("Chào bạn");
  expect(q("[data-empty]").textContent).toContain("khay hệ thống");
  expect(q('[data-suggest="dev.debug"]')).toBeNull();
  await click('[data-suggest="a.builtin"]');
  expect(f.api.scenes.addInstance).toHaveBeenCalledWith("a.builtin");
  expect(layers()).toEqual(["new1"]);
});

it("later_empty_scene_has_no_greeting", async () => {
  await show(fake());
  expect(q("[data-empty]").textContent).toContain("đang trống");
  expect(q("[data-empty]").textContent).not.toContain("khay hệ thống");
});

it("master_switch_pauses_everything", async () => {
  const f = fake(2);
  await show(f);
  expect(q("aside").textContent).toContain("2 plugin đang chạy");
  await click("[data-master]");
  expect(f.api.global.updateGlobal).toHaveBeenCalledWith({ enabled: false });
  expect(q('[data-instance="i0"]').dataset.state).toBe("paused");
  expect(q("aside").textContent).toContain("Đã tắt hết");
});

it("load_error_is_shown_and_goes_away_after_the_next_success", async () => {
  const f = fake(1);
  await show(f);
  vi.mocked(f.api.scenes.setInstanceEnabled).mockRejectedValueOnce(
    new UiError("Io", "Lỗi ghi file."),
  );
  await click('[data-instance="i0"] .switch');
  expect(alert()).toBe("Lỗi ghi file.");
  await click('[data-instance="i0"] .switch');
  expect(alert()).toBeNull();
});

it("info_notice_closes_itself_but_waits_while_hovered", async () => {
  const f = fake(1);
  await show(f);
  vi.useFakeTimers();
  const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms));
  await click("[data-remove]");
  await settle();
  expect(said()).toContain("Đã gỡ");
  const hover = (on: boolean) =>
    act(async () => {
      q(".notice").dispatchEvent(
        new MouseEvent(on ? "mouseover" : "mouseout", { bubbles: true }),
      );
    });
  await hover(true);
  await wait(NOTICE_MS * 2);
  expect(said()).not.toBeNull();
  await hover(false);
  await wait(NOTICE_MS - 1);
  expect(said()).not.toBeNull();
  await wait(1);
  expect(said()).toBeNull();
});

it("change_from_outside_reloads", async () => {
  const f = fake(1);
  await show(f);
  f.book = bookOf(3);
  await act(async () => f.changed());
  expect(layers()).toEqual(["i2", "i1", "i0"]);
});

it("slow_old_answer_does_not_replace_a_newer_one", async () => {
  const f = fake(1);
  await show(f);
  let finish = () => {};
  vi.mocked(f.api.scenes.getSceneBook).mockImplementationOnce(
    () => new Promise((r) => (finish = () => r(bookOf(1)))),
  );
  await act(async () => f.changed());
  f.book = bookOf(2);
  await act(async () => f.changed());
  await act(async () => finish());
  expect(layers()).toEqual(["i1", "i0"]);
});

it("dialogs_take_focus_keep_tab_inside_and_give_it_back", async () => {
  const f = fake(1);
  await show(f);
  q("[data-info]").focus();
  await click("[data-info]");
  expect(document.activeElement).toBe(q("[data-use]"));
  // Nút cuối cùng: Tab quay về nút đầu, Shift+Tab ở nút đầu về nút cuối.
  await press("[data-use]", "Tab");
  expect(document.activeElement).toBe(dialog().querySelector("button"));
  await press(".round-close", "Tab", { shiftKey: true });
  expect(document.activeElement).toBe(q("[data-use]"));
  await press("[data-use]", "Escape");
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(q("[data-info]"));
});

it("escape_closes_only_the_top_layer", async () => {
  const f = fake(1);
  await show(f);
  await click("[data-settings]");
  await click('[data-page="backup"]');
  await click("[data-backup-pick]");
  await press("[data-ask-no]", "Escape");
  expect(q("[data-ask-no]")).toBeNull();
  expect(q("[data-backup]")).not.toBeNull();
  await press("[data-close-settings]", "Escape");
  expect(q("[data-backup]")).toBeNull();
});

it("dropped_zip_opens_preview_from_any_screen", async () => {
  const f = fake(1);
  await show(f);
  await click("[data-settings]");
  await act(async () => f.drop(["C:/anh.png", "C:/x.ZIP"]));
  expect(f.api.plugins.previewImport).toHaveBeenCalledWith("C:/x.ZIP");
  expect(dialog().textContent).toContain("Cài Tuyết?");
});

it("search_box_text_survives_switching_screens", async () => {
  await show(fake(1));
  await click("[data-library]");
  await type("[data-search]", "abc");
  await click('[data-scene="s"]');
  await click("[data-library]");
  expect(q<HTMLInputElement>("[data-search]").value).toBe("abc");
});
