# Bình Dân Engine Taskbar — Kiến trúc phần mềm

_Ngày: 2026-12-18 · Trạng thái: chờ duyệt · Đi kèm: `superpowers/specs/*`, `superpowers/plans/*`_

Tài liệu này viết cho người **chưa quen với kiến trúc phần mềm**. Phần 1 giải thích các khái niệm, phần 2–6 áp chúng vào app.

---

## 1. Các khái niệm cần biết

### 1.1 Tech stack là gì

**Tech stack** là bộ công nghệ dùng để xây app. App này dùng:

| Lớp | Công nghệ | Vai trò | Vì sao chọn |
|---|---|---|---|
| Vỏ app desktop | **Tauri 2** | Tạo cửa sổ, tray, bộ cài; nối phần web với phần Rust | Nhẹ hơn Electron nhiều; bạn đã dùng ở Bình Dân Manager |
| Lõi xử lý | **Rust** | Logic chính, đọc file, gọi API Windows, đo âm thanh/độ sáng | Nhanh, an toàn bộ nhớ, gọi Win32 trực tiếp |
| Giao diện cài đặt | **React + TypeScript** | Màn hình cài đặt | Bạn đã quen |
| Overlay | **TypeScript thuần** | Trang chứa các plugin trên taskbar | Phải thật nhẹ, không cần React |
| Plugin | **HTML/JS** chạy trong iframe | Vẽ decor | Người viết plugin dùng ngay kiến thức web |
| Test | `cargo test`, **Vitest** | Kiểm tra tự động | Chuẩn của mỗi ngôn ngữ |

### 1.2 Domain, model và OOP

- **Domain** là "thế giới" app giải quyết. Ở đây domain gồm plugin, cảnh, instance, tín hiệu, taskbar. Domain **không** bao gồm chuyện lưu JSON hay gọi API Windows: đó là chi tiết kỹ thuật.
- **Domain model** là cách mô tả thế giới đó bằng code: mỗi khái niệm là một kiểu dữ liệu, kèm luôn **các quy tắc** của nó. Ví dụ: "một cảnh không được xóa nếu là cảnh cuối cùng" là quy tắc nằm *trong* class `Scene`, không rải rác ở UI.
- **OOP (lập trình hướng đối tượng)**: gom dữ liệu và hành vi lại thành đối tượng. Rust không có class hay kế thừa, nhưng có `struct` + `impl` (giống class) và `trait` (giống interface). Kiến trúc này dùng OOP theo kiểu đó: **ưu tiên interface, không dùng kế thừa**.

### 1.3 Các khối xây dựng (theo Domain-Driven Design, viết tắt DDD)

| Thuật ngữ | Nghĩa dễ hiểu | Ví dụ trong app |
|---|---|---|
| **Entity** | Đối tượng có danh tính riêng, sống lâu, có thể thay đổi | `Instance` (con mèo của bạn, đổi tốc độ vẫn là con mèo đó) |
| **Value Object** | Giá trị không có danh tính, so sánh bằng nội dung, không đổi sau khi tạo | `Layout { from: 0.1, to: 0.4 }`, `Version 1.2.0`, `Opacity 0.8` |
| **Aggregate** | Một cụm đối tượng luôn được sửa cùng nhau qua một "cửa chính" (aggregate root) để giữ quy tắc | `Scene` là root, chứa các `Instance`. Muốn sửa instance phải đi qua `Scene` |
| **Domain Service** | Quy tắc không thuộc riêng đối tượng nào | `VisibilityPolicy`: từ trạng thái máy → quyết định ẩn/hiện/tràn |
| **Domain Event** | Thông báo "một việc đã xảy ra" trong domain | `PluginInstalled`, `SceneChanged`, `InstanceFailed` |
| **Repository** | Interface để lấy/lưu aggregate, không quan tâm lưu ở đâu | `SceneRepository` (bản thật lưu JSON, bản test lưu trong RAM) |
| **Port** | Interface mà lõi app cần từ thế giới bên ngoài | `SystemProbe` (hỏi vị trí taskbar), `EventPublisher` |
| **Adapter** | Bản cài đặt cụ thể của một port | `Win32SystemProbe`, `TauriEventPublisher` |
| **Use case / Application service** | Một việc người dùng làm, điều phối domain + port | `ImportPlugin`, `AddInstanceToScene`, `SwitchScene` |
| **Bounded context** | Một vùng của domain có từ vựng riêng; mỗi vùng là một module | Plugin Catalog, Scene Composition, Signals, Display, Runtime |

