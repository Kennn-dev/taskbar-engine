//! Port: trait mà application cần, infrastructure cài đặt, `lib.rs` cắm vào.
//!
//! Port của các task sau (ví dụ `PluginProcessControl`) được thêm vào đây ở đúng task
//! dùng tới chúng, khi đã có kiểu domain mà chúng nhận và trả.

use serde::Deserialize;
use serde_json::{Map, Value};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use thiserror::Error;

use super::errors::AppError;
use super::overlay_state::OverlayState;
use super::signal_registry::SignalEmitter;
use crate::domain::catalog::manifest::{ManifestError, RawManifest};
use crate::domain::catalog::plugin::Plugin;
use crate::domain::catalog::plugin::PluginSource;
use crate::domain::display::geometry::{OverlayGeometry, TaskbarGeometry};
use crate::domain::display::visibility_policy::SystemSnapshot;
use crate::domain::events::DomainEvent;
use crate::domain::scene::asset_ref::AssetRef;
use crate::domain::scene::global_settings::GlobalSettings;
use crate::domain::scene::scene_book::SceneBook;
use crate::domain::shared::ids::{AssetPath, InstanceId, PluginId};
use crate::domain::signal::descriptor::SignalDescriptor;
use crate::domain::signal::name::SignalName;

/// Tên file cấu hình instance ở gốc gói, và thư mục ảnh đi kèm nó.
pub const PRESET_FILE: &str = "instance.json";
pub const PRESET_IMAGES_DIR: &str = "instance-files";

/// Nội dung `instance.json` ở gốc gói (nếu có): preset cho instance đầu tiên. Đọc chi
/// tiết bằng `InstancePresetData::from_json`.
#[derive(Debug, Clone, PartialEq)]
pub struct InstancePreset(pub serde_json::Value);

/// Gói đã giải nén an toàn vào thư mục staging, chưa cài.
#[derive(Debug, Clone, PartialEq)]
pub struct StagedPackage {
    pub staging_dir: PathBuf,
    pub raw_manifest: RawManifest,
    pub files: HashSet<AssetPath>,
    pub instance_preset: Option<InstancePreset>,
}

/// Plugin đọc từ ổ đĩa (đã cài hoặc thư mục dev), manifest chưa kiểm tra.
#[derive(Debug, Clone, PartialEq)]
pub struct StoredPackage {
    pub dir: PathBuf,
    pub raw_manifest: RawManifest,
    pub files: HashSet<AssetPath>,
    pub source: PluginSource,
}

