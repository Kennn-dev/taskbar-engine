// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent } from "@testing-library/react";
import { UiError, type Layout } from "../../api/client";
import { debug, fake, type Fake } from "../../testing/fakeApi";
import {
  alert,
  all,
  ask,
  click,
  dialog,
  inRow,
  input,
  layers,
  press,
  q,
  said,
  settle,
  show,
  type,
} from "../../testing/page";
import { middleSquare, toAvatar } from "./avatar";
import { orderAfterMove } from "./instances";
import { shift } from "./layout";
import { initials } from "./SceneTile";

// jsdom không có canvas và createImageBitmap.
vi.mock("./avatar", async (original) => ({
  ...(await original<typeof import("./avatar")>()),
  toAvatar: vi.fn(async () => "data:image/webp;base64,AAAA"),
}));

// jsdom không có bố cục nên không kéo thật được: giữ lại `onDragEnd` để gọi tay.
const dnd = vi.hoisted(() => ({
  end: (_: { active: { id: string }; over: { id: string } | null }) => {},
}));
vi.mock("@dnd-kit/core", async (original) => {
  const real = await original<typeof import("@dnd-kit/core")>();
  return {
    ...real,
    DndContext: (p: Parameters<typeof real.DndContext>[0]) => {
      dnd.end = p.onDragEnd as unknown as typeof dnd.end;
      return createElement(real.DndContext, p);
    },
  };
});

afterEach(cleanup);

const drag = (active: string, over: string | null) =>
  act(async () =>
    dnd.end({ active: { id: active }, over: over ? { id: over } : null }),
  );
const region = (from: number, to: number): Layout => ({
  kind: "region",
  from,
  to,
  heightRatio: 1,
});

/** Rust trả lời chậm: lệnh đặt chỗ chỉ xong khi gọi `next()`. */
function slowLayout(f: Fake) {
  const waiting: Array<() => void> = [];
  vi.mocked(f.api.scenes.setInstanceLayout).mockImplementation(
    (_id, l) =>
      new Promise<void>((done) =>
        waiting.push(() => {
          f.book.instances[0]!.layout = l;
          done();
        }),
      ),
  );
  return { waiting, next: () => act(async () => waiting.shift()!()) };
}
const sentLayouts = (f: Fake) =>
  vi.mocked(f.api.scenes.setInstanceLayout).mock.calls.map(([, l]) => l);

