// Chuỗi hiển thị của cửa sổ cài đặt (vi, en). Lỗi dịch theo `code` của AppError.
import type { AppErrorCode } from "../shared/bindings";

export type Lang = "vi" | "en";

type Dict = Record<string, string>;

const errors: Record<AppErrorCode | "Unknown", [string, string]> = {
  ZipUnsafePath: [
    "Gói plugin chứa đường dẫn không an toàn.",
    "The plugin package contains an unsafe path.",
  ],
  ZipTooLarge: [
    "Gói plugin quá lớn (tối đa 50 MB sau giải nén).",
    "The plugin package is too large (50 MB max when extracted).",
  ],
  ZipTooManyFiles: [
    "Gói plugin có quá nhiều file (tối đa 5 000).",
    "The plugin package has too many files (5,000 max).",
  ],
  ZipInvalid: [
    "File này không phải gói zip, hoặc đã bị hỏng.",
    "This file is not a zip package, or it is damaged.",
  ],
  ManifestNotAtRoot: [
    "Không thấy manifest.json ở gốc file zip.",
    "manifest.json is not at the root of the zip.",
  ],
  ManifestInvalid: ["manifest.json không hợp lệ.", "manifest.json is invalid."],
  PluginNeedsNewerApp: [
    "Plugin này cần bản app mới hơn.",
    "This plugin needs a newer version of the app.",
  ],
  VersionNotHigher: [
    "Bản này không mới hơn bản đã cài.",
    "This version is not newer than the installed one.",
  ],
  PluginNotFound: ["Không tìm thấy plugin.", "Plugin not found."],
  PluginBuiltin: [
    "Plugin này đi kèm app nên không gỡ được. Bạn có thể tắt hoặc bỏ nó khỏi cảnh.",
    "This plugin comes with the app and cannot be removed. You can turn it off or take it out of the scene.",
  ],
  PluginIdConflict: [
    "Đã có plugin cùng id (bản cài hoặc thư mục dev). Hãy gỡ nó trước.",
    "A plugin with the same id (installed or dev folder) already exists. Remove it first.",
  ],
  PreviewNotFound: [
    "Phiên cài đặt đã hết hạn, hãy chọn lại file.",
    "The import session expired, please pick the file again.",
  ],
  SceneNotFound: ["Không tìm thấy cảnh.", "Scene not found."],
  InstanceNotFound: [
    "Không tìm thấy plugin trên cảnh.",
    "Plugin instance not found in the scene.",
  ],
  InvalidValue: ["Giá trị không hợp lệ.", "Invalid value."],
  LastSceneCannotBeDeleted: [
    "Không thể xóa cảnh cuối cùng.",
    "The last scene cannot be deleted.",
  ],
  StorageQuotaExceeded: [
    "Plugin đã dùng hết dung lượng lưu trữ.",
    "The plugin ran out of storage space.",
  ],
  OriginPoolExhausted: [
    "Đã chạy quá nhiều plugin khác nhau, hãy khởi động lại app.",
    "Too many different plugins were loaded, please restart the app.",
  ],
  RendererKillFailed: [
    "Không dừng được plugin bị treo.",
    "Could not stop the hung plugin.",
  ],
  Io: ["Lỗi đọc hoặc ghi file.", "File read or write error."],
  FileTooLarge: [
    "File quá lớn (ảnh tối đa 20 MB).",
    "The file is too large (20 MB max for images).",
  ],
  AutostartFailed: [
    "Không đổi được việc khởi động cùng Windows.",
    "Could not change the start with Windows setting.",
  ],
  Unknown: ["Đã có lỗi không mong đợi.", "Something went wrong."],
};

