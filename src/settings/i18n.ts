// Chuỗi hiển thị của cửa sổ cài đặt (vi, en). Lỗi dịch theo `code` của AppError.
import type { AppErrorCode } from "../shared/bindings";

export type Lang = "vi" | "en";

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
    "Không thấy manifest.json ở gốc file zip. Có thể plugin đang nằm trong một thư mục con: hãy nén lại chính các file bên trong thư mục đó.",
    "manifest.json is not at the root of the zip. The plugin may be inside a subfolder: zip the files inside that folder instead.",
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
    "Plugin này đi kèm app nên không gỡ được. Bạn có thể tắt hoặc gỡ nó khỏi cảnh.",
    "This plugin comes with the app and cannot be uninstalled. You can turn it off or take it out of the scene.",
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
  BackupInvalid: [
    "File này không phải bản sao lưu của app, hoặc đã bị hỏng.",
    "This file is not a backup from this app, or it is damaged.",
  ],
  BackupNeedsNewerApp: [
    "Bản sao lưu này được tạo từ bản app mới hơn. Hãy cập nhật app rồi thử lại.",
    "This backup was made by a newer version of the app. Update the app and try again.",
  ],
  BackupTooLarge: [
    "Bản sao lưu quá lớn (tối đa 1 GB).",
    "The backup is too large (1 GB max).",
  ],
  NothingToUndo: [
    "Không hoàn tác được nữa vì đã có thay đổi khác.",
    "This can no longer be undone because something else changed.",
  ],
  EraseFailed: [
    "Đã gỡ plugin nhưng chưa xóa hết dữ liệu của nó. Cài lại rồi gỡ lần nữa để xóa nốt.",
    "The plugin was uninstalled, but some of its data could not be deleted. Install it again and uninstall it once more to finish.",
  ],
  TooManyPackages: [
    "File này chứa quá nhiều plugin (tối đa 100). Hãy giải nén rồi cài từng phần.",
    "This file holds too many plugins (100 max). Extract it and install them in parts.",
  ],
  Unknown: ["Đã có lỗi không mong đợi.", "Something went wrong."],
};