describe("danh sách lớp", () => {
  it("order_after_move", () => {
    expect(orderAfterMove(["a", "b", "c"], "a", "c")).toEqual(["b", "c", "a"]);
    expect(orderAfterMove(["a", "b"], "a", "a")).toBeNull();
    expect(orderAfterMove(["a", "b"], "a", "lạ")).toBeNull();
  });

  it("drag_reorder_shows_new_order_before_rust_answers", async () => {
    const f = fake(3);
    await show(f);
    // Lớp trên cùng ở đầu danh sách.
    expect(layers()).toEqual(["i2", "i1", "i0"]);
    let done = () => {};
    vi.mocked(f.api.scenes.reorderInstances).mockImplementation(
      () => new Promise<void>((r) => (done = r)),
    );
    await drag("i0", "i2");
    expect(f.api.scenes.reorderInstances).toHaveBeenCalledWith([
      "i1",
      "i2",
      "i0",
    ]);
    expect(layers()).toEqual(["i0", "i2", "i1"]);
    await act(async () => done());
    await drag("i0", null);
    expect(f.api.scenes.reorderInstances).toHaveBeenCalledTimes(1);
  });

  it("second_drag_keeps_its_order_when_first_finishes", async () => {
    const f = fake(3);
    await show(f);
    const done: Array<() => void> = [];
    vi.mocked(f.api.scenes.reorderInstances).mockImplementation(
      () => new Promise<void>((r) => done.push(r)),
    );
    await drag("i0", "i2");
    await drag("i1", "i2");
    const second = layers();
    await act(async () => done[0]!());
    expect(layers()).toEqual(second);
  });

  it("arrow_keys_reorder_and_announce", async () => {
    const f = fake(3);
    await show(f);
    await press(inRow("i2", "[data-drag]"), "ArrowDown");
    expect(f.api.scenes.reorderInstances).toHaveBeenCalledWith([
      "i0",
      "i2",
      "i1",
    ]);
    expect(q("[data-said]").textContent).toContain("lớp 2 trên 3");
    vi.mocked(f.api.scenes.reorderInstances).mockClear();
    await press(inRow("i2", "[data-drag]"), "ArrowUp");
    // Đang ở trên cùng: không còn chỗ để lên.
    expect(f.api.scenes.reorderInstances).not.toHaveBeenCalled();
  });

  it("states_and_switch", async () => {
    const f = fake(4);
    const [a, b, c, d] = f.book.instances;
    a!.status = "missing";
    a!.pluginId = "a.gone";
    b!.status = "failed";
    c!.enabled = false;
    await show(f);
    const state = (id: string) => q(`[data-instance="${id}"]`).dataset.state;
    expect([a, b, c, d].map((i) => state(i!.id))).toEqual([
      "missing",
      "failed",
      "off",
      "running",
    ]);
    expect(q('[data-instance="i0"]').textContent).toContain("a.gone");
    expect(input(inRow("i0", ".switch")).disabled).toBe(true);
    await click(inRow("i2", ".switch"));
    expect(f.api.scenes.setInstanceEnabled).toHaveBeenCalledWith("i2", true);
  });

  it("same_plugin_twice_is_numbered_from_the_bottom", async () => {
    await show(fake(2));
    expect(all("[data-instance] strong").map((e) => e.textContent)).toEqual([
      "Gỡ lỗi 2",
      "Gỡ lỗi",
    ]);
  });

  it("warns_over_8", async () => {
    const f = fake(9);
    await show(f);
    expect(q("[data-too-many]")).toBeNull();
    f.book.tooMany = true;
    await act(async () => f.changed());
    expect(q("[data-too-many]").textContent).toContain("9 plugin");
  });
});

