// Cửa duy nhất để settings gọi Rust (luật `settings-via-client`). Lỗi luôn là `UiError`.
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  commands,
  type AddedImagesDto,
  type AppErrorCode,
  type BackupPreviewDto,
  type BackupStatusDto_Serialize,
  type CapabilityDto,
  type GlobalDto,
  type GlobalPatchDto,
  type ImportDoneDto_Serialize,
  type ImportPreviewDto_Serialize,
  type InnerPackageDto,
  type InstanceDto_Serialize,
  type LayoutDto,
  type LogLine,
  type PluginDto_Serialize,
  type RestoreOutcomeDto,
  type SceneBookDto_Serialize,
  type SettingDefDto_Serialize,
  type SettingKindDto_Serialize,
  type SignalDescriptorDto_Serialize,
} from "../../shared/bindings";
import { getLang, t, type Lang } from "../i18n";

export type SceneBook = SceneBookDto_Serialize;
export type Instance = InstanceDto_Serialize;
export type Plugin = PluginDto_Serialize;
export type SettingDef = SettingDefDto_Serialize;
export type SettingKind = SettingKindDto_Serialize;
export type Capability = CapabilityDto;
export type ImportPreview = ImportPreviewDto_Serialize;
export type InnerPackage = InnerPackageDto;
export type ImportDone = ImportDoneDto_Serialize;
export type Signal = SignalDescriptorDto_Serialize;
export type Layout = LayoutDto;
export type BackupPreview = BackupPreviewDto;
export type BackupStatus = BackupStatusDto_Serialize;
export type RestoreOutcome = RestoreOutcomeDto;
export type AddedImages = AddedImagesDto;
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

/**
 * Hỏi nơi lưu rồi ghi; `false` khi người dùng hủy. Chờ các lệnh ghi trước xong để file có
 * giá trị vừa sửa.
 */
async function saveZip(
  fileName: string,
  write: (dest: string) => Promise<unknown>,
): Promise<boolean> {
  const dest = await save({ defaultPath: fileName, filters: ZIP_FILTER });
  if (dest) await serial(() => call(write(dest)));
  return dest !== null;
}

/** Mở hộp thoại chọn một file zip; `null` khi người dùng hủy. */
async function pickZip(): Promise<string | null> {
  const path = await open({
    multiple: false,
    directory: false,
    filters: ZIP_FILTER,
  });
  return typeof path === "string" ? path : null;
}

/** Danh sách đuôi lấy từ Rust (một nguồn với phần kiểm khi nhận ảnh). */
const imageFilter = async () => [
  { name: "Image", extensions: await call(commands.imageExtensions()) },
];

function onChanged(cb: () => void): () => void {
  const offs = [listen("scene-changed", cb), listen("catalog-changed", cb)];
  return () => {
    for (const p of offs) void p.then((off) => off());
  };
}

