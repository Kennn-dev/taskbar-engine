// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, createEvent, fireEvent } from "@testing-library/react";
import { fake } from "../../testing/fakeApi";
import { click, dialog, q, show } from "../../testing/page";

afterEach(cleanup);
const title = () => q("[data-window-title] > span:last-child").textContent;

describe("title bar", () => {
  it("buttons_control_the_window", async () => {
    const f = fake();
    await show(f);
    await click("[data-window=minimize]");
    expect(f.api.window.minimize).toHaveBeenCalledTimes(1);
    await click("[data-window=maximize]");
    expect(f.api.window.toggleMaximize).toHaveBeenCalledTimes(1);
    await click("[data-window=close]");
    expect(f.api.window.close).toHaveBeenCalledTimes(1);
  });

  it("follows_the_window_when_it_is_maximized_some_other_way", async () => {
    const f = fake();
    await show(f);
    expect(q("[data-window=maximize]").title).toBe("Phóng to");
    vi.mocked(f.api.window.isMaximized).mockResolvedValue(true);
    await act(async () => void window.dispatchEvent(new Event("resize")));
    expect(q("[data-window=maximize]").title).toBe("Thu về cỡ cũ");
  });

  it("says_where_you_are_and_can_be_dragged", async () => {
    await show(fake());
    expect(title()).toBe("Mặc định");
    expect(q(".title-bar").dataset.tauriDragRegion).toBe("deep");
    await click("[data-library]");
    expect(title()).toBe("Thư viện");
    await click("[data-settings]");
    expect(title()).toBe("Cài đặt");
  });

  it("stays_above_dialogs_and_does_not_take_their_focus", async () => {
    await show(fake(1));
    await click("[data-info]");
    expect(q(".app").contains(dialog())).toBe(true);
    expect(q(".app").contains(q(".title-bar"))).toBe(false);
    const down = createEvent.mouseDown(q("[data-window=minimize]"));
    fireEvent(q("[data-window=minimize]"), down);
    expect(down.defaultPrevented).toBe(true);
  });
});
