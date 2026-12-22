// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

const h = vi.hoisted(() => ({
  drop: (_: string[]) => {},
  language: "en",
}));

vi.mock("./api/client", async (original) => ({
  ...(await original<object>()),
  tauriScenesApi: {
    getSceneBook: async () => ({
      activeSceneId: "s",
      activeSceneName: "Desk",
      language: h.language,
      instances: [],
    }),
    listPlugins: async () => [],
    listSystemFonts: async () => [],
    onChanged: () => () => {},
  },
  tauriPluginsApi: {
    getLanguage: async () => h.language,
    listPlugins: async () => [],
    listSignals: async () => [],
    onChanged: () => () => {},
    onFilesDropped: (cb: (p: string[]) => void) => {
      h.drop = cb;
      return () => {};
    },
  },
}));

import { App } from "./App";
import { setLang } from "./i18n";

afterEach(() => {
  cleanup();
  setLang("vi");
});

const selected = () =>
  screen
    .getAllByRole("tab")
    .find((t) => t.getAttribute("aria-selected") === "true")?.textContent;

it("tabs_follow_language_loaded_later", async () => {
  render(<App />);
  await waitFor(() => expect(selected()).toBe("Scene"));
});

it("drop_works_from_any_tab_and_switches_to_plugins", async () => {
  render(<App />);
  await screen.findByText("Desk");
  await act(async () => h.drop(["C:/a.png"]));
  expect(selected()).toBe("Plugins");
  // Tab kia chỉ ẩn, không bị dựng lại: form đang sửa không mất.
  expect(screen.getByText("Desk").closest("section")!.hidden).toBe(true);
  fireEvent.click(screen.getAllByRole("tab")[0]!);
  expect(selected()).toBe("Scene");
});
