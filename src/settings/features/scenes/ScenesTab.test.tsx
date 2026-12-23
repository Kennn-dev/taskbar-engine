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
import { ScenesTab } from "./ScenesTab";
import {
  UiError,
  type Plugin,
  type SceneBook,
  type ScenesApi,
} from "../../api/client";

afterEach(cleanup);

const plugin: Plugin = {
  id: "dev.debug",
  name: { vi: "Gỡ lỗi", en: "Debug" },
  version: "0.1.0",
  source: "dev",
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
    instances: Array.from({ length: n }, (_, i) => ({
      id: `i${i}`,
      pluginId: "dev.debug",
      enabled: true,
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

describe("ScenesTab", () => {
  it("add_remove_toggle_instance_calls_api", async () => {
    const api = fakeApi();
    render(<ScenesTab api={api} />);
    await screen.findByText("Mặc định");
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
    await screen.findByText("Mặc định");
    await addDebug();
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Không tìm thấy plugin.",
    );
  });
});