/** Mỗi khóa một dòng: tiếng Việt, tiếng Anh. */
const ui: Record<string, [string, string]> = {
  save: ["Lưu", "Save"],
  cancel: ["Hủy", "Cancel"],
  close: ["Đóng", "Close"],
  undo: ["Hoàn tác", "Undo"],
  loading: ["Đang tải…", "Loading…"],
  "notice.close": ["Đóng thông báo", "Dismiss"],
  "rail.label": ["Thư viện và các cảnh", "Library and scenes"],
  "rail.live": ["{name}, cảnh đang dùng", "{name}, scene in use"],
  "rail.switch": [
    "Đổi taskbar sang cảnh {name}",
    "Switch the taskbar to the scene {name}",
  ],
  "rail.new": ["Cảnh mới", "New scene"],
  "scene.live": ["Đang dùng trên taskbar", "In use on the taskbar"],
  "scene.off": ["Đang tắt hết", "Everything is off"],
  "scene.name": ["Tên cảnh", "Scene name"],
  "scene.numbered": ["Cảnh {n}", "Scene {n}"],
  "app.name": ["Bình Dân Engine Taskbar", "Bình Dân Engine Taskbar"],
  "window.minimize": ["Thu nhỏ", "Minimize"],
  "window.maximize": ["Phóng to", "Maximize"],
  "window.restore": ["Thu về cỡ cũ", "Restore size"],
  "scene.add": ["Thêm plugin", "Add a plugin"],
  "scene.addHere": ["Thêm plugin vào cảnh", "Add a plugin to this scene"],
  "scene.rename": ["Đổi tên cảnh", "Rename scene"],
  "scene.avatar": ["Đổi ảnh đại diện…", "Change picture…"],
  "scene.avatarRemove": ["Bỏ ảnh đại diện", "Remove picture"],
  "scene.avatarBad": [
    "Không đọc được ảnh này. Hãy thử file PNG hoặc JPG khác.",
    "This picture could not be read. Try another PNG or JPG file.",
  ],
  "scene.delete": ["Xóa cảnh…", "Delete scene…"],
  "scene.lastOne": ["Phải còn ít nhất một cảnh.", "At least one scene must remain."],
  "scene.plugins": ["Plugin trong cảnh", "Plugins in this scene"],
  "scene.none": ["Chưa có plugin nào.", "No plugins yet."],
  "scene.layerHint": [
    "Plugin ở trên che plugin ở dưới. Kéo để đổi thứ tự.",
    "Plugins higher up cover the ones below. Drag to reorder.",
  ],
  "scene.tooMany": [
    "Cảnh đang bật {count} plugin, máy có thể chậm. Nên tắt bớt.",
    "{count} plugins are on in this scene, which may slow the computer. Consider turning some off.",
  ],
  "scene.switched": [
    "Taskbar đã đổi sang cảnh {name}.",
    "The taskbar now uses the scene {name}.",
  ],
  "scene.back": ["Về {name}", "Back to {name}"],
  "scene.deleteAsk": ["Xóa cảnh {name}?", "Delete the scene {name}?"],
  "scene.deleteText": [
    "Cảnh này có {count} plugin. Vị trí và tùy chỉnh của chúng trong cảnh sẽ mất, không lấy lại được. Plugin vẫn còn trong Thư viện.",
    "This scene has {count} plugin(s). Their position and settings in this scene will be lost for good. The plugins stay in the Library.",
  ],
  "scene.deleteYes": ["Xóa cảnh", "Delete scene"],
  "scene.deleted": ["Đã xóa cảnh {name}.", "Deleted the scene {name}."],
  "layer.move": [
    "Đổi thứ tự lớp của {name}, đang ở {at} trên {of}. Dùng mũi tên lên xuống",
    "Change the layer of {name}, now {at} of {of}. Use the up and down arrows",
  ],
  "layer.moveHint": [
    "Kéo, hoặc bấm mũi tên lên xuống",
    "Drag, or press the up and down arrows",
  ],
  "layer.moved": ["{name} ở lớp {at} trên {of}", "{name} is layer {at} of {of}"],
  "layer.switch": ["Bật {name}", "Turn on {name}"],
  "state.running": ["Đang chạy", "Running"],
  "state.paused": ["Tạm dừng", "Paused"],
  "state.off": ["Đang tắt", "Off"],
  "state.failed": ["Bị lỗi", "Failed"],
  "state.missing": ["Chưa cài", "Not installed"],
  "master.label": ["Bật plugin trên taskbar", "Show plugins on the taskbar"],
  "master.on": ["Đang bật", "On"],
  "master.off": ["Đã tắt hết", "All off"],
  "master.offText": ["Bật lại để plugin chạy tiếp", "Turn on to run plugins again"],
  "master.running": ["{count} plugin đang chạy", "{count} running"],
  "master.nothing": ["Chưa có gì chạy", "Nothing is running"],
  "map.label": ["Vị trí trên taskbar", "Position on the taskbar"],
  "map.hint": [
    "Vị trí các plugin. Hình thật hiện ngay trên taskbar.",
    "Where the plugins are. The real thing shows on your taskbar.",
  ],
  "map.dragHint": [
    "Kéo khung để dời, kéo hai mép để co giãn. Hình thật hiện ngay trên taskbar.",
    "Drag the frame to move it, drag its edges to resize. The real thing shows on your taskbar.",
  ],
  "map.select": ["Chọn {name}", "Select {name}"],
  "map.frame": [
    "{name} chiếm từ {from} đến {to}. Mũi tên trái phải để dời, giữ Shift để co giãn",
    "{name} spans {from} to {to}. Left and right arrows move it, hold Shift to resize",
  ],
  "place.title": ["Vị trí", "Position"],
  "place.full": ["Cả thanh", "Whole taskbar"],
  "place.region": ["Một đoạn", "Part of it"],
  "place.fullOnly": [
    "Plugin này luôn dùng cả thanh taskbar.",
    "This plugin always uses the whole taskbar.",
  ],
  "place.from": ["Từ", "From"],
  "place.to": ["% đến", "% to"],
  "place.opacity": ["Độ rõ", "Opacity"],
  "place.interactive": ["Cho phép click", "Allow clicks"],
  "place.sound": ["Cho phép tiếng", "Allow sound"],
  "place.soundOff": [
    "Tiếng đang tắt chung cho mọi plugin.",
    "Sound is off for all plugins.",
  ],
  "place.interactiveOff": [
    "Click đang tắt chung cho mọi plugin.",
    "Clicks are off for all plugins.",
  ],
  "place.openSettings": ["Mở cài đặt", "Open settings"],
  "form.title": ["Tùy chỉnh", "Settings"],
  "form.reset": ["Đặt lại mặc định", "Reset to default"],
  "form.wasReset": [
    "Đã đặt lại tùy chỉnh của {name}.",
    "Reset the settings of {name}.",
  ],
  "form.nothing": [
    "Plugin này không có gì để chỉnh.",
    "This plugin has nothing to set.",
  ],
  "form.unsupported": [
    "Bản app chưa hỗ trợ tùy chỉnh này (loại {type}); plugin dùng giá trị mặc định.",
    "This app version does not support this setting (type {type}); the plugin uses its default.",
  ],
  "images.add": ["Chèn nhiều ảnh…", "Add several images…"],
  "images.hint": [
    "Hoặc thả ảnh vào cửa sổ này. Mỗi ảnh thành một bản riêng trong cảnh, có vị trí và tùy chỉnh riêng.",
    "Or drop images on this window. Each one becomes its own copy in the scene, with its own position and settings.",
  ],
  "images.added": ["Đã thêm {count} ảnh vào {scene}.", "Added {count} image(s) to {scene}."],
  "images.failed": [
    "Không thêm được: {files}. Mỗi file phải là ảnh, không quá 20 MB, và mỗi lần thêm nhiều nhất 20 ảnh.",
    "Not added: {files}. Each file must be an image of at most 20 MB, and at most 20 images at a time.",
  ],
  "form.pickImage": ["Chọn ảnh…", "Pick image…"],
  "form.noImage": ["(chưa có ảnh)", "(no image)"],
  "missing.title": [
    "Plugin này không còn trên máy",
    "This plugin is no longer on this computer",
  ],
  "missing.text": [
    "Cảnh vẫn giữ vị trí và tùy chỉnh cũ. Cài lại từ file zip thì nó hiện lại như trước.",
    "The scene keeps its position and settings. Install it again from a zip file and it comes back as it was.",
  ],
  "failed.title": [
    "{name} bị lỗi nên đã dừng lại",
    "{name} ran into a problem and was stopped",
  ],
  "failed.text": [
    "Các plugin khác vẫn chạy bình thường.",
    "The other plugins keep running.",
  ],
  "failed.retry": ["Chạy lại", "Run again"],
  "empty.title": ["Cảnh này đang trống", "This scene is empty"],
  "empty.first": [
    "Chào bạn, thêm plugin đầu tiên nhé",
    "Welcome! Add your first plugin",
  ],
  "empty.text": [
    "Thêm một plugin vào cảnh này. Nó hiện ngay trên taskbar, tắt lúc nào cũng được.",
    "Add a plugin to this scene. It shows on your taskbar right away, and you can turn it off any time.",
  ],
  "empty.library": ["Xem tất cả trong Thư viện", "See everything in the Library"],
  "empty.tray": [
    "Đóng cửa sổ này thì plugin vẫn chạy. Mở lại từ biểu tượng của app ở khay hệ thống, cạnh đồng hồ.",
    "Plugins keep running when you close this window. Open it again from the app icon in the system tray, next to the clock.",
  ],
  "plugin.info": ["Thông tin", "Details"],
  "plugin.infoOf": ["Thông tin {name}", "Details of {name}"],
  "plugin.edit": ["Tùy chỉnh", "Customize"],
  "plugin.addTo": ["Thêm vào {scene}", "Add to {scene}"],
  "plugin.addAgain": ["Thêm bản nữa", "Add another"],
  "plugin.added": ["Đã thêm {name} vào {scene}.", "Added {name} to {scene}."],
  "plugin.shareSetup": ["Chia sẻ kèm tùy chỉnh…", "Share with settings…"],
  "plugin.sharedSetup": [
    "Đã lưu {name} kèm tùy chỉnh thành file zip.",
    "Saved {name} with its settings as a zip file.",
  ],
  "plugin.shareRaw": ["Chia sẻ bản gốc…", "Share the original…"],
  "plugin.sharedRaw": [
    "Đã lưu bản gốc của {name} thành file zip.",
    "Saved the original {name} as a zip file.",
  ],
  "plugin.takeOut": ["Gỡ khỏi cảnh", "Remove from scene"],
  "plugin.takenOut": ["Đã gỡ {name} khỏi cảnh.", "Removed {name} from the scene."],
  "plugin.uninstall": ["Gỡ khỏi máy…", "Uninstall…"],
  "plugin.useBuiltin": ["Quay về bản có sẵn…", "Go back to the built-in version…"],
  "plugin.builtinNote": [
    "Có sẵn trong app nên không gỡ khỏi máy được.",
    "Comes with the app, so it cannot be uninstalled.",
  ],
  "plugin.version": ["Phiên bản {version}", "Version {version}"],
  "plugin.author": [", tác giả {author}", ", by {author}"],
  "source.installed": ["Cài từ file zip", "Installed from a zip file"],
  "source.builtin": ["Có sẵn trong app", "Comes with the app"],
  "source.dev": ["Chạy từ thư mục trên máy", "Runs from a folder on this computer"],
  "perm.title": ["Plugin này có thể", "This plugin can"],
  "perm.none": ["Không cần quyền nào", "No permissions needed"],
  "perm.new": ["Mới", "New"],
  "perm.network": ["Kết nối tới {host}", "Connect to {host}"],
  "perm.interactive": ["Nhận click và kéo chuột", "Receive clicks and drags"],
  "perm.action.audio.play": [
    "Phát tiếng khi bạn đang dùng nó",
    "Play sounds while you are using it",
  ],
  "perm.action.media.control": [
    "Dừng, chạy tiếp và chuyển bài nhạc khi bạn đang dùng nó",
    "Pause, resume and skip your music while you are using it",
  ],
  "perm.limits": [
    "Không kết nối mạng, không đọc được file khác trên máy.",
    "It has no network access and cannot read other files on this computer.",
  ],
  "perm.limitsNetwork": [
    "Không kết nối được tới địa chỉ nào khác, không đọc được file khác trên máy.",
    "It cannot connect anywhere else and cannot read other files on this computer.",
  ],
  "library.title": ["Thư viện", "Library"],
  "library.all": ["Tất cả", "All"],
  "library.used": ["Đang dùng", "In use"],
  "library.free": ["Chưa dùng", "Not in use"],
  "library.search": ["Tìm plugin", "Find a plugin"],
  "library.install": ["Cài từ file zip…", "Install from zip…"],
  "library.drop": [
    "Thả file zip của plugin vào đây cũng được: nhiều file một lần, hoặc một file chứa cả bộ.",
    "You can also drop plugin zip files here: several at once, or one file that holds a whole set.",
  ],
  "library.loading": ["Đang tải plugin…", "Loading plugins…"],
  "library.noMatch": ["Không có plugin nào tên “{query}”", "No plugin named “{query}”"],
  "library.noMatchHint": [
    "Gõ không dấu cũng tìm được. Plugin mới thì cài từ file zip.",
    "New plugins can be installed from a zip file.",
  ],
  "library.noneHere": ["Không có plugin nào ở mục này", "No plugins here"],
  "library.allUsed": [
    "Mọi plugin đã cài đều đang được dùng.",
    "Every installed plugin is in use.",
  ],
  "library.noneHint": [
    "Chưa có plugin nào trong các cảnh.",
    "No scene uses a plugin yet.",
  ],
  "library.showAll": ["Xem tất cả plugin", "Show all plugins"],
  "install.title": ["Cài {name}?", "Install {name}?"],
  "install.updateTitle": ["Cập nhật {name}", "Update {name}"],
  "install.versions": [
    "Từ phiên bản {old} lên {version}",
    "From version {old} to {version}",
  ],
  "install.keeps": [
    "Tùy chỉnh hiện có được giữ nguyên.",
    "Your current settings are kept.",
  ],
  "install.presetUpdate": [
    "Gói này kèm sẵn tùy chỉnh của người gửi. Bấm “Chỉ cập nhật” thì phần đó được bỏ qua.",
    "This package carries the sender's settings. “Update only” leaves them out.",
  ],
  "install.preset": [
    "Gói này kèm sẵn tùy chỉnh của người gửi. Bấm “Chỉ cài” thì phần đó được bỏ qua.",
    "This package carries the sender's settings. “Install only” leaves them out.",
  ],
  "install.setupTitle": ["Thêm {name} của người gửi?", "Add the sender's {name}?"],
  "install.setup": [
    "Máy bạn đã có plugin này. App chỉ thêm một bản với hình và tùy chỉnh của người gửi, những bản bạn đang dùng được giữ nguyên.",
    "You already have this plugin. The app only adds a copy with the sender's pictures and settings. The ones you use stay as they are.",
  ],
  "install.setupShort": [
    "Đã có plugin này. Chỉ thêm hình và tùy chỉnh của người gửi vào cảnh.",
    "You have this plugin. Only the sender's pictures and settings are added to the scene.",
  ],
  "install.setupAdd": ["Thêm vào {scene}", "Add to {scene}"],
  "install.updateOnly": ["Chỉ cập nhật", "Update only"],
  "install.updateAndAdd": [
    "Cập nhật và thêm vào {scene}",
    "Update and add to {scene}",
  ],
  "install.install": ["Cài", "Install"],
  "install.update": ["Cập nhật", "Update"],
  "install.only": ["Chỉ cài", "Install only"],
  "install.andAdd": ["Cài và thêm vào {scene}", "Install and add to {scene}"],
  "install.installed": ["Đã cài {name}.", "Installed {name}."],
  "install.updated": [
    "Đã cập nhật {name} lên {version}.",
    "Updated {name} to {version}.",
  ],
  "install.addFailed": [
    "Đã cài plugin, nhưng không thêm được vào cảnh. Bạn có thể tự thêm từ Thư viện.",
    "The plugin is installed, but it could not be added to the scene. You can add it from the Library.",
  ],
  "install.manyTitle": ["Cài {count} plugin", "Install {count} plugin(s)"],
  "install.manySetups": [
    "Thêm {count} bản của người gửi",
    "Add {count} from the sender",
  ],
  "install.setupFailed": [
    "Không thêm được vào cảnh. Hãy mở lại file để thử lần nữa.",
    "Could not add it to the scene. Open the file again to retry.",
  ],
  "install.manyAdded": [
    "Đã thêm {count} bản vào {scene}.",
    "Added {count} to {scene}.",
  ],
  "install.manyReading": ["Đang đọc các file…", "Reading the files…"],
  "install.manyBad": [
    "Không cài được {count} file",
    "{count} file(s) cannot be installed",
  ],
  "install.reading": ["Đang đọc {n}/{total}…", "Reading {n}/{total}…"],
  "install.installing": ["Đang cài {n}/{total}…", "Installing {n}/{total}…"],
  "install.tickAll": ["Chọn tất cả ({n}/{total})", "Select all ({n}/{total})"],
  "install.manyDone": ["Đã cài {count} plugin.", "Installed {count} plugin(s)."],
  "install.manyUpdated": [
    "Đã cập nhật {count} plugin.",
    "Updated {count} plugin(s).",
  ],
  "install.manyBoth": [
    "Đã cài {count} plugin, cập nhật {updated} plugin.",
    "Installed {count} plugin(s), updated {updated}.",
  ],
  "install.manyAddFailed": [
    "{count} plugin đã cài nhưng không thêm được vào cảnh. Bạn có thể tự thêm từ Thư viện.",
    "{count} plugin(s) installed but could not be added to the scene. You can add them from the Library.",
  ],
  "install.presetShort": [
    "Kèm tùy chỉnh của người gửi, chỉ dùng khi thêm luôn vào cảnh.",
    "Carries the sender's settings, used only when added to the scene now.",
  ],
  "install.older": [
    "Trong các file vừa chọn có bản khác của plugin này, mới hơn hoặc giống hệt.",
    "Another file you picked has the same or a newer version of this plugin.",
  ],
  "install.badTitle": ["Không cài được file này", "This file cannot be installed"],
  "install.pickOther": ["Chọn file khác…", "Pick another file…"],
  "install.dropZip": ["Hãy thả một file .zip của plugin.", "Drop a plugin .zip file."],
  "install.busy": [
    "Đang bận, hãy thả lại file sau khi việc này xong.",
    "Busy. Drop the file again when this finishes.",
  ],
  "uninstall.title": ["Gỡ {name} khỏi máy?", "Uninstall {name}?"],
  "uninstall.used": [
    "{count} chỗ đang dùng plugin này trong các cảnh sẽ ngừng hiện. Cài lại thì chúng hiện lại như cũ.",
    "{count} use(s) of this plugin across your scenes will stop showing. Install it again and they come back as they were.",
  ],
  "uninstall.unused": [
    "Chưa cảnh nào dùng plugin này. Muốn dùng lại thì cài từ file zip.",
    "No scene uses this plugin. To use it again, install it from a zip file.",
  ],
  "uninstall.dev": [
    "Thư mục của plugin trên máy vẫn còn nguyên.",
    "The plugin's folder on this computer is not touched.",
  ],
  "uninstall.builtinTitle": [
    "Quay về bản {name} có sẵn?",
    "Go back to the built-in {name}?",
  ],
  "uninstall.builtinBack": [
    "Bản bạn cài sẽ được gỡ, bản có sẵn trong app chạy thay. Các cảnh giữ nguyên.",
    "The version you installed is removed and the one that comes with the app runs instead. Your scenes stay as they are.",
  ],
  "uninstall.erase": ["Xóa luôn dữ liệu của plugin", "Also delete the plugin's data"],
  "uninstall.eraseOff": [
    "Đang giữ lại. Cài lại plugin thì tiến trình cũ vẫn còn.",
    "Kept for now. Install the plugin again and its progress is still there.",
  ],
  "uninstall.eraseOn": [
    "Tiến trình plugin đã lưu sẽ mất và không lấy lại được.",
    "The progress this plugin saved will be lost for good.",
  ],
  "uninstall.yes": ["Gỡ", "Uninstall"],
  "uninstall.yesErase": ["Gỡ và xóa dữ liệu", "Uninstall and delete data"],
  "uninstall.done": ["Đã gỡ {name} khỏi máy.", "Uninstalled {name}."],
  "uninstall.erased": [
    "Đã gỡ {name} và xóa dữ liệu của plugin.",
    "Uninstalled {name} and deleted its data.",
  ],
  "uninstall.builtinDone": [
    "{name} đã quay về bản có sẵn.",
    "{name} is back to the built-in version.",
  ],
  "settings.title": ["Cài đặt", "Settings"],
  "settings.sections": ["Mục cài đặt", "Settings sections"],
  "settings.close": ["Đóng cài đặt", "Close settings"],
  "settings.general": ["Chung", "General"],
  "settings.taskbar": ["Trên taskbar", "On the taskbar"],
  "settings.backup": ["Sao lưu", "Backup"],
  "settings.dev": ["Viết plugin", "Plugin development"],
  "global.autostart": ["Khởi động cùng Windows", "Start with Windows"],
  "global.autostart.hint": [
    "App chạy ngầm ở khay hệ thống.",
    "The app runs quietly in the system tray.",
  ],
  "global.pauseOnBattery": ["Tạm dừng khi dùng pin", "Pause on battery"],
  "global.pauseOnBattery.hint": [
    "Plugin dừng khi rút sạc, chạy lại khi cắm sạc.",
    "Plugins stop when unplugged and resume when charging.",
  ],
  "global.language": ["Ngôn ngữ", "Language"],
  "global.language.hint": [
    "Đổi ngay, không cần mở lại app.",
    "Changes right away, no restart needed.",
  ],
  "global.drawnTo": [
    "Plugin được vẽ tới vạch đứt",
    "Plugins can draw up to the dashed line",
  ],
  "global.allowClicks": ["Cho phép click vào plugin", "Allow clicks on plugins"],
  "global.allowClicks.hint": [
    "Tắt thì chuột luôn đi xuyên qua plugin.",
    "When off, the mouse always passes through plugins.",
  ],
  "global.allowSound": ["Cho phép plugin phát tiếng", "Allow plugin sounds"],
  "global.allowSound.hint": [
    "Tắt được riêng từng plugin ở thẻ Vị trí.",
    "You can also turn it off for one plugin in its Position card.",
  ],
  "global.overflow": ["Vẽ tràn lên trên taskbar", "Draw above the taskbar"],
  "global.overflow.hint": [
    "Tự động: không tràn khi có cửa sổ phóng to.",
    "Automatic: stays inside while a window is maximized.",
  ],
  "global.overflow.auto": ["Tự động", "Automatic"],
  "global.overflow.always": ["Luôn luôn", "Always"],
  "global.overflow.never": ["Không bao giờ", "Never"],
  "global.ratio": ["Chiều cao tối đa", "Maximum height"],
  "global.ratio.hint": [
    "Tính theo chiều cao taskbar.",
    "Relative to the height of the taskbar.",
  ],
  "backup.lead": [
    "Giữ lại mọi thứ khi đổi máy hoặc cài lại Windows.",
    "Keep everything when you change computers or reinstall Windows.",
  ],
  "backup.save": ["Lưu ra một file", "Save to a file"],
  "backup.saveText": [
    "Gồm các cảnh, tùy chỉnh, plugin tự cài, ảnh bạn đã chọn và dữ liệu plugin đã lưu. Không gồm plugin nạp từ thư mục.",
    "Includes your scenes, settings, installed plugins, chosen images and what plugins saved. Plugins loaded from a folder are not included.",
  ],
  "backup.saveButton": ["Sao lưu…", "Back up…"],
  "backup.saving": ["Đang lưu…", "Saving…"],
  "backup.saved": ["Đã lưu file sao lưu.", "Backup file saved."],
  "backup.never": ["Chưa sao lưu lần nào.", "No backup yet."],
  "backup.last": ["Lần gần nhất: {when}.", "Last backup: {when}."],
  "backup.restore": ["Khôi phục từ file", "Restore from a file"],
  "backup.restoreText": [
    "Thay toàn bộ cảnh và dữ liệu hiện có bằng bản trong file. Bạn được xem trước file có gì rồi mới quyết định.",
    "Replaces all current scenes and data with the ones in the file. You see what is inside before deciding.",
  ],
  "backup.pick": ["Chọn file…", "Pick a file…"],
  "backup.reading": ["Đang đọc…", "Reading…"],
  "backup.ask": ["Khôi phục từ bản sao lưu này?", "Restore from this backup?"],
  "backup.askText": [
    "Lưu lúc {when}, gồm {scenes} cảnh, {plugins} plugin tự cài và dữ liệu của chúng. Tất cả cảnh và dữ liệu đang có trên máy sẽ được thay thế. App giữ lại bản hiện tại để bạn quay về được, rồi tự khởi động lại.",
    "Saved on {when}, with {scenes} scene(s), {plugins} installed plugin(s) and their data. All scenes and data on this computer will be replaced. The app keeps the current version so you can go back, then restarts.",
  ],
  "backup.askTrust": [
    "Chỉ khôi phục file do chính bạn sao lưu: plugin trong đó được cài mà không hỏi lại từng quyền.",
    "Only restore files you backed up yourself: the plugins inside are installed without asking about permissions again.",
  ],
  "backup.yes": ["Khôi phục", "Restore"],
  "backup.restarting": ["Đang khởi động lại…", "Restarting…"],
  "backup.back": ["Quay về bản trước", "Go back"],
  "backup.backText": [
    "App còn giữ cảnh và dữ liệu trước lần khôi phục gần nhất.",
    "The app still has your scenes and data from before the last restore.",
  ],
  "backup.backButton": ["Quay về…", "Go back…"],
  "backup.backAsk": [
    "Quay về bản trước khi khôi phục?",
    "Go back to before the restore?",
  ],
  "backup.backAskText": [
    "Cảnh và dữ liệu hiện tại đổi chỗ cho bản trước, nên bạn vẫn đổi ý được. App tự khởi động lại.",
    "The current scenes and data trade places with the earlier ones, so you can still change your mind. The app restarts.",
  ],
  "backup.backYes": ["Quay về", "Go back"],
  "backup.restored": ["Đã khôi phục bản sao lưu.", "Backup restored."],
  "backup.wentBack": ["Đã quay về bản trước.", "Went back to the earlier version."],
  "backup.failed": [
    "Không khôi phục được. Cảnh và dữ liệu của bạn vẫn như cũ.",
    "The restore did not work. Your scenes and data are unchanged.",
  ],
  "backup.stuck": [
    "Không khôi phục được, và dữ liệu cũ của bạn chưa về đủ chỗ. Đừng chỉnh gì: thoát app ở khay hệ thống rồi mở lại để app làm nốt.",
    "The restore did not work, and your old data is not fully back yet. Do not change anything: quit from the tray and open the app again so it can finish.",
  ],
  "dev.lead": [
    "Nạp một thư mục, plugin chạy thẳng từ đó và tự tải lại khi bạn lưu file.",
    "Load a folder. The plugin runs straight from it and reloads when you save a file.",
  ],
  "dev.none": ["Chưa nạp thư mục nào.", "No folder loaded yet."],
  "dev.load": ["Nạp thư mục…", "Load folder…"],
  "dev.logs": ["Log", "Logs"],
  "dev.logsOf": ["Xem log của", "Show logs of"],
  "dev.allLogs": ["Cả app", "Whole app"],
  "dev.copy": ["Copy", "Copy"],
  "dev.copied": ["Đã copy", "Copied"],
  "dev.openLogs": ["Mở thư mục", "Open folder"],
  "dev.devtools": ["DevTools", "DevTools"],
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
  const pair = key.startsWith("error.")
    ? errors[key.slice(6) as AppErrorCode]
    : ui[key];
  if (!pair) return key;
  const s = pair[lang === "vi" ? 0 : 1];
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
