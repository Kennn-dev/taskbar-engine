// Cửa duy nhất để settings gọi Rust (luật `settings-via-client`). Lỗi luôn là `UiError`.
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import {
  commands,
  type AppErrorCode,
  type InstanceDto,
  type PluginDto_Serialize,
  type SceneBookDto,
  type SettingDefDto_Serialize,
  type SettingKindDto_Serialize,
} from "../../shared/bindings";
import { getLang, t, type Lang } from "../i18n";

export type SceneBook = SceneBookDto;
export type Instance = InstanceDto;
export type Plugin = PluginDto_Serialize;
export type SettingDef = SettingDefDto_Serialize;
export type SettingKind = SettingKindDto_Serialize;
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
  onChanged: (cb) => {
    const offs = [listen("scene-changed", cb), listen("catalog-changed", cb)];
    return () => {
      for (const p of offs) void p.then((off) => off());
    };
  },
};
