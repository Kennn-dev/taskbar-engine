// Cửa duy nhất để settings gọi Rust (luật `settings-via-client`). Lỗi luôn là `UiError`.
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  commands,
  type AppErrorCode,
  type CapabilityDto,
  type GlobalDto,
  type GlobalPatchDto,
  type ImportDoneDto_Serialize,
  type ImportPreviewDto_Serialize,
  type InstanceDto,
  type LayoutDto,
  type LogLine,
  type PluginDto_Serialize,
  type SceneBookDto,
  type SettingDefDto_Serialize,
  type SettingKindDto_Serialize,
  type SignalDescriptorDto_Serialize,
} from "../../shared/bindings";
import { getLang, t, type Lang } from "../i18n";

export type SceneBook = SceneBookDto;
export type Instance = InstanceDto;
export type Plugin = PluginDto_Serialize;
export type SettingDef = SettingDefDto_Serialize;
export type SettingKind = SettingKindDto_Serialize;
export type Capability = CapabilityDto;
export type ImportPreview = ImportPreviewDto_Serialize;
export type ImportDone = ImportDoneDto_Serialize;
export type Signal = SignalDescriptorDto_Serialize;
export type Layout = LayoutDto;
export type { LogLine };
export type GlobalSettings = GlobalDto;
export type GlobalPatch = Partial<GlobalPatchDto>;
export type Values = Record<string, unknown>;

export class UiError extends Error {
  constructor(
    readonly code: AppErrorCode | "Unknown",
    message: string,
  ) {
    super(message);
    this.name = "UiError";
  }
}

function isAppError(
  e: unknown,
): e is { code: AppErrorCode; detail: string | null } {
  return (
    typeof e === "object" &&
    e !== null &&
    typeof (e as { code?: unknown }).code === "string"
  );
}

/** Đổi lỗi từ Rust (hoặc lỗi lạ) thành câu người dùng đọc được. */
export function toUiError(e: unknown, lang: Lang = getLang()): UiError {
  if (e instanceof UiError) return e;
  if (isAppError(e)) {
    const msg = t(`error.${e.code}`, lang);
    if (msg !== `error.${e.code}`) return new UiError(e.code, msg);
  }
  console.error("lỗi không rõ từ Rust", e);
  return new UiError("Unknown", t("error.Unknown", lang));
}

async function call<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    throw toUiError(e);
  }
}

let writeTail: Promise<unknown> = Promise.resolve();

/**
 * Lệnh ghi chạy trên thread pool phía Rust nên không giữ thứ tự gọi. Gửi nối tiếp
 * ở đây để lần gõ sau không bị lần gõ trước ghi đè (review M1 vòng 2).
 */
function serial<T>(op: () => Promise<T>): Promise<T> {
  const run = writeTail.then(op, op);
  writeTail = run.catch(() => undefined);
  return run;
}

async function write(op: () => Promise<unknown>): Promise<void> {
  await serial(() => call(op()));
}

const ZIP_FILTER = [{ name: "Zip", extensions: ["zip"] }];

/** Hỏi nơi lưu rồi ghi. Chờ các lệnh ghi trước xong để gói có giá trị vừa sửa. */
async function saveZip(
  fileName: string,
  write: (dest: string) => Promise<unknown>,
): Promise<void> {
  const dest = await save({ defaultPath: fileName, filters: ZIP_FILTER });
  if (dest) await serial(() => call(write(dest)));
}

function onChanged(cb: () => void): () => void {
  const offs = [listen("scene-changed", cb), listen("catalog-changed", cb)];
  return () => {
    for (const p of offs) void p.then((off) => off());
  };
}