### 1.4 Kiến trúc phân lớp (Clean / Hexagonal Architecture)

App chia thành 4 lớp, lồng vào nhau như củ hành:

```
┌──────────────────────────────────────────────┐
│ Presentation   Tauri commands, React UI,     │
│                overlay page, tray            │
│ ┌──────────────────────────────────────────┐ │
│ │ Infrastructure  file, zip, JSON, Win32,  │ │
│ │                 cpal, WMI, Tauri events  │ │
│ │ ┌──────────────────────────────────────┐ │ │
│ │ │ Application  use cases + ports       │ │ │
│ │ │ ┌──────────────────────────────────┐ │ │ │
│ │ │ │ Domain  entity, value object,    │ │ │ │
│ │ │ │         aggregate, policy, event │ │ │ │
│ │ │ └──────────────────────────────────┘ │ │ │
│ │ └──────────────────────────────────────┘ │ │
│ └──────────────────────────────────────────┘ │
└──────────────────────────────────────────────┘
```

**Quy tắc phụ thuộc (quan trọng nhất)**: lớp trong **không bao giờ** biết lớp ngoài.
- `domain/` không `use` Tauri, `std::fs`, Win32, serde_json IO. Chỉ có Rust thuần (serde derive được phép để chuyển dữ liệu).
- `application/` chỉ biết `domain/` và các **port** (trait) do chính nó định nghĩa.
- `infrastructure/` cài đặt các port.
- `presentation/` gọi use case, không chứa quy tắc nghiệp vụ.
- `lib.rs` là **composition root**: nơi duy nhất tạo adapter thật rồi "cắm" vào use case.

**Lợi ích cụ thể**: quy tắc nghiệp vụ test được bằng unit test thuần, chạy trên Linux CI, không cần Windows hay file thật. Đổi cách lưu (JSON → SQLite) chỉ sửa một adapter.

---

## 2. Bản đồ domain (bounded contexts)

```mermaid
flowchart LR
  Catalog["Plugin Catalog<br/>Plugin, Manifest, Version,<br/>Permission, SettingSchema"]
  Scenes["Scene Composition<br/>Scene, Instance, Layout,<br/>SettingValues, GlobalSettings"]
  Signals["Signals<br/>SignalDescriptor, Registry,<br/>SignalProvider, Subscription"]
  Display["Display<br/>TaskbarGeometry, SystemSnapshot,<br/>VisibilityPolicy, InteractionPolicy"]
  Runtime["Plugin Runtime (overlay, TS)<br/>InstanceRuntime, Watchdog,<br/>MessageRouter, HitRegions"]

  Catalog -- "SettingSchema, Layout mặc định" --> Scenes
  Signals -- "danh sách tín hiệu đã biết" --> Catalog
  Scenes -- "ResolvedScene" --> Runtime
  Display -- "OverlayState" --> Runtime
  Signals -- "signal events" --> Runtime
  Runtime -- "subscriptions, hit regions,<br/>instance failed" --> Signals
  Runtime -- "hit regions" --> Display
```