#[derive(Debug, Clone, PartialEq, Eq, Error)]
pub enum PackageError {
    #[error("đường dẫn không an toàn trong gói: {0}")]
    UnsafePath(String),
    #[error("gói vượt quá {limit_bytes} byte sau giải nén")]
    TooLarge { limit_bytes: u64 },
    #[error("gói có quá {limit_files} file")]
    TooManyFiles { limit_files: usize },
    #[error("file chứa quá {limit} gói plugin")]
    TooManyPackages { limit: usize },
    #[error("không phải file zip, hoặc file hỏng: {0}")]
    BadZip(String),
    #[error("không có manifest.json ở gốc gói")]
    ManifestNotAtRoot,
    #[error(transparent)]
    Manifest(#[from] ManifestError),
    #[error("lỗi đọc/ghi: {0}")]
    Io(String),
}

/// Lỗi IO chung của adapter lưu trữ.
#[derive(Debug, Clone, PartialEq, Eq, Error)]
#[error("lỗi lưu trữ: {0}")]
pub struct StorageError(pub String);

/// Lỗi khi copy file người dùng chọn vào dữ liệu instance.
#[derive(Debug, Clone, PartialEq, Eq, Error)]
pub enum ImportError {
    #[error("file lớn hơn {max_bytes} byte")]
    TooLarge { max_bytes: u64 },
    #[error(transparent)]
    Storage(#[from] StorageError),
}

/// Gói plugin nằm trong một file zip khác (cả bộ plugin gửi chung một file).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InnerPackage {
    /// Vị trí trong file zip ngoài, dùng cho `PackageReader::stage_inner`.
    pub index: u32,
    /// Đường dẫn trong file zip ngoài. Chỉ để hiện, không dùng làm đường dẫn trên ổ đĩa.
    pub name: String,
}

pub trait PackageReader: Send + Sync {
    /// Giải nén zip vào một thư mục staging mới. Lỗi thì không để lại gì.
    fn stage(&self, zip: &Path) -> Result<StagedPackage, PackageError>;
    /// Các file zip nằm trong `zip`; rỗng khi `zip` chính là một gói plugin.
    fn inner_packages(&self, zip: &Path) -> Result<Vec<InnerPackage>, PackageError>;
    /// Như `stage`, với gói thứ `index` nằm trong `zip`.
    fn stage_inner(&self, zip: &Path, index: u32) -> Result<StagedPackage, PackageError>;
    /// Xóa thư mục staging của gói không dùng nữa (bỏ qua nếu đã mất).
    fn discard(&self, staged: &StagedPackage);
}

#[derive(Debug, Clone, PartialEq)]
pub enum ExtraContent {
    Bytes(Vec<u8>),
    File(PathBuf),
}

/// File thêm vào gói lúc export, ngoài file của plugin.
#[derive(Debug, Clone, PartialEq)]
pub struct ExtraFile {
    /// Đường dẫn trong gói, dùng `/`.
    pub name: String,
    pub content: ExtraContent,
}

pub trait PackageWriter: Send + Sync {
    /// Nén thư mục `dir` cùng các file `extra`, ghi ra `dest`. Cấu hình instance nằm sẵn
    /// trong `dir` (`PRESET_FILE`, `PRESET_IMAGES_DIR`: của người đã chia sẻ gói này) bị
    /// bỏ qua, chỉ lấy từ `extra`. Vượt trần của gói thì báo lỗi, vì không ai import được.
    fn write(&self, dir: &Path, extra: &[ExtraFile], dest: &Path) -> Result<(), PackageError>;
}

pub trait PluginRepository: Send + Sync {
    /// Mọi plugin trên ổ đĩa: đã cài, thư mục dev đã đăng ký, và plugin có sẵn của app.
    /// Cùng một id có thể xuất hiện ở nhiều nguồn; service chọn bản nào được dùng.
    fn scan(&self) -> Vec<StoredPackage>;
    /// Chuyển gói từ staging vào chỗ cài; thay bản cũ cùng id một cách nguyên tử.
    /// Trả về thư mục của plugin sau khi cài.
    fn install(&self, staged: &StagedPackage, id: &PluginId) -> Result<PathBuf, StorageError>;
    /// Đọc một thư mục dev (không copy).
    fn read_dev_folder(&self, dir: &Path) -> Result<StoredPackage, PackageError>;
    /// Ghi nhớ thư mục dev cho `id`, để lần chạy sau `scan` thấy.
    fn register_dev_folder(&self, id: &PluginId, dir: &Path) -> Result<(), StorageError>;
    /// Gỡ: xóa bản đã cài, hoặc chỉ bỏ đăng ký thư mục dev (không xóa file của dev).
    fn remove(&self, id: &PluginId, source: PluginSource) -> Result<(), StorageError>;
    /// Đọc một file nhỏ trong thư mục plugin (biểu tượng). `None` khi không có, không đọc
    /// được, hoặc lớn hơn `max_bytes`.
    fn read_small_file(&self, dir: &Path, file: &AssetPath, max_bytes: u64) -> Option<Vec<u8>>;
    /// Xóa hẳn những thư mục `install`/`remove` đã đổi tên để chờ xóa. Chậm (xóa
    /// đệ quy), nên service gọi **sau khi nhả khóa**.
    fn purge_trash(&self);
}

pub trait EventPublisher: Send + Sync {
    fn publish(&self, event: DomainEvent);
}

/// Đồng hồ, để test tất định.
pub trait Clock: Send + Sync {
    /// Mili giây kể từ một mốc cố định (chỉ dùng để so sánh khoảng thời gian).
    fn now_ms(&self) -> u64;
}

/// Lỗi khi đổi `AssetRef`/plugin thành URL hoặc phục vụ file plugin.
#[derive(Debug, Clone, PartialEq, Eq, Error)]
pub enum AssetError {
    #[error("hết origin cho plugin (tối đa 32 plugin khác nhau mỗi phiên)")]
    OriginPoolExhausted,
    #[error("không tìm thấy file")]
    NotFound,
    #[error("không được phép")]
    Forbidden,
}

/// Nơi lưu `SceneBook` (`app-data.json`).
pub trait SceneRepository: Send + Sync {
    /// Đọc dữ liệu. Không có file, file hỏng hay schema lạ thì trả bản mặc định
    /// (một cảnh "Mặc định"); file hỏng được giữ lại thành `.bak`.
    fn load(&self) -> SceneBook;
    /// Đã từng lưu dữ liệu chưa. `false` là lần đầu mở app.
    fn exists(&self) -> bool;
    /// Ghi nguyên tử (`.tmp` rồi đổi tên).
    fn save(&self, book: &SceneBook) -> Result<(), StorageError>;
}

/// Thư mục dữ liệu riêng của từng instance (ảnh người dùng chọn, storage của plugin).
pub trait AssetStore: Send + Sync {
    /// Copy file người dùng chọn vào thư mục của instance, trả tên file mới.
    /// File lớn hơn trần của adapter thì trả `TooLarge` và không copy.
    fn import(&self, instance: &InstanceId, src: &Path) -> Result<String, ImportError>;
    /// Đường dẫn thật của một file người dùng. `None` nếu tên lạ hoặc file đã mất.
    fn path_of(&self, instance: &InstanceId, file: &str) -> Option<PathBuf>;
    /// Xóa một file của instance. Không có thì bỏ qua.
    fn delete(&self, instance: &InstanceId, file: &str);
    /// Xóa cả thư mục dữ liệu của instance (ảnh và storage).
    fn remove_instance(&self, instance: &InstanceId);
}

/// File sao lưu đã giải nén và kiểm xong, chưa thay gì trên máy.
#[derive(Debug, Clone, PartialEq)]
pub struct StagedBackup {
    pub dir: PathBuf,
    pub created_ms: u64,
    pub book: SceneBook,
    /// Số plugin tự cài nằm trong file.
    pub plugins: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Error)]