describe("vị trí", () => {
  it("shift_keeps_order_and_bounds", () => {
    const r = { kind: "region" as const, from: 0.2, to: 0.5, heightRatio: 1 };
    expect(shift(r, "both", 0.9)).toMatchObject({ from: 0.7, to: 1 });
    expect(shift(r, "both", -0.9)).toMatchObject({ from: 0, to: 0.3 });
    expect(shift(r, "from", 0.9)).toMatchObject({ from: 0.49, to: 0.5 });
    expect(shift(r, "to", -0.9)).toMatchObject({ from: 0.2, to: 0.21 });
  });

  it("only_allowed_layouts_are_offered", async () => {
    const f = fake(1);
    await show(f);
    expect(all("[data-layout]").length).toBe(2);
    await click('[data-layout="region"]');
    expect(sentLayouts(f)).toEqual([
      { kind: "region", from: 0, to: 0.25, heightRatio: 1.5 },
    ]);
    cleanup();
    const g = fake(1);
    g.plugins = [{ ...debug, layouts: ["full"] }];
    await show(g);
    expect(all("[data-layout]").length).toBe(0);
  });

  it("region_starts_where_plugin_wants_and_is_remembered", async () => {
    const f = fake(1);
    f.plugins = [{ ...debug, defaultRegion: { from: 0.05, to: 0.3 } }];
    vi.mocked(f.api.scenes.setInstanceLayout).mockImplementation(
      async (_, l) => {
        f.book.instances[0]!.layout = l;
      },
    );
    await show(f);
    await click('[data-layout="region"]');
    expect(sentLayouts(f).at(-1)).toMatchObject({ from: 0.05, to: 0.3 });
    await type("[data-to]", "80");
    await click('[data-layout="full"]');
    await click('[data-layout="region"]');
    expect(sentLayouts(f).at(-1)).toMatchObject({ from: 0.05, to: 0.8 });
  });

  it("number_boxes_ignore_values_out_of_range", async () => {
    const f = fake(1);
    f.book.instances[0]!.layout = region(0.2, 0.5);
    await show(f);
    q("[data-from]").focus();
    await type("[data-from]", "50");
    await type("[data-from]", "");
    expect(sentLayouts(f)).toEqual([]);
    await type("[data-from]", "49");
    expect(sentLayouts(f)).toEqual([region(0.49, 0.5)]);
    await act(async () => q("[data-from]").blur());
    expect(input("[data-from]").value).toBe("20");
  });

  it("quick_changes_of_both_ends_keep_both", async () => {
    const f = fake(1);
    f.book.instances[0]!.layout = region(0.1, 0.5);
    const { waiting, next } = slowLayout(f);
    await show(f);
    await type("[data-from]", "30");
    await type("[data-to]", "70");
    while (waiting.length) await next();
    expect(f.book.instances[0]!.layout).toEqual(region(0.3, 0.7));
    expect(input("[data-from]").value).toBe("30");
  });

  it("arrow_keys_move_and_shift_resizes", async () => {
    const f = fake(1);
    f.book.instances[0]!.layout = region(0.1, 0.5);
    const { waiting, next } = slowLayout(f);
    await show(f);
    for (let i = 0; i < 4; i++) await press("[data-frame]", "ArrowRight");
    // Khung đi ngay, không chờ Rust; lệnh gửi đi thì gộp lại còn bản mới nhất.
    expect(q("[data-frame]").style.left).toBe("14%");
    await next();
    expect(q("[data-frame]").style.left).toBe("14%");
    while (waiting.length) await next();
    expect(sentLayouts(f)).toEqual([region(0.11, 0.51), region(0.14, 0.54)]);
    await press("[data-frame]", "ArrowLeft", { shiftKey: true });
    expect(sentLayouts(f).at(-1)).toEqual(region(0.14, 0.53));
  });

  it("dragging_the_frame_and_its_edges", async () => {
    const f = fake(1);
    f.book.instances[0]!.layout = region(0.2, 0.5);
    vi.mocked(f.api.scenes.setInstanceLayout).mockImplementation(
      async (_, l) => {
        f.book.instances[0]!.layout = l;
      },
    );
    await show(f);
    q("[data-frame]").parentElement!.getBoundingClientRect = () =>
      ({ width: 1000 }) as DOMRect;
    // jsdom chưa có PointerEvent: dùng MouseEvent cùng tên sự kiện.
    const fire = (target: Element, name: string, clientX: number) =>
      act(async () => {
        fireEvent(
          target,
          new MouseEvent(name, { bubbles: true, clientX, button: 0 }),
        );
      });
    await fire(q("[data-frame]"), "pointerdown", 300);
    await fire(q("[data-frame]"), "pointermove", 350);
    await fire(q("[data-frame]"), "pointermove", 400);
    await fire(q("[data-frame]"), "pointerup", 400);
    expect(f.book.instances[0]!.layout).toEqual(region(0.3, 0.6));
    await fire(q("[data-frame]"), "pointermove", 900);
    expect(f.book.instances[0]!.layout).toEqual(region(0.3, 0.6));
    await fire(q('[data-edge="to"]'), "pointerdown", 600);
    await fire(q("[data-frame]"), "pointermove", 100);
    expect(f.book.instances[0]!.layout).toEqual(region(0.3, 0.31));
  });

  it("refused_layout_returns_to_the_saved_one", async () => {
    const f = fake(1);
    f.book.instances[0]!.layout = region(0.2, 0.5);
    await show(f);
    vi.mocked(f.api.scenes.setInstanceLayout).mockRejectedValueOnce(
      new UiError("Io", "Lỗi."),
    );
    await press("[data-frame]", "ArrowRight");
    expect(q("[data-frame]").style.left).toBe("20%");
    expect(alert()).toBe("Lỗi.");
  });

  it("opacity", async () => {
    const f = fake(1);
    await show(f);
    await type("[data-opacity]", "0.3");
    expect(f.api.scenes.setInstanceOpacity).toHaveBeenCalledWith("i0", 0.3);
  });

  it("clicks_only_for_interactive_and_explained_when_off_globally", async () => {
    const f = fake(1);
    await show(f);
    await click("[data-interactive]");
    expect(f.api.scenes.setInstanceInteractive).toHaveBeenCalledWith(
      "i0",
      false,
    );
    f.book.global.allowClicks = false;
    await act(async () => f.changed());
    expect(input("[data-interactive]").disabled).toBe(true);
    await click('[data-open-global="interactive"]');
    expect(q("[data-allow-clicks]")).not.toBeNull();
    cleanup();
    const g = fake(1);
    g.plugins = [{ ...debug, interactive: false }];
    await show(g);
    expect(q("[data-interactive]")).toBeNull();
  });

  it("sound_only_for_plugins_that_ask_and_explained_when_off_globally", async () => {
    const f = fake(1);
    await show(f);
    expect(q("[data-sound]")).toBeNull();
    f.plugins = [
      { ...debug, capabilities: [{ kind: "action", name: "audio.play" }] },
    ];
    await act(async () => f.changed());
    await click("[data-sound]");
    expect(f.api.scenes.setInstanceSound).toHaveBeenCalledWith("i0", false);
    f.book.global.allowSound = false;
    await act(async () => f.changed());
    expect(input("[data-sound]").disabled).toBe(true);
    await click('[data-open-global="sound"]');
    expect(q("[data-allow-sound]")).not.toBeNull();
  });

  it("map_selects_and_hides_plugins_that_do_not_run", async () => {
    const f = fake(3);
    f.book.instances[1]!.enabled = false;
    await show(f);
    expect(all("[data-mark]").map((m) => m.dataset.mark)).toEqual(["i0", "i2"]);
    await click('[data-mark="i0"]');
    expect(q("[data-editor]").dataset.editor).toBe("i0");
  });
});

