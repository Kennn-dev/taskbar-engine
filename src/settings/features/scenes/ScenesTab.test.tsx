// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { orderAfterDrag } from "./InstanceList";
import { ScenesTab } from "./ScenesTab";
import {
  UiError,
  type Plugin,
  type SceneBook,
  type ScenesApi,
} from "../../api/client";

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

const plugin: Plugin = {
  id: "dev.debug",
  name: { vi: "Gỡ lỗi", en: "Debug" },
  version: "0.1.0",
  source: "dev",
  interactive: true,
  layouts: ["full", "region"],
  defaultRegion: null,
  settings: [
    {
      key: "on",
      label: { vi: "Bật", en: "On" },
      description: null,
      kind: { type: "boolean", default: true },
    },
  ],
};

function book(n: number): SceneBook {
  return {
    activeSceneId: "s",
    activeSceneName: "Mặc định",
    language: "vi",
    scenes: [{ id: "s", name: "Mặc định" }],
    tooMany: false,
    global: {
      overflowMode: "auto",
      overflowMaxRatio: 1.5,
      pauseOnBattery: true,
      autostart: false,
      language: "vi",
      enabled: true,
      allowClicks: true,
    },
    instances: Array.from({ length: n }, (_, i) => ({
      id: `i${i}`,
      pluginId: "dev.debug",
      enabled: true,
      interactive: true,
      layout: { kind: "full" as const, heightRatio: 1.5 },
      opacity: 1,
      status: "ok",
      values: { on: true },
    })),
  };
}

function fakeApi(over: Partial<ScenesApi> = {}): ScenesApi {
  let count = 1;
  return {
    getSceneBook: vi.fn(async () => book(count)),
    listPlugins: vi.fn(async () => [plugin]),
    listSystemFonts: vi.fn(async () => ["Arial"]),
    addInstance: vi.fn(async () => {
      count++;
      return "new";
    }),
    removeInstance: vi.fn(async () => {
      count--;
    }),
    setInstanceEnabled: vi.fn(async () => {}),
    updateInstanceValues: vi.fn(async () => {}),
    pickAndSetImage: vi.fn(async () => {}),
    exportInstance: vi.fn(async () => {}),
    reorderInstances: vi.fn(async () => {}),
    setInstanceLayout: vi.fn(async () => {}),
    setInstanceOpacity: vi.fn(async () => {}),
    setInstanceInteractive: vi.fn(async () => {}),
    retryInstance: vi.fn(async () => {}),
    highlightInstance: vi.fn(async () => {}),
    createScene: vi.fn(async () => "s2"),
    renameScene: vi.fn(async () => {}),
    deleteScene: vi.fn(async () => {}),
    setActiveScene: vi.fn(async () => {}),
    onChanged: () => () => {},
    ...over,
  };
}

const rows = () => document.querySelectorAll("[data-instance]");
const inRow = (id: string, sel: string) =>
  document.querySelector(`[data-instance="${id}"] ${sel}`) as HTMLElement;

async function addDebug() {
  fireEvent.change(document.querySelector("[data-add-plugin]")!, {
    target: { value: "dev.debug" },
  });
  await act(async () => {
    fireEvent.click(screen.getByText("Thêm"));
  });
}

/** Cảnh `n` instance, sửa thêm bằng `edit`, plugin có thể thay. */
async function show(
  n: number,
  edit: (b: SceneBook) => void = () => {},
  p: Partial<Plugin> = {},
) {
  const b = book(n);
  edit(b);
  const api = fakeApi({
    getSceneBook: vi.fn(async () => b),
    listPlugins: vi.fn(async () => [{ ...plugin, ...p }]),
  });
  const view = render(<ScenesTab api={api} />);
  await waitFor(() => expect(rows().length).toBe(n));
  return { api, view };
}
const editor = (sel: string) =>
  document.querySelector(`[data-editor] ${sel}`) as HTMLInputElement;
const click = (el: Element) =>
  act(async () => {
    fireEvent.click(el);
  });
const slide = (el: Element, value: string) =>
  act(async () => {
    fireEvent.change(el, { target: { value } });
  });

