// Bản giả của mọi lệnh Rust cho test giao diện: giữ một cảnh trong bộ nhớ.
import { vi } from "vitest";
import type {
  BackupApi,
  DevApi,
  GlobalApi,
  ImportPreview,
  Instance,
  Plugin,
  PluginsApi,
  SceneBook,
  ScenesApi,
  SettingsApi,
  WindowApi,
} from "../api/client";

export const debug: Plugin = {
  id: "dev.debug",
  name: { vi: "Gỡ lỗi", en: "Debug" },
  author: "Nhat",
  description: { vi: "Để thử.", en: "For testing." },
  icon: null,
  capabilities: [],
  hidesBuiltin: false,
  version: "0.1.0",
  source: "installed",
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

export const preview: ImportPreview = {
  previewId: "preview-1",
  pluginId: "nhat.snow",
  name: { vi: "Tuyết", en: "Snow" },
  author: "Nhat",
  version: "1.1.0",
  currentVersion: null,
  description: null,
  icon: null,
  capabilities: [
    { kind: "signal", name: "audio" },
    { kind: "signal", name: "la.lung" },
    { kind: "network", host: "api.example.com" },
    { kind: "interactive" },
  ],
  newCapabilities: [],
  hasPreset: false,
  setupOnly: false,
};

const instance = (n: number): Instance => ({
  id: `i${n}`,
  label: null,
  pluginId: debug.id,
  enabled: true,
  interactive: true,
  sound: true,
  layout: { kind: "full", heightRatio: 1.5 },
  opacity: 1,
  status: "ok",
  values: { on: true },
});

/** Cảnh "Mặc định" có `n` instance của plugin `debug`. */
export function bookOf(n: number): SceneBook {
  return {
    activeSceneId: "s",
    activeSceneName: "Mặc định",
    language: "vi",
    scenes: [{ id: "s", name: "Mặc định", avatar: null, pluginIds: Array(n).fill(debug.id) }],
    tooMany: false,
    firstRun: false,
    global: {
      overflowMode: "auto",
      overflowMaxRatio: 1.5,
      pauseOnBattery: true,
      autostart: false,
      language: "vi",
      enabled: true,
      allowClicks: true,
      allowSound: true,
    },
    instances: Array.from({ length: n }, (_, i) => instance(i)),
  };
}

export interface Fake {
  api: {
    scenes: ScenesApi;
    plugins: PluginsApi;
    global: GlobalApi;
    backup: BackupApi;
    dev: DevApi;
    window: WindowApi;
  };
  /** Dữ liệu "phía Rust"; sửa rồi gọi `changed()` để giao diện tải lại. */
  book: SceneBook;
  plugins: Plugin[];
  changed(): void;
  drop(paths: string[]): void;
}

export function fake(n = 0): Fake {
  const listeners = new Set<() => void>();
  const onChanged = (cb: () => void) => {
    listeners.add(cb);
    return () => void listeners.delete(cb);
  };
  let onDrop = (_: string[]) => {};
  let added = 0;
  const nothing = () => vi.fn(async () => {});
  const f: Fake = {
    book: bookOf(n),
    plugins: [debug],
    changed: () => listeners.forEach((cb) => cb()),
    drop: (paths) => onDrop(paths),
    api: {
      scenes: {
        getSceneBook: vi.fn(async () => structuredClone(f.book)),
        listPlugins: vi.fn(async () => f.plugins),
        listSystemFonts: vi.fn(async () => ["Arial"]),
        addInstance: vi.fn(async (pluginId) => {
          const inst = { ...instance(0), id: `new${++added}`, pluginId };
          f.book.instances.push(inst);
          return inst.id;
        }),
        removeInstance: vi.fn(async (id) => {
          f.book.instances = f.book.instances.filter((i) => i.id !== id);
        }),
        resetInstanceValues: nothing(),
        undoInstanceChange: nothing(),
        setInstanceEnabled: nothing(),
        updateInstanceValues: nothing(),
        pickAndSetImage: nothing(),
        pickImages: vi.fn(async () => ["C:/mèo.gif", "C:/chó.png"]),
        addImages: vi.fn(async (id: string, paths: string[]) => {
          const { pluginId } = f.book.instances.find((i) => i.id === id)!;
          const ids = paths.map((path: string) => {
            const label = path.slice(3, -4);
            const inst = { ...instance(0), id: `img-${label}`, label, pluginId };
            f.book.instances.push(inst);
            return inst.id;
          });
          return { ids, failed: [] };
        }),
        exportInstance: vi.fn(async () => true),
        reorderInstances: nothing(),
        setInstanceLayout: nothing(),
        setInstanceOpacity: nothing(),
        setInstanceInteractive: nothing(),
        setInstanceSound: nothing(),
        retryInstance: nothing(),
        highlightInstance: nothing(),
        createScene: vi.fn(async (name) => {
          f.book.scenes.push({ id: "new", name, avatar: null, pluginIds: [] });
          return "new";
        }),
        renameScene: nothing(),
        setSceneAvatar: vi.fn(async (id, avatar) => {
          f.book.scenes.find((s) => s.id === id)!.avatar = avatar;
        }),
        deleteScene: nothing(),
        setActiveScene: vi.fn(async (id) => {
          f.book.activeSceneId = id;
          f.book.activeSceneName = f.book.scenes.find((s) => s.id === id)!.name;
        }),
        onChanged,
      },
      plugins: {
        listSignals: vi.fn(async () => [
          {
            name: "audio",
            permissionLabel: { vi: "Nghe mức âm thanh", en: "Hear audio" },
            maxRateHz: 60,
          },
        ]),
        pickPackages: vi.fn(async () => ["C:\\Tải về\\a.zip"]),
        listInnerPackages: vi.fn(async () => []),
        previewImport: vi.fn(async () => preview),
        confirmImport: vi.fn(async () => ({
          pluginId: preview.pluginId,
          instanceId: null,
          addFailed: false,
        })),
        cancelImport: nothing(),
        removePlugin: nothing(),
        exportPlugin: vi.fn(async () => true),
        onFilesDropped: (cb) => {
          onDrop = cb;
          return () => {};
        },
      },
      global: {
        updateGlobal: vi.fn(async (patch) => {
          Object.assign(f.book.global, patch);
          f.book.language = f.book.global.language;
        }),
      },
      backup: {
        getStatus: vi.fn(async () => ({ lastBackupMs: null, canGoBack: false })),
        takeOutcome: vi.fn(async () => null),
        create: vi.fn(async () => true),
        pick: vi.fn(async () => "D:/binh-dan.zip"),
        preview: vi.fn(async () => ({
          previewId: "b1",
          createdMs: new Date(2026, 11, 24, 9, 30).getTime(),
          scenes: 3,
          plugins: 2,
        })),
        cancelPreview: nothing(),
        restore: nothing(),
        goBack: nothing(),
      },
      window: {
        minimize: nothing(),
        toggleMaximize: nothing(),
        isMaximized: vi.fn(async () => false),
        close: nothing(),
      },
      dev: {
        getSceneBook: vi.fn(async () => structuredClone(f.book)),
        listPlugins: vi.fn(async () => f.plugins),
        pickFolder: vi.fn(async () => "C:/p"),
        loadDevPlugin: vi.fn(async () => "dev.a"),
        readRecentLogs: vi.fn(async () => []),
        openLogFolder: nothing(),
        openOverlayDevtools: nothing(),
        copyText: nothing(),
        onChanged,
      },
    } satisfies SettingsApi,
  };
  return f;
}