const ui: Record<Lang, Dict> = {
  vi: {
    "scenes.title": "Cảnh",
    "scenes.add": "Thêm",
    "scenes.addPlaceholder": "Chọn plugin…",
    "scenes.empty": "Cảnh chưa có plugin nào.",
    "scenes.enabled": "Bật",
    "scenes.edit": "Tùy chỉnh",
    "scenes.remove": "Gỡ",
    "scenes.export": "Chia sẻ…",
    "scenes.missing": "Plugin không còn được cài. Cài lại ở tab Plugin để hiện lại.",
    "scenes.failed": "Plugin bị lỗi",
    "form.unsupported":
      "Bản app chưa hỗ trợ tùy chỉnh này (loại {type}); plugin dùng giá trị mặc định.",
    "form.pickImage": "Chọn ảnh…",
    "form.noImage": "(chưa có ảnh)",
    "form.close": "Đóng",
    "tab.scenes": "Cảnh",
    "tab.plugins": "Plugin",
    "plugins.title": "Plugin đã cài",
    "plugins.import": "Cài từ file zip…",
    "plugins.dropHint": "Hoặc kéo file zip thả vào cửa sổ này.",
    "plugins.dropZip": "Hãy thả một file .zip của plugin.",
    "plugins.busy": "Đang bận, hãy thả lại file sau khi việc này xong.",
    "plugins.presetFailed":
      "Đã cài plugin, nhưng không thêm được cấu hình kèm gói vào cảnh. Bạn có thể tự thêm plugin ở tab Cảnh.",
    "plugins.empty": "Chưa cài plugin nào.",
    "plugins.dev": "(thư mục dev)",
    "plugins.builtin": "(có sẵn)",
    "plugins.export": "Xuất zip…",
    "plugins.remove": "Gỡ",
    "plugins.removeAsk": "Gỡ plugin {name}?",
    "plugins.removeAffects":
      "{count} chỗ đang dùng plugin này trên các cảnh sẽ ngừng hiện. Cài lại plugin thì chúng hiện lại.",
    "plugins.version": "Phiên bản {version}",
    "plugins.updateFrom": "cập nhật từ {version}",
    "plugins.author": "Tác giả: {author}",
    "plugins.permissions": "Plugin này có thể:",
    "plugins.noPermissions": "Không cần quyền nào.",
    "plugins.network": "Kết nối tới: {host}",
    "plugins.interactive": "Nhận click và kéo chuột",
    "plugins.hasPreset":
      "Gói có kèm cấu hình. Cài xong, plugin được thêm vào cảnh đang chạy.",
    "plugins.install": "Cài đặt",
    "plugins.update": "Cập nhật",
    "scenes.startHint":
      "Plugin đang bật sẽ tự chạy mỗi lần mở app. Bỏ chọn thì nó không chạy.",
    "scenes.new": "Cảnh mới",
    "scenes.rename": "Đổi tên",
    "scenes.delete": "Xóa cảnh",
    "scenes.name": "Tên cảnh",
    "scenes.deleteAsk":
      "Xóa cảnh “{name}” cùng mọi tùy chỉnh trong đó? Không hoàn tác được.",
    "scenes.tooMany":
      "Cảnh đang bật hơn 8 plugin, máy có thể chậm. Nên tắt bớt.",
    "scenes.retry": "Chạy lại",
    "scenes.drag": "Kéo để đổi thứ tự lớp",
    "place.title": "Vị trí",
    "place.full": "Cả thanh taskbar",
    "place.region": "Một đoạn",
    "place.from": "Từ",
    "place.to": "Đến",
    "place.opacity": "Độ rõ",
    "place.interactive": "Cho phép click",
    "tab.global": "Cài đặt chung",
    "tab.dev": "Dev",
    "dev.load": "Nạp thư mục plugin…",
    "dev.loadHint":
      "Plugin chạy thẳng từ thư mục đó và tự tải lại khi bạn lưu file.",
    "dev.logs": "Log",
    "dev.allLogs": "Cả app",
    "dev.copy": "Copy log",
    "dev.copied": "Đã copy",
    "dev.openLogs": "Mở thư mục log",
    "dev.devtools": "Mở DevTools của overlay",
    "global.allowClicks": "Cho phép click vào plugin",
    "global.overflow": "Vẽ tràn lên trên taskbar",
    "global.overflow.auto": "Tự động (tắt khi có cửa sổ phóng to)",
    "global.overflow.always": "Luôn luôn",
    "global.overflow.never": "Không bao giờ",
    "global.ratio": "Chiều cao tối đa so với taskbar",
    "global.pauseOnBattery": "Tạm dừng khi dùng pin",
    "global.autostart": "Khởi động cùng Windows",
    "global.language": "Ngôn ngữ",
    save: "Lưu",
    cancel: "Hủy",
    loading: "Đang tải…",
  },
  en: {
    "scenes.title": "Scene",
    "scenes.add": "Add",
    "scenes.addPlaceholder": "Pick a plugin…",
    "scenes.empty": "This scene has no plugins yet.",
    "scenes.enabled": "On",
    "scenes.edit": "Customize",
    "scenes.remove": "Remove",
    "scenes.export": "Share…",
    "scenes.missing":
      "Plugin is no longer installed. Reinstall it in the Plugins tab to bring it back.",
    "scenes.failed": "Plugin failed",
    "form.unsupported":
      "This app version does not support this setting (type {type}); the plugin uses its default.",
    "form.pickImage": "Pick image…",
    "form.noImage": "(no image)",
    "form.close": "Close",
    "tab.scenes": "Scene",
    "tab.plugins": "Plugins",
    "plugins.title": "Installed plugins",
    "plugins.import": "Install from zip…",
    "plugins.dropHint": "Or drop a zip file onto this window.",
    "plugins.dropZip": "Drop a plugin .zip file.",
    "plugins.busy": "Busy. Drop the file again when this finishes.",
    "plugins.presetFailed":
      "The plugin is installed, but its bundled setup could not be added to the scene. You can add the plugin yourself in the Scene tab.",
    "plugins.empty": "No plugins installed yet.",
    "plugins.dev": "(dev folder)",
    "plugins.builtin": "(built-in)",
    "plugins.export": "Export zip…",
    "plugins.remove": "Remove",
    "plugins.removeAsk": "Remove plugin {name}?",
    "plugins.removeAffects":
      "{count} use(s) of this plugin across your scenes will stop showing. They come back if you reinstall it.",
    "plugins.version": "Version {version}",
    "plugins.updateFrom": "update from {version}",
    "plugins.author": "Author: {author}",
    "plugins.permissions": "This plugin can:",
    "plugins.noPermissions": "No permissions needed.",
    "plugins.network": "Connect to: {host}",
    "plugins.interactive": "Receive clicks and drags",
    "plugins.hasPreset":
      "The package carries a setup. After installing, the plugin is added to the active scene.",
    "plugins.install": "Install",
    "plugins.update": "Update",
    "scenes.startHint":
      "Plugins that are on start every time the app opens. Untick one to keep it off.",
    "scenes.new": "New scene",
    "scenes.rename": "Rename",
    "scenes.delete": "Delete scene",
    "scenes.name": "Scene name",
    "scenes.deleteAsk":
      "Delete the scene “{name}” and all its settings? This cannot be undone.",
    "scenes.tooMany":
      "More than 8 plugins are on in this scene, which may slow the computer. Consider turning some off.",
    "scenes.retry": "Run again",
    "scenes.drag": "Drag to change the layer order",
    "place.title": "Position",
    "place.full": "Whole taskbar",
    "place.region": "Part of it",
    "place.from": "From",
    "place.to": "To",
    "place.opacity": "Opacity",
    "place.interactive": "Allow clicks",
    "tab.global": "General",
    "tab.dev": "Dev",
    "dev.load": "Load plugin folder…",
    "dev.loadHint":
      "The plugin runs straight from that folder and reloads when you save a file.",
    "dev.logs": "Logs",
    "dev.allLogs": "Whole app",
    "dev.copy": "Copy logs",
    "dev.copied": "Copied",
    "dev.openLogs": "Open log folder",
    "dev.devtools": "Open overlay DevTools",
    "global.allowClicks": "Allow clicks on plugins",
    "global.overflow": "Draw above the taskbar",
    "global.overflow.auto": "Automatic (off when a window is maximized)",
    "global.overflow.always": "Always",
    "global.overflow.never": "Never",
    "global.ratio": "Maximum height relative to the taskbar",
    "global.pauseOnBattery": "Pause on battery",
    "global.autostart": "Start with Windows",
    "global.language": "Language",
    save: "Save",
    cancel: "Cancel",
    loading: "Loading…",
  },
};