pub enum BackupError {
    #[error("không phải file sao lưu: {0}")]
    NotABackup(String),
    #[error("file sao lưu của bản app mới hơn")]
    NewerFormat,
    #[error("file sao lưu quá lớn")]
    TooLarge,
    #[error("không có bản trước để quay về")]
    NoPrevious,
    #[error("lỗi đọc/ghi: {0}")]
    Io(String),
}

/// Việc thay dữ liệu lúc mở app đã ra sao.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RestoreOutcome {
    /// Đã thay bằng dữ liệu trong file sao lưu.
    Restored,
    /// Đã quay về dữ liệu trước lần khôi phục gần nhất.
    WentBack,
    /// Không thay được; dữ liệu cũ còn nguyên.
    Failed,
    /// Không thay được, và dữ liệu cũ chưa về đủ chỗ. Lần mở app sau làm tiếp.
    Stuck,
}

/// Sao lưu và khôi phục toàn bộ dữ liệu của app.
///
/// Khôi phục không thay file ngay: plugin đang chạy vẫn còn ghi dữ liệu cũ. `schedule_*`
/// chỉ xếp lịch, dữ liệu được thay ở lần mở app kế tiếp, trước khi có gì đọc nó.
pub trait BackupStore: Send + Sync {
    /// Ghi `book` cùng plugin tự cài, ảnh và dữ liệu của plugin ra `dest`.
    fn write(&self, book: &SceneBook, dest: &Path) -> Result<(), BackupError>;
    fn stage(&self, zip: &Path) -> Result<StagedBackup, BackupError>;
    fn discard(&self, staged: &StagedBackup);
    fn schedule_restore(&self, staged: &StagedBackup) -> Result<(), BackupError>;
    /// Xếp lịch quay về dữ liệu trước lần khôi phục gần nhất.
    fn schedule_previous(&self) -> Result<(), BackupError>;
    fn has_previous(&self) -> bool;
    /// Lần ghi file sao lưu gần nhất (mili giây Unix).
    fn last_backup_ms(&self) -> Option<u64>;
}

/// Tra plugin trong catalog (do `CatalogService` cài).
pub trait PluginLookup: Send + Sync {
    fn plugin(&self, id: &PluginId) -> Option<Plugin>;
    fn plugins(&self) -> Vec<Plugin>;
}

/// Đổi plugin/AssetRef thành URL. Chỉ `plugin_protocol` biết dạng URL.
pub trait AssetUrls {
    fn entry_url(&self, plugin: &PluginId, entry: &AssetPath) -> Result<String, AssetError>;
    fn asset_url(
        &self,
        instance: &InstanceId,
        r: &AssetRef,
        plugin: &PluginId,
    ) -> Result<String, AssetError>;
}