/** Những gì tab Cảnh cần; test thay bằng bản giả. */
export interface ScenesApi {
  getSceneBook(): Promise<SceneBook>;
  listPlugins(): Promise<Plugin[]>;
  listSystemFonts(): Promise<string[]>;
  addInstance(pluginId: string): Promise<string>;
  removeInstance(id: string): Promise<void>;
  setInstanceEnabled(id: string, enabled: boolean): Promise<void>;
  updateInstanceValues(id: string, patch: Values): Promise<void>;
  /** Mở hộp thoại chọn ảnh; người dùng hủy thì không làm gì. */
  pickAndSetImage(id: string, key: string): Promise<void>;
  /** Hỏi nơi lưu rồi đóng gói plugin kèm cấu hình của instance; hủy thì không làm gì. */
  exportInstance(id: string, fileName: string): Promise<void>;
  /** Thứ tự lớp mới, phần tử cuối nằm trên cùng. */
  reorderInstances(ids: string[]): Promise<void>;
  setInstanceLayout(id: string, layout: Layout): Promise<void>;
  setInstanceOpacity(id: string, opacity: number): Promise<void>;
  setInstanceInteractive(id: string, interactive: boolean): Promise<void>;
  retryInstance(id: string): Promise<void>;
  /** Overlay vẽ viền quanh instance này; `null` là bỏ viền. */
  highlightInstance(id: string | null): Promise<void>;
  /** Trả id cảnh mới; chưa chuyển sang cảnh đó. */
  createScene(name: string): Promise<string>;
  renameScene(id: string, name: string): Promise<void>;
  deleteScene(id: string): Promise<void>;
  setActiveScene(id: string): Promise<void>;
  /** Gọi `cb` khi cảnh hoặc catalog đổi. Trả hàm hủy. */
  onChanged(cb: () => void): () => void;
}

export const tauriScenesApi: ScenesApi = {
  getSceneBook: () => call(commands.getSceneBook()),
  listPlugins: () => call(commands.listPlugins()),
  listSystemFonts: () => call(commands.listSystemFonts()),
  addInstance: (pluginId) => serial(() => call(commands.addInstance(pluginId))),
  removeInstance: async (id) => {
    await serial(() => call(commands.removeInstance(id)));
  },
  setInstanceEnabled: async (id, enabled) => {
    await serial(() => call(commands.setInstanceEnabled(id, enabled)));
  },
  updateInstanceValues: async (id, patch) => {
    await serial(() => call(commands.updateInstanceValues(id, patch)));
  },
  pickAndSetImage: async (id, key) => {
    // Danh sách đuôi lấy từ Rust (một nguồn với phần kiểm ở `set_instance_image`).
    const extensions = await call(commands.imageExtensions());
    const path = await open({
      multiple: false,
      directory: false,
      filters: [{ name: "Image", extensions }],
    });
    if (typeof path !== "string") return;
    await serial(() => call(commands.setInstanceImage(id, key, path)));
  },
  exportInstance: (id, fileName) =>
    saveZip(fileName, (dest) => commands.exportInstance(id, dest)),
  reorderInstances: (ids) => write(() => commands.reorderInstances(ids)),
  setInstanceLayout: (id, l) => write(() => commands.setInstanceLayout(id, l)),
  setInstanceOpacity: (id, o) =>
    write(() => commands.setInstanceOpacity(id, o)),
  setInstanceInteractive: (id, v) =>
    write(() => commands.setInstanceInteractive(id, v)),
  retryInstance: (id) => write(() => commands.retryInstance(id)),
  highlightInstance: async (id) => {
    await call(commands.highlightInstance(id));
  },
  createScene: (name) => serial(() => call(commands.createScene(name))),
  renameScene: (id, name) => write(() => commands.renameScene(id, name)),
  deleteScene: (id) => write(() => commands.deleteScene(id)),
  setActiveScene: (id) => write(() => commands.setActiveScene(id)),
  onChanged,
};

/** Những gì tab Cài đặt chung cần; test thay bằng bản giả. */
export interface GlobalApi {
  getGlobal(): Promise<GlobalSettings>;
  /** Chỉ đổi các mục có trong `patch`. */
  updateGlobal(patch: GlobalPatch): Promise<void>;
  onChanged(cb: () => void): () => void;
}