/** Cảnh và các plugin trong cảnh; test thay bằng bản giả. */
export interface ScenesApi {
  getSceneBook(): Promise<SceneBook>;
  listPlugins(): Promise<Plugin[]>;
  listSystemFonts(): Promise<string[]>;
  addInstance(pluginId: string): Promise<string>;
  removeInstance(id: string): Promise<void>;
  /** Đưa mọi tùy chỉnh về mặc định. */
  resetInstanceValues(id: string): Promise<void>;
  /** Hoàn tác `removeInstance` hoặc `resetInstanceValues` vừa làm. */
  undoInstanceChange(id: string): Promise<void>;
  setInstanceEnabled(id: string, enabled: boolean): Promise<void>;
  updateInstanceValues(id: string, patch: Values): Promise<void>;
  /** Mở hộp thoại chọn ảnh; người dùng hủy thì không làm gì. */
  pickAndSetImage(id: string, key: string): Promise<void>;
  /** Mở hộp thoại chọn một hay nhiều ảnh; rỗng khi người dùng hủy. */
  pickImages(): Promise<string[]>;
  /** Mỗi ảnh thành một bản riêng của plugin mà `id` đang dùng, trong cùng cảnh. */
  addImages(id: string, paths: string[]): Promise<AddedImages>;
  /** Hỏi nơi lưu rồi đóng gói plugin kèm tùy chỉnh của instance; `false` khi hủy. */
  exportInstance(id: string, fileName: string): Promise<boolean>;
  /** Thứ tự lớp mới, phần tử cuối nằm trên cùng. */
  reorderInstances(ids: string[]): Promise<void>;
  setInstanceLayout(id: string, layout: Layout): Promise<void>;
  setInstanceOpacity(id: string, opacity: number): Promise<void>;
  setInstanceInteractive(id: string, interactive: boolean): Promise<void>;
  setInstanceSound(id: string, sound: boolean): Promise<void>;
  retryInstance(id: string): Promise<void>;
  /** Overlay vẽ viền quanh instance này; `null` là bỏ viền. */
  highlightInstance(id: string | null): Promise<void>;
  /** Trả id cảnh mới; chưa chuyển sang cảnh đó. */
  createScene(name: string): Promise<string>;
  renameScene(id: string, name: string): Promise<void>;
  /** `data:` URL nhỏ, hoặc `null` để bỏ ảnh. */
  setSceneAvatar(id: string, avatar: string | null): Promise<void>;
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
  resetInstanceValues: (id) => write(() => commands.resetInstanceValues(id)),
  undoInstanceChange: (id) => write(() => commands.undoInstanceChange(id)),
  setInstanceEnabled: async (id, enabled) => {
    await serial(() => call(commands.setInstanceEnabled(id, enabled)));
  },
  updateInstanceValues: async (id, patch) => {
    await serial(() => call(commands.updateInstanceValues(id, patch)));
  },
  pickAndSetImage: async (id, key) => {
    const path = await open({
      multiple: false,
      directory: false,
      filters: await imageFilter(),
    });
    if (typeof path !== "string") return;
    await serial(() => call(commands.setInstanceImage(id, key, path)));
  },
  pickImages: async () =>
    (await open({
      multiple: true,
      directory: false,
      filters: await imageFilter(),
    })) ?? [],
  addImages: (id, paths) => serial(() => call(commands.addImages(id, paths))),
  exportInstance: (id, fileName) =>
    saveZip(fileName, (dest) => commands.exportInstance(id, dest)),
  reorderInstances: (ids) => write(() => commands.reorderInstances(ids)),
  setInstanceLayout: (id, l) => write(() => commands.setInstanceLayout(id, l)),
  setInstanceOpacity: (id, o) =>
    write(() => commands.setInstanceOpacity(id, o)),
  setInstanceInteractive: (id, v) =>
    write(() => commands.setInstanceInteractive(id, v)),
  setInstanceSound: (id, v) => write(() => commands.setInstanceSound(id, v)),
  retryInstance: (id) => write(() => commands.retryInstance(id)),
  highlightInstance: async (id) => {
    await call(commands.highlightInstance(id));
  },
  createScene: (name) => serial(() => call(commands.createScene(name))),
  renameScene: (id, name) => write(() => commands.renameScene(id, name)),
  setSceneAvatar: (id, avatar) =>
    write(() => commands.setSceneAvatar(id, avatar)),
  deleteScene: (id) => write(() => commands.deleteScene(id)),
  setActiveScene: (id) => write(() => commands.setActiveScene(id)),
  onChanged,
};

/** Cài đặt chung; đọc thì lấy từ `SceneBook.global`. */
export interface GlobalApi {
  /** Chỉ đổi các mục có trong `patch`. */
  updateGlobal(patch: GlobalPatch): Promise<void>;
}

export const tauriGlobalApi: GlobalApi = {
  updateGlobal: (patch) => write(() => commands.updateGlobal(patch)),
};

/** Những gì mục Viết plugin cần; test thay bằng bản giả. */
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

/** Cài, gỡ, chia sẻ plugin; test thay bằng bản giả. */
export interface PluginsApi {
  listSignals(): Promise<Signal[]>;
  /** Mở hộp thoại chọn một hay nhiều file zip; rỗng khi người dùng hủy. */
  pickPackages(): Promise<string[]>;
  /** Các gói plugin nằm trong file zip này; rỗng khi nó chính là một gói plugin. */
  listInnerPackages(path: string): Promise<InnerPackage[]>;
  /** `inner`: gói nằm trong `path`, theo `listInnerPackages`. */
  previewImport(path: string, inner: number | null): Promise<ImportPreview>;
  /** Cài gói đã xem trước; `addToScene` thì thêm luôn vào cảnh đang dùng. */
  confirmImport(previewId: string, addToScene: boolean): Promise<ImportDone>;
  cancelImport(previewId: string): Promise<void>;
  /** `eraseData`: xóa luôn những gì plugin đã lưu. */
  removePlugin(id: string, eraseData: boolean): Promise<void>;
  /** Hỏi nơi lưu rồi đóng gói plugin; `false` khi hủy. */
  exportPlugin(id: string, fileName: string): Promise<boolean>;
  /** Gọi `cb` với đường dẫn các file được thả vào cửa sổ. Trả hàm hủy. */
  onFilesDropped(cb: (paths: string[]) => void): () => void;
}

