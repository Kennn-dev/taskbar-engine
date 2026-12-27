// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup } from "@testing-library/react";
import { UiError } from "../../api/client";
import { getLang, setLang } from "../../i18n";
import { fake } from "../../testing/fakeApi";
import {
  alert,
  ask,
  click,
  input,
  q,
  said,
  show,
  type,
} from "../../testing/page";
import { backupName } from "../backup/useBackup";
import type { Page } from "./SettingsScreen";

afterEach(() => {
  cleanup();
  setLang("vi");
});

async function open(page: Page, f = fake()) {
  await show(f);
  await click("[data-settings]");
  await click(`[data-page="${page}"]`);
  return f;
}

describe("Chung và Trên taskbar", () => {
  it("ratio_bounds", async () => {
    const f = await open("taskbar");
    const r = input("[data-ratio]");
    expect([r.min, r.max, r.step]).toEqual(["1", "3", "0.1"]);
    await type("[data-ratio]", "2.4");
    expect(f.api.global.updateGlobal).toHaveBeenCalledWith({
      overflowMaxRatio: 2.4,
    });
  });

  it("each_control_sends_only_its_field", async () => {
    const f = await open("general");
    const last = () =>
      vi.mocked(f.api.global.updateGlobal).mock.lastCall?.[0];
    expect(input("[data-autostart]").checked).toBe(false);
    await click("[data-autostart]");
    expect(last()).toEqual({ autostart: true });
    expect(input("[data-autostart]").checked).toBe(true);
    await click("[data-pause-battery]");
    expect(last()).toEqual({ pauseOnBattery: false });
    await click('[data-page="taskbar"]');
    await click("[data-allow-clicks]");
    expect(last()).toEqual({ allowClicks: false });
    await click("[data-allow-sound]");
    expect(last()).toEqual({ allowSound: false });
    await type("[data-overflow]", "never");
    expect(last()).toEqual({ overflowMode: "never" });
    expect(input("[data-ratio]").disabled).toBe(true);
  });

  it("refused_change_shows_error_and_keeps_switch", async () => {
    const f = await open("general");
    vi.mocked(f.api.global.updateGlobal).mockRejectedValueOnce(
      new UiError("AutostartFailed", "Không đổi được."),
    );
    await click("[data-autostart]");
    expect(alert()).toBe("Không đổi được.");
    expect(input("[data-autostart]").checked).toBe(false);
  });

  it("language_switch", async () => {
    const f = await open("general");
    await type("[data-language]", "en");
    expect(f.api.global.updateGlobal).toHaveBeenCalledWith({ language: "en" });
    expect(document.body.textContent).toContain("Start with Windows");
    expect(getLang()).toBe("en");
  });

  it("dev_page_is_there", async () => {
    const f = await open("dev");
    await click("[data-load-folder]");
    expect(f.api.dev.loadDevPlugin).toHaveBeenCalledWith("C:/p");
  });
});

describe("Sao lưu", () => {
  it("file_name_uses_the_local_day", () => {
    expect(backupName(new Date(2026, 0, 5))).toBe("binh-dan-2026-01-05.zip");
  });

  it("save_tells_when_done_and_is_quiet_when_cancelled", async () => {
    const f = await open("backup");
    expect(q("[data-last-backup]").textContent).toContain("Chưa sao lưu");
    vi.mocked(f.api.backup.create).mockResolvedValueOnce(false);
    await click("[data-backup-create]");
    expect(said()).toBeNull();
    vi.mocked(f.api.backup.getStatus).mockResolvedValue({
      lastBackupMs: new Date(2026, 11, 26, 9, 5).getTime(),
      canGoBack: false,
    });
    await click("[data-backup-create]");
    expect(said()).toBe("Đã lưu file sao lưu.");
    expect(q("[data-last-backup]").textContent).toContain("26/12/26");
  });

  it("restore_shows_what_is_inside_before_replacing", async () => {
    const f = await open("backup");
    await click("[data-backup-pick]");
    expect(f.api.backup.preview).toHaveBeenCalledWith("D:/binh-dan.zip");
    expect(ask().textContent).toContain("binh-dan.zip");
    expect(ask().textContent).toContain("3 cảnh, 2 plugin");
    expect(ask().textContent).toContain("24/12/26");
    await click("[data-ask-no]");
    expect(f.api.backup.cancelPreview).toHaveBeenCalledWith("b1");
    expect(f.api.backup.restore).not.toHaveBeenCalled();
    await click("[data-backup-pick]");
    await click("[data-ask-yes]");
    expect(f.api.backup.restore).toHaveBeenCalledWith("b1");
  });

  it("bad_backup_or_failed_restore_shows_why", async () => {
    const f = await open("backup");
    vi.mocked(f.api.backup.preview).mockRejectedValueOnce(
      new UiError("BackupInvalid", "Không phải bản sao lưu."),
    );
    await click("[data-backup-pick]");
    expect(ask()).toBeNull();
    expect(alert()).toBe("Không phải bản sao lưu.");
    await click("[data-backup-pick]");
    vi.mocked(f.api.backup.restore).mockRejectedValueOnce(
      new UiError("Io", "Lỗi ghi file."),
    );
    await click("[data-ask-yes]");
    expect(ask()).toBeNull();
    expect(alert()).toBe("Lỗi ghi file.");
  });

  it("go_back_is_offered_only_when_possible_and_asks", async () => {
    const f = await open("backup");
    expect(q("[data-backup-back]")).toBeNull();
    cleanup();
    vi.mocked(f.api.backup.getStatus).mockResolvedValue({
      lastBackupMs: null,
      canGoBack: true,
    });
    await open("backup", f);
    await click("[data-backup-back]");
    expect(f.api.backup.goBack).not.toHaveBeenCalled();
    await click("[data-ask-yes]");
    expect(f.api.backup.goBack).toHaveBeenCalledTimes(1);
  });

  it("result_of_the_restart_is_told_once_with_a_way_back", async () => {
    const f = fake();
    vi.mocked(f.api.backup.takeOutcome).mockResolvedValueOnce("restored");
    f.book.language = "en";
    await show(f);
    expect(said()).toBe("Backup restored.");
    expect(f.api.backup.takeOutcome).toHaveBeenCalledTimes(1);
    await click("[data-notice-action]");
    expect(f.api.backup.goBack).toHaveBeenCalled();
    cleanup();
    vi.mocked(f.api.backup.takeOutcome).mockResolvedValueOnce("failed");
    await show(f);
    expect(alert()).toContain("unchanged");
    cleanup();
    vi.mocked(f.api.backup.takeOutcome).mockResolvedValueOnce("stuck");
    await show(f);
    expect(alert()).toContain("not fully back");
  });

  /** Nút vừa bấm bị tắt thì focus về `body`: phím vẫn phải thuộc về lớp trên cùng. */
  it("keys_still_reach_the_top_layer_when_focus_was_lost", async () => {
    await open("backup");
    const press = async (key: string) => {
      (document.activeElement as HTMLElement).blur();
      expect(document.activeElement).toBe(document.body);
      await act(async () => {
        document.body.dispatchEvent(
          new KeyboardEvent("keydown", { key, bubbles: true }),
        );
      });
    };
    await click("[data-backup-pick]");
    expect(ask()).not.toBeNull();
    await press("Tab");
    expect(ask()!.contains(document.activeElement)).toBe(true);
    await press("Escape");
    expect(ask()).toBeNull();
    expect(q("[data-backup-pick]")).not.toBeNull();
    await press("Escape");
    expect(q("[data-backup-pick]")).toBeNull();
  });
});