describe("plugin đang chọn", () => {
  it("top_layer_is_shown_first_and_values_are_saved_at_once", async () => {
    const f = fake(2);
    await show(f);
    expect(q("[data-editor]").dataset.editor).toBe("i1");
    await click(inRow("i0", "[data-select]"));
    await click('[data-setting="on"] input');
    expect(f.api.scenes.updateInstanceValues).toHaveBeenCalledWith("i0", {
      on: false,
    });
  });

  it("reset_shows_only_when_changed_and_can_be_undone", async () => {
    const f = fake(1);
    await show(f);
    expect(q("[data-reset]")).toBeNull();
    f.book.instances[0]!.values = { on: false };
    await act(async () => f.changed());
    vi.mocked(f.api.scenes.resetInstanceValues).mockImplementation(async () => {
      f.book.instances[0]!.values = { on: true };
    });
    await click("[data-reset]");
    expect(f.api.scenes.resetInstanceValues).toHaveBeenCalledWith("i0");
    expect(q("[data-reset]")).toBeNull();
    expect(said()).toContain("Đã đặt lại");
    await click("[data-notice-action]");
    expect(f.api.scenes.undoInstanceChange).toHaveBeenCalledWith("i0");
  });

  it("remove_selects_a_neighbour_and_can_be_undone", async () => {
    const f = fake(3);
    await show(f);
    await click(inRow("i1", "[data-select]"));
    const old = [...f.book.instances];
    await click("[data-remove]");
    expect(f.api.scenes.removeInstance).toHaveBeenCalledWith("i1");
    expect(layers()).toEqual(["i2", "i0"]);
    expect(q("[data-editor]").dataset.editor).toBe("i0");
    vi.mocked(f.api.scenes.undoInstanceChange).mockImplementation(async () => {
      f.book.instances = old;
    });
    await click("[data-notice-action]");
    expect(f.api.scenes.undoInstanceChange).toHaveBeenCalledWith("i1");
    expect(q("[data-editor]").dataset.editor).toBe("i1");
  });

  it("failed_remove_says_nothing_was_removed", async () => {
    const f = fake(1);
    await show(f);
    vi.mocked(f.api.scenes.removeInstance).mockRejectedValueOnce(
      new UiError("Io", "Lỗi ghi file."),
    );
    await click("[data-remove]");
    expect(alert()).toBe("Lỗi ghi file.");
    expect(q("[data-notice-action]")).toBeNull();
  });

  it("share_exports_with_settings_and_is_quiet_when_cancelled", async () => {
    const f = fake(1);
    await show(f);
    vi.mocked(f.api.scenes.exportInstance).mockResolvedValueOnce(false);
    await click("[data-export]");
    expect(f.api.scenes.exportInstance).toHaveBeenCalledWith(
      "i0",
      "dev.debug-0.1.0.zip",
    );
    expect(said()).toBeNull();
    await click("[data-export]");
    expect(said()).toContain("kèm tùy chỉnh");
  });

  it("failed_can_run_again", async () => {
    const f = fake(1);
    f.book.instances[0]!.status = "failed";
    await show(f);
    await click("[data-retry]");
    expect(f.api.scenes.retryInstance).toHaveBeenCalledWith("i0");
    f.book.instances[0]!.status = "ok";
    await act(async () => f.changed());
    expect(q("[data-failed]")).toBeNull();
  });

  it("missing_offers_reinstall_and_hides_settings", async () => {
    const f = fake(1);
    f.book.instances[0]!.status = "missing";
    f.book.instances[0]!.pluginId = "nhat.snow";
    await show(f);
    expect(q("[data-missing]").textContent).toContain("Cài lại");
    expect(q("[data-frame]")).toBeNull();
    expect(q("[data-export]")).toBeNull();
    await click("[data-install]");
    // Đã có chỗ trong cảnh: chỉ cần cài, không thêm bản thứ hai.
    expect(q("[data-install-add]")).toBeNull();
    // "Cài đặt" là tên màn khác.
    expect(q("[data-install-only]").textContent).toBe("Cài");
    await click("[data-install-only]");
    expect(f.api.plugins.confirmImport).toHaveBeenCalledWith(
      "preview-1",
      false,
    );
    expect(q("[data-editor]").dataset.editor).toBe("i0");
  });

  it("highlight_follows_the_users_own_choice", async () => {
    const f = fake(2);
    const view = await show(f);
    const last = () =>
      vi.mocked(f.api.scenes.highlightInstance).mock.lastCall?.[0];
    // Tự hiện lớp trên cùng thì chưa vẽ viền lên taskbar thật.
    expect(last()).toBeUndefined();
    await click(inRow("i0", "[data-select]"));
    expect(last()).toBe("i0");
    await click(inRow("i1", "[data-select]"));
    expect(last()).toBe("i1");
    await act(async () => void window.dispatchEvent(new Event("blur")));
    expect(last()).toBeNull();
    await act(async () => void window.dispatchEvent(new Event("focus")));
    expect(last()).toBe("i1");
    await click("[data-library]");
    expect(last()).toBeNull();
    await click('[data-scene="s"]');
    expect(last()).toBe("i1");
    view.unmount();
    expect(last()).toBeNull();
  });
});