let current: Lang = "vi";

const listeners = new Set<() => void>();

export function setLang(l: Lang): void {
  if (l === current) return;
  current = l;
  for (const cb of [...listeners]) cb();
}

/** Gọi `cb` khi ngôn ngữ đổi. Trả hàm hủy. */
export function onLangChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => void listeners.delete(cb);
}

export function getLang(): Lang {
  return current;
}

/** Dịch `key`; `error.<code>` lấy câu lỗi theo code. Thiếu thì trả lại `key`. */
export function t(
  key: string,
  lang: Lang = current,
  vars: Record<string, string> = {},
): string {
  let s: string | undefined;
  if (key.startsWith("error.")) {
    const pair = errors[key.slice(6) as AppErrorCode];
    s = pair ? pair[lang === "vi" ? 0 : 1] : undefined;
  } else {
    s = ui[lang][key];
  }
  if (s === undefined) return key;
  return s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? `{${k}}`);
}

/** Chọn chuỗi theo ngôn ngữ; thiếu thì lấy bản kia, cuối cùng là `fallback`. */
export function pick(
  text: { vi?: string | null; en?: string | null } | null | undefined,
  lang: Lang,
  fallback: string,
): string {
  if (!text) return fallback;
  const first = lang === "vi" ? text.vi : text.en;
  const second = lang === "vi" ? text.en : text.vi;
  return first || second || fallback;
}