| Context | Trách nhiệm | Không làm |
|---|---|---|
| **Plugin Catalog** | Plugin nào đang cài, manifest hợp lệ không, có được cập nhật không, quyền gì | Không biết cảnh, không biết overlay |
| **Scene Composition** | Cảnh, instance, bố cục, giá trị cài đặt, cài đặt chung | Không biết file zip, không biết Win32 |
| **Signals** | Registry tín hiệu, bật/tắt provider theo người nghe, throttle | Không biết plugin cụ thể nào |
| **Display** | Hình học taskbar/overlay, quyết định ẩn/hiện/tràn, ai nhận click | Không đo trực tiếp; nhận `SystemSnapshot` từ port |
| **Plugin Runtime** (TS) | Vòng đời iframe, giao thức tin nhắn, watchdog, vùng click | Không lưu gì; mọi trạng thái bền vững nằm ở Rust |

---

## 3. Domain model chi tiết

### 3.1 Plugin Catalog

```rust
// Value objects
struct PluginId(String);              // tạo qua PluginId::parse → kiểm regex
struct PluginVersion(semver::Version);
struct Manifest { id, name: LocalizedText, version, api_version: ApiVersion,
                  entry: AssetPath, layout: LayoutSpec, signals: SignalSet,
                  optional_signals: SignalSet, interactive: bool,
                  permissions: Permissions, settings: SettingSchema }
struct SettingSchema(Vec<SettingDef>);   // biết default, kẹp giá trị, nhận loại chưa hỗ trợ
struct Permissions { network: Vec<Hostname> }

// Entity / aggregate root
struct Plugin { manifest: Manifest, source: PluginSource /* Builtin | Installed | DevFolder */ }
impl Plugin {
    fn can_be_replaced_by(&self, incoming: &Manifest) -> Result<(), CatalogError>; // chỉ version cao hơn
    fn declared_capabilities(&self) -> Vec<Capability>;  // để UI hiện quyền
}

// Domain service
struct ManifestValidator<'a> { known: &'a KnownCapabilities }
impl ManifestValidator<'_> { fn validate(&self, raw: RawManifest) -> Result<Manifest, ManifestError>; }

// Port (application/ports.rs)
trait PluginRepository { fn get(&self, id: &PluginId) -> Option<Plugin>; fn list(&self) -> Vec<Plugin>;
                         fn save(&self, pkg: StagedPackage) -> Result<Plugin>; fn remove(&self, id) -> Result<()>; }
trait PackageReader { fn stage(&self, zip: &Path) -> Result<StagedPackage, PackageError>; } // giải nén an toàn
```

### 3.2 Scene Composition

```rust
struct InstanceId(Uuid);
enum Layout { Full { height_ratio: Ratio }, Region { from: Fraction, to: Fraction, height_ratio: Ratio } }
struct Opacity(f32);                      // 0.0–1.0, tạo qua Opacity::new → kẹp
struct SettingValues(Map<String, Value>); // luôn khớp SettingSchema
enum AssetRef { Bundled(String), UserFile(String) } // domain không biết URL; adapter đổi ra URL

struct Instance { id, plugin_id, enabled, interactive, layout, opacity, values: SettingValues, status: InstanceStatus }

struct Scene { id: SceneId, name: SceneName, instances: Vec<Instance> } // aggregate root
impl Scene {
    fn add_instance(&mut self, plugin: &Plugin) -> &Instance;            // dùng default từ schema
    fn update_values(&mut self, id, patch, schema: &SettingSchema) -> Result<()>; // kẹp theo schema
    fn reorder(&mut self, ids: &[InstanceId]) -> Result<()>;
    fn reconcile(&mut self, catalog: &[Plugin]);                         // missing / ok / key mới
    fn enabled_count(&self) -> usize;
    fn exceeds_soft_limit(&self) -> bool { self.enabled_count() > 8 }
}

struct SceneBook { scenes: Vec<Scene>, active: SceneId, global: GlobalSettings, schema_version: u32 }
impl SceneBook { fn delete_scene(&mut self, id) -> Result<()>; /* không cho xóa cảnh cuối */ }

trait SceneRepository { fn load(&self) -> SceneBook; fn save(&self, book: &SceneBook) -> Result<()>; }
```