describe("cảnh", () => {
  const two = () => {
    const f = fake(1);
    f.book.scenes.push({ id: "s2", name: "Đêm", avatar: null, pluginIds: [] });
    return f;
  };

  it("initials", () => {
    expect(initials("Hằng ngày")).toBe("HN");
    expect(initials("  đêm ")).toBe("Đ");
    expect(initials("Cảnh 12")).toBe("12");
  });

  it("click_switches_the_taskbar_and_offers_the_way_back", async () => {
    const f = two();
    await show(f);
    await click('[data-scene="s2"]');
    expect(f.api.scenes.setActiveScene).toHaveBeenCalledWith("s2");
    expect(q("[data-scene-title]").textContent).toBe("Đêm");
    expect(q("[data-notice-action]").textContent).toBe("Về Mặc định");
    await click("[data-notice-action]");
    expect(f.api.scenes.setActiveScene).toHaveBeenLastCalledWith("s");
  });

  it("current_scene_button_only_leaves_the_library", async () => {
    const f = two();
    await show(f);
    await click("[data-library]");
    await click('[data-scene="s"]');
    expect(q("[data-editor]")).not.toBeNull();
    expect(f.api.scenes.setActiveScene).not.toHaveBeenCalled();
  });

  it("new_scene_gets_a_free_name_and_opens_rename", async () => {
    const f = two();
    f.book.scenes[1]!.name = "Cảnh 3";
    await show(f);
    await click("[data-scene-new]");
    expect(f.api.scenes.createScene).toHaveBeenCalledWith("Cảnh 4");
    expect(f.api.scenes.setActiveScene).toHaveBeenCalledWith("new");
    expect(input("[data-scene-name]").value).toBe("Cảnh 4");
    expect(document.activeElement).toBe(q("[data-scene-name]"));
  });

  it("rename_keeps_typed_name_when_refused", async () => {
    const f = two();
    await show(f);
    await click("[data-menu]");
    await click("[data-scene-rename]");
    await type("[data-scene-name]", " Sáng ");
    vi.mocked(f.api.scenes.renameScene).mockRejectedValueOnce(
      new UiError("InvalidValue", "Tên không dùng được."),
    );
    const submit = () =>
      act(async () => {
        fireEvent.submit(q("[data-scene-form]"));
      });
    await submit();
    expect(input("[data-scene-name]").value).toBe(" Sáng ");
    await submit();
    expect(f.api.scenes.renameScene).toHaveBeenLastCalledWith("s", "Sáng");
    expect(q("[data-scene-name]")).toBeNull();
    expect(document.activeElement).toBe(q("[data-menu]"));
  });

  it("escape_leaves_rename_and_menu_without_saving", async () => {
    const f = two();
    await show(f);
    await click("[data-menu]");
    await press("[data-menu]", "Escape");
    expect(q(".menu")).toBeNull();
    await click("[data-menu]");
    await click("[data-scene-rename]");
    await press("[data-scene-name]", "Escape");
    expect(q("[data-scene-name]")).toBeNull();
    expect(f.api.scenes.renameScene).not.toHaveBeenCalled();
  });

  it("avatar_is_shrunk_saved_shown_and_removed", async () => {
    const f = two();
    await show(f);
    const pick = async () => {
      await click("[data-menu]");
      await click("[data-scene-avatar]");
      const files = [new File(["x"], "a.png", { type: "image/png" })];
      await act(async () => {
        fireEvent.change(input("[data-avatar-file]"), { target: { files } });
      });
    };
    vi.mocked(toAvatar).mockRejectedValueOnce(new Error("hỏng"));
    await pick();
    expect(alert()).toContain("Không đọc được ảnh");
    expect(f.api.scenes.setSceneAvatar).not.toHaveBeenCalled();

    await pick();
    const url = "data:image/webp;base64,AAAA";
    expect(f.api.scenes.setSceneAvatar).toHaveBeenLastCalledWith("s", url);
    expect(q<HTMLImageElement>('[data-scene="s"] img').src).toBe(url);
    expect(alert()).toBeNull();

    await click("[data-menu]");
    await click("[data-scene-avatar-remove]");
    expect(f.api.scenes.setSceneAvatar).toHaveBeenLastCalledWith("s", null);
    expect(q('[data-scene="s"] img')).toBeNull();
    await click("[data-menu]");
    expect(q("[data-scene-avatar-remove]")).toBeNull();
  });

  it("avatar_takes_the_middle_square", () => {
    expect(middleSquare(300, 100)).toEqual({ x: 100, y: 0, side: 100 });
    expect(middleSquare(100, 300)).toEqual({ x: 0, y: 100, side: 100 });
  });

  it("delete_asks_first_and_last_scene_stays", async () => {
    const f = two();
    await show(f);
    await click("[data-menu]");
    await click("[data-scene-delete]");
    expect(ask().textContent).toContain("Mặc định");
    expect(ask().textContent).toContain("1 plugin");
    await click("[data-ask-no]");
    expect(f.api.scenes.deleteScene).not.toHaveBeenCalled();
    await click("[data-menu]");
    await click("[data-scene-delete]");
    await click("[data-ask-yes]");
    expect(f.api.scenes.deleteScene).toHaveBeenCalledWith("s");
    cleanup();
    await show(fake());
    await click("[data-menu]");
    expect(q<HTMLButtonElement>("[data-scene-delete]").disabled).toBe(true);
  });

  /** Đổi cảnh từ khay lúc đang hỏi: không được chuyển sang hỏi xóa cảnh kia. */
  it("delete_question_closes_when_the_scene_changes_underneath", async () => {
    const f = two();
    await show(f);
    await click("[data-menu]");
    await click("[data-scene-delete]");
    expect(ask()).not.toBeNull();
    f.book.activeSceneId = f.book.scenes.find((s) => s.id !== "s")!.id;
    await act(async () => f.changed());
    expect(ask()).toBeNull();
  });

  it("add_button_goes_to_the_library", async () => {
    await show(fake(1));
    await click("[data-add]");
    expect(q("[data-library-page]")).not.toBeNull();
    await settle();
    expect(dialog()).toBeNull();
  });
});