export const tauriGlobalApi: GlobalApi = {
  getGlobal: async () => (await call(commands.getSceneBook())).global,
  updateGlobal: (patch) => write(() => commands.updateGlobal(patch)),
  onChanged,
};

/** Những gì tab Dev cần; test thay bằng bản giả. */
export interface DevApi {
  getSceneBook(): Promise<SceneBook>;
  listPlugins(): Promise<Plugin[]>;
  /** Mở hộp thoại chọn thư mục; `null` khi người dùng hủy. */
  pickFolder(): Promise<string | null>;
  /** Trả id plugin. */
  loadDevPlugin(path: string): Promise<string>;
  /** Dòng mới nhất nằm cuối; `null` là log của cả app. */
  readRecentLogs(instanceId: string | null): Promise<LogLine[]>;
  openLogFolder(): Promise<void>;
  openOverlayDevtools(): Promise<void>;
  copyText(text: string): Promise<void>;
  onChanged(cb: () => void): () => void;
}

export const tauriDevApi: DevApi = {
  getSceneBook: () => call(commands.getSceneBook()),
  listPlugins: () => call(commands.listPlugins()),
  pickFolder: async () => {
    const path = await open({ multiple: false, directory: true });
    return typeof path === "string" ? path : null;
  },
  loadDevPlugin: (path) => serial(() => call(commands.loadDevPlugin(path))),
  readRecentLogs: (id) => call(commands.readRecentLogs(id)),
  openLogFolder: async () => {
    await call(commands.openLogFolder());
  },
  openOverlayDevtools: async () => {
    await call(commands.openOverlayDevtools());
  },
  copyText: (text) => call(navigator.clipboard.writeText(text)),
  onChanged,
};

/** Những gì tab Plugin cần; test thay bằng bản giả. */
export interface PluginsApi {
  getLanguage(): Promise<Lang>;
  listPlugins(): Promise<Plugin[]>;
  listSignals(): Promise<Signal[]>;
  /** Mở hộp thoại chọn file zip; `null` khi người dùng hủy. */
  pickPackage(): Promise<string | null>;
  previewImport(path: string): Promise<ImportPreview>;
  confirmImport(previewId: string): Promise<ImportDone>;
  cancelImport(previewId: string): Promise<void>;
  removePlugin(id: string): Promise<void>;
  /** Số instance (mọi cảnh) đang dùng plugin. */
  countInstances(id: string): Promise<number>;
  /** Hỏi nơi lưu rồi đóng gói plugin; hủy thì không làm gì. */
  exportPlugin(id: string, fileName: string): Promise<void>;
  onChanged(cb: () => void): () => void;
  /** Gọi `cb` với đường dẫn các file được thả vào cửa sổ. Trả hàm hủy. */
  onFilesDropped(cb: (paths: string[]) => void): () => void;
}

export const tauriPluginsApi: PluginsApi = {
  getLanguage: async () =>
    (await call(commands.getSceneBook())).language === "en" ? "en" : "vi",
  listPlugins: () => call(commands.listPlugins()),
  listSignals: () => call(commands.listSignalDescriptors()),
  pickPackage: async () => {
    const path = await open({
      multiple: false,
      directory: false,
      filters: ZIP_FILTER,
    });
    return typeof path === "string" ? path : null;
  },
  previewImport: (path) => call(commands.previewImport(path)),
  confirmImport: (id) => serial(() => call(commands.confirmImport(id))),
  cancelImport: (id) => call(commands.cancelImport(id)),
  removePlugin: async (id) => {
    await serial(() => call(commands.removePlugin(id)));
  },
  countInstances: (id) => call(commands.countPluginInstances(id)),
  exportPlugin: (id, fileName) =>
    saveZip(fileName, (dest) => commands.exportPlugin(id, dest)),
  onChanged,
  onFilesDropped: (cb) => {
    const off = getCurrentWebview().onDragDropEvent((e) => {
      if (e.payload.type === "drop") cb(e.payload.paths);
    });
    return () => void off.then((f) => f());
  },
};