### 3.3 Signals

```rust
struct SignalName(String);                // regex tên + namespace
struct SignalDescriptor { name, permission_label: LocalizedText, max_rate_hz: u32 }
trait SignalProvider: Send { fn descriptor(&self) -> SignalDescriptor;
                             fn start(&mut self, emit: SignalEmitter); fn stop(&mut self); }
struct SignalRegistry { providers: BTreeMap<SignalName, Box<dyn SignalProvider>> }
impl SignalRegistry { fn register(..); fn known(&self) -> KnownSignals; fn apply(&mut self, subs: &SubscriptionSet); }
```
`SignalRegistry` nằm ở **application** (nó điều phối provider). `SignalDescriptor`, `SignalName`, `SubscriptionSet` nằm ở **domain**. Mỗi provider thật (cursor, audio…) là **adapter** ở infrastructure.

### 3.4 Display

```rust
struct ScreenRect { x, y, w, h }                         // pixel vật lý
struct TaskbarGeometry { rect: ScreenRect, dpi: Dpi, autohide: bool }
struct SystemSnapshot { taskbar: TaskbarGeometry, fullscreen: bool, on_battery: bool, window_touching: bool }

struct OverlayLayout;    impl OverlayLayout { fn compute(t: &TaskbarGeometry, g: &GlobalSettings) -> OverlayGeometry; }
struct VisibilityPolicy; impl VisibilityPolicy { fn decide(s: &SystemSnapshot, g: &GlobalSettings) -> Decision; }
struct InteractionPolicy;impl InteractionPolicy { fn pick_target(p, regions, button_down, current) -> Option<InstanceId>; }

trait SystemProbe   { fn snapshot(&self) -> Option<SystemSnapshot>; }   // adapter: Win32
trait OverlaySurface { fn place(&self, g: &OverlayGeometry) -> bool; fn set_click_through(&self, on: bool); fn reassert_topmost(&self); }
```

### 3.5 Plugin Runtime (overlay, TypeScript, OOP bằng class)

```ts
type RuntimeState = "loading" | "ready" | "paused" | "failed" | "destroyed";
class InstanceRuntime {          // một iframe = một đối tượng, có máy trạng thái rõ ràng
  constructor(spec: ResolvedInstance, channel: PluginChannel, clock: Clock);
  state: RuntimeState;
  mount(container: HTMLElement): void;  pause(): void;  resume(): void;
  updateSettings(v): void;  resize(g: PluginGeometry): void;  deliver(signal, payload): void;
  setHitRegions(r: Rect[]): void;  destroy(reason?): void;
}
class RuntimeManager { apply(scene, overlayState): void; /* diff theo id, tạo/hủy InstanceRuntime */ }
class Watchdog { track(rt: InstanceRuntime): void; /* chỉ ping khi state === "ready"; treo → báo pluginHung một lần cho cả plugin */ }
class MessageRouter { route(ev: MessageEvent): void; /* xác thực nguồn + định dạng */ }
interface HostBridge { /* port tới Rust: storage, log, subscriptions, hitRegions, failed, pluginHung */ }
class TauriHostBridge implements HostBridge {}   // adapter
```

**Cách ly plugin** ([ADR 0007](decisions/0007-moi-plugin-mot-origin-giet-renderer.md), theo spike Task 0):
- Overlay và mọi plugin nằm trong **một** webview. Chromium cho mỗi *site* một tiến trình renderer, nên mỗi plugin được phục vụ từ origin riêng `http://tdpN.localhost` (bể 32 scheme, cấp slot theo plugin). Nhờ vậy mỗi plugin một renderer, và overlay không bao giờ treo theo plugin.
- Plugin treo (không pong sau 5 s) thì gỡ iframe **không** đủ: renderer vẫn ăn 100% CPU. Rust giết đúng renderer đó qua port `PluginProcessControl` (adapter `win32/webview_processes.rs`, dùng `GetProcessExtendedInfos` của WebView2), rồi đánh dấu **mọi** instance của plugin đó `failed` (treo là sự kiện cấp plugin, vì các instance chung renderer).
- Luật an toàn: chỉ giết renderer mà mọi frame đều thuộc origin của plugin đó.

