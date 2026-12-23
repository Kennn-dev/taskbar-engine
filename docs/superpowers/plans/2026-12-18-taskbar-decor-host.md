# Taskbar Decor Host — Implementation Plan (v2, theo kiến trúc domain)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Xây app host cho Windows. App chạy các plugin web (Plugin API v1) trên một overlay trong suốt, click xuyên, đặt đè lên taskbar. Kèm theo: màn hình cài đặt tự sinh từ manifest, registry tín hiệu có thể mở rộng, click/kéo bật tắt được, và import/export plugin bằng zip.

**Architecture:** Kiến trúc phân lớp theo domain (DDD-lite), chi tiết trong `docs/architecture.md`.
- Rust chia 4 lớp: `domain/` (Rust thuần, chứa quy tắc), `application/` (use case + port), `infrastructure/` (file, zip, Win32, cpal, WMI, Tauri events), `presentation/` (commands, tray). `lib.rs` là composition root.
- Overlay viết bằng TS thuần, theo class: `InstanceRuntime` (có máy trạng thái), `RuntimeManager`, `Watchdog`, `MessageRouter`, cùng port `HostBridge`.
- Cửa sổ cài đặt dùng React, chia theo feature.
- Kiểu dữ liệu dùng chung Rust ↔ TS được sinh tự động bằng `tauri-specta`.

**Tech Stack:**
- Tauri 2, Rust stable, `tauri-specta` + `specta`, `serde`, `thiserror`, `tracing` + `tracing-appender`, `windows`, `cpal`, `realfft`, `wmi`, `zip`, `semver`, `uuid`, `notify`, `chrono`, `tauri-plugin-autostart`, `tauri-plugin-dialog`.
- Frontend: Vite, TypeScript, React 18, `@dnd-kit/sortable`, Vitest + @testing-library/react + jsdom.

**Spec:**
- `docs/superpowers/specs/2026-12-18-taskbar-decor-design.md`
- `docs/superpowers/specs/2026-12-18-plugin-api-spec.md` (nguồn chuẩn cho giao thức)
- `docs/architecture.md` (lớp, domain model, cây thư mục)
- `docs/reviews/2026-12-18-senior-review.md` (các phát hiện mà plan này xử lý)

## Global Constraints