describe("ScenesTab", () => {
  it("drag_reorder", async () => {
    // Danh sách hiện lớp trên cùng ở đầu: i2, i1, i0.
    expect(orderAfterDrag(["i0", "i1", "i2"], "i0", "i2")).toEqual([
      "i1",
      "i2",
      "i0",
    ]);
    expect(orderAfterDrag(["i0", "i1"], "i0", "i0")).toBeNull();
    expect(orderAfterDrag(["i0", "i1"], "i0", "lạ")).toBeNull();

    const { api } = await show(3);
    const ids = () => [...rows()].map((r) => r.getAttribute("data-instance"));
    expect(ids()).toEqual(["i2", "i1", "i0"]);
    let done = () => {};
    vi.mocked(api.reorderInstances).mockImplementation(
      () => new Promise<void>((r) => (done = r)),
    );
    await act(async () =>
      dnd.end({ active: { id: "i0" }, over: { id: "i2" } }),
    );
    expect(api.reorderInstances).toHaveBeenCalledWith(["i1", "i2", "i0"]);
    // Chờ Rust trả lời thì danh sách đã theo thứ tự mới, không giật về chỗ cũ.
    expect(ids()).toEqual(["i0", "i2", "i1"]);
    await act(async () => done());
    await act(async () => dnd.end({ active: { id: "i0" }, over: null }));
    expect(api.reorderInstances).toHaveBeenCalledTimes(1);
  });

  it("layout_radio_allowed_only", async () => {
    const { api, view } = await show(1);
    await click(inRow("i0", "[data-edit]"));
    expect(document.querySelectorAll("[data-layout]").length).toBe(2);
    await click(editor('[data-layout="region"]'));
    expect(api.setInstanceLayout).toHaveBeenCalledWith("i0", {
      kind: "region",
      from: 0,
      to: 0.25,
      heightRatio: 1.5,
    });
    view.unmount();
    await show(1, undefined, { layouts: ["full"] });
    await click(inRow("i0", "[data-edit]"));
    expect(document.querySelectorAll("[data-layout]").length).toBe(1);
  });

  it("region_sliders_keep_from_lt_to", async () => {
    const { api } = await show(1, (b) => {
      b.instances[0]!.layout = {
        kind: "region",
        from: 0.2,
        to: 0.5,
        heightRatio: 1,
      };
    });
    await click(inRow("i0", "[data-edit]"));
    await slide(editor("[data-from]"), "0.9");
    expect(api.setInstanceLayout).toHaveBeenLastCalledWith("i0", {
      kind: "region",
      from: 0.49,
      to: 0.5,
      heightRatio: 1,
    });
    await slide(editor("[data-to]"), "0");
    expect(api.setInstanceLayout).toHaveBeenLastCalledWith("i0", {
      kind: "region",
      from: 0.2,
      to: 0.21,
      heightRatio: 1,
    });
  });

  /** Rust trả lời chậm: lệnh chỉ xong khi gọi `next()`, sách đổi đúng lúc đó. */
  async function slow(region = { from: 0.1, to: 0.5 }) {
    const b = book(1);
    b.instances[0]!.layout = { kind: "region", heightRatio: 1, ...region };
    const waiting: Array<() => void> = [];
    const api = fakeApi({
      getSceneBook: vi.fn(async () => structuredClone(b)),
      setInstanceLayout: vi.fn(
        (_id, l) =>
          new Promise<void>((done) =>
            waiting.push(() => {
              b.instances[0]!.layout = l;
              done();
            }),
          ),
      ),
    });
    render(<ScenesTab api={api} />);
    await waitFor(() => expect(rows().length).toBe(1));
    await click(inRow("i0", "[data-edit]"));
    const next = () => act(async () => waiting.shift()!());
    return { api, b, next, waiting };
  }

  it("quick_drags_of_both_ends_keep_both", async () => {
    const { b, next, waiting } = await slow();
    await slide(editor("[data-from]"), "0.3");
    await slide(editor("[data-to]"), "0.7");
    while (waiting.length) await next();
    expect(b.instances[0]!.layout).toMatchObject({ from: 0.3, to: 0.7 });
    expect(editor("[data-from]").value).toBe("0.3");
  });

  it("dragging_sends_only_the_newest_and_never_jumps_back", async () => {
    const { api, next, waiting } = await slow();
    for (const v of ["0.15", "0.2", "0.25", "0.3"]) {
      await slide(editor("[data-from]"), v);
      expect(editor("[data-from]").value).toBe(v);
    }
    await next();
    expect(editor("[data-from]").value).toBe("0.3");
    while (waiting.length) await next();
    expect(editor("[data-from]").value).toBe("0.3");
    expect(
      vi.mocked(api.setInstanceLayout).mock.calls.map(
        ([, l]) => l.kind === "region" && l.from,
      ),
    ).toEqual([0.15, 0.3]);
  });

  it("slider_shows_the_clamped_or_saved_value", async () => {
    const { api, next } = await slow();
    await slide(editor("[data-from]"), "0.9");
    expect(editor("[data-from]").value).toBe("0.49");
    await next();
    expect(editor("[data-from]").value).toBe("0.49");
    // Lệnh lỗi: con trượt về lại giá trị đang lưu.
    vi.mocked(api.setInstanceLayout).mockRejectedValueOnce(
      new UiError("Io", "Lỗi."),
    );
    await slide(editor("[data-from]"), "0.2");
    expect(editor("[data-from]").value).toBe("0.49");
  });

  it("region_starts_where_plugin_wants_and_is_remembered", async () => {
    const { api } = await show(1, undefined, {
      defaultRegion: { from: 0.05, to: 0.3 },
    });
    await click(inRow("i0", "[data-edit]"));
    await click(editor('[data-layout="region"]'));
    expect(api.setInstanceLayout).toHaveBeenCalledWith("i0", {
      kind: "region",
      from: 0.05,
      to: 0.3,
      heightRatio: 1.5,
    });
    cleanup();
    const s = await slow({ from: 0.6, to: 0.8 });
    await click(editor('[data-layout="full"]'));
    await s.next();
    await click(editor('[data-layout="region"]'));
    await s.next();
    expect(s.b.instances[0]!.layout).toMatchObject({ from: 0.6, to: 0.8 });
  });

  it("second_drag_keeps_its_order_when_first_finishes", async () => {
    const { api } = await show(3);
    const ids = () => [...rows()].map((r) => r.getAttribute("data-instance"));
    const done: Array<() => void> = [];
    vi.mocked(api.reorderInstances).mockImplementation(
      () => new Promise<void>((r) => done.push(r)),
    );
    await act(async () =>
      dnd.end({ active: { id: "i0" }, over: { id: "i2" } }),
    );
    await act(async () =>
      dnd.end({ active: { id: "i1" }, over: { id: "i2" } }),
    );
    const second = ids();
    await act(async () => done[0]!());
    expect(ids()).toEqual(second);
  });

  it("failed_scene_form_keeps_typed_name", async () => {
    const { api } = await show(0);
    vi.mocked(api.createScene).mockRejectedValueOnce(
      new UiError("InvalidValue", "Tên không dùng được."),
    );
    await click(document.querySelector("[data-scene-new]")!);
    const name = () =>
      document.querySelector("[data-scene-name]") as HTMLInputElement | null;
    fireEvent.change(name()!, { target: { value: " Sáng " } });
    const submit = () =>
      act(async () => {
        fireEvent.submit(document.querySelector("[data-scene-form]")!);
      });
    await submit();
    expect(name()!.value).toBe(" Sáng ");
    await submit();
    expect(api.createScene).toHaveBeenLastCalledWith("Sáng");
    expect(name()).toBeNull();
  });

  it("opacity_slider", async () => {
    const { api } = await show(1);
    await click(inRow("i0", "[data-edit]"));
    await slide(editor("[data-opacity]"), "0.3");
    expect(api.setInstanceOpacity).toHaveBeenCalledWith("i0", 0.3);
  });

  it("warns_over_8", async () => {
    const { view } = await show(1);
    expect(document.querySelector("[data-too-many]")).toBeNull();
    view.unmount();
    await show(9, (b) => {
      b.tooMany = true;
    });
    expect(document.querySelector("[data-too-many]")).not.toBeNull();
  });

  it("missing_shows_reinstall_hint", async () => {
    await show(1, (b) => {
      b.instances[0]!.status = "missing";
      b.instances[0]!.pluginId = "a.gone";
    });
    expect(rows()[0]!.textContent).toContain("Cài lại");
    expect(rows()[0]!.textContent).toContain("a.gone");
    expect(inRow("i0", "[data-edit]")).toBeNull();
  });

  it("failed_retry", async () => {
    const { api, view } = await show(1, (b) => {
      b.instances[0]!.status = "failed";
    });
    await click(inRow("i0", "[data-retry]"));
    expect(api.retryInstance).toHaveBeenCalledWith("i0");
    view.unmount();
    await show(1);
    expect(inRow("i0", "[data-retry]")).toBeNull();
  });

  it("interactive_toggle_only_for_interactive", async () => {
    const { api, view } = await show(1);
    await click(inRow("i0", "[data-edit]"));
    await click(editor("[data-interactive]"));
    expect(api.setInstanceInteractive).toHaveBeenCalledWith("i0", false);
    view.unmount();
    await show(1, undefined, { interactive: false });
    await click(inRow("i0", "[data-edit]"));
    expect(editor("[data-interactive]")).toBeNull();
  });

  it("scene_crud", async () => {
    const { api, view } = await show(0, (b) => {
      b.scenes.push({ id: "s2", name: "Đêm" });
    });
    await act(async () => {
      fireEvent.change(document.querySelector("[data-scene]")!, {
        target: { value: "s2" },
      });
    });
    expect(api.setActiveScene).toHaveBeenCalledWith("s2");

    // Tạo xong thì chuyển sang cảnh mới.
    await click(document.querySelector("[data-scene-new]")!);
    fireEvent.change(document.querySelector("[data-scene-name]")!, {
      target: { value: "Sáng" },
    });
    await act(async () => {
      fireEvent.submit(document.querySelector("[data-scene-form]")!);
    });
    expect(api.createScene).toHaveBeenCalledWith("Sáng");
    expect(api.setActiveScene).toHaveBeenLastCalledWith("s2");

    await click(document.querySelector("[data-scene-rename]")!);
    const input = document.querySelector("[data-scene-name]") as HTMLInputElement;
    expect(input.value).toBe("Mặc định");
    fireEvent.change(input, { target: { value: "Ngày" } });
    await act(async () => {
      fireEvent.submit(document.querySelector("[data-scene-form]")!);
    });
    expect(api.renameScene).toHaveBeenCalledWith("s", "Ngày");

    // Xóa không hoàn tác được nên phải hỏi.
    await click(document.querySelector("[data-scene-delete]")!);
    expect(api.deleteScene).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog").textContent).toContain("Mặc định");
    await click(document.querySelector("[data-confirm-delete]")!);
    expect(api.deleteScene).toHaveBeenCalledWith("s");
    view.unmount();

    // Còn một cảnh thì không xóa được.
    await show(0);
    expect(
      (document.querySelector("[data-scene-delete]") as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("editing_highlights", async () => {
    const { api, view } = await show(2);
    const last = () => vi.mocked(api.highlightInstance).mock.lastCall?.[0];
    await click(inRow("i0", "[data-edit]"));
    expect(last()).toBe("i0");
    await click(inRow("i1", "[data-edit]"));
    expect(last()).toBe("i1");
    // Sang tab khác thì bỏ viền, quay lại thì có lại.
    await act(async () => view.rerender(<ScenesTab api={api} visible={false} />));
    expect(last()).toBeNull();
    await act(async () => view.rerender(<ScenesTab api={api} />));
    expect(last()).toBe("i1");
    await click(screen.getByText("Đóng"));
    expect(last()).toBeNull();
    await click(inRow("i0", "[data-edit]"));
    view.unmount();
    expect(last()).toBeNull();
  });

  it("add_remove_toggle_instance_calls_api", async () => {
    const api = fakeApi();
    render(<ScenesTab api={api} />);
    await screen.findByRole("heading", { name: "Mặc định" });
    await waitFor(() => expect(rows().length).toBe(1));

    await addDebug();
    expect(api.addInstance).toHaveBeenCalledWith("dev.debug");
    await waitFor(() => expect(rows().length).toBe(2));

    await act(async () => {
      fireEvent.click(inRow("i0", 'input[type="checkbox"]'));
    });
    expect(api.setInstanceEnabled).toHaveBeenCalledWith("i0", false);

    await act(async () => {
      fireEvent.click(inRow("i1", "[data-remove]"));
    });
    expect(api.removeInstance).toHaveBeenCalledWith("i1");
    await waitFor(() => expect(rows().length).toBe(1));

    // Chọn instance để sửa: form tự sinh, đổi là gọi API ngay.
    fireEvent.click(inRow("i0", "[data-edit]"));
    await act(async () => {
      fireEvent.click(document.querySelector('[data-setting="on"] input')!);
    });
    expect(api.updateInstanceValues).toHaveBeenCalledWith("i0", { on: false });
  });

  it("share_instance_exports_it", async () => {
    const api = fakeApi();
    render(<ScenesTab api={api} />);
    await waitFor(() => expect(rows().length).toBe(1));
    await act(async () => {
      fireEvent.click(inRow("i0", "[data-export]"));
    });
    expect(api.exportInstance).toHaveBeenCalledWith(
      "i0",
      "dev.debug-0.1.0.zip",
    );
  });

  it("error_code_translated", async () => {
    const api = fakeApi({
      addInstance: vi.fn(async () => {
        throw new UiError("PluginNotFound", "Không tìm thấy plugin.");
      }),
    });
    render(<ScenesTab api={api} />);
    await screen.findByRole("heading", { name: "Mặc định" });
    await addDebug();
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Không tìm thấy plugin.",
    );
  });
});