describe("nhiều ảnh một lần", () => {
  /** Cảnh có một plugin nhận ảnh. */
  async function album() {
    const f = fake(1);
    const image = {
      key: "art",
      label: { vi: "Ảnh", en: "Picture" },
      description: null,
      kind: { type: "image" as const, default: "demo.gif" },
    };
    f.plugins = [{ ...debug, settings: [...debug.settings, image] }];
    await show(f);
    return f;
  }

  it("picked_images_become_named_layers", async () => {
    const f = await album();
    await click("[data-add-images]");
    expect(f.api.scenes.addImages).toHaveBeenCalledWith("i0", ["C:/mèo.gif", "C:/chó.png"]);
    expect(q(inRow("img-mèo", "strong")).textContent).toBe("mèo");
    expect(q("[data-editor]").dataset.editor).toBe("img-chó");
    expect(said()).toBe("Đã thêm 2 ảnh vào Mặc định.");
  });

  it("dropped_images_go_to_the_open_plugin_and_bad_files_are_named", async () => {
    const f = await album();
    vi.mocked(f.api.scenes.addImages).mockResolvedValueOnce({ ids: [], failed: ["x.txt"] });
    await act(async () => f.drop(["C:/x.txt"]));
    expect(f.api.scenes.addImages).toHaveBeenCalledWith("i0", ["C:/x.txt"]);
    expect(alert()).toContain("Không thêm được: x.txt");
  });

  it("other_plugins_do_not_take_images", async () => {
    const f = fake(1);
    await show(f);
    expect(q("[data-add-images]")).toBeNull();
    await act(async () => f.drop(["C:/a.png"]));
    expect(f.api.scenes.addImages).not.toHaveBeenCalled();
    expect(alert()).toContain(".zip");
  });
});