---

## 4. Use case (application layer)

| Use case | Đầu vào | Việc làm | Phát event |
|---|---|---|---|
| `PreviewImport` | đường dẫn zip | `PackageReader.stage` → `ManifestValidator` → `Plugin.can_be_replaced_by` | — |
| `ConfirmImport` | preview id | `PluginTransfer`: `CatalogService.confirm_import`, rồi nếu có `instance.json` thì `SceneService.add_instance_from_preset` (không giữ hai khóa cùng lúc) | `CatalogChanged`, `SceneChanged` |
| `ExportPlugin` / `ExportInstance` | id, file `.zip` đích | `PackageWriter.write`; `ExportInstance` kèm cấu hình và ảnh, qua `PluginTransfer` | — |
| `RemovePlugin` | plugin id | xóa; `Scene.reconcile` → instance thành `missing` | `CatalogChanged`, `SceneChanged`; bản có sẵn hiện ra thay thì thêm `PluginReloaded` |
| `AddInstance` / `UpdateInstance` / `RemoveInstance` / `ReorderInstances` | … | sửa qua `Scene`, lưu `SceneRepository` | `SceneChanged` |
| `SetInstanceImage` | instance, key, file | copy qua `AssetStore` port → `AssetRef::UserFile` | `SceneChanged` |
| `SwitchScene`, `CreateScene`, `RenameScene`, `DeleteScene` | … | qua `SceneBook` | `SceneChanged` |
| `UpdateGlobalSettings` | `GlobalSettings` | lưu; báo `OverlayCoordinator` tính lại | `OverlayStateChanged` |
| `OverlayCoordinator` (chạy nền) | `SystemProbe` mỗi khi có thay đổi | `OverlayLayout` + `VisibilityPolicy` → `OverlaySurface` | `OverlayStateChanged` |
| `UpdateSubscriptions` | danh sách tín hiệu | `SignalRegistry.apply` | — |
| `UpdateHitRegions` + `InteractionTracker` | vùng click | `InteractionPolicy` → `OverlaySurface.set_click_through` | `CaptureTargetChanged` |
| `InstanceStorage` get/set/remove | … | `KvStore` port, quota 1 MB | — |
| `MarkInstanceFailed` | id, lý do | `Instance.status = Failed` | `SceneChanged` |

Mọi event đi qua port `EventPublisher`. Adapter `TauriEventPublisher` đổi event thành Tauri event (`scene-changed`, `overlay-state`, …) để overlay và cửa sổ cài đặt nhận.

---

## 5. Cấu trúc thư mục