export const tauriPluginsApi: PluginsApi = {
  listSignals: () => call(commands.listSignalDescriptors()),
  pickPackages: async () =>
    (await open({ multiple: true, directory: false, filters: ZIP_FILTER })) ??
    [],
  listInnerPackages: (path) => call(commands.listInnerPackages(path)),
  previewImport: (path, inner) => call(commands.previewImport(path, inner)),
  confirmImport: (id, addToScene) =>
    serial(() => call(commands.confirmImport(id, addToScene))),
  cancelImport: (id) => call(commands.cancelImport(id)),
  removePlugin: (id, eraseData) =>
    write(() => commands.removePlugin(id, eraseData)),
  exportPlugin: (id, fileName) =>
    saveZip(fileName, (dest) => commands.exportPlugin(id, dest)),
  onFilesDropped: (cb) => {
    const off = getCurrentWebview().onDragDropEvent((e) => {
      if (e.payload.type === "drop") cb(e.payload.paths);
    });
    return () => void off.then((f) => f());
  },
};

/** Sao lưu và khôi phục; test thay bằng bản giả. */
export interface BackupApi {
  getStatus(): Promise<BackupStatus>;
  /** Kết quả của lần khôi phục vừa làm app khởi động lại; chỉ trả một lần. */
  takeOutcome(): Promise<RestoreOutcome | null>;
  /** Hỏi nơi lưu rồi ghi file sao lưu; `false` khi hủy. */
  create(fileName: string): Promise<boolean>;
  /** Mở hộp thoại chọn file sao lưu; `null` khi người dùng hủy. */
  pick(): Promise<string | null>;
  preview(path: string): Promise<BackupPreview>;
  cancelPreview(previewId: string): Promise<void>;
  /** Thay mọi dữ liệu rồi khởi động lại app. */
  restore(previewId: string): Promise<void>;
  /** Quay về dữ liệu trước lần khôi phục gần nhất rồi khởi động lại app. */
  goBack(): Promise<void>;
}

export const tauriBackupApi: BackupApi = {
  getStatus: () => call(commands.getBackupStatus()),
  takeOutcome: () => call(commands.takeRestoreOutcome()),
  create: (fileName) =>
    saveZip(fileName, (dest) => commands.createBackup(dest)),
  pick: pickZip,
  preview: (path) => call(commands.previewBackup(path)),
  cancelPreview: (id) => call(commands.cancelBackupPreview(id)),
  restore: (id) => write(() => commands.restoreBackup(id)),
  goBack: () => write(() => commands.undoRestore()),
};

/** Mọi thứ cửa sổ cài đặt gọi được. */
export interface SettingsApi {
  scenes: ScenesApi;
  plugins: PluginsApi;
  global: GlobalApi;
  backup: BackupApi;
  dev: DevApi;
  window: WindowApi;
}

/** Chính cửa sổ cài đặt: nó tự vẽ thanh tiêu đề. */
export interface WindowApi {
  minimize(): Promise<void>;
  toggleMaximize(): Promise<void>;
  isMaximized(): Promise<boolean>;
  close(): Promise<void>;
}

export const tauriWindowApi: WindowApi = {
  minimize: () => getCurrentWindow().minimize(),
  toggleMaximize: () => getCurrentWindow().toggleMaximize(),
  isMaximized: () => getCurrentWindow().isMaximized(),
  close: () => getCurrentWindow().close(),
};

export const tauriApi: SettingsApi = {
  scenes: tauriScenesApi,
  plugins: tauriPluginsApi,
  global: tauriGlobalApi,
  backup: tauriBackupApi,
  dev: tauriDevApi,
  window: tauriWindowApi,
};