- Windows 10/11, taskbar ở cạnh dưới màn hình chính. Không inject vào explorer.exe.
- Identifier trung tính, cố định ngay từ đầu: `app.decorhost.desktop`. `productName` là `Taskbar Decor`, đổi tên sau được mà không đổi identifier, nên không mất dữ liệu người dùng (review #14).
- **Quy tắc phụ thuộc**: `domain/` không dùng `tauri`, `windows`, `std::fs`, `cpal`, `wmi`, `zip`, `notify`. `application/` chỉ biết `domain/` và trait trong `application/ports.rs`. Có test `architecture_rules` kiểm tự động.
- **Đồng thời** (review #4): mỗi service giữ aggregate của nó sau một `Mutex`. Use case làm theo thứ tự khóa → sửa → lưu → **nhả khóa** → publish event. Không giữ khóa khi gọi Win32, IO chậm, hay emit event. Không bao giờ khóa hai service lồng nhau.
- **Lỗi** gửi lên UI là `AppError { code: AppErrorCode, detail: Option<String> }`, có `code` ổn định. UI dịch theo `code`.
- Kiểu dữ liệu dùng chung lấy từ `src/shared/bindings.ts` (do `tauri-specta` sinh ra). **Không sửa tay file này.**
- `apiVersion` được hỗ trợ: `[1]`. Tên tín hiệu theo regex `^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)*$`.
- Mỗi plugin một origin `http://tdpN.localhost` (bể scheme cố định, ADR 0007), để mỗi plugin một renderer. Không bao giờ phục vụ hai plugin từ cùng một origin.
- Iframe plugin dùng `sandbox="allow-scripts"`, tuyệt đối không có `allow-same-origin`. Overlay không nhận phím, không giành focus (`WS_EX_NOACTIVATE`). Overlay chỉ bắt chuột khi con trỏ nằm trong vùng nhận click của một instance có `interactionEnabled`, hoặc khi đang kéo.
- Gói plugin tối đa 50 MB sau giải nén và tối đa 5 000 file. Storage tối đa 1 048 576 byte mỗi instance. Watchdog ping mỗi 1 s, gỡ instance nếu không có pong sau 5 s hoặc có hơn 20 lỗi trong một phút.
- `cursor` tối đa ~60 Hz và chỉ gửi khi chuột di chuyển. `audio` có 32 dải, gửi ~30–60 Hz, và gửi một gói toàn 0 khi chuyển sang im lặng. `time` gửi mỗi giây.
- Phần tràn: `auto` (mặc định) / `always` / `never`. Tỉ lệ mặc định 1.5, chỉnh được trong khoảng 1.0–3.0. Chuyển trạng thái mờ dần trong 200 ms.
- Mặc định: `pauseOnBattery = true`, `autostart = false`, `allowClicks = true`, `language = "vi"`. Cảnh báo khi một cảnh có hơn 8 instance đang bật.
- Dữ liệu bền vững có `schema_version` (bắt đầu từ `1`), ghi nguyên tử (ghi ra `.tmp` rồi rename). File hỏng thì lưu lại thành `.bak` và dùng giá trị mặc định.
- Log ghi ra file xoay vòng trong `app_log_dir()`: 3 file, mỗi file 1 MB (review #9).
- Hiệu năng mục tiêu: host chạy kèm một plugin đơn giản thì CPU dưới 2%, RAM dưới ~120 MB.

## Review Focus

1. **Explorer.exe khởi động lại** (taskbar bị tạo lại): overlay phải tự đặt lại vị trí và vẫn nằm trên cùng. Test ở Task 10 (probe giả) và checklist thủ công.
2. **DPI hoặc độ phân giải đổi khi app đang chạy**: hình học được tính lại, plugin nhận `resize`. Test ở Task 6 và Task 7.
3. **Zip độc hại hoặc sai cấu trúc** (path traversal, zip bomb, manifest không nằm ở gốc, version thấp hơn bản đã cài): bị từ chối với `code` rõ ràng. Test ở Task 2 và Task 3.
4. **Gỡ plugin khi các cảnh vẫn dùng nó**: instance chuyển sang `missing`, cài lại thì chạy lại. Test ở Task 5.
5. **`app-data.json` hỏng hoặc thuộc schema cũ**: dùng mặc định và giữ `.bak`, hoặc migrate đúng. Test ở Task 5.

## Milestones (Nhat QA thủ công)

- **M0** (sau Task 0): đọc kết quả spike, quyết định giữ hay đổi mô hình iframe.
- **M1** (sau Task 9): overlay nằm đúng trên taskbar, plugin debug chạy được, có màn hình cài đặt tối giản để thêm/bớt instance và chỉnh tùy chỉnh (review #13).
- **M2** (sau Task 16): đủ ẩn/hiện, phần tràn, watchdog, storage, mọi tín hiệu, click/kéo.
- **M3** (sau Task 20): màn hình cài đặt đầy đủ, tray, bộ cài, số đo hiệu năng.

## File Structure

Theo `docs/architecture.md` mục 5. Tóm tắt:

```
src-tauri/src/
  lib.rs                                   # composition root
  domain/{shared, catalog, scene, signal, display}/ , domain/events.rs
  application/{ports.rs, errors.rs, catalog_service.rs, scene_service.rs, overlay_coordinator.rs,
               signal_registry.rs, interaction_tracker.rs, instance_storage.rs, scene_resolver.rs}
  infrastructure/{zip_package_reader.rs, fs_plugin_repository.rs, json_scene_repository.rs, migrations.rs,
                  fs_asset_store.rs, json_kv_store.rs, plugin_protocol.rs, dev_folder_watcher.rs,
                  tauri_event_publisher.rs, log_sink.rs, system_clock.rs,
                  win32/{system_probe.rs, overlay_surface.rs, win_events.rs, fonts.rs, webview_processes.rs},
                  signals/{cursor.rs, time.rs, system.rs, audio.rs, brightness.rs}}
  presentation/{commands/{catalog.rs, scenes.rs, global.rs, overlay.rs, dev.rs}, tray.rs}
src-tauri/tests/architecture_rules.rs
src/shared/{bindings.ts (generated), protocol.ts}
src/overlay/{domain/{InstanceRuntime,RuntimeManager,Watchdog,HitRegions,geometry}.ts,
             adapters/{TauriHostBridge,IframeChannel}.ts, MessageRouter.ts, main.ts, index.html}
src/settings/{api/client.ts, form/{SettingsForm.tsx, controlRegistry.ts},
              features/{scenes,plugins,global,dev}/, i18n.ts, App.tsx, main.tsx, index.html}
plugins-dev/{debug, bad-loop, bad-errors, bad-fetch, bad-exfil, bad-ipc}
spikes/webview2-isolation/        # Task 0, code bỏ đi sau khi có kết quả
```

## Các kênh Rust ↔ frontend

**Event (`EventPublisher` → `TauriEventPublisher`):**

| Event | Payload |
|---|---|
| `scene-changed` | `ResolvedScene` |
| `overlay-state` | `OverlayState` |
| `signal` | `{ name, payload }` |
| `capture-target` | `{ instanceId \| null }` |
| `plugin-reloaded` | `{ pluginId }` |
| `highlight-instance` | `{ instanceId \| null }` |
| `catalog-changed` | `()` |

**DTO chính** (struct Rust có `#[derive(Serialize, Type)]` và `#[serde(rename_all = "camelCase")]`, được sinh sang TS):
- `OverlayState { visible, paused, overflowAllowed, overlay: { width, height }, taskbarTop, taskbarHeight, dpr }`. Đơn vị là CSS px.
- `ResolvedInstance { id, pluginId, entryUrl, signals: string[], locale, layout: LayoutDto, opacity, settings: Record<string, JsonValue>, interactionEnabled }`
- `ResolvedScene { id, instances: ResolvedInstance[] }`. Thứ tự mảng là thứ tự lớp, phần tử cuối nằm trên cùng.
- `SignalDescriptor { name, permissionLabel: { vi, en }, maxRateHz }`

---

### Task 0: Spike — cách ly iframe trong WebView2 (review #1)

**Files:**
- Create: `spikes/webview2-isolation/` (Tauri app tối giản: một cửa sổ, 3 iframe sandbox), `docs/spikes/2026-webview2-isolation.md`

Code ở đây là code bỏ đi. Không cần test, không cần cấu trúc lớp.

- [x] **Step 1:** Tạo app gồm một trang host hiển thị đồng hồ chạy bằng `requestAnimationFrame`, và 3 iframe `sandbox="allow-scripts"` được phục vụ qua custom protocol:
  - A: vẽ animation bình thường;
  - B: sau 3 s thì chạy `while(true){}`;
  - C: ném lỗi liên tục.
- [x] **Step 2:** Chạy trên Windows 11 với WebView2 bản stable mới nhất. Ghi lại: _(2026-12-19: (a)–(d); 2026-12-20: (e). Kết quả ở `docs/qa/M0-webview2-isolation.md`)_
  - (a) đồng hồ của host và iframe A có còn chạy sau khi B treo không;
  - (b) Task Manager hiển thị bao nhiêu tiến trình WebView2;
  - (c) gỡ iframe B ra khỏi DOM có giải phóng được không;
  - (d) đặt `display:none` cho iframe có làm dừng `requestAnimationFrame` không;
  - (e) chuyển `set_ignore_cursor_events` qua lại mỗi 16 ms có làm nhấp nháy hoặc trễ click không.
- [x] **Step 3:** Viết kết quả vào `docs/spikes/2026-webview2-isolation.md` và kết luận theo một trong ba hướng:
  - **Giữ nguyên**: iframe chạy ở tiến trình riêng, hoặc host vẫn sống khi iframe treo.
  - **Watchdog cấp host**: treo chung tiến trình, nhưng tải lại webview overlay thì cứu được. Giữ thiết kế, Task 11 thêm ping từ Rust tới overlay.
  - **Mỗi plugin một webview**: phải sửa `docs/architecture.md` và plan trước khi làm Task 7.
  - _Kết quả 2026-12-19: hướng thứ tư, **mỗi plugin một origin + watchdog giết đúng renderer**, theo [ADR 0007](../../decisions/0007-moi-plugin-mot-origin-giet-renderer.md). Đã sửa Task 4, 7, 11 và `docs/architecture.md`._
- [x] **Step 4:** Commit `spike: webview2 iframe isolation`. **Dừng ở đây để Nhat duyệt M0.**

### Task 1: Scaffold, các lớp, specta, log, luật kiến trúc

**Files:**
- Create: project Tauri 2 + Vite (hai trang `overlay`, `settings`); cây thư mục `src-tauri/src/{domain,application,infrastructure,presentation}` có `mod.rs`; `src-tauri/src/infrastructure/log_sink.rs`; `src-tauri/tests/architecture_rules.rs`; `vitest.config.ts`
- Modify: `tauri.conf.json`: identifier `app.decorhost.desktop`. Cửa sổ `overlay`: `transparent`, `decorations:false`, `alwaysOnTop`, `skipTaskbar`, `visible:false`, `shadow:false`, `focus:false`. Cửa sổ `settings`: 960×640, `visible:false`.
- Test: `src-tauri/tests/architecture_rules.rs`, `src-tauri/tests/bindings.rs` (test kiểm bindings; đặt ở `tests/` vì luật `presentation-thin` cấm `std::fs` trong presentation/)

**Interfaces:**
- Produces:
  - `log_sink::init(dir: &Path) -> WorkerGuard`: `tracing` ghi vào file xoay vòng, 3 file × 1 MB
  - `presentation::commands::specta_builder() -> tauri_specta::Builder`: nơi đăng ký mọi command và event
  - Ở debug build, app tự export `src/shared/bindings.ts` khi khởi động

- [x] **Step 1:** Viết các test sau:
  - `architecture_rules::domain_is_pure`: quét mọi file `.rs` trong `src/domain/`, fail nếu chứa `tauri::`, `windows::`, `std::fs`, `cpal::`, `wmi::`, `zip::`, `notify::`
  - `architecture_rules::application_has_no_infra`: quét `src/application/`, fail nếu chứa `crate::infrastructure` hoặc `crate::presentation`
  - `bindings_are_up_to_date`: export ra file tạm rồi so với `src/shared/bindings.ts`
- [x] **Step 2:** Run `cargo test` → PASS (lúc này các thư mục còn rỗng). Thêm thử `use std::fs;` vào một file domain → `domain_is_pure` FAIL. Xóa dòng đó đi.
- [x] **Step 3:** Run `npm run tauri dev` → app chạy, có file log trong `app_log_dir()`. Run `npm test` → PASS (smoke test).
- [x] **Step 4:** Repo đã có sẵn `docs/`, `CLAUDE.md`, `.claude/` (skill, hook, lệnh) và `scripts/git-hooks/pre-commit`. Đừng ghi đè lên chúng khi scaffold (`npm create tauri-app` tạo vào thư mục tạm rồi chép sang). Chạy `node .claude/skills/architecture-guard/scripts/check-architecture.mjs` → sạch. Commit `chore: scaffold layered tauri app`.

### Task 2: Domain Catalog — manifest, schema, plugin

**Files:**
- Create: `domain/shared/{ids.rs, localized.rs, errors.rs, ratio.rs}`, `domain/catalog/{manifest.rs, setting_schema.rs, permissions.rs, capabilities.rs, validator.rs, plugin.rs}`, `domain/signal/name.rs`
- Test: mod tests trong từng file; fixture JSON ở `src-tauri/tests/fixtures/manifests/`

**Interfaces:**
- Produces:
  - Value object `PluginId::parse(&str)` (regex `^[a-z0-9][a-z0-9.-]{1,63}$`), `PluginVersion`, `ApiVersion`, `SignalName::parse`, `Hostname::parse`, `AssetPath::parse` (không cho chứa `..`, không cho là đường dẫn tuyệt đối).
  - `LocalizedText { Plain(String) | Map{vi,en} }` kèm `fn get(&self, lang: Lang) -> String`. Thứ tự dự phòng: ngôn ngữ yêu cầu → vi → en.
  - `SettingDef` có các loại: `Text`, `Textarea`, `Number`, `Range`, `Boolean`, `Select`, `Color`, `Image`, `Font`, `Unsupported { type_name, default }`. `SettingSchema(Vec<SettingDef>)` có `fn defaults(&self) -> Map` và `fn coerce(&self, key, value) -> Result<Value, SchemaError>` (kẹp `min`/`max`, làm tròn theo `step`, kiểm tra option của `select`, kiểm tra màu hex).
  - `KnownCapabilities { signals: HashSet<SignalName>, setting_types: HashSet<String> }` kèm `fn v1_defaults()`.
  - `ManifestValidator::new(&KnownCapabilities).validate(raw: RawManifest, files: &dyn Fn(&AssetPath) -> bool) -> Result<Manifest, ManifestError>`. Validator nhận một closure để hỏi file có tồn tại không, nên domain không cần đọc ổ đĩa.
  - `Plugin { manifest, source: PluginSource::{Installed, DevFolder} }` kèm `fn can_be_replaced_by(&self, incoming: &Manifest) -> Result<(), CatalogError>` và `fn capabilities(&self) -> Vec<Capability>`. `Capability` gồm `Signal(SignalName) | Network(Hostname) | Interactive`.
  - `ManifestError` có các biến thể: `InvalidField{field}`, `UnsupportedApi(u32)`, `NeedsNewerApp{missing: Vec<String>}`, `MissingFile(String)`, `DuplicateSettingKey(String)`.

- [x] **Step 1:** Viết các test sau:
  - Manifest đầy đủ trong spec mục 3 → parse OK
  - `rejects_bad_id`
  - `rejects_api_2`
  - `rejects_missing_entry_file`
  - `rejects_range_without_step`
  - `rejects_duplicate_setting_keys`
  - `rejects_unknown_required_signal` → `NeedsNewerApp{["gps"]}`
  - `ignores_unknown_optional_signal`
  - `rejects_bad_signal_name`
  - `unknown_setting_type_is_unsupported_with_default` (thiếu `default` thì phải lỗi)
  - `rejects_bad_network_domain`
  - `asset_path_rejects_dotdot`
  - `coerce_clamps_range_and_rounds_step`
  - `coerce_rejects_bad_select_option`
  - `defaults_fill_all_keys`
  - `replace_only_with_higher_version`
  - `capabilities_list_signals_network_interactive`
  - `localized_fallback_order`
- [x] **Step 2:** Run `cargo test domain::catalog` → FAIL. Implement. Run lại → PASS. Run `cargo test architecture_rules` → PASS.
- [x] **Step 3:** Commit `feat(domain): catalog model and manifest validation`.

### Task 3: Import/cài plugin — port, adapter, CatalogService, AppError

**Files:**
- Create: `application/ports.rs` (khai báo mọi port, xem Interfaces), `application/errors.rs`, `application/catalog_service.rs`, `infrastructure/zip_package_reader.rs`, `infrastructure/fs_plugin_repository.rs`
- Test: `catalog_service.rs` (dùng port giả in-memory), `zip_package_reader.rs` và `fs_plugin_repository.rs` (thư mục tạm qua `infrastructure/test_support.rs`, không thêm crate `tempfile`)

**Interfaces:**
- Produces:
  - `ports.rs` _(đã làm khác plan bản đầu; ghi theo code thật)_:
    - `PluginRepository { scan() -> Vec<StoredPackage>, install(&StagedPackage, &PluginId) -> PathBuf, read_dev_folder(dir), register_dev_folder(id, dir), remove(id, source), purge_trash() }`. Dưới khóa chỉ đổi tên thư mục; `purge_trash` (xóa đệ quy) gọi sau khi nhả khóa. `dir_of(id)` nằm ở `CatalogService`.
    - `PackageReader { stage(zip) -> Result<StagedPackage, PackageError>, discard(&StagedPackage) }`; `StagedPackage { staging_dir, raw_manifest, files: HashSet<AssetPath>, instance_preset: Option<InstancePreset> }`
    - `PackageWriter { write(dir, extra: &[(name, bytes)], dest) }`, `EventPublisher { publish(DomainEvent) }`, `Clock { now_ms() }`
    - Port của task sau (`SceneRepository`, `AssetStore`, `KvStore`, `SystemProbe`, `OverlaySurface`, `PluginProcessControl`) do **task dùng tới tự khai báo** (Task 5, 6, 10, 11, 12), khi đã có kiểu domain của chúng.
  - `AppError { code: AppErrorCode, detail }`. Các mã: `ZipUnsafePath`, `ZipTooLarge`, `ZipTooManyFiles`, `ManifestNotAtRoot`, `ManifestInvalid`, `PluginNeedsNewerApp`, `VersionNotHigher`, `PluginNotFound`, `PluginIdConflict`, `PreviewNotFound`, `LastSceneCannotBeDeleted`, `StorageQuotaExceeded`, `OriginPoolExhausted`, `RendererKillFailed`, `Io`. Có `From<ManifestError>`, `From<CatalogError>`, `From<PackageError>`, `From<AssetError>` (Task 4). Mỗi mã có bản dịch vi/en.
  - `CatalogService` (bên trong có `Mutex<CatalogState>`):
    - `preview_import(zip) -> Result<ImportPreview, AppError>`. `ImportPreview { preview_id, manifest_summary, capabilities, is_update, current_version }`
    - `confirm_import(preview_id) -> Result<ConfirmedImport { plugin, preset }, AppError>`: publish `CatalogChanged`; nếu gói có `instance.json` thì trả kèm preset cho Task 17 dùng
    - `cancel_import(preview_id)`, `remove(id)`, `export(id, dest)`, `dir_of(id)`, `get(id)`, `register_dev_folder(path)`, `list() -> Vec<PluginSummary>`, `known_capabilities()`
  - `ZipPackageReader::new(limit_bytes, limit_files)`: kiểm tổng `size()` khai báo **trước** khi giải nén, đồng thời đếm byte thật lúc ghi và dừng ngay khi vượt (review #11). Dùng `enclosed_name()`, bỏ qua `__MACOSX/`.

- [x] **Step 1:** Viết các test sau:
  - adapter:
    - `rejects_traversal_entry`: không có file nào bị ghi ra ngoài thư mục staging
    - `rejects_declared_size_over_limit_before_extract`
    - `stops_when_actual_bytes_exceed_limit`: entry khai `size` nhỏ nhưng dữ liệu thật lớn
    - `rejects_over_5000_files`
    - `manifest_not_at_root`
    - `install_replaces_atomically`
    - `dev_folder_not_copied`
  - service (port giả):
    - `preview_marks_update_and_current_version`
    - `confirm_rejects_lower_version_with_code`
    - `confirm_publishes_catalog_changed_after_unlock`: publisher giả thử khóa service trong lúc nhận event và không được deadlock
    - `remove_publishes`
    - `staging_cleaned_after_confirm_or_expiry`
- [x] **Step 2:** Run `cargo test catalog` → FAIL. Implement. Run lại → PASS.
- [x] **Step 3:** Commit `feat: plugin import with safe zip reader`.

### Task 4: Custom protocol theo bể `tdpN` (mỗi plugin một origin), CSP, AssetRef → URL

**Files:**
- Create: `infrastructure/plugin_protocol.rs`
- Modify: `lib.rs` (đăng ký `register_asynchronous_uri_scheme_protocol` cho từng scheme `tdp0` … `tdp31`; handler lấy `Arc<PluginProtocol>` qua `try_state`, đọc file trong `spawn_blocking`, panic thì trả 500; chưa có state thì 503; ADR 0007)
- Test: mod tests

**Interfaces:**
- Consumes: trait `ProtocolLookup { plugin(id) -> Option<(PathBuf, Manifest)>, instance_owner(InstanceId) -> Option<PluginId>, user_files_dir(InstanceId) -> Option<PathBuf> }` (khai báo trong `plugin_protocol.rs`, composition root cài ở Task 8 từ `CatalogService` + `SceneService`), `Manifest.permissions`, `AssetRef` (Task 5 định nghĩa; ở task này tạm khai báo trong `domain/scene/asset_ref.rs`)
- Produces:
  - _Nếu ADR 0007 bị thay thế thì quay lại một origin `tdplugin` chung._
  - `struct OriginPool` (32 slot): `fn slot_for(&mut self, id: &PluginId) -> Result<u8, AssetError>` (cấp slot trống hoặc trả slot đã cấp), `fn plugin_at(slot) -> Option<PluginId>`, `fn origin_of(id) -> Option<Origin>`. Hết slot → `AssetError::OriginPoolExhausted` (→ `AppErrorCode::OriginPoolExhausted`).
  - **Hết slot**: instance nào không cấp được slot thì bị loại khỏi `ResolvedScene` và `mark_failed` với code `OriginPoolExhausted`. Các instance khác vẫn mount bình thường; lỗi không làm hỏng cả cảnh (Task 8 nối phần này).
  - **Vòng đời slot**: slot được cấp khi dựng `ResolvedScene` (`entry_url` gọi `slot_for`) và **không nhả trong phiên chạy**. Gỡ plugin cũng không nhả. Nhờ vậy một origin không bao giờ phục vụ hai plugin, kể cả qua cache HTTP hay renderer cũ còn sống. Khởi động lại app thì pool trống.
  - Pool là trạng thái dùng chung giữa protocol handler và lệnh, nằm sau `Mutex`. Khóa → tra hoặc cấp slot → **nhả khóa** → đọc file. Không giữ khóa khi làm IO.
  - URL file plugin: `http://tdp<N>.localhost/p/<path>` (slot N của plugin)
  - URL file người dùng: `http://tdp<N>.localhost/u/<instanceId>/<file>`, chỉ phục vụ khi instance thuộc plugin đang giữ slot N. Chỉ trả content-type ảnh, font, media, kèm `X-Content-Type-Options: nosniff`, để file người dùng chọn không bị nạp như script.
  - Mọi response của `tdpN` có `Cache-Control: no-store`.
  - `fn entry_url(id, entry) -> Result<String, AssetError>`, `fn asset_url(instance_id, r: &AssetRef, plugin_id) -> Result<String, AssetError>`. Đây là chỗ **duy nhất** biết dạng URL (review #6).
  - `fn csp_for(m: &Manifest, origin: &Origin) -> String` (origin của slot ghi cạnh `'self'`, vì iframe sandbox có origin mờ)
  - `PluginProtocol::new(Arc<dyn ProtocolLookup>)`, `handle(slot, path) -> ProtocolResponse`, `pool()`. File lớn hơn `MAX_RESPONSE_BYTES` (64 MB) trả 413.
  - `fn resolve(slot, url_path) -> Result<(PathBuf, PluginId), AssetError>`
  - `struct Origin { scheme, host, port }` với `fn parse(url) -> Option<Origin>`: so khớp **đúng origin**, không so chuỗi con (`tdp1` khác `tdp10`). Task 11 dùng.

- [x] **Step 1:** Viết các test sau:
  - `resolves_plugin_file`
  - `rejects_encoded_dotdot`
  - `unknown_plugin_404`
  - `resolves_user_file`
  - `csp_blocks_network_by_default` (`connect-src` chỉ có origin của plugin; đổi qua `/spec-change` 2026-12-20)
  - `csp_allows_declared_domains`
  - `csp_has_no_remote_script`
  - `content_type_by_extension` (`.js`, `.wasm`, `.png`, `.json`)
  - `asset_url_bundled_vs_user`
  - `each_plugin_gets_distinct_origin`
  - `same_plugin_reuses_slot`
  - `pool_exhausted_errors_after_32`
  - `user_file_rejected_from_other_plugin_slot`
  - `slot_not_released_on_plugin_removal`
  - `user_file_rejects_script_content_type`
  - `responses_are_no_store`
  - `origin_parse_distinguishes_tdp1_and_tdp10`
  - `pool_exhausted_fails_only_that_instance`
- [x] **Step 2:** Run `cargo test plugin_protocol` → FAIL. Implement. Run lại → PASS.
- [x] **Step 3:** Commit `feat: per-plugin origin protocol with CSP`.

### Task 5: Domain Scene, SceneService, lưu trữ có migration

**Files:**
- Create: `domain/scene/{scene.rs, instance.rs, layout.rs, setting_values.rs, scene_book.rs, global_settings.rs, asset_ref.rs}`, `domain/events.rs`, `application/scene_service.rs`, `application/scene_resolver.rs`, `infrastructure/{json_scene_repository.rs, migrations.rs, fs_asset_store.rs}`
- Test: mod tests trong domain (thuần), `scene_service.rs` (port giả), `json_scene_repository.rs` và `migrations.rs` (tempfile)

**Interfaces:**
- Produces:
  - Domain:
    - `InstanceId`, `SceneId`, `SceneName`
    - `Layout::{Full{height_ratio}, Region{from, to, height_ratio}}`. Tạo qua `Layout::region(from, to, hr)`, ràng buộc `0 ≤ from < to ≤ 1`.
    - `Opacity::new(f32)` (kẹp vào 0–1), `Ratio` (kẹp vào 1.0–3.0)
    - `SettingValues`, `AssetRef::{Bundled(String), UserFile(String)}`
    - `InstanceStatus::{Ok, Missing, Failed}`
    - `Instance { id, plugin_id, enabled, interactive, layout, opacity, values, status }`
  - `Scene` có các method: `add_instance(&Plugin) -> InstanceId`, `update_values(id, patch, &SettingSchema)`, `set_layout`, `set_enabled`, `set_interactive`, `set_opacity`, `reorder(&[InstanceId])`, `remove_instance(id) -> Instance`, `reconcile(&[Plugin])`, `mark_failed(id)`, `retry(id)`, `enabled_count()`, `exceeds_soft_limit()` (> 8)
  - `SceneBook { scenes, active, global, schema_version }` có các method: `create_scene`, `rename_scene`, `delete_scene` (lỗi `LastSceneCannotBeDeleted`), `set_active`, `update_global(GlobalSettings)`, `active_scene()`
  - `GlobalSettings { overflow_mode, overflow_max_ratio: Ratio, pause_on_battery, autostart, language, enabled, allow_clicks }`
  - `DomainEvent::{SceneChanged, GlobalChanged, CatalogChanged, InstanceFailed}`
  - `SceneService` (bên trong có `Mutex<SceneBook>`, dùng `SceneRepository`, `AssetStore`, `EventPublisher`): mỗi method của `Scene` và `SceneBook` có một use case tương ứng, cộng thêm `set_instance_image(instance_id, key, src) -> AssetRef` (copy file qua `AssetStore`, xóa file cũ) và `on_catalog_changed(&[Plugin])` (gọi `reconcile`). Tất cả tuân thủ quy tắc khóa ở Global Constraints.
  - `SceneResolver::resolve(book, catalog, known, lang, url: &dyn AssetUrls) -> ResolvedScene`: tính `signals = (bắt buộc ∪ tùy chọn) ∩ known` và `interactionEnabled = allow_clicks && instance.interactive && manifest.interactive`.
  - `JsonSceneRepository`: dùng file `app-data.json`, có `{ "schemaVersion": 1, ... }`, ghi nguyên tử, file hỏng thì đổi thành `.bak` rồi trả `SceneBook::default()` (một cảnh "Mặc định"). `migrations::migrate(value: Value) -> Result<Value>` áp lần lượt từng bước từ v0 lên v1.

- _Code thật (2026-12-21), khác bản đầu:_
  - Domain không tự sinh id: `Scene::add_instance(&Plugin, InstanceId)`; `SceneService::add_instance(plugin_id) -> InstanceId` sinh UUID. `Scene::set_image(id, key, AssetRef, &SettingSchema) -> Option<AssetRef>` (trả ảnh cũ). `SceneBook::delete_scene` trả `Scene` đã xóa (service dọn dữ liệu instance). `SceneBook` đọc từ JSON có kiểm bất biến (có cảnh, `active` tồn tại, id instance không trùng).
  - Port mới (`application/ports.rs`): `SceneRepository { load() -> SceneBook, save(&SceneBook) }`, `AssetStore { import(instance, src) -> String, delete(instance, file), remove_instance(instance) }`, `PluginLookup { plugin(id), plugins() }` (cài cho `CatalogService`), `AssetUrls { entry_url, asset_url }` (cài cho `PluginProtocol`).
  - `SceneResolver::resolve(...) -> Resolution { scene: ResolvedScene, failed: Vec<(InstanceId, AssetError)> }`; `SceneService::resolved(known, urls) -> ResolvedScene` tự `mark_failed` các instance trong `failed`. `ResolvedInstance.locale` là chuỗi `"vi"`/`"en"`; `LayoutDto` tag `kind`. Ảnh trong `settings` đã đổi thành URL.
  - `AppErrorCode` thêm `SceneNotFound`, `InstanceNotFound`, `InvalidValue`. specta bật feature `serde_json1` (cho `settings`).
  - `FsAssetStore`: `<root>/<instanceId>/files/` (ảnh, `files_dir()` cho `ProtocolLookup`) và `<root>/<instanceId>/storage/` (Task 10). Chỉ nhận đuôi ảnh/font/media.
  - v0 của `app-data.json`: không có `schemaVersion`, dùng `activeScene` và `settings`. Bản gốc giữ ở `app-data.json.v0.bak`; file hỏng hoặc bản mới hơn thành `.bak` (không ghi đè `.bak` cũ).
- [x] **Step 1:** Viết các test sau:
  - domain:
    - `add_instance_uses_schema_defaults`
    - `update_values_coerces`
    - `cannot_delete_last_scene`
    - `ratio_and_opacity_clamped`
    - `region_from_lt_to_enforced`
    - `reconcile_missing_then_restored`
    - `reconcile_adds_new_keys`
    - `reorder_rejects_unknown_or_missing_ids`
    - `soft_limit_over_8`
    - `failed_then_retry`
  - repo:
    - `corrupt_file_backs_up_and_defaults`
    - `atomic_save_leaves_no_tmp`
    - `migrates_v0_fixture_to_v1`: fixture v0 là `app-data.json` không có `schemaVersion`
    - `future_schema_version_is_backed_up_not_overwritten`
  - service:
    - `set_image_replaces_old_asset`
    - `events_published_after_unlock`
    - `remove_instance_deletes_assets_and_storage_dir`
  - resolver:
    - `resolver_intersects_signals_with_known`
    - `resolver_interaction_flag`
    - `resolver_skips_missing_failed_disabled`
- [x] **Step 2:** Run `cargo test scene` → FAIL. Implement. Run lại → PASS.
- [x] **Step 3:** Commit `feat: scene domain, service and migrating repository`.

### Task 6: Domain Display (hình học) và cửa sổ overlay

**Files:**
- Create: `domain/display/geometry.rs`, `infrastructure/win32/{system_probe.rs, overlay_surface.rs}`
- Test: mod tests trong `geometry.rs`

**Interfaces:**
- Produces:
  - `ScreenRect { x, y, w, h }`, `Dpi(u32)`, `TaskbarGeometry { rect, dpi, autohide }`
  - `OverlayLayout::compute(t: &TaskbarGeometry, g: &GlobalSettings) -> OverlayGeometry { screen: ScreenRect, css: OverlaySizeCss, taskbar_top_css, taskbar_height_css, dpr }`. Overlay được kéo dài lên trên thêm `round(h * ratio)` px vật lý, nhưng không vượt mép trên màn hình.
  - Adapter `Win32SystemProbe::taskbar() -> Option<TaskbarGeometry>`, dùng `SHAppBarMessage(ABM_GETTASKBARPOS / ABM_GETSTATE)` và `GetDpiForWindow(Shell_TrayWnd)`. Task 10 mở rộng thành `snapshot()`.
  - `Win32OverlaySurface` cài port `OverlaySurface { place(&OverlayGeometry), set_click_through(bool), reassert_topmost(), show(bool) }`. Ex-style: `WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE`. Đặt vị trí bằng `SetWindowPos(HWND_TOPMOST, …, SWP_NOACTIVATE)`.

- _Code thật (2026-12-21):_ `TaskbarGeometry` có thêm `monitor: ScreenRect` (để kẹp mép trên). Port `SystemProbe { taskbar() }` và `OverlaySurface` khai báo trong `application/ports.rs`. Overlay bỏ `WS_EX_APPWINDOW` mà Tauri tự đặt. `lib.rs::place_overlay` đặt overlay một lần lúc khởi động; Task 8/10 thay bằng coordinator.
- [x] **Step 1:** Viết các test sau:
  - `overlay_extends_upwards`: `{0,1035,1920,45}` với ratio 1.5 → `{0,967,1920,113}`
  - `overlay_clamped_to_screen_top`
  - `css_values_at_144_dpi`
  - `dpi_change_changes_css_geometry`
- [x] **Step 2:** Run `cargo test geometry` → FAIL. Implement. Run lại → PASS.
- [x] **Step 3:** Kiểm tra thủ công: overlay có nền đỏ bán trong suốt (tạm thời) phủ đúng taskbar cộng phần tràn, và click xuống taskbar vẫn được.
- [x] **Step 4:** Commit `feat: display geometry and win32 overlay surface`.

### Task 7: Overlay runtime (TS, theo class)

**Files:**
- Create: `src/shared/protocol.ts`, `src/overlay/domain/{InstanceRuntime.ts, RuntimeManager.ts, geometry.ts, ports.ts, testkit.ts}`, `src/overlay/adapters/{TauriHostBridge.ts, IframeChannel.ts}`, `src/overlay/MessageRouter.ts`, `src/overlay/main.ts`, `src-tauri/src/application/overlay_state.rs` (`OverlayState`, `OverlaySize`; `OverlayState::new(&OverlayGeometry, visible, paused, overflow_allowed)` dùng ở Task 10)
- Modify: `presentation/commands/mod.rs` (đăng ký kiểu `ResolvedScene`, `OverlayState` cho bindings). Trường `f64` đánh `#[specta(type = specta_typescript::Number)]`, `settings` là `Record<string, unknown>`; bỏ feature `serde_json1` của specta.
- Test: `src/overlay/domain/*.test.ts`, `src/overlay/MessageRouter.test.ts`

**Interfaces:**
- Consumes: `ResolvedScene`, `OverlayState` (lấy từ `bindings.ts`)
- Produces:
  - `protocol.ts`: `TdMessage { td: 1; kind; id?; data? }`, `isTdMessage`, `msg()`
  - `geometry.ts`: `instanceGeometry(layout, state) -> { left, width, height, top, plugin: PluginGeometry }` (PluginGeometry theo spec mục 6)
  - `interface PluginChannel { post(m: TdMessage): void; source(): MessageEventSource | null }`, cài đặt bởi `IframeChannel`
  - `interface HostBridge { storageGet; storageSet; storageRemove; log; instanceFailed; reportSubscriptions; reportHitRegions }`, cài đặt bởi `TauriHostBridge`; bản giả dùng cho test (`domain/testkit.ts`). Ở Task 7, `TauriHostBridge` chưa có lệnh Rust: storage trả lỗi (plugin nhận `storageResult { ok: false }`), các hàm còn lại chỉ ghi console; Task 11–14 thay bằng lệnh thật. Bridge còn có `onScene`, `onOverlayState` (nghe event `scene-changed`, `overlay-state`).
  - `class InstanceRuntime(inst, overlayState, bridge, createChannel, later?)`: trạng thái `loading | ready | paused | failed | destroyed`. Các method: `mount(container)`, `onReady()`, `pause()` (đang `loading` thì dừng ngay khi `ready`), `resume()`, `updateSettings(v)`, `resize(overlayState, inst?)` (luôn áp CSS; chỉ gửi `resize` khi geometry của plugin đổi), `setInteraction(enabled)` (gửi `interactionChanged`), `deliver(name, payload)`, `reply(kind, data, id)`, `setZIndex(z)`, `fail(reason)`, `destroy()` (gửi `destroy`, ẩn và cắt kênh, gỡ iframe sau `DESTROY_GRACE_MS` = 250 ms). `load` lần hai (iframe tự điều hướng) → `fail("navigated")`. **Chuyển trạng thái không hợp lệ thì ném lỗi** (review #10). Ở trạng thái `paused`, `deliver` không gửi gì.
  - `class RuntimeManager(container, bridge, createChannel, later?)`: `apply(scene, state)` (diff theo `id`; `entryUrl`, `signals` hay `locale` đổi thì dựng lại iframe; settings đổi thì gọi `updateSettings`, layout, opacity hoặc state đổi thì gọi `resize`; instance `failed` giữ nguyên, không tự mount lại, trừ khi `entryUrl` đổi; thứ tự lớp bằng `z-index`, không di chuyển iframe trong DOM), `setPaused(bool)`, `get(id)`, `byWindow(source)`, `broadcastSignal(name, payload)` (dịch toạ độ `cursor` theo từng instance và tính `inside`), `subscriptions(): string[]`

- [x] **Step 1:** Viết các test sau:
  - geometry:
    - `full_spans_overlay`
    - `region_fraction`: `{.1,.4}` trên overlay rộng 1000 → left 100, width 300
    - `height_ratio_limits_overflow`
    - `dpr_change_resizes`
  - InstanceRuntime:
    - `iframe_has_exact_sandbox_allow_scripts`
    - `init_sent_on_load_with_signals_and_interactive`
    - `invalid_transition_throws` (ví dụ `resume` khi đang `loading`)
    - `paused_does_not_deliver`
    - `pause_sends_pause_then_hides`
    - `resume_shows_then_sends_resume`
    - `overflow_clip_path_when_disallowed`
  - RuntimeManager:
    - `z_order_follows_array`
    - `diff_keeps_unchanged_iframes`
    - `settings_change_no_reload`
    - `subscriptions_union`
    - `forwards_any_signal_name_generically`
    - `cursor_translated_and_inside_flag`
    - `signal_only_to_declared_instances`
  - MessageRouter:
    - `ignores_unknown_source`
    - `routes_by_window_not_origin` (iframe sandbox có `event.origin === "null"`; hai plugin khác origin vẫn phân biệt theo `contentWindow`, ADR 0007)
    - `ignores_malformed`
    - `ready_transitions_runtime`
    - `storage_roundtrip_same_id`
    - `log_error_forwarded`
- [x] **Step 2:** Run `npm test -- overlay` → FAIL. Implement. Run lại → PASS.
- [x] **Step 3:** Commit `feat(overlay): instance runtime and manager`.

### Task 8: Composition root, plugin debug, nối toàn bộ đường đi

**Files:**
- Create: `plugins-dev/debug/{manifest.json, index.html, debug.js, data.json, dot.png}`, `infrastructure/{tauri_event_publisher.rs, system_clock.rs}`, `presentation/commands/overlay.rs`, `presentation/app_state.rs` (`AppState { catalog, scenes, protocol, probe }`, `resolved_scene()`, `overlay_state()`; pool origin lấy qua `protocol.pool()`), `src/composition.rs` (`Adapters::on_disk(data, sink, clock, probe)`, `build(Adapters) -> AppState`, `dev_bootstrap(&AppState, dir)`, cài `ProtocolLookup` và `SceneFeed`). `presentation/commands/catalog.rs` dời sang Task 9 (lệnh catalog đầu tiên ở đó).
- Ghi chú: `TauriEventPublisher` đổi `SceneChanged`/`GlobalChanged` → `scene-changed` (payload `ResolvedScene`), `CatalogChanged` → `catalog-changed` rồi gọi `SceneService::on_catalog_changed`. Nguồn dữ liệu nối sau qua `connect(Arc<dyn SceneFeed>)` (giữ `Weak`, không vòng `Arc`). Thêm `SceneService::{instance_owner, global}`, `overlay_state::current(probe, global)` (taskbar giả định khi không đọc được), `Dpi::DEFAULT`. Dữ liệu app: `plugins/`, `staging/`, `instances/<id>/files`, `app-data.json`.
- Modify: `lib.rs`: `app.manage(Arc<PluginProtocol>)` **đúng kiểu này** (sai kiểu thì handler `tdpN` âm thầm trả 503 mãi); cài `ProtocolLookup`; thêm test ở mức `ResolvedScene`: hết slot thì instance đó bị `mark_failed(OriginPoolExhausted)`, các instance khác vẫn chạy. Tạo adapter → service; quản lý `AppState { catalog: Arc<CatalogService>, scenes: Arc<SceneService>, origins: Arc<Mutex<OriginPool>>, … }` (pool dùng chung giữa protocol handler và lệnh; Task 11 thêm `PluginProcessControl`, bản giả trong test); khi khởi động thì đặt overlay theo `OverlayLayout` và phát `scene-changed`; ở debug build thì tự `register_dev_folder("plugins-dev/debug")`

**Interfaces:**
- Produces (plugin debug thêm một `fetch("data.json")` để kiểm spec mục 7): các command `get_resolved_scene() -> ResolvedScene` và `get_overlay_state() -> OverlayState` (overlay gọi khi khởi động, sau đó nghe event)

- [x] **Step 1:** Viết plugin debug, chỉ dùng `postMessage` thô. Manifest khai báo đủ 5 tín hiệu, `interactive: true`, `allowed: ["full","region"]`, và **mỗi loại tùy chỉnh một setting** (đủ 9 loại). Plugin hiện lên màn hình: `instanceId`, geometry, `init.signals`, mọi giá trị setting (ảnh thì vẽ ra luôn), và gói gần nhất của từng tín hiệu. Nhận `ping` thì trả `pong`, nhận `pause` thì hiện "PAUSED". Plugin có thêm một ô vuông kéo được và gọi `hitRegions` (dùng ở Task 14).
- [x] **Step 2:** Viết test Rust `composition_builds_with_fakes`: dựng `AppState` với toàn bộ adapter giả, rồi `get_resolved_scene` trả về instance debug với `entryUrl` đúng.
- [x] **Step 3:** Run `cargo test composition` → FAIL. Implement. Run lại → PASS.
- [x] **Step 4:** Kiểm tra thủ công: chữ debug hiện trên taskbar với `init` hợp lệ, và taskbar vẫn click được.
- [x] **Step 5:** Commit `feat: composition root and debug plugin`.

### Task 9: Cửa sổ cài đặt tối giản và form tự sinh (→ M1)

**Files:**
- Create: `src/settings/{main.tsx, App.tsx, i18n.ts, api/client.ts}`, `src/settings/form/{SettingsForm.tsx, controlRegistry.tsx}`, `src/settings/features/scenes/{ScenesTab.tsx, InstanceEditor.tsx, useScenes.ts}`, `presentation/commands/{scenes.rs, catalog.rs}`, `application/settings_dto.rs`, `infrastructure/win32/fonts.rs`, `capabilities/settings.json`
- Test: `SettingsForm.test.tsx`, `ScenesTab.test.tsx`, `api/client.test.ts`
- Ghi chú khi làm (2026-12-21): `controlRegistry` là `.tsx` vì chứa JSX. DTO cho UI nằm ở `application/settings_dto.rs` (`SceneBookDto`, `PluginDto`, `SettingDefDto` với `kind` gắn thẻ `type`, `ValuesPatch`). Port mới `FontCatalog` (adapter `Win32Fonts`). `ScenesApi` trong `client.ts` là interface để test thay bản giả; `pickAndSetImage` mở hộp thoại của `tauri-plugin-dialog`, quyền `dialog:allow-open` chỉ cấp cho cửa sổ settings. Tray tới Task 19 mới có, nên bản debug mở sẵn cửa sổ cài đặt lúc khởi động.

**Interfaces:**
- Produces:
  - `api/client.ts`: bọc `bindings.ts`, đổi `AppError` thành `UiError { code, message }` (dịch qua `i18n.t("error." + code)`)
  - `controlRegistry: Record<string, ControlComponent>` gồm 9 loại và `Unsupported`. `<SettingsForm defs values lang onChange onPickImage fonts />`
  - Command (bước đầu): `get_scene_book`, `add_instance`, `remove_instance`, `set_instance_enabled`, `update_instance_values`, `set_instance_image`, `list_plugins`, `list_system_fonts` (dùng `EnumFontFamiliesExW` trong `infrastructure/win32/fonts.rs`, đã loại trùng)
  - `ScenesTab` (tối giản): danh sách instance của cảnh đang dùng, nút thêm từ plugin đã cài, bật/tắt, xóa, chọn để sửa bằng `SettingsForm`. Mọi thay đổi áp dụng ngay.

- [x] **Step 1:** Viết các test sau:
  - `renders_control_per_type_from_registry`
  - `unsupported_setting_shows_notice_keeps_default`
  - `range_respects_step`
  - `select_localized_labels`
  - `label_fallback_vi_en_key`
  - `onChange_immediate`
  - `image_calls_onPickImage`
  - `error_code_translated`
  - `add_remove_toggle_instance_calls_api`
- [x] **Step 2:** Run `npm test -- settings` → FAIL. Implement. Run lại → PASS.
- [x] **Step 3:** Kiểm tra thủ công: thêm hoặc bớt instance debug và đổi setting thì taskbar cập nhật ngay; chọn ảnh thì plugin debug vẽ ra được.
- [x] **Step 4:** Commit `feat(settings): minimal scenes tab and generated form`. **Dừng ở đây để Nhat QA M1.**

### Task 10: VisibilityPolicy, OverlayCoordinator, watcher Win32

**Files:**
- Create: `domain/display/visibility_policy.rs`, `application/overlay_coordinator.rs`, `infrastructure/win32/win_events.rs`
- Modify: `infrastructure/win32/system_probe.rs` (thêm `snapshot()`)
- Test: mod tests trong domain; `overlay_coordinator.rs` (probe giả, surface giả, publisher giả)
- Ghi chú khi làm (2026-12-22), chữ ký thực tế:
  - `SystemProbe::snapshot(&GlobalSettings) -> Option<SystemSnapshot>` (probe cần biết overlay rộng tới đâu để xét cửa sổ chạm; mặc định chỉ có taskbar). `None` khi Explorer chưa sẵn sàng thì coordinator bỏ qua, poll 500 ms thử lại.
  - Domain thêm hàm thuần `is_touching(&WindowInfo, taskbar, overlay)`, `covers_monitor` (fullscreen theo hình học, vì F11 trình duyệt không luôn báo `QUNS_BUSY`), `autohide_taskbar_hidden`.
  - Port mới `OverlayStatePublisher` (event `overlay-state`, bản thật là `TauriEventPublisher`). `GlobalSettingsSource` (bản thật `SceneService`).
  - `OverlayCoordinator::handle(Signal { foreground, taskbar_recreated })`; `spawn()` chạy thread `overlay-coordinator` và trả `RefreshQueue`. Mọi nguồn (hook Win32, `GlobalChanged`) chỉ gửi tín hiệu vào hàng đợi, tín hiệu dồn được gộp; không ai gọi Win32 khi giữ khóa, thứ tự lời gọi `SetWindowPos`/`ShowWindow` được giữ.
  - Sau review Task 10: fullscreen là hàm thuần `is_fullscreen(NotificationState, Option<&ForegroundInfo>, monitor)` (loại cửa sổ phóng to, QUNS chỉ tính ở màn có taskbar). `Signal` thêm `force_place` (đổi DPI/màn hình, gửi trễ 300 ms qua `RefreshQueue::send_after`); tín hiệu một lần gặp probe `None` được giữ (`pending`). `GlobalSettingsSource` chuyển vào `ports.rs`. Surface dùng `SWP_ASYNCWINDOWPOS`/`ShowWindowAsync`.
  - `lib.rs::place_overlay` bỏ; `AppState` có `overlay` và `overlay_queue` thay cho `probe`. Thêm feature `windows`: `Win32_Graphics_Dwm`, `Win32_System_Power`, `Win32_System_Threading`, `Win32_System_LibraryLoader`, `Win32_UI_Accessibility` (cùng crate, không thêm crate).
- Ghi chú từ review M1: trong `lib.rs::setup`, `app.manage(state)` ngay sau `composition::build` (giữ `Arc` cho phần sau), để lệnh `get_resolved_scene` gọi sớm không lỗi vì chưa có state.
- Ghi chú từ review Task 6: (1) chuyển hẳn việc đặt và hiện overlay từ `lib.rs::place_overlay` sang coordinator; lần đầu `probe.taskbar()` trả `None` (Explorer chưa sẵn sàng khi autostart) thì phải thử lại, có test `places_overlay_on_first_refresh`; (2) gọi `OverlaySurface` ngoài mọi khóa: `SetWindowPos`/`ShowWindow` từ thread khác gửi message đồng bộ sang thread UI, giữ khóa thì có thể deadlock; cân nhắc `SWP_ASYNCWINDOWPOS` hoặc `run_on_main_thread`; (3) đặt lại vị trí sau `WM_DPICHANGED` khi overlay đổi sang màn có DPI khác, thêm mục QA.

**Interfaces:**
- Produces:
  - `SystemSnapshot { taskbar: TaskbarGeometry, fullscreen, taskbar_hidden, on_battery, window_touching }`
  - `VisibilityPolicy::decide(&SystemSnapshot, &GlobalSettings) -> Decision { visible, paused, overflow_allowed }`
  - `OverlayCoordinator::new(probe, surface, publisher, scenes)` với `fn refresh(&self)`: lấy snapshot → nếu geometry đổi thì `OverlayLayout::compute` rồi `surface.place` → `decide` → `surface.show` → publish `overlay-state` (chỉ khi có thay đổi). Có thêm `on_foreground_changed()` (gọi `reassert_topmost`) và `on_taskbar_recreated()`.
  - `win_events.rs`: hook `EVENT_SYSTEM_FOREGROUND` và `EVENT_OBJECT_LOCATIONCHANGE` (chỉ cửa sổ top-level, throttle 100 ms); hidden window nhận `TaskbarCreated`, `WM_DISPLAYCHANGE`, `WM_DPICHANGED`, `WM_POWERBROADCAST`; poll 500 ms cho `SHQueryUserNotificationState`. Mọi nguồn đều gọi `coordinator.refresh()`.
  - `window_touching`: có cửa sổ visible, không minimize, không cloaked, nằm trên màn hình chính, có `bottom >= taskbar.top - 2`, và giao với rect của overlay. Bỏ qua overlay, `Shell_TrayWnd` và desktop.

- [x] **Step 1:** Viết các test sau:
  - policy:
    - `disabled_hides`
    - `fullscreen_hides_and_pauses`
    - `autohide_hidden_hides`
    - `battery_pauses_only_when_on`
    - `auto_clips_when_touching`
    - `auto_overflows_when_clear`
    - `always_ignores_touching`
    - `never_never_overflows`
  - coordinator:
    - `places_overlay_on_first_refresh`
    - `no_publish_when_nothing_changed`
    - `taskbar_recreated_replaces_and_reasserts`: probe giả trả rect mới (thuộc Review Focus 1)
    - `dpi_change_republishes_geometry`
    - `global_change_triggers_refresh`
- [x] **Step 2:** Run `cargo test visibility overlay_coordinator` → FAIL. Implement. Run lại → PASS.
- [ ] **Step 3:** Kiểm tra thủ công: YouTube toàn màn hình; phóng to và thu nhỏ VS Code; taskbar tự ẩn; `taskkill /f /im explorer.exe` rồi `start explorer`; đổi scale 100% → 150%. Ở mỗi trường hợp, plugin debug phải nhận đúng `pause` / `resize` / clip.
- [x] **Step 4:** Commit `feat: visibility policy and overlay coordinator`.

### Task 11: Watchdog và lỗi instance

**Files:**
- Create: `src/overlay/domain/Watchdog.ts`, `plugins-dev/{bad-loop, bad-errors, bad-fetch}/`
- Create: `infrastructure/win32/webview_processes.rs` (adapter dùng `webview2-com`: `GetProcessExtendedInfos` → frame → PID, rồi giết tiến trình), port `PluginProcessControl` trong `application/ports.rs`
- Modify: `RuntimeManager.ts`, interface `HostBridge` và `adapters/TauriHostBridge.ts` (thêm `pluginHung(pluginId)`), bản `HostBridge` giả trong test, `application/scene_service.rs` (use case `plugin_hung`), `presentation/commands/overlay.rs` (`instance_failed` → `SceneService::mark_failed`; lệnh `plugin_hung` chỉ gọi use case), `Cargo.toml` (thêm `webview2-com` 0.39, `windows-core` 0.62; Nhat đã duyệt 2026-12-19, ADR 0007). `bindings.ts` tự sinh lại.
- Test: `Watchdog.test.ts`, `RuntimeManager.test.ts`, mod tests của `scene_service` (port giả) và của `webview_processes` (hàm thuần)

**Interfaces:**
- Produces:
  - `class Watchdog { constructor(opts: { clock, pingMs: 1000, timeoutMs: 5000, maxErrorsPerMin: 20, onFail(rt, reason) }); track(rt); untrack(rt); pong(rt); error(rt) }`. Chỉ ping runtime đang ở trạng thái `ready`.
  - `onFail(rt, reason)` phân biệt `reason: "hung" | "errors"`.
  - **Treo là sự kiện cấp plugin** (ADR 0007): mọi instance của một plugin chung renderer, nên cùng ngừng pong và không biết instance nào là thủ phạm. `RuntimeManager` gom theo plugin: instance đầu tiên báo `"hung"` thì gọi `HostBridge.pluginHung(pluginId)` **một lần**, và chuyển **mọi** instance của plugin đó sang `failed`. Các báo `"hung"` khác của cùng plugin trong lúc đó bị bỏ qua. Không tự mount lại (spec mục 7; tự nạp lại nằm trong backlog, cần `/spec-change`). Lỗi quá nhiều (`"errors"`) vẫn là cấp instance, gọi `instanceFailed` như cũ.
  - Port `trait PluginProcessControl { fn kill_renderer_of(&self, plugin: &PluginId) -> Result<KillOutcome, AppError>; }`, với `KillOutcome { killed: Vec<u32>, skipped_shared: bool }`. Application không biết origin hay URL: adapter tự hỏi `OriginPool` (Task 4).
  - Adapter `webview_processes.rs`:
    - Quyết định giết nằm trong hàm thuần `fn renderers_to_kill(procs: &[RendererInfo], origin: &Origin) -> Vec<u32>`, có unit test. Luật: renderer có danh sách frame **khác rỗng**, và **mọi** frame thuộc đúng origin của plugin. Frame `about:*`, `data:`, `blob:` hay `srcdoc` được quy về origin của frame cha (`ICoreWebView2FrameInfo2::ParentFrameInfo`). Còn frame khác thì không giết, ghi log `warn`.
    - Gọi WebView2 qua `with_webview` (callback chạy trên main thread) và **không bao giờ chờ trên main thread**: kết quả gửi về qua channel, chờ có timeout 3 s.
    - Giết bằng `OpenProcess` + `TerminateProcess` trên handle mở ngay sau khi tra, không dùng `taskkill` theo PID (tránh PID bị tái dùng).
  - Use case `SceneService::plugin_hung(plugin_id)`: gọi port **ngoài khóa**, rồi khóa → `mark_failed` mọi instance của plugin → lưu → nhả khóa → publish. Lỗi kill thì vẫn `mark_failed` và log (`RendererKillFailed` chỉ vào log, không chặn).
  - Lệnh `plugin_hung(pluginId)` là command **async**, chỉ gọi use case.
  - Không có watchdog cấp host (ping overlay): spike cho thấy overlay không treo vì plugin, và reload không cứu được plugin.

- Ghi chú khi làm (2026-12-22):
  - `Watchdog` nhận `clock: { now(), every(fn, ms) }` (bản thật `realClock`, test `FakeClock` trong `testkit.ts`); target là interface `Watched { id, state, ping() }`. `RuntimeManager` có tham số thứ 5 `clock` và hai hàm `pong(rt)`, `pluginError(rt)` cho `MessageRouter`.
  - `HostBridge.pluginHung(pluginId): Promise<void>`. Thử thật cho thấy gỡ iframe trước thì WebView2 không còn liệt kê frame trong renderer, nên không tìm được PID để giết (`killed=[]`). Vì vậy instance treo chuyển `failed` nhưng iframe chỉ **ẩn** (`fail(reason, report, hold)`), và bị gỡ (`releaseFrame`) sau khi `pluginHung` resolve. Có test `hung_frames_stay_until_host_answers`.
  - Lệnh `instance_failed` (đồng bộ) và `plugin_hung` (async) thêm ở Task này. `WebviewProcesses::connect(pool)` gắn bể origin sau khi dựng `PluginProtocol`. `SceneDeps.processes` là port mới.
  - Bản debug nạp thêm plugin hỏng bằng biến môi trường `TASKBAR_DEV_PLUGINS=bad-loop,bad-errors,bad-fetch` (tên thư mục trong `plugins-dev/`).
- [x] **Step 1:** Viết các test sau:
  - `fails_after_5s_without_pong`
  - `pong_resets`
  - `fails_on_21st_error_in_minute`
  - `old_errors_expire`
  - `paused_not_pinged`
  - `fail_marks_runtime_failed_and_reports`
  - `hung_reports_plugin_hung_once_for_two_instances` (hai instance cùng plugin cùng timeout → `pluginHung` đúng một lần, cả hai `failed`)
  - `hung_of_one_plugin_does_not_touch_other_plugin`
  - `errors_stay_instance_level`
  - Rust, `scene_service` với port giả: `plugin_hung_kills_then_marks_all_instances_failed`, `kill_error_still_marks_failed`, `no_lock_held_while_killing`
  - Rust, `renderers_to_kill` (hàm thuần): `kills_only_renderer_with_all_frames_in_origin`, `skips_renderer_shared_with_overlay`, `tdp1_is_not_tdp10`, `about_blank_child_counts_as_parent_origin`, `empty_frame_list_not_killed`
- [x] **Step 2:** Run `npx vitest run Watchdog RuntimeManager` và `cargo test scene_service webview_processes` → FAIL. Implement. Run lại → PASS.
- [x] **Step 3:** (Claude đo tự động 2026-12-22, phần nhìn bằng mắt trong docs/qa/M2.md 11.x) Kiểm tra thủ công: `bad-loop` và `bad-errors` bị gỡ, plugin debug vẫn chạy **và không khựng**; tiến trình renderer của `bad-loop` biến mất (Task Manager), CPU về bình thường; `bad-fetch` bị CSP chặn và có lỗi trong log; plugin A không `fetch` được `http://tdp<B>.localhost/p/...` của plugin B; ScenesTab hiện trạng thái `failed`. Nếu được, kiểm lại trên một máy ít RAM (Chromium có thể gom tiến trình khi thiếu bộ nhớ).
- [x] **Step 4:** Commit `feat: watchdog`.

### Task 12: Storage của instance

**Files:**
- Create: `application/instance_storage.rs`, `infrastructure/json_kv_store.rs`
- Modify: `presentation/commands/overlay.rs` (`storage_get`, `storage_set`, `storage_remove`)
- Test: mod tests

**Interfaces:**
- Produces: `InstanceStorage::{get(id, key) -> Result<Option<Value>, AppError>, set(id, key, value) -> Result<(), AppError>, remove(id, key) -> Result<(), AppError>}`, kiểm quota 1 048 576 byte (JSON gọn của cả bộ sau khi sửa), dùng port `KvStore` và `InstanceLookup` (id không còn trong cảnh → `InstanceNotFound`, không tạo lại thư mục). Adapter `JsonKvStore` lưu ở `instances/<id>/storage/kv.json` (`{ schema_version: 1, data }`, cùng thư mục với ảnh nên gỡ instance là xóa luôn), ghi nguyên tử, file hỏng → `.bak`. Lệnh `storage_get` trả `StorageGetResult { found, value }`; `TauriHostBridge` gửi lệnh storage nối tiếp theo từng instance. **Thêm ở review M2 (2026-12-22):** `KvStore::discard(id)`; `InstanceStorage` kiểm lại instance sau khi lưu, đã bị gỡ giữa chừng thì xóa file vừa ghi.

- [x] **Step 1:** Viết các test sau:
  - `roundtrip`
  - `quota_rejects_and_keeps_old` (trả `StorageQuotaExceeded`)
  - `instances_isolated`
- [x] **Step 2:** Run `cargo test storage` → FAIL. Implement. Run lại → PASS.
- [x] **Step 3:** Commit `feat: instance storage`.

### Task 13: Registry tín hiệu và provider cursor / time / system

**Files:**
- Create: `domain/signal/{descriptor.rs, subscription.rs}`, `application/signal_registry.rs`, `infrastructure/signals/{mod.rs, cursor.rs, time.rs, system.rs}`, `docs/adding-a-signal.md`
- Modify: `presentation/commands/overlay.rs` (`report_subscriptions`, đồng bộ để giữ thứ tự), `presentation/commands/catalog.rs` (`list_signal_descriptors`), `composition.rs` (dựng registry, gọi `register_builtin(&mut registry, &BuiltinDeps)`). **Lệch plan (2026-12-22):** `CatalogService` vẫn dùng `KnownCapabilities::v1_defaults()` tới Task 16, vì plugin debug bắt buộc `audio`/`brightness` mà provider của chúng chưa có; Task 16 đổi sang `registry.known()`.
- Create thêm: `infrastructure/signals/ticker.rs` (thread định kỳ, `stop` chờ thread kết thúc), `infrastructure/win32/{cursor.rs, theme.rs}`
- Test: mod tests

**Interfaces:**
- Produces:
  - `trait SignalProvider: Send { fn descriptor(&self) -> SignalDescriptor; fn start(&mut self, emit: SignalEmitter); fn stop(&mut self); }` (khai báo trong `application/ports.rs`)
  - `SignalEmitter`: tự throttle theo `max_rate_hz` (bỏ lần gửi sớm hơn `1000/max_rate_hz` ms), rồi gọi port `SignalSink` (`TauriEventPublisher` emit `signal` `{ name, payload }`). Không qua `DomainEvent` vì payload là JSON (không `Eq`).
  - Port `OverlayGeometrySource` (`OverlayCoordinator::geometry()`): provider cursor đổi toạ độ màn hình sang toạ độ overlay.
  - `SignalRegistry::{register, descriptors, known, apply(&SubscriptionSet)}`. Chỉ provider đang có người nghe mới được start. **Thêm ở review M2 (2026-12-22):** `SignalRegistry::spawn(self) -> SubscriptionQueue`: thread `signal-registry` áp dụng từng tập theo đúng thứ tự, vì `stop()` của provider chờ thread kết thúc nên không được chạy trên main thread. `report_subscriptions` chỉ gửi vào hàng đợi. Overlay nạp lại trang (`PageLoadEvent::Started`) thì host xóa đăng ký và vùng nhận click cũ. Overlay đang dừng thì `RuntimeManager.subscriptions()` trả `[]`, nên provider dừng theo; overlay chỉ nhớ giá trị mới nhất của tín hiệu đang đăng ký, nên chạy lại không phát giá trị cũ. `SystemClock` là đồng hồ đơn điệu.
  - `cursor::velocity(prev, cur) -> (f64, f64)`, `cursor::to_css(pt, overlay_rect, dpr)`, `time::payload(&DateTime<Tz>)` (`weekday` 0 = Chủ nhật như JS `getDay()`, `timezone` dạng `+07:00`, `iso` RFC 3339 tới giây), `system::payload(light, colorization, on_battery)`, `system::read()` (Windows)

- [x] **Step 1:** Viết các test sau:
  - `starts_only_subscribed`
  - `stops_when_last_leaves`
  - `emitter_throttles`
  - `new_provider_needs_no_other_changes`: đăng ký provider giả `test.fake` → có trong `known()`, manifest dùng nó parse được, và `SceneResolver` đưa nó vào `signals`
  - `velocity_px_per_s`
  - `velocity_zero_dt_safe`
  - `to_css_scales`
  - `time_payload_fields`
- [x] **Step 2:** Run `cargo test signal` → FAIL. Implement. Run lại → PASS.
- [x] **Step 3:** Implement provider thật (cursor poll mỗi 16 ms; time mỗi 1 s; system ~~khi có `WM_SETTINGCHANGE`~~ đọc lại mỗi 2 s và chỉ gửi khi đổi, cho đơn giản; đổi sang `WM_SETTINGCHANGE` nếu QA thấy chậm). Viết `docs/adding-a-signal.md` (tối đa ~30 dòng).
- [ ] **Step 4:** Kiểm tra thủ công: số liệu chuột trong plugin debug chạy theo chuột; khi gỡ instance debug thì CPU giảm.
- [x] **Step 5:** Commit `feat: extensible signal registry`.

### Task 14: Click/kéo vào decor

**Files:**
- Create: `domain/display/interaction_policy.rs`, `application/interaction_tracker.rs`, `src/overlay/domain/HitRegions.ts`
- Modify: `MessageRouter.ts` (nhận `hitRegions`), `InstanceRuntime.ts`, `RuntimeManager.ts`, `TauriHostBridge.ts`, `presentation/commands/overlay.rs` (`report_hit_regions`), `application/ports.rs`, `composition.rs` (struct `Platform` gom adapter hệ điều hành), `win32/{cursor,overlay_surface}.rs`, `tauri_event_publisher.rs`
- Test: mod tests; `HitRegions.test.ts`

**Interfaces:**
- Produces:
  - `InteractionPolicy::pick_target(p, regions: &[InstanceRegions], button_down, current) -> Option<InstanceId>`: đang giữ nút thì giữ nguyên `current` (kể cả `None`: bấm từ ngoài rồi rê vào thì không bắt chuột), trừ khi instance đó không còn trong `regions`; nếu không thì chọn instance nằm trên cùng (cuối danh sách) có rect chứa điểm `p`. `p` và rect là CSS px của overlay (`OverlayGeometry::to_css`).
  - `InteractionTracker::new(pointer, geometry, surface, publisher).spawn() -> HitRegionQueue`: một thread, ngủ khi không có rect nào và không có target; có thì poll `PointerProbe` (con trỏ + `GetAsyncKeyState`) mỗi 16 ms. Chỉ khi target đổi mới gọi `OverlaySurface::set_click_through` (chỉ lúc vào/ra vùng) và `CaptureTargetPublisher::capture_target` (event `capture-target`). Vừa nhả chuột thì giữ thêm 16 ms (tính theo thời gian) để iframe nhận `pointerup`. Danh sách mới không có target thì nhả ngay; trang overlay bắt đầu nạp lại thì Rust tự xóa mọi vùng. Không bao giờ `join` thread này từ main thread (`SetWindowPos` gửi message đồng bộ sang main thread).
  - Lệnh `report_hit_regions(regions: Vec<InstanceRegionsDto { instance_id, rects }>)`: gửi **cả danh sách** theo thứ tự lớp mỗi lần, đồng bộ để giữ thứ tự.
  - `Win32OverlaySurface::set_click_through` bật/tắt `WS_EX_LAYERED | WS_EX_TRANSPARENT` cùng lúc: giữ `LAYERED` thì click vẫn đi xuyên (đo trên máy Nhat).
  - `HitRegions` (TS): tối đa 32 rect, bỏ rect có `w` hoặc `h` ≤ 0, đổi sang toạ độ overlay, throttle 33 ms. Cắt theo phần nhìn thấy (iframe, và mép taskbar khi không được tràn). Instance có `interactionEnabled = false`, chưa `ready` hoặc đang dừng thì vắng mặt trong danh sách (khác với `rects: []`: plugin tạm không nhận click, đang kéo thì chưa nhả). Iframe mặc định `pointer-events:none`, chỉ target mới được `auto`. Khi `interactionEnabled` đổi thì gửi `interactionChanged`.

- [x] **Step 1:** Viết các test sau:
  - Rust:
    - `no_regions_no_target`
    - `inside_targets`
    - `topmost_wins`
    - `right_bottom_edges_exclusive`
    - `drag_keeps_target_outside`
    - `release_outside_clears`
  - TS:
    - `translated_to_overlay_coords`
    - `capped_32_invalid_dropped`
    - `disabled_reports_empty`
    - `pointer_events_only_target`
    - `toggle_sends_interactionChanged`
    - `non_interactive_plugin_ignored`
- [x] **Step 2:** Run `cargo test interaction && npm test -- HitRegions` → FAIL. Implement. Run lại → PASS.
- [ ] **Step 3:** Kiểm tra thủ công bằng ô vuông của plugin debug (đã đo tự động cả năm mục; còn Nhat bấm tay, docs/qa/M2.md 14.x):
  - kéo được ô vuông;
  - click sát mép ngoài ô vẫn trúng taskbar;
  - nhả chuột bên ngoài ô thì trả lại click xuyên;
  - tắt `allowClicks` thì click đi xuyên qua ô;
  - click vào ô không làm mất focus của cửa sổ đang gõ.
- [x] **Step 4:** Commit `feat: toggleable click/drag on decor`.

### Task 15: Provider âm thanh

**Files:**
- Create: `infrastructure/signals/audio.rs`
- Test: mod tests

**Interfaces:**
- Produces:
  - `pub fn compute_frame(samples: &[f32], sample_rate: u32) -> AudioPayload { level, bands: [f32; 32] }`: FFT 1024 mẫu, cửa sổ Hann, 32 dải log trong khoảng 20 Hz–16 kHz, khoảng −70..0 dB đổi về 0..1.
  - `fn should_emit(prev_silent, now_silent) -> bool`
  - `AudioProvider: SignalProvider` (`"audio"`, 60 Hz): cpal WASAPI loopback trên thiết bị output mặc định, tự mở lại stream khi đổi thiết bị.

- [x] **Step 1:** Viết các test sau:
  - `silence_zero`
  - `sine_1khz_peaks_matching_band`
  - `sine_60hz_low_band`
  - `level_unit_range`
  - `single_zero_frame_on_silence`
- [x] **Step 2:** Run `cargo test audio` → FAIL. Implement. Run lại → PASS.
- [ ] **Step 3:** Kiểm tra thủ công: bật nhạc thì các dải nhảy; tắt nhạc thì nhận một gói toàn 0; rút tai nghe thì stream tự mở lại.
- [x] **Step 4:** Commit `feat: audio signal provider`.

**Lệch plan (2026-12-22, làm trên cloud):** `cpal` 0.18 chỉ khai báo cho `cfg(windows)`; `realfft` 3 dùng chung. Thêm test `audio_mixdown_averages_channels`; tên test có tiền tố `audio_` để `cargo test audio` chọn đúng. Stream do một thread riêng giữ (stream cpal không `Send`); thread kiểm id thiết bị mặc định mỗi 2 s và mở lại khi đổi. Ngoài Windows tín hiệu vẫn được đăng ký nhưng không gửi gì.

**Sửa ở review M2 (2026-12-22):** thêm `infrastructure/signals/audio_loop.rs` (thuần, có test): `SampleBuffer` (100 ms không có mẫu mới thì coi là im lặng, vì WASAPI loopback không giao gói nào khi không ai phát) và `ReopenPolicy` (mở lại khi đổi thiết bị hoặc stream báo lỗi; mở không được thì thử lại thưa dần 2 → 30 giây).

### Task 16: Provider độ sáng (→ M2)

**Files:**
- Create: `infrastructure/signals/brightness.rs`
- Test: mod tests

**Interfaces:**
- Produces: `BrightnessProvider: SignalProvider` (`"brightness"`). Dùng `WmiMonitorBrightness` và `WmiMonitorBrightnessEvent`. Kèm `fn payload_from(Option<u8>) -> BrightnessPayload`.

- [x] **Step 1:** Viết các test: `none_unsupported`, `value_passthrough`.
- [x] **Step 2:** Run `cargo test brightness` → FAIL. Implement. Run lại → PASS.
- [ ] **Step 3:** Kiểm tra thủ công: trên laptop thì giá trị đổi khi chỉnh độ sáng; trên màn hình rời thì nhận `supported:false`.
- [x] **Step 4:** Commit `feat: brightness signal provider`. **Dừng ở đây để Nhat QA M2.**

**Lệch plan (2026-12-22, làm trên cloud):** crate `wmi` 0.18 (chỉ `cfg(windows)`, cùng `windows` 0.62 với app). Không dùng `WmiMonitorBrightnessEvent`: iterator sự kiện của `wmi` chặn tới sự kiện kế nên `stop` không dừng được ngay; thay bằng đọc `WmiMonitorBrightness` mỗi giây trên thread riêng, chỉ gửi khi đổi. Tên test có tiền tố `brightness_`. Catalog đổi sang `signals::builtin_known()` (không phải `registry.known()`: catalog dựng trước registry, vì cursor cần overlay mà overlay cần catalog); test `builtin_known_matches_registry` giữ hai bên khớp nhau. Hết lệch plan của Task 13 về `v1_defaults`.

**Thêm ở review M2 (2026-12-22):** `infrastructure/signals/on_change.rs` (`OnChange`: chỉ gửi khi giá trị đổi), dùng chung cho `system` và `brightness`.

### Task 17: Tab Plugin — import, gỡ, export

**Files:**
- Create: `src/settings/features/plugins/{PluginsTab.tsx, ImportDialog.tsx, usePlugins.ts}`
- Modify: `presentation/commands/catalog.rs` (`preview_import`, `confirm_import`, `remove_plugin`, `export_plugin`, `export_instance`)
- Test: `PluginsTab.test.tsx`, Rust `catalog_service` (export/import instance)

**Interfaces:**
- Produces:
  - `export_instance(id, dest)`: tạo zip gồm thư mục plugin + `instance.json` (`values` và `layout`) + ảnh của người dùng. Khi `confirm_import` gặp preset, nó gọi `SceneService::add_instance_from_preset`.
  - `ImportDialog`: hiện tên, tác giả, phiên bản (kèm "cập nhật từ x.y.z" nếu là cập nhật), và danh sách quyền. Nhãn của tín hiệu lấy từ `list_signal_descriptors`; `network` hiện là "Kết nối tới: …"; `interactive` hiện là "Nhận click và kéo chuột". Hỗ trợ kéo thả file zip vào cửa sổ.
  - Xác nhận gỡ plugin báo số instance sẽ chuyển sang `missing`.

- [x] **Step 1:** Viết các test sau:
  - `permission_labels_from_descriptors`
  - `update_shows_version_change`
  - `error_code_message_shown`
  - `remove_confirm_shows_affected_count`
  - Rust: `export_instance_roundtrip_recreates_instance_with_values`
- [x] **Step 2:** Run test → FAIL. Implement. Run lại → PASS.
- [x] **Step 3:** Commit `feat(settings): plugins tab`.

**Code thật (2026-12-22), khác bản đầu:**
- `application/plugin_transfer.rs` (`PluginTransfer::{confirm_import, export_instance}`) nối `CatalogService` với `SceneService`, không giữ hai khóa cùng lúc. `SceneService` thêm `add_instance_from_preset(plugin_id, preset, plugin_dir)`, `export_instance(id) -> InstanceExport`, `count_instances_of(plugin)`.
- `domain/scene/preset.rs` (`InstancePresetData`): `instance.json` = `{ schemaVersion: 1, layout, opacity, values }`; có thêm `opacity`. Ảnh người dùng nằm ở `instance-files/` trong gói. Đọc dễ dãi: phần sai thì dùng mặc định, vì gói đến từ người lạ.
- `PackageWriter::write(dir, &[ExtraFile], dest) -> Result<(), PackageError>`: bỏ qua cấu hình và ảnh của người chia sẻ trước còn nằm trong thư mục plugin; vượt 50 MB hay 5 000 file thì báo lỗi. `CatalogService::export` chỉ ghi file `.zip`. `AssetStore::path_of`.
- `entryUrl` kèm `?v=<version>`: trước đó cập nhật plugin không đổi URL nên overlay vẫn chạy bản cũ tới khi mở lại app.
- Lệnh thêm: `cancel_import`, `count_plugin_instances`. Mã lỗi mới `ZipInvalid` (mục backlog của Task 3). Quyền mới `dialog:allow-save` cho cửa sổ settings.
- `ImportDone.preset_failed`: plugin đã cài nhưng không thêm được cấu hình; không trả lỗi, UI báo riêng.
- Trần cho dữ liệu từ gói (sau review): giá trị chuỗi 32 000 ký tự kể cả khi không khai `maxLength`, `default` loại chưa hỗ trợ tối đa 32 tầng, manifest và `instance.json` tối đa 1 MB. Khi xuất thì bỏ file ẩn, `node_modules` và mọi `*.zip`. `JsonSceneRepository::save` tự đọc lại dữ liệu trước khi thay file cũ.
- Nút "Chia sẻ…" (export instance) nằm ở từng dòng của tab Cảnh. `App.tsx` có thanh tab; hai tab luôn được dựng để kéo thả chạy ở mọi tab.

### Task 18: Tab Cảnh đầy đủ và tab Cài đặt chung

**Files:**
- Modify: `src/settings/features/scenes/*`, `presentation/commands/{scenes.rs, global.rs}`
- Create: `src/settings/features/global/GlobalTab.tsx`
- Test: `ScenesTab.test.tsx`, `GlobalTab.test.tsx`

**Interfaces:**
- Produces:
  - Command: `reorder_instances`, `set_instance_layout`, `set_instance_opacity`, `set_instance_interactive`, `create_scene`, `rename_scene`, `delete_scene`, `set_active_scene`, `retry_instance`, `highlight_instance`, `update_global`
  - ScenesTab: kéo thả sắp xếp lớp (`@dnd-kit/sortable`, phần tử trên cùng hiện ở đầu danh sách); radio bố cục (chỉ hiện những loại trong `allowed`); hai thanh trượt from/to; thanh độ mờ; công tắc "Cho phép click" (chỉ hiện khi `manifest.interactive`); bộ chọn cảnh (tạo / đổi tên / xóa); cảnh báo khi có hơn 8 instance; gợi ý cài lại cho instance `missing`; nút Retry cho instance `failed`. Khi đang sửa một instance thì gọi `highlight_instance` để overlay vẽ viền nét đứt quanh nó.
  - GlobalTab: công tắc cho phép click; chế độ tràn; tỉ lệ 1.0–3.0 bước 0.1; tạm dừng khi dùng pin; khởi động cùng Windows (`tauri-plugin-autostart`, mặc định tắt); ngôn ngữ.

- [x] **Step 1:** Viết các test sau:
  - `drag_reorder`
  - `layout_radio_allowed_only`
  - `region_sliders_keep_from_lt_to`
  - `warns_over_8`
  - `missing_shows_reinstall_hint`
  - `failed_retry`
  - `interactive_toggle_only_for_interactive`
  - `scene_crud`
  - `editing_highlights`
  - `ratio_bounds`
  - `autostart_default_off`
  - `language_switch`
- [x] **Step 2:** Run test → FAIL. Implement. Run lại → PASS.
- [x] **Step 3:** Commit `feat(settings): full scenes tab and global settings`.

**Code thật (2026-12-23), khác bản đầu:**
- `update_global(patch)` nhận `GlobalPatchDto` (mọi mục tùy chọn), không nhận cả bộ: hai lần đổi liền nhau không ghi đè nhau. Giá trị hiện tại nằm trong `get_scene_book` (`SceneBookDto.global`), cùng `scenes[]` và `tooMany`.
- `application/global_control.rs` (`GlobalControl::update`): báo Windows trước rồi mới lưu; lưu lỗi thì trả Windows về như cũ. Port `AutostartControl`, adapter `infrastructure/autostart.rs`, mã lỗi `AutostartFailed`.
- `highlight_instance(id | null)` phát event `highlight-instance` qua port `HighlightPublisher`; overlay vẽ ở `src/overlay/domain/Highlight.ts`. Đóng cửa sổ cài đặt thì Rust tự bỏ viền.
- `InstanceDto` thêm `layout`, `opacity`, `interactive`; `PluginDto` thêm `interactive`, `layouts`. `LayoutDto` dùng chung hai chiều.
- UI: `InstanceList` (kéo thả), `ScenePicker`, `PlacementFields`. `form/useLatest.ts`: bản nháp cho điều khiển kéo liên tục (thanh trượt, ô màu); đang có lệnh chạy thì chỉ gửi tiếp giá trị mới nhất.
- `AutostartControl` có `is_enabled()`; `GlobalControl::sync_autostart` chạy lúc mở app, lấy trạng thái thật của Windows (bản cài còn ghi lại khóa để trỏ tới chính nó).
- `PluginDto.defaultRegion`: đoạn plugin muốn đứng khi chọn "Một đoạn".
- Plugin nào chạy khi mở app (yêu cầu của Nhat, 2026-12-23): dùng ô bật/tắt sẵn có của từng plugin trong cảnh, vì nó được lưu qua các lần mở app. Không thêm cài đặt riêng; tab Cảnh có câu giải thích, test `plugin_switched_off_stays_off_after_restart`.
- Package: `@dnd-kit/core` 6.3 (peer của `@dnd-kit/sortable` 10), `tauri-plugin-autostart` 2.7. Giấy phép MIT, MIT, MIT/Apache-2.0.

### Task 19: Tab Dev và tray

**Files:**
- Create: `src/settings/features/dev/DevTab.tsx`, `infrastructure/dev_folder_watcher.rs`, `presentation/{commands/dev.rs, tray.rs}`
- Test: `DevTab.test.tsx`; Rust `dev_folder_watcher` (watcher giả)

**Interfaces:**
- Produces:
  - `load_dev_plugin(path)`: dùng `notify` với debounce 300 ms → parse lại manifest → publish `plugin-reloaded`; overlay tạo lại runtime của các instance thuộc plugin đó. Manifest lỗi thì ghi log và giữ bản cũ.
  - `open_overlay_devtools()` (bật feature `devtools`), `open_log_folder()`, `read_recent_logs(instance_id?) -> Vec<LogLine>` (đọc từ file log)
  - DevTab: nạp thư mục, danh sách plugin dev, log theo instance, nút "Mở thư mục log" và "Copy log" (review #9)
  - Tray: Bật/Tắt decor · Bật/Tắt click vào decor · submenu Cảnh · Mở cài đặt · Thoát. Click trái mở cài đặt. Đóng cửa sổ cài đặt thì `destroy()`.

- [x] **Step 1:** Viết các test sau:
  - `reload_keeps_old_on_invalid_manifest`
  - `debounce_coalesces_events`
  - `dev_tab_shows_logs_for_selected_instance`
  - `copy_logs_puts_text_on_clipboard`
- [x] **Step 2:** Run test → FAIL. Implement. Run lại → PASS.
- [x] **Step 3:** Kiểm tra thủ công (đo tự động trên app thật 2026-12-23; phần bằng tay ở QA 19.x; ý "nhận `pause`" mới đo overlay ẩn/hiện): sửa `debug.js` thì plugin tự tải lại trong khoảng 1 s; các mục trên tray hoạt động; tắt decor thì plugin nhận `pause`.
- [x] **Step 4:** Commit `feat: dev tab and tray`.
- **Code thật (2026-12-23), khác phần Interfaces ở trên:**
  - Rust: `application/dev_reload.rs` (`DevReloader { load, sync_watches, changed }`), `application/dev_log.rs` (đọc và lọc dòng log), port `DevFolderWatch` và `LogFiles` trong `ports.rs`, adapter `dev_folder_watcher.rs` và `log_files.rs`. `CatalogService::{dev_folders, reload_dev_folder}`, `SceneService::retry_plugin`, `DomainEvent::PluginReloaded`.
  - Mọi thư mục dev đang có trong danh sách đều được theo dõi, không chỉ thư mục vừa nạp. Tải lại xong thì instance đang lỗi của plugin đó cũng chạy lại.
  - `plugin-reloaded` mang `{ pluginId }`. Manifest đổi `id` thì coi là lỗi, giữ bản cũ.
  - Thêm command `plugin_log(instance_id, error, text)`: overlay ghi `decor.log` và lỗi JS vào file log, tối đa 50 dòng mỗi giây cho mỗi instance (`LogLimiter`).
  - `presentation/windows.rs` tạo cửa sổ. Cửa sổ cài đặt chỉ được tạo khi mở, đóng là hủy; bản debug mở sẵn, bản phát hành mở từ khay.
  - Tải lại: `SceneService::stop_renderer` giết renderer cũ, rồi `PluginReloaded`, rồi `retry_plugin`. `load` cũng đi đường này.
  - Thư mục dev biến mất rồi có lại thì được theo dõi lại (kiểm mỗi giây, chỉ khi có thư mục dev).
  - Crate mới `notify` 9 (CC0-1.0); feature Tauri `tray-icon`, `devtools`.

### Task 20: Đóng gói và hiệu năng (→ M3)

**Files:**
- Modify: `tauri.conf.json` (NSIS cài cho user hiện tại, `version 0.1.0`, icon), `.github/workflows/release.yml`
- Create: `docs/perf-check.md`

- [x] **Step 1:** Workflow chạy khi push tag `v*` trên `windows-latest`: `npm ci`, `node .claude/skills/architecture-guard/scripts/check-architecture.mjs`, `npm test`, `cargo test` (gồm `architecture_rules` và `bindings_are_up_to_date`), `tauri build` (dùng `tauri-apps/tauri-action`), rồi đính file `.exe` vào GitHub Release.
- [ ] **Step 2:** *(đã cài thử và gỡ thử trên máy Nhat; máy sạch: QA 20.4)* Cài trên Windows Sandbox, kiểm tra app chạy, file log được tạo, và gỡ cài đặt sạch.
- [x] **Step 3:** Đo trong 5 phút, tính cả các tiến trình WebView2 con:
  - plugin debug chỉ nghe `time`: CPU dưới 2%, RAM dưới ~120 MB;
  - 3 plugin khác nhau cùng chạy (mỗi plugin một renderer, ADR 0007): ghi RAM tổng và RAM mỗi renderer;
  - khi đang pause: CPU gần 0.

  Ghi kết quả vào `docs/perf-check.md`. Nếu vượt mục tiêu thì chỉ ghi lại nguyên nhân, không tự tối ưu ngoài phạm vi plan.
- [x] **Step 4:** Commit `chore: packaging and perf check`. **Dừng ở đây để Nhat QA M3**: Tuyết rơi và Mèo trắng (plugin có sẵn trong app), và chạy plugin debug trên host giả.

**Code thật (2026-12-24):**
- Thêm so với plan: `src-tauri/permissions/{overlay,settings}.json` và `capabilities/{overlay,settings}.json` thay `default.json` (mỗi cửa sổ chỉ gọi được lệnh của nó; **thêm command mới phải thêm tên vào `permissions/`**, test `command_permissions` nhắc); `src-tauri/installer/hooks.nsh` và `minimumWebview2Version` (WebView2 từ 152, ADR 0010); test `bundle_config`; `plugins-dev/bad-ipc`.
- Workflow chạy được cả bằng tay (`workflow_dispatch`, chỉ tạo Artifact); tag `v*` thì tạo Release **nháp**, Nhat bấm phát hành. Bộ cài không ký số; không cần khóa nào.
- Bản phát hành build với `--remap-path-prefix` để không lộ đường dẫn máy build.
- Workflow chưa chạy thật lần nào (QA 20.6).

## Ngoài plan gốc

### Task 21: Plugin mèo trắng và tín hiệu `mic` (Nhat yêu cầu 2026-12-23, làm song song M3)

Nhat chọn "nhân vật biết phản ứng" làm hướng đầu tiên cho bản dùng cá nhân, và yêu cầu làm luôn mà không chờ hết M3. Rủi ro **cao** (đổi hợp đồng plugin, thêm Win32).

**Files:**
- Create: `plugins/builtin/white-cat/{manifest.json, index.html, sprites.js, brain.js, main.js, icon.png}`, `plugins/tests/white-cat.test.js`, `infrastructure/signals/mic.rs`, `infrastructure/win32/mic.rs`
- Modify: `signals/mod.rs`, `win32/mod.rs`, `Cargo.toml` (thêm feature `Win32_Media_Audio`, `Win32_Media_Audio_Endpoints`, `Win32_System_Com` cho crate `windows` có sẵn), spec mục 5 và 8, `plugins-dev/debug/manifest.json`, `vitest.config.ts`

**Interfaces:**
- `mic::{MicPayload { supported, active, level }, MicSource, MicPoller, MicProvider}`; `win32::mic::CaptureMeters::{refresh_devices, refresh_sessions, peak}`. `audio::to_unit` thành `pub(super)` để dùng chung thang dB.
- Mèo: `brain.js` (logic, không đụng DOM, có test), `sprites.js` (hình, vẽ bằng code), `main.js` (nói chuyện với host, vẽ canvas). Script thường gắn vào `globalThis.MeoBrain` / `MeoSprites`, không cần bước build.

- [x] **Step 1:** Plugin mèo: trạng thái, click, tùy chỉnh, test.
- [x] **Step 2:** Tín hiệu `mic`, spec, plugin debug, test.
- [ ] **Step 3:** Chạy thật trên Windows theo `docs/qa/white-cat.md`.

### Task 22: Plugin có sẵn đi kèm app (Nhat yêu cầu 2026-12-23, ADR 0009)

**Files:** chuyển mèo sang `plugins/builtin/white-cat/` (id `builtin.white-cat`), test sang `plugins/tests/`; `plugins/builtin/builtin.json`, `plugins/README.md`; `domain/catalog/plugin.rs`, `application/{catalog_service, scene_service, ports, errors, settings_dto}.rs`, `infrastructure/{fs_plugin_repository, json_scene_repository}.rs`, `composition.rs`, `lib.rs`, `tauri.conf.json` (`bundle.resources`), tab Plugin, `check-architecture.mjs`.

**Interfaces:**
- `PluginSource::Builtin`, `Plugin::overrides_builtin(&builtin)`; `FsPluginRepository::{with_builtin(dir), first_run_plugins()}`; `SceneRepository::exists()`; `SceneService::seed_first_run(&[PluginId])`; `composition::builtin_plugins_dir(resources)`; `Adapters::on_disk` thêm tham số `builtin`. Mã lỗi `PluginBuiltin`. `PluginDto.source` có thêm `"builtin"`.

- [x] **Step 1:** Nạp, ưu tiên phiên bản, không cho gỡ, lần mở đầu; test.
- [ ] **Step 2:** Chạy thật trên Windows (QA 22.1–22.4). Task 20 kiểm lại trên bản cài đặt.