```
src-tauri/src/
  lib.rs                      # composition root: tạo adapter, cắm vào use case, đăng ký command
  domain/
    shared/   {ids.rs, localized.rs, errors.rs, ratio.rs}
    catalog/  {manifest.rs, plugin.rs, setting_schema.rs, permissions.rs, validator.rs, capabilities.rs}
    scene/    {scene.rs, instance.rs, layout.rs, setting_values.rs, scene_book.rs, global_settings.rs}
    signal/   {name.rs, descriptor.rs, subscription.rs}
    display/  {geometry.rs, visibility_policy.rs, interaction_policy.rs}
    events.rs
  application/
    ports.rs                  # PluginRepository, PackageReader, SceneRepository, AssetStore, KvStore,
                              # SystemProbe, OverlaySurface, EventPublisher, Clock, PluginProcessControl
    catalog_service.rs        # PreviewImport, ConfirmImport, RemovePlugin, Export…
    scene_service.rs          # mọi use case về cảnh/instance/global
    overlay_coordinator.rs
    signal_registry.rs
    interaction_tracker.rs
    instance_storage.rs
    plugin_transfer.rs        # import kèm cấu hình, chia sẻ instance
    dev_reload.rs, dev_log.rs # thư mục dev: nạp, tải lại, gỡ; log cho tab Dev
    global_control.rs         # sửa cài đặt chung từ khay và từ cửa sổ cài đặt
    errors.rs                 # AppError { code, detail } gửi lên UI, UI dịch theo code
  infrastructure/
    fs_plugin_repository.rs, zip_package_reader.rs, json_scene_repository.rs (+ migrations),
    fs_asset_store.rs, json_kv_store.rs, plugin_protocol.rs (bể origin tdpN + CSP + Connection-Allowlist, ADR 0010), dev_folder_watcher.rs,
    tauri_event_publisher.rs, log_sink.rs
    win32/   {system_probe.rs, overlay_surface.rs, win_events.rs, fonts.rs, webview_processes.rs, media.rs, sys_load.rs, webview_audio.rs}
    signals/ {cursor.rs, time.rs, system.rs, audio.rs, brightness.rs, mic.rs, now_playing.rs, sys_load.rs}
  presentation/
    commands/ {catalog.rs, scenes.rs, global.rs, overlay.rs, dev.rs, backup.rs}
    tray.rs
src/
  shared/bindings.ts          # SINH TỰ ĐỘNG từ Rust (tauri-specta), không sửa tay
  shared/protocol.ts          # giao thức plugin (theo spec)
  overlay/
    domain/  {InstanceRuntime.ts, RuntimeManager.ts, Watchdog.ts, HitRegions.ts, geometry.ts,
              HostRequests.ts, SoundBoard.ts}   # plugin nhờ host làm việc, phát tiếng (ADR 0014)
    adapters/{TauriHostBridge.ts, IframeChannel.ts, WebAudioPlayer.ts}
    MessageRouter.ts, main.ts
  settings/
    api/client.ts             # bọc bindings, xử lý AppError
    features/{scenes,plugins,global,dev}/   # mỗi feature: components + hooks
    form/{SettingsForm.tsx, controlRegistry.ts}
    i18n.ts, App.tsx
plugins/                      # plugin có sẵn, tách khỏi code app (ADR 0009, plugins/README.md)
  builtin/{builtin.json, <tên>/…}, tests/
plugins-dev/{debug, bad-loop, bad-errors, bad-fetch, bad-exfil, bad-ipc}
src-tauri/permissions/        # lệnh nào thuộc cửa sổ nào; thêm command là phải thêm ở đây (có test)
src-tauri/installer/hooks.nsh # bước kiểm WebView2 của bộ cài
```

---

## 6. Quy ước

- **Quy tắc phụ thuộc** ở mục 1.4 được kiểm tự động: test `architecture_rules` quét `src-tauri/src/domain/**` và fail nếu thấy `tauri::`, `windows::`, `std::fs`, `cpal`, `wmi`, `zip::`.
- **Value object tự kiểm tra khi tạo** (`PluginId::parse`, `Opacity::new`): đã có giá trị thì chắc chắn hợp lệ, code phía sau không phải kiểm lại.
- **Lỗi**: domain trả lỗi riêng từng context; application gom về `AppError { code, … }`; UI dịch theo `code`.
- **Kiểu Rust ↔ TS**: sinh bằng `tauri-specta`, chạy khi build dev. Không viết tay kiểu dùng chung.
- **Dữ liệu bền vững có `schema_version`** và hàm migrate theo từng phiên bản.
- **Không over-engineer**: chỉ tạo trait (port) khi có ít nhất hai bản cài đặt, hoặc cần thay bằng bản giả khi test. Hiện tại mọi port trong `ports.rs` đều thỏa điều kiện này.
- **Test theo tầng**: domain (unit, nhiều nhất), application (dùng port giả, in-memory), infrastructure (tempdir, zip thật), Win32 (checklist thủ công).
