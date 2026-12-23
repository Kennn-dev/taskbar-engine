// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react";
import {
  UiError,
  type GlobalApi,
  type GlobalPatch,
  type GlobalSettings,
} from "../../api/client";
import { getLang, setLang } from "../../i18n";
import { GlobalTab } from "./GlobalTab";

afterEach(() => {
  cleanup();
  setLang("vi");
});

const defaults: GlobalSettings = {
  overflowMode: "auto",
  overflowMaxRatio: 1.5,
  pauseOnBattery: true,
  autostart: false,
  language: "vi",
  enabled: true,
  allowClicks: true,
};

async function show(over: Partial<GlobalApi> = {}) {
  let g = { ...defaults };
  const api: GlobalApi = {
    getGlobal: vi.fn(async () => g),
    updateGlobal: vi.fn(async (p: GlobalPatch) => {
      g = { ...g, ...p } as GlobalSettings;
    }),
    onChanged: () => () => {},
    ...over,
  };
  render(<GlobalTab api={api} />);
  await waitFor(() => expect(q("[data-global]")).not.toBeNull());
  return api;
}
const q = (sel: string) => document.querySelector(sel) as HTMLInputElement;
const click = (sel: string) =>
  act(async () => {
    fireEvent.click(q(sel));
  });

describe("GlobalTab", () => {
  it("ratio_bounds", async () => {
    const api = await show();
    const r = q("[data-ratio]");
    expect([r.min, r.max, r.step]).toEqual(["1", "3", "0.1"]);
    await act(async () => {
      fireEvent.change(r, { target: { value: "2.4" } });
    });
    expect(api.updateGlobal).toHaveBeenCalledWith({ overflowMaxRatio: 2.4 });
  });

  it("autostart_default_off", async () => {
    const api = await show();
    expect(q("[data-autostart]").checked).toBe(false);
    expect(api.updateGlobal).not.toHaveBeenCalled();
    await click("[data-autostart]");
    expect(api.updateGlobal).toHaveBeenCalledWith({ autostart: true });
    await waitFor(() => expect(q("[data-autostart]").checked).toBe(true));
  });

  it("refused_change_shows_error_and_keeps_switch", async () => {
    await show({
      updateGlobal: vi.fn(async () => {
        throw new UiError("AutostartFailed", "Không đổi được.");
      }),
    });
    await click("[data-autostart]");
    expect(q('[role="alert"]').textContent).toBe("Không đổi được.");
    expect(q("[data-autostart]").checked).toBe(false);
  });

  it("each_switch_sends_only_its_field", async () => {
    const api = await show();
    await click("[data-allow-clicks]");
    expect(api.updateGlobal).toHaveBeenLastCalledWith({ allowClicks: false });
    await click("[data-pause-battery]");
    expect(api.updateGlobal).toHaveBeenLastCalledWith({
      pauseOnBattery: false,
    });
    await act(async () => {
      fireEvent.change(q("[data-overflow]"), { target: { value: "never" } });
    });
    expect(api.updateGlobal).toHaveBeenLastCalledWith({
      overflowMode: "never",
    });
  });

  it("language_switch", async () => {
    const api = await show();
    expect(document.body.textContent).toContain("Ngôn ngữ");
    await act(async () => {
      fireEvent.change(q("[data-language]"), { target: { value: "en" } });
    });
    expect(api.updateGlobal).toHaveBeenCalledWith({ language: "en" });
    await waitFor(() =>
      expect(document.body.textContent).toContain("Language"),
    );
    expect(getLang()).toBe("en");
  });
});