/// Đọc trạng thái hệ thống (Win32). Task 10 mở rộng thành `snapshot()`.
pub trait SystemProbe: Send + Sync {
    /// Taskbar của màn hình chính. `None` khi Explorer chưa sẵn sàng.
    fn taskbar(&self) -> Option<TaskbarGeometry>;

    /// Taskbar và trạng thái quanh nó (fullscreen, pin, cửa sổ chạm overlay).
    /// `global` cho biết overlay rộng tới đâu (để xét cửa sổ chạm). Mặc định: chỉ taskbar.
    fn snapshot(&self, _global: &GlobalSettings) -> Option<SystemSnapshot> {
        self.taskbar().map(|taskbar| SystemSnapshot {
            taskbar,
            fullscreen: false,
            taskbar_hidden: false,
            on_battery: false,
            window_touching: false,
        })
    }
}

/// Báo trạng thái overlay cho trang overlay (event `overlay-state`).
pub trait OverlayStatePublisher: Send + Sync {
    fn overlay_state(&self, s: &OverlayState);
}

/// Tên các font family có trên máy (cho tùy chỉnh `font`).
pub trait FontCatalog: Send + Sync {
    /// Đã loại trùng và sắp xếp; bỏ font dọc (`@...`).
    fn families(&self) -> Vec<String>;
}

/// Cửa sổ overlay. Chỉ nhận lệnh; mọi quyết định nằm ở domain.
pub trait OverlaySurface: Send + Sync {
    /// `false`: chưa gắn được vào taskbar, gọi lại sau.
    fn place(&self, g: &OverlayGeometry) -> bool;
    /// `true`: click đi xuyên xuống taskbar.
    fn set_click_through(&self, on: bool);
    fn reassert_topmost(&self);
    fn show(&self, visible: bool);
}

/// Nơi lấy cài đặt chung (`SceneService` trong app thật).
pub trait GlobalSettingsSource: Send + Sync {
    fn global(&self) -> GlobalSettings;
}

/// Chủ của một bộ storage: một instance, hay một plugin (mọi instance dùng chung).
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub enum KvOwner {
    Instance(InstanceId),
    Plugin(PluginId),
}

/// Storage của plugin (`decor.storage`): mỗi chủ một bộ `key → giá trị JSON`.
pub trait KvStore: Send + Sync {
    /// Đọc cả bộ của chủ. Chưa có file thì trả bộ rỗng. File hỏng được giữ lại
    /// thành `.bak` và coi như rỗng.
    fn load(&self, owner: &KvOwner) -> Result<Map<String, Value>, StorageError>;
    /// Ghi nguyên tử cả bộ (`.tmp` rồi đổi tên). Bộ ghi ra mà không đọc lại được thì báo
    /// lỗi và giữ dữ liệu cũ.
    fn save(&self, owner: &KvOwner, data: &Map<String, Value>) -> Result<(), StorageError>;
    /// Xóa cả bộ của instance (đã bị gỡ). Không có thì bỏ qua.
    fn discard(&self, instance: &InstanceId);
    /// Xóa dữ liệu của chủ theo yêu cầu của người dùng, kể cả bản `.bak`. Không có thì
    /// bỏ qua; xóa không được thì báo lỗi.
    fn erase(&self, owner: &KvOwner) -> Result<(), StorageError>;
}

/// Tra instance trong dữ liệu cảnh (`SceneService` cài đặt).
pub trait InstanceLookup: Send + Sync {
    /// Plugin của instance. `None` khi instance không còn trong cảnh nào.
    fn plugin_of(&self, id: &InstanceId) -> Option<PluginId>;
    /// Instance vừa bị gỡ nhưng người dùng còn hoàn tác được: chưa được xóa dữ liệu của nó.
    fn can_come_back(&self, id: &InstanceId) -> bool;
    /// Mọi instance đang dùng plugin, ở mọi cảnh.
    fn instances_of(&self, plugin: &PluginId) -> Vec<InstanceId>;
}

/// Nơi phát tín hiệu xuống overlay (event `signal` với `{ name, payload }`).
pub trait SignalSink: Send + Sync {
    fn signal(&self, name: &SignalName, payload: Value);
}

/// Một nguồn tín hiệu (chuột, giờ, hệ thống…). Registry chỉ `start` khi có instance nghe,
/// và `stop` khi instance cuối cùng thôi nghe. `stop` phải dừng hẳn, không để thread mồ côi.
pub trait SignalProvider: Send {
    fn descriptor(&self) -> SignalDescriptor;
    fn start(&mut self, emit: SignalEmitter);
    fn stop(&mut self);
}

/// Vị trí overlay gần nhất (pixel vật lý + tỉ lệ), cho provider cần đổi toạ độ màn hình
/// sang toạ độ overlay (chuột). `OverlayCoordinator` cài đặt.
pub trait OverlayGeometrySource: Send + Sync {
    fn geometry(&self) -> Option<OverlayGeometry>;
}

/// Chuột lúc này: vị trí (pixel vật lý) và có đang giữ nút nào không.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PointerState {
    pub x: i32,
    pub y: i32,
    pub button_down: bool,
}

/// Đọc chuột cho `InteractionTracker`. `None` khi không đọc được (màn hình khóa, UAC).
pub trait PointerProbe: Send + Sync {
    fn pointer(&self) -> Option<PointerState>;
}

/// Báo trang overlay instance nào được nhận chuột (event `capture-target`).
pub trait CaptureTargetPublisher: Send + Sync {
    fn capture_target(&self, id: Option<&InstanceId>);
}

/// Báo trang overlay vẽ viền quanh instance đang được sửa (event `highlight-instance`).
pub trait HighlightPublisher: Send + Sync {
    fn highlight(&self, id: Option<&InstanceId>);
}

/// Lệnh cho app nhạc đang phát.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub enum MediaAction {
    Toggle,
    Play,
    Pause,
    Next,
    Previous,
}

/// Điều khiển app nhạc đang phát. Chờ app nhạc trả lời: không gọi trên main thread, không gọi
/// khi giữ khóa.
pub trait MediaController: Send + Sync {
    /// `false`: không có app nhạc nào, hoặc nó không nhận lệnh này.
    fn control(&self, action: MediaAction) -> Result<bool, AppError>;
}

/// Đường tiếng của trang overlay. Tắt sẵn: plugin tự phát tiếng thì không ai nghe thấy, chỉ mở
/// trong lúc host phát tiếng giúp plugin.
pub trait OverlayAudio: Send + Sync {
    /// Xong mới trả về. Không gọi trên main thread.
    fn set_muted(&self, muted: bool) -> Result<(), AppError>;
    /// Tắt tiếng, không chờ xong. Gọi được trên main thread.
    fn mute_soon(&self);
}

/// Hàm nhận thư mục dev vừa đổi (đã gom các lần ghi liên tiếp).
pub type FolderChanged = Box<dyn Fn(&Path) + Send + Sync>;

/// Theo dõi các thư mục plugin đang viết.
pub trait DevFolderWatch: Send + Sync {
    /// Gắn hàm nhận, một lần, sau khi dựng xong service.
    fn connect(&self, f: FolderChanged);
    /// Theo dõi đúng các thư mục này, thôi theo dõi thư mục khác.
    fn watch_only(&self, dirs: &[PathBuf]);
}

/// File log của app.
pub trait LogFiles: Send + Sync {
    /// Phần cuối của log, cũ trước. Dòng đầu có thể bị cắt.
    fn tail(&self) -> String;
    fn open_folder(&self) -> Result<(), AppError>;
}

/// Đăng ký app khởi động cùng Windows. Có IO: không gọi khi đang giữ khóa.
pub trait AutostartControl: Send + Sync {
    /// Trạng thái thật ở hệ điều hành (người dùng có thể tắt trong Task Manager).
    fn is_enabled(&self) -> Result<bool, AppError>;
    /// Lỗi nếu xong mà trạng thái thật chưa đúng ý.
    fn set(&self, on: bool) -> Result<(), AppError>;
}

/// Kết quả giết renderer của một plugin.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct KillOutcome {
    /// PID đã giết.
    pub killed: Vec<u32>,
    /// Có renderer chứa frame của plugin nhưng cũng chứa frame khác (overlay, plugin
    /// khác), nên không giết.
    pub skipped_shared: bool,
}

/// Giết tiến trình renderer của một plugin treo (ADR 0007). Application chỉ biết
/// `PluginId`; adapter tự tra origin. Có thể chờ tới vài giây: không gọi khi giữ khóa,
/// không gọi trên main thread.
pub trait PluginProcessControl: Send + Sync {
    fn kill_renderer_of(&self, plugin: &PluginId) -> Result<KillOutcome, AppError>;
}
