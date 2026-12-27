//! Use case của catalog: xem trước và xác nhận import, gỡ, export, thư mục dev.
//!
//! Quy tắc khóa: khóa → sửa → lưu → nhả khóa → publish. Việc chậm (giải nén zip,
//! đọc thư mục dev, xóa staging) làm ngoài khóa.

use std::collections::{BTreeMap, HashMap};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

use super::errors::{AppError, AppErrorCode};
use super::ports::{
    Clock, EventPublisher, ExtraFile, InnerPackage, InstancePreset, PackageReader, PackageWriter,
    PluginRepository, StagedPackage, StoredPackage,
};
use crate::domain::catalog::capabilities::{Capability, KnownCapabilities};
use crate::domain::catalog::manifest::{Manifest, RawManifest};
use crate::domain::catalog::plugin::{Plugin, PluginSource};
use crate::domain::catalog::validator::ManifestValidator;
use crate::domain::events::DomainEvent;
use crate::domain::shared::ids::{AssetPath, PluginId};
use crate::domain::shared::localized::LocalizedText;

/// Preview không được xác nhận trong khoảng này thì staging bị dọn.
pub const PREVIEW_TTL_MS: u64 = 10 * 60 * 1000;

pub struct CatalogDeps {
    pub repo: Arc<dyn PluginRepository>,
    pub reader: Arc<dyn PackageReader>,
    pub writer: Arc<dyn PackageWriter>,
    pub events: Arc<dyn EventPublisher>,
    pub clock: Arc<dyn Clock>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct PluginSummary {
    pub id: String,
    pub name: LocalizedText,
    pub author: Option<String>,
    pub description: Option<LocalizedText>,
    pub version: String,
    pub source: PluginSource,
    pub capabilities: Vec<Capability>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct ImportPreview {
    pub preview_id: String,
    pub manifest_summary: PluginSummary,
    pub capabilities: Vec<Capability>,
    pub is_update: bool,
    pub current_version: Option<String>,
    /// Gói kèm cấu hình: xác nhận xong thì cảnh đang chạy có thêm một instance.
    pub has_preset: bool,
    /// Máy đã có plugin này, bản bằng hoặc mới hơn: xác nhận thì chỉ thêm cấu hình của gói
    /// vào cảnh, không cài gì. Phần giới thiệu và quyền là của bản đang có.
    pub setup_only: bool,
    /// Bản cập nhật: những quyền bản đang cài chưa có.
    pub new_capabilities: Vec<Capability>,
    pub icon: Option<PluginIcon>,
}

/// Biểu tượng lớn hơn mức này thì UI dùng hình thay thế.
const MAX_ICON_BYTES: u64 = 512 * 1024;

/// Nội dung file biểu tượng của plugin.
#[derive(Debug, Clone, PartialEq)]
pub struct PluginIcon {
    pub mime: &'static str,
    pub bytes: Vec<u8>,
}

/// Một plugin và những gì cửa sổ cài đặt cần biết thêm về nó.
#[derive(Debug, Clone, PartialEq)]
pub struct PluginCard {
    pub plugin: Plugin,
    pub icon: Option<PluginIcon>,
    /// Bản này đang che một plugin có sẵn cùng id: gỡ nó thì bản có sẵn chạy lại.
    pub hides_builtin: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub struct ConfirmedImport {
    pub plugin: PluginSummary,
    /// `instance.json` của gói (`PluginTransfer` tạo instance từ nó).
    pub preset: Option<InstancePreset>,
    /// Thư mục có ảnh của preset: thư mục plugin sau khi cài, hoặc thư mục tạm khi
    /// `leftover` có giá trị.
    pub dir: PathBuf,
    /// Chỉ lấy cấu hình, không cài: gói tạm cần dọn bằng `discard_leftover` khi dùng xong.
    pub leftover: Option<StagedPackage>,
}

#[derive(Clone)]
struct Entry {
    plugin: Plugin,
    dir: PathBuf,
}

struct Pending {
    staged: StagedPackage,
    manifest: Manifest,
    created_ms: u64,
}

#[derive(Default)]
struct CatalogState {
    plugins: BTreeMap<PluginId, Entry>,
    /// Plugin đi kèm app, kể cả khi đang bị bản khác cùng id che. Gỡ bản kia thì quay về đây.
    builtins: BTreeMap<PluginId, Entry>,
    previews: HashMap<String, Pending>,
    next_preview: u64,
}

pub struct CatalogService {
    state: Mutex<CatalogState>,
    known: KnownCapabilities,
    deps: CatalogDeps,
}

impl CatalogService {
    /// Đọc mọi plugin trên ổ đĩa. Plugin có manifest không hợp lệ (ví dụ cần
    /// tín hiệu bản app này không có) bị bỏ qua và ghi log.
    pub fn new(known: KnownCapabilities, deps: CatalogDeps) -> Self {
        let mut entries = Vec::new();
        for stored in deps.repo.scan() {
            match validate(&known, &stored.raw_manifest, &stored) {
                Ok(manifest) => entries.push(Entry {
                    plugin: Plugin::new(manifest, stored.source),
                    dir: stored.dir,
                }),
                Err(e) => {
                    tracing::warn!(dir = %stored.dir.display(), error = ?e, "bỏ qua plugin hỏng")
                }
            }
        }
        let state = choose(entries);
        Self {
            state: Mutex::new(state),
            known,
            deps,
        }
    }

    fn lock(&self) -> MutexGuard<'_, CatalogState> {
        self.state
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    pub fn known_capabilities(&self) -> KnownCapabilities {
        self.known.clone()
    }

    pub fn list(&self) -> Vec<PluginSummary> {
        self.lock()
            .plugins
            .values()
            .map(|e| summary(&e.plugin))
            .collect()
    }

    /// Mọi plugin kèm biểu tượng. Có đọc file (ngoài khóa).
    pub fn cards(&self) -> Vec<PluginCard> {
        let entries: Vec<(Entry, bool)> = {
            let state = self.lock();
            let hides = |e: &Entry| {
                e.plugin.source() != PluginSource::Builtin
                    && state.builtins.contains_key(e.plugin.id())
            };
            state
                .plugins
                .values()
                .map(|e| (e.clone(), hides(e)))
                .collect()
        };
        entries
            .into_iter()
            .map(|(e, hides_builtin)| PluginCard {
                icon: self.icon(e.plugin.manifest(), &e.dir),
                plugin: e.plugin,
                hides_builtin,
            })
            .collect()
    }

    fn icon(&self, m: &Manifest, dir: &Path) -> Option<PluginIcon> {
        let path = m.icon()?;
        let mime = icon_mime(path)?;
        let bytes = self.deps.repo.read_small_file(dir, path, MAX_ICON_BYTES)?;
        Some(PluginIcon { mime, bytes })
    }

    pub fn get(&self, id: &PluginId) -> Option<Plugin> {
        self.lock().plugins.get(id).map(|e| e.plugin.clone())
    }

    /// Thư mục chứa file của plugin (bản đã cài, hoặc thư mục dev).
    pub fn dir_of(&self, id: &PluginId) -> Option<PathBuf> {
        self.lock().plugins.get(id).map(|e| e.dir.clone())
    }

    pub fn pending_previews(&self) -> usize {
        self.lock().previews.len()
    }

    pub fn preview_import(&self, zip: &Path) -> Result<ImportPreview, AppError> {
        self.preview(self.deps.reader.stage(zip)?)
    }

    /// Các gói plugin nằm trong `zip`; rỗng khi `zip` chính là một gói plugin.
    pub fn inner_packages(&self, zip: &Path) -> Result<Vec<InnerPackage>, AppError> {
        Ok(self.deps.reader.inner_packages(zip)?)
    }

    /// Như `preview_import`, với gói thứ `index` nằm trong `zip`.
    pub fn preview_inner(&self, zip: &Path, index: u32) -> Result<ImportPreview, AppError> {
        self.preview(self.deps.reader.stage_inner(zip, index)?)
    }

    fn preview(&self, staged: StagedPackage) -> Result<ImportPreview, AppError> {
        let manifest = match validate(&self.known, &staged.raw_manifest, &staged) {
            Ok(m) => m,
            Err(e) => {
                self.deps.reader.discard(&staged);
                return Err(e);
            }
        };

        let mut icon = self.icon(&manifest, &staged.staging_dir);
        let now = self.deps.clock.now_ms();
        let (result, expired) = {
            let mut state = self.lock();
            let expired = take_expired(&mut state, now);
            let current = state.plugins.get(manifest.id()).cloned();
            let has_preset = staged.instance_preset.is_some();
            let check = match &current {
                Some(e) => replace_check(&e.plugin, &manifest),
                None => Ok(()),
            };
            // Không cài đè được nhưng gói kèm cấu hình: dùng cấu hình với bản đang có.
            let own = current.clone().filter(|_| check.is_err() && has_preset);
            let current = current.map(|e| e.plugin);
            let current_version = current.as_ref().map(|p| p.manifest().version().to_string());
            let had = current.as_ref().map(Plugin::capabilities);
            let check = if own.is_some() { Ok(()) } else { check };
            let result = check.map(|()| {
                let setup_only = own.is_some();
                let preview_plugin = match &own {
                    Some(e) => e.plugin.clone(),
                    None => Plugin::new(manifest.clone(), PluginSource::Installed),
                };
                state.next_preview += 1;
                let preview_id = format!("preview-{}", state.next_preview);
                state.previews.insert(
                    preview_id.clone(),
                    Pending {
                        staged: staged.clone(),
                        manifest,
                        created_ms: now,
                    },
                );
                let capabilities = preview_plugin.capabilities();
                ImportPreview {
                    preview_id,
                    new_capabilities: had.map_or_else(Vec::new, |had| {
                        let added = capabilities.iter().filter(|c| !had.contains(c));
                        added.cloned().collect()
                    }),
                    icon: None,
                    capabilities,
                    manifest_summary: summary(&preview_plugin),
                    is_update: current_version.is_some() && !setup_only,
                    current_version,
                    has_preset,
                    setup_only,
                }
            });
            (result.map(|r| (r, own)), expired)
        };
        for p in &expired {
            self.deps.reader.discard(&p.staged);
        }
        let (mut preview, own) = match result {
            Ok(r) => r,
            Err(e) => {
                self.deps.reader.discard(&staged);
                return Err(e);
            }
        };
        if let Some(e) = own {
            icon = self.icon(e.plugin.manifest(), &e.dir);
        }
        preview.icon = icon;
        Ok(preview)
    }

    /// Dọn gói tạm còn lại sau khi chỉ lấy cấu hình của nó.
    pub fn discard_leftover(&self, done: &ConfirmedImport) {
        if let Some(staged) = &done.leftover {
            self.deps.reader.discard(staged);
        }
    }

    /// Người dùng bấm Hủy ở màn hình xem trước.
    pub fn cancel_import(&self, preview_id: &str) {
        let pending = self.lock().previews.remove(preview_id);
        if let Some(p) = pending {
            self.deps.reader.discard(&p.staged);
        }
    }

    pub fn confirm_import(&self, preview_id: &str) -> Result<ConfirmedImport, AppError> {
        let now = self.deps.clock.now_ms();
        let (result, to_discard) = {
            let mut state = self.lock();
            let mut to_discard: Vec<StagedPackage> = take_expired(&mut state, now)
                .into_iter()
                .map(|p| p.staged)
                .collect();
            let result = match state.previews.remove(preview_id) {
                None => Err(AppError::new(AppErrorCode::PreviewNotFound)),
                Some(pending) => match install(&mut state, &self.deps, pending) {
                    Ok(done) => Ok(done),
                    Err(failed) => {
                        let (e, staged) = *failed;
                        to_discard.push(staged);
                        Err(e)
                    }
                },
            };
            (result, to_discard)
        };
        for s in &to_discard {
            self.deps.reader.discard(s);
        }
        if result.as_ref().is_ok_and(|d| d.leftover.is_none()) {
            self.deps.repo.purge_trash();
            self.deps.events.publish(DomainEvent::CatalogChanged);
        }
        result
    }

    /// Gỡ bản đã cài hoặc thư mục dev. Nếu nó đang che một plugin có sẵn thì bản có sẵn
    /// được dùng lại. Plugin có sẵn thì không gỡ được.
    pub fn remove(&self, id: &PluginId) -> Result<(), AppError> {
        {
            let mut state = self.lock();
            let source = state
                .plugins
                .get(id)
                .map(|e| e.plugin.source())
                .ok_or_else(|| AppError::with(AppErrorCode::PluginNotFound, id.as_str()))?;
            if source == PluginSource::Builtin {
                return Err(AppError::with(AppErrorCode::PluginBuiltin, id.as_str()));
            }
            self.deps.repo.remove(id, source)?;
            match state.builtins.get(id).cloned() {
                Some(e) => state.plugins.insert(id.clone(), e),
                None => state.plugins.remove(id),
            };
        }
        self.deps.repo.purge_trash();
        self.deps.events.publish(DomainEvent::CatalogChanged);
        Ok(())
    }

    /// Đóng gói plugin thành zip ở `dest`, kèm các file `extra` (cấu hình instance).
    /// Chỉ ghi file `.zip`: đường dẫn tới từ UI, không để nó đè lên loại file khác.
    pub fn export(&self, id: &PluginId, extra: &[ExtraFile], dest: &Path) -> Result<(), AppError> {
        let is_zip = dest
            .extension()
            .is_some_and(|e| e.eq_ignore_ascii_case("zip"));
        if !is_zip {
            return Err(AppError::with(
                AppErrorCode::InvalidValue,
                format!("không phải file .zip: {}", dest.display()),
            ));
        }
        let dir = self
            .dir_of(id)
            .ok_or_else(|| AppError::with(AppErrorCode::PluginNotFound, id.as_str()))?;
        self.deps.writer.write(&dir, extra, dest)?;
        Ok(())
    }

    /// Các thư mục dev đang được dùng.
    pub fn dev_folders(&self) -> Vec<(PluginId, PathBuf)> {
        self.lock()
            .plugins
            .iter()
            .filter(|(_, e)| e.plugin.source() == PluginSource::DevFolder)
            .map(|(id, e)| (id.clone(), e.dir.clone()))
            .collect()
    }

    /// Đọc lại manifest của thư mục dev. Lỗi (kể cả đổi `id`) thì bản cũ còn nguyên.
    pub fn reload_dev_folder(&self, id: &PluginId) -> Result<(), AppError> {
        let gone = || AppError::with(AppErrorCode::PluginNotFound, id.as_str());
        let dir = self
            .dev_folders()
            .into_iter()
            .find(|(i, _)| i == id)
            .map(|(_, d)| d)
            .ok_or_else(gone)?;
        let stored = self.deps.repo.read_dev_folder(&dir)?;
        let manifest = validate(&self.known, &stored.raw_manifest, &stored)?;
        if manifest.id() != id {
            return Err(AppError::with(
                AppErrorCode::PluginIdConflict,
                format!("manifest đổi id từ {id} sang {}", manifest.id()),
            ));
        }
        {
            let mut state = self.lock();
            // Có thể đã bị gỡ hoặc trỏ sang thư mục khác trong lúc đọc.
            let entry = state
                .plugins
                .get_mut(id)
                .filter(|e| e.plugin.source() == PluginSource::DevFolder && e.dir == dir)
                .ok_or_else(gone)?;
            entry.plugin = Plugin::new(manifest, PluginSource::DevFolder);
        }
        self.deps.events.publish(DomainEvent::CatalogChanged);
        Ok(())
    }

    /// Thêm thư mục dev: không copy, plugin chạy thẳng từ thư mục đó.
    /// Cùng id với một thư mục dev khác thì thay (dev không cần version cao hơn);
    /// cùng id với bản đã cài thì lỗi `PluginIdConflict`.
    pub fn register_dev_folder(&self, dir: &Path) -> Result<PluginSummary, AppError> {
        let stored = self.deps.repo.read_dev_folder(dir)?;
        let manifest = validate(&self.known, &stored.raw_manifest, &stored)?;
        let plugin = Plugin::new(manifest, PluginSource::DevFolder);
        let out = summary(&plugin);
        {
            let mut state = self.lock();
            if let Some(e) = state.plugins.get(plugin.id()) {
                if e.plugin.source() == PluginSource::Installed {
                    return Err(AppError::with(
                        AppErrorCode::PluginIdConflict,
                        plugin.id().as_str(),
                    ));
                }
            }
            self.deps
                .repo
                .register_dev_folder(plugin.id(), &stored.dir)?;
            state.plugins.insert(
                plugin.id().clone(),
                Entry {
                    plugin,
                    dir: stored.dir,
                },
            );
        }
        self.deps.events.publish(DomainEvent::CatalogChanged);
        Ok(out)
    }
}

/// Chọn bản được dùng cho từng id. Bản cài hoặc thư mục dev được xét trước (cùng id thì
/// giữ bản đọc trước), nhưng chỉ khi nó thay được bản có sẵn; còn lại dùng bản có sẵn.
fn choose(entries: Vec<Entry>) -> CatalogState {
    let mut state = CatalogState::default();
    let (builtins, others): (Vec<_>, Vec<_>) = entries
        .into_iter()
        .partition(|e| e.plugin.source() == PluginSource::Builtin);
    for e in builtins {
        state.builtins.entry(e.plugin.id().clone()).or_insert(e);
    }
    for e in others {
        let id = e.plugin.id().clone();
        let outdated = state
            .builtins
            .get(&id)
            .is_some_and(|b| !e.plugin.overrides_builtin(&b.plugin));
        if outdated || state.plugins.contains_key(&id) {
            tracing::warn!(%id, dir = %e.dir.display(), outdated, "trùng id, không dùng bản này");
            continue;
        }
        state.plugins.insert(id, e);
    }
    for (id, e) in &state.builtins {
        if !state.plugins.contains_key(id) {
            state.plugins.insert(id.clone(), e.clone());
        }
    }
    state
}

/// Loại ảnh dùng được làm biểu tượng. SVG vẽ bằng `<img>` nên script trong đó không chạy.
fn icon_mime(p: &AssetPath) -> Option<&'static str> {
    let ext = p.as_str().rsplit_once('.')?.1.to_ascii_lowercase();
    Some(match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "avif" => "image/avif",
        "ico" => "image/x-icon",
        "svg" => "image/svg+xml",
        _ => return None,
    })
}

trait HasFiles {
    fn has(&self, p: &AssetPath) -> bool;
}
impl HasFiles for StagedPackage {
    fn has(&self, p: &AssetPath) -> bool {
        self.files.contains(p)
    }
}
impl HasFiles for StoredPackage {
    fn has(&self, p: &AssetPath) -> bool {
        self.files.contains(p)
    }
}

fn validate(
    known: &KnownCapabilities,
    raw: &RawManifest,
    pkg: &dyn HasFiles,
) -> Result<Manifest, AppError> {
    Ok(ManifestValidator::new(known).validate(raw.clone(), &|p| pkg.has(p))?)
}

fn take_expired(state: &mut CatalogState, now: u64) -> Vec<Pending> {
    let ids: Vec<String> = state
        .previews
        .iter()
        .filter(|(_, p)| now.saturating_sub(p.created_ms) > PREVIEW_TTL_MS)
        .map(|(id, _)| id.clone())
        .collect();
    ids.iter()
        .filter_map(|id| state.previews.remove(id))
        .collect()
}

/// Kiểm lại version (catalog có thể đã đổi từ lúc preview), rồi cài. Không cài đè được mà
/// gói kèm cấu hình thì chỉ trả cấu hình, giữ nguyên bản đang có. Gọi khi đang
/// giữ khóa: `repo.install` là bước "lưu" (đổi tên thư mục, nhanh).
fn install(
    state: &mut CatalogState,
    deps: &CatalogDeps,
    pending: Pending,
) -> Result<ConfirmedImport, Box<(AppError, StagedPackage)>> {
    let Pending {
        staged, manifest, ..
    } = pending;
    if let Some(current) = state.plugins.get(manifest.id()) {
        if let Err(e) = replace_check(&current.plugin, &manifest) {
            if staged.instance_preset.is_none() {
                return Err(Box::new((e, staged)));
            }
            return Ok(ConfirmedImport {
                plugin: summary(&current.plugin),
                preset: staged.instance_preset.clone(),
                dir: staged.staging_dir.clone(),
                leftover: Some(staged),
            });
        }
    }
    let dir = match deps.repo.install(&staged, manifest.id()) {
        Ok(dir) => dir,
        Err(e) => return Err(Box::new((e.into(), staged))),
    };
    let plugin = Plugin::new(manifest, PluginSource::Installed);
    let out = ConfirmedImport {
        plugin: summary(&plugin),
        preset: staged.instance_preset,
        dir: dir.clone(),
        leftover: None,
    };
    state
        .plugins
        .insert(plugin.id().clone(), Entry { plugin, dir });
    Ok(out)
}

impl super::ports::PluginLookup for CatalogService {
    fn plugin(&self, id: &PluginId) -> Option<Plugin> {
        self.get(id)
    }
    fn plugins(&self) -> Vec<Plugin> {
        self.lock()
            .plugins
            .values()
            .map(|e| e.plugin.clone())
            .collect()
    }
}

/// Một id chỉ là bản đã cài **hoặc** thư mục dev. Muốn đổi thì gỡ cái kia trước.
fn replace_check(current: &Plugin, incoming: &Manifest) -> Result<(), AppError> {
    if current.source() == PluginSource::DevFolder {
        return Err(AppError::with(
            AppErrorCode::PluginIdConflict,
            current.id().as_str(),
        ));
    }
    Ok(current.can_be_replaced_by(incoming)?)
}

fn summary(p: &Plugin) -> PluginSummary {
    PluginSummary {
        id: p.id().as_str().to_owned(),
        name: p.manifest().name().clone(),
        author: p.manifest().author().map(str::to_owned),
        description: p.manifest().description().cloned(),
        version: p.manifest().version().to_string(),
        source: p.source(),
        capabilities: p.capabilities(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::application::ports::{
        InstancePreset, PackageError, StagedPackage, StorageError, StoredPackage,
    };
    use crate::domain::catalog::manifest::RawManifest;
    use crate::domain::catalog::plugin::PluginSource;
    use crate::domain::events::DomainEvent;
    use crate::domain::shared::ids::{AssetPath, PluginId};
    use serde_json::json;
    use std::collections::{HashMap, HashSet};
    use std::path::{Path, PathBuf};
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::sync::{mpsc, Arc, Mutex, OnceLock, Weak};
    use std::time::Duration;

    fn raw(id: &str, version: &str) -> RawManifest {
        RawManifest::from_value(json!({
            "id": id, "name": "Plugin", "version": version, "apiVersion": 1,
            "entry": "index.html", "layout": { "default": "full" }, "signals": ["cursor"]
        }))
        .unwrap()
    }

    fn staged(dir: &str, id: &str, version: &str) -> StagedPackage {
        StagedPackage {
            staging_dir: PathBuf::from(dir),
            raw_manifest: raw(id, version),
            files: HashSet::from([AssetPath::parse("index.html").unwrap()]),
            instance_preset: None,
        }
    }

    #[derive(Default)]
    struct FakeReader {
        packages: Mutex<HashMap<PathBuf, StagedPackage>>,
        discarded: Mutex<Vec<PathBuf>>,
    }
    impl FakeReader {
        fn put(&self, zip: &str, pkg: StagedPackage) {
            self.packages
                .lock()
                .unwrap()
                .insert(PathBuf::from(zip), pkg);
        }
        fn discarded(&self) -> Vec<PathBuf> {
            self.discarded.lock().unwrap().clone()
        }
    }
    impl PackageReader for FakeReader {
        fn stage(&self, zip: &Path) -> Result<StagedPackage, PackageError> {
            self.packages
                .lock()
                .unwrap()
                .get(zip)
                .cloned()
                .ok_or(PackageError::ManifestNotAtRoot)
        }
        fn inner_packages(&self, _: &Path) -> Result<Vec<InnerPackage>, PackageError> {
            Ok(vec![])
        }
        fn stage_inner(&self, zip: &Path, index: u32) -> Result<StagedPackage, PackageError> {
            self.stage(&zip.join(index.to_string()))
        }
        fn discard(&self, staged: &StagedPackage) {
            self.discarded
                .lock()
                .unwrap()
                .push(staged.staging_dir.clone());
        }
    }

    #[derive(Default)]
    struct FakeRepo {
        stored: Mutex<Vec<StoredPackage>>,
        installed: Mutex<Vec<(PluginId, PathBuf)>>,
        removed: Mutex<Vec<(PluginId, PluginSource)>>,
        purges: AtomicU64,
    }
    impl PluginRepository for FakeRepo {
        fn scan(&self) -> Vec<StoredPackage> {
            self.stored.lock().unwrap().clone()
        }
        fn install(&self, staged: &StagedPackage, id: &PluginId) -> Result<PathBuf, StorageError> {
            self.installed
                .lock()
                .unwrap()
                .push((id.clone(), staged.staging_dir.clone()));
            Ok(PathBuf::from(format!("plugins/{id}")))
        }
        fn read_dev_folder(&self, dir: &Path) -> Result<StoredPackage, PackageError> {
            Ok(StoredPackage {
                dir: dir.to_path_buf(),
                raw_manifest: raw("dev.thing", "0.1.0"),
                files: HashSet::from([AssetPath::parse("index.html").unwrap()]),
                source: PluginSource::DevFolder,
            })
        }
        fn register_dev_folder(&self, _: &PluginId, _: &Path) -> Result<(), StorageError> {
            Ok(())
        }
        fn remove(&self, id: &PluginId, source: PluginSource) -> Result<(), StorageError> {
            self.removed.lock().unwrap().push((id.clone(), source));
            Ok(())
        }
        fn read_small_file(&self, dir: &Path, file: &AssetPath, _: u64) -> Option<Vec<u8>> {
            Some(format!("{}/{file}", dir.display()).into_bytes())
        }
        fn purge_trash(&self) {
            self.purges.fetch_add(1, Ordering::SeqCst);
        }
    }

    struct NoWriter;
    impl PackageWriter for NoWriter {
        fn write(&self, _: &Path, _: &[ExtraFile], _: &Path) -> Result<(), PackageError> {
            Ok(())
        }
    }

    /// Publisher giả: ghi event, và (nếu có) gọi lại service ngay trong lúc nhận event,
    /// để phát hiện trường hợp service publish khi vẫn giữ khóa.
    #[derive(Default)]
    struct FakePublisher {
        events: Mutex<Vec<DomainEvent>>,
        reenter: OnceLock<Weak<CatalogService>>,
    }
    impl EventPublisher for FakePublisher {
        fn publish(&self, event: DomainEvent) {
            if let Some(svc) = self.reenter.get().and_then(Weak::upgrade) {
                let _ = svc.list();
            }
            self.events.lock().unwrap().push(event);
        }
    }

    #[derive(Default)]
    struct FakeClock(AtomicU64);
    impl Clock for FakeClock {
        fn now_ms(&self) -> u64 {
            self.0.load(Ordering::SeqCst)
        }
    }

    struct Fixture {
        svc: Arc<CatalogService>,
        reader: Arc<FakeReader>,
        repo: Arc<FakeRepo>,
        events: Arc<FakePublisher>,
        clock: Arc<FakeClock>,
    }

    fn fixture(stored: Vec<StoredPackage>) -> Fixture {
        let reader = Arc::new(FakeReader::default());
        let repo = Arc::new(FakeRepo::default());
        *repo.stored.lock().unwrap() = stored;
        let events = Arc::new(FakePublisher::default());
        let clock = Arc::new(FakeClock::default());
        let svc = Arc::new(CatalogService::new(
            KnownCapabilities::v1_defaults(),
            CatalogDeps {
                repo: repo.clone(),
                reader: reader.clone(),
                writer: Arc::new(NoWriter),
                events: events.clone(),
                clock: clock.clone(),
            },
        ));
        Fixture {
            svc,
            reader,
            repo,
            events,
            clock,
        }
    }

    fn installed(id: &str, version: &str) -> StoredPackage {
        StoredPackage {
            dir: PathBuf::from(format!("plugins/{id}")),
            raw_manifest: raw(id, version),
            files: HashSet::from([AssetPath::parse("index.html").unwrap()]),
            source: PluginSource::Installed,
        }
    }

    #[test]
    fn loads_valid_plugins_and_skips_invalid() {
        let mut bad = installed("nhat.bad", "1.0.0");
        bad.files.clear();
        let f = fixture(vec![installed("nhat.snow", "1.0.0"), bad]);
        let ids: Vec<String> = f.svc.list().into_iter().map(|p| p.id).collect();
        assert_eq!(ids, vec!["nhat.snow"]);
        assert_eq!(
            f.svc.dir_of(&PluginId::parse("nhat.snow").unwrap()),
            Some(PathBuf::from("plugins/nhat.snow"))
        );
    }

    #[test]
    fn preview_marks_update_and_current_version() {
        let f = fixture(vec![installed("nhat.snow", "1.0.0")]);
        f.reader
            .put("new.zip", staged("stg/new", "nhat.rain", "1.0.0"));
        f.reader
            .put("upd.zip", staged("stg/upd", "nhat.snow", "1.1.0"));

        let p = f.svc.preview_import(Path::new("new.zip")).unwrap();
        assert!(!p.is_update);
        assert_eq!(p.current_version, None);
        assert_eq!(p.manifest_summary.id, "nhat.rain");
        assert_eq!(p.capabilities.len(), 1);

        let p = f.svc.preview_import(Path::new("upd.zip")).unwrap();
        assert!(p.is_update);
        assert_eq!(p.current_version.as_deref(), Some("1.0.0"));
        assert_eq!(p.manifest_summary.version, "1.1.0");
    }

    #[test]
    fn inner_package_is_previewed_and_installed_like_any_other() {
        let f = fixture(vec![installed("nhat.snow", "1.0.0")]);
        f.reader
            .put("set.zip/3", staged("stg/in", "nhat.rain", "1.0.0"));
        f.reader
            .put("set.zip/4", staged("stg/old", "nhat.snow", "1.0.0"));
        let set = Path::new("set.zip");
        let p = f.svc.preview_inner(set, 3).unwrap();
        f.svc.confirm_import(&p.preview_id).unwrap();
        assert!(f.svc.get(&PluginId::parse("nhat.rain").unwrap()).is_some());
        let err = f.svc.preview_inner(set, 4).unwrap_err();
        assert_eq!(err.code, AppErrorCode::VersionNotHigher);
        assert_eq!(f.reader.discarded(), vec![PathBuf::from("stg/old")]);
    }

    #[test]
    fn preview_tells_when_package_carries_a_preset() {
        let f = fixture(vec![]);
        f.reader.put("a.zip", staged("stg/a", "nhat.a", "1.0.0"));
        let mut b = staged("stg/b", "nhat.b", "1.0.0");
        b.instance_preset = Some(InstancePreset(json!({})));
        f.reader.put("b.zip", b);
        assert!(!f.svc.preview_import(Path::new("a.zip")).unwrap().has_preset);
        assert!(f.svc.preview_import(Path::new("b.zip")).unwrap().has_preset);
    }

    #[test]
    fn export_only_writes_zip_files() {
        let f = fixture(vec![installed("nhat.snow", "1.0.0")]);
        let id = PluginId::parse("nhat.snow").unwrap();
        for bad in ["C:/x/run.bat", "C:/x/zip", ""] {
            let err = f.svc.export(&id, &[], Path::new(bad)).unwrap_err();
            assert_eq!(err.code, AppErrorCode::InvalidValue, "{bad}");
        }
        f.svc.export(&id, &[], Path::new("C:/x/a.ZIP")).unwrap();
    }

    #[test]
    fn preview_rejects_invalid_manifest_and_discards() {
        let f = fixture(vec![]);
        let mut pkg = staged("stg/bad", "nhat.snow", "1.0.0");
        pkg.files.clear();
        f.reader.put("bad.zip", pkg);
        let err = f.svc.preview_import(Path::new("bad.zip")).unwrap_err();
        assert_eq!(err.code, AppErrorCode::ManifestInvalid);
        assert_eq!(f.reader.discarded(), vec![PathBuf::from("stg/bad")]);
    }

    #[test]
    fn preview_rejects_same_version() {
        let f = fixture(vec![installed("nhat.snow", "1.0.0")]);
        f.reader
            .put("same.zip", staged("stg/same", "nhat.snow", "1.0.0"));
        let err = f.svc.preview_import(Path::new("same.zip")).unwrap_err();
        assert_eq!(err.code, AppErrorCode::VersionNotHigher);
        assert_eq!(f.reader.discarded(), vec![PathBuf::from("stg/same")]);
    }

    #[test]
    fn confirm_rejects_lower_version_with_code() {
        let f = fixture(vec![installed("nhat.snow", "1.0.0")]);
        f.reader
            .put("v2.zip", staged("stg/v2", "nhat.snow", "2.0.0"));
        f.reader
            .put("v3.zip", staged("stg/v3", "nhat.snow", "3.0.0"));
        let p2 = f.svc.preview_import(Path::new("v2.zip")).unwrap();
        let p3 = f.svc.preview_import(Path::new("v3.zip")).unwrap();
        f.svc.confirm_import(&p3.preview_id).unwrap();

        let err = f.svc.confirm_import(&p2.preview_id).unwrap_err();
        assert_eq!(err.code, AppErrorCode::VersionNotHigher);
        assert!(f.reader.discarded().contains(&PathBuf::from("stg/v2")));
        assert_eq!(f.svc.list()[0].version, "3.0.0");
    }

    #[test]
    fn confirm_installs_and_returns_preset() {
        let f = fixture(vec![]);
        let mut pkg = staged("stg/a", "nhat.snow", "1.0.0");
        pkg.instance_preset = Some(InstancePreset(json!({ "opacity": 0.5 })));
        f.reader.put("a.zip", pkg);
        let p = f.svc.preview_import(Path::new("a.zip")).unwrap();
        let done = f.svc.confirm_import(&p.preview_id).unwrap();
        assert_eq!(done.plugin.id, "nhat.snow");
        assert_eq!(done.preset, Some(InstancePreset(json!({ "opacity": 0.5 }))));
        assert_eq!(f.repo.installed.lock().unwrap().len(), 1);
        assert_eq!(
            *f.events.events.lock().unwrap(),
            vec![DomainEvent::CatalogChanged]
        );
        // Dùng preview id lần hai thì không còn.
        let err = f.svc.confirm_import(&p.preview_id).unwrap_err();
        assert_eq!(err.code, AppErrorCode::PreviewNotFound);
    }

    #[test]
    fn confirm_publishes_catalog_changed_after_unlock() {
        let f = fixture(vec![]);
        f.events.reenter.set(Arc::downgrade(&f.svc)).ok().unwrap();
        f.reader.put("a.zip", staged("stg/a", "nhat.snow", "1.0.0"));
        let svc = f.svc.clone();
        let (tx, rx) = mpsc::channel();
        std::thread::spawn(move || {
            let p = svc.preview_import(Path::new("a.zip")).unwrap();
            svc.confirm_import(&p.preview_id).unwrap();
            svc.remove(&PluginId::parse("nhat.snow").unwrap()).unwrap();
            tx.send(()).unwrap();
        });
        rx.recv_timeout(Duration::from_secs(5))
            .expect("deadlock: service publish trong lúc giữ khóa");
        assert_eq!(f.events.events.lock().unwrap().len(), 2);
    }

    #[test]
    fn remove_publishes() {
        let f = fixture(vec![installed("nhat.snow", "1.0.0")]);
        f.svc
            .remove(&PluginId::parse("nhat.snow").unwrap())
            .unwrap();
        assert!(f.svc.list().is_empty());
        assert_eq!(
            *f.repo.removed.lock().unwrap(),
            vec![(
                PluginId::parse("nhat.snow").unwrap(),
                PluginSource::Installed
            )]
        );
        assert_eq!(
            *f.events.events.lock().unwrap(),
            vec![DomainEvent::CatalogChanged]
        );

        let err = f
            .svc
            .remove(&PluginId::parse("nhat.snow").unwrap())
            .unwrap_err();
        assert_eq!(err.code, AppErrorCode::PluginNotFound);
    }

    #[test]
    fn staging_cleaned_after_confirm_or_expiry() {
        let f = fixture(vec![]);
        f.reader.put("a.zip", staged("stg/a", "nhat.a", "1.0.0"));
        f.reader.put("b.zip", staged("stg/b", "nhat.b", "1.0.0"));
        f.reader.put("c.zip", staged("stg/c", "nhat.c", "1.0.0"));

        // Confirm: gói được chuyển vào chỗ cài, không còn trong danh sách chờ.
        let a = f.svc.preview_import(Path::new("a.zip")).unwrap();
        f.svc.confirm_import(&a.preview_id).unwrap();
        assert_eq!(f.svc.pending_previews(), 0);

        // Hết hạn: lần gọi sau dọn staging của preview cũ.
        let b = f.svc.preview_import(Path::new("b.zip")).unwrap();
        f.clock.0.store(PREVIEW_TTL_MS + 1, Ordering::SeqCst);
        f.svc.preview_import(Path::new("c.zip")).unwrap();
        assert_eq!(f.reader.discarded(), vec![PathBuf::from("stg/b")]);
        assert_eq!(f.svc.pending_previews(), 1);
        let err = f.svc.confirm_import(&b.preview_id).unwrap_err();
        assert_eq!(err.code, AppErrorCode::PreviewNotFound);

        // Bỏ preview thủ công (người dùng bấm Hủy).
        let c_id = {
            f.reader.put("d.zip", staged("stg/d", "nhat.d", "1.0.0"));
            f.svc.preview_import(Path::new("d.zip")).unwrap().preview_id
        };
        f.svc.cancel_import(&c_id);
        assert!(f.reader.discarded().contains(&PathBuf::from("stg/d")));
    }

    #[test]
    fn dev_folder_registered_without_copy() {
        let f = fixture(vec![]);
        let s = f
            .svc
            .register_dev_folder(Path::new("D:/dev/thing"))
            .unwrap();
        assert_eq!(s.id, "dev.thing");
        assert_eq!(s.source, PluginSource::DevFolder);
        assert!(f.repo.installed.lock().unwrap().is_empty());
        assert_eq!(
            f.svc.dir_of(&PluginId::parse("dev.thing").unwrap()),
            Some(PathBuf::from("D:/dev/thing"))
        );
        assert_eq!(
            *f.events.events.lock().unwrap(),
            vec![DomainEvent::CatalogChanged]
        );
    }

    #[test]
    fn dev_folder_and_installed_cannot_share_id() {
        // Đã cài `dev.thing` → không thêm thư mục dev cùng id.
        let f = fixture(vec![installed("dev.thing", "1.0.0")]);
        let err = f
            .svc
            .register_dev_folder(Path::new("D:/dev/thing"))
            .unwrap_err();
        assert_eq!(err.code, AppErrorCode::PluginIdConflict);

        // Có thư mục dev → không import zip cùng id.
        let f = fixture(vec![]);
        f.svc
            .register_dev_folder(Path::new("D:/dev/thing"))
            .unwrap();
        f.reader.put("t.zip", staged("stg/t", "dev.thing", "9.0.0"));
        let err = f.svc.preview_import(Path::new("t.zip")).unwrap_err();
        assert_eq!(err.code, AppErrorCode::PluginIdConflict);
        assert!(f.reader.discarded().contains(&PathBuf::from("stg/t")));
    }

    #[test]
    fn duplicate_ids_on_disk_keep_first() {
        let mut dev = installed("nhat.snow", "2.0.0");
        dev.source = PluginSource::DevFolder;
        let f = fixture(vec![installed("nhat.snow", "1.0.0"), dev]);
        let list = f.svc.list();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].source, PluginSource::Installed);
    }

    fn builtin(id: &str, version: &str) -> StoredPackage {
        StoredPackage {
            dir: PathBuf::from(format!("app/{id}")),
            source: PluginSource::Builtin,
            ..installed(id, version)
        }
    }

    #[test]
    fn builtin_cannot_be_removed() {
        let f = fixture(vec![builtin("builtin.a", "1.0.0")]);
        let id = PluginId::parse("builtin.a").unwrap();
        let err = f.svc.remove(&id).unwrap_err();
        assert_eq!(err.code, AppErrorCode::PluginBuiltin);
        assert!(f.svc.get(&id).is_some());
        assert!(f.repo.removed.lock().unwrap().is_empty());
        assert!(f.events.events.lock().unwrap().is_empty());
    }

    #[test]
    fn newer_zip_replaces_builtin_and_removing_it_brings_builtin_back() {
        let f = fixture(vec![builtin("builtin.a", "1.0.0")]);
        let id = PluginId::parse("builtin.a").unwrap();
        f.reader
            .put("same.zip", staged("stg/same", "builtin.a", "1.0.0"));
        let err = f.svc.preview_import(Path::new("same.zip")).unwrap_err();
        assert_eq!(err.code, AppErrorCode::VersionNotHigher);

        f.reader
            .put("new.zip", staged("stg/new", "builtin.a", "1.1.0"));
        let p = f.svc.preview_import(Path::new("new.zip")).unwrap();
        assert_eq!(p.current_version.as_deref(), Some("1.0.0"));
        f.svc.confirm_import(&p.preview_id).unwrap();
        assert_eq!(f.svc.list()[0].source, PluginSource::Installed);

        f.svc.remove(&id).unwrap();
        let list = f.svc.list();
        assert_eq!(list[0].source, PluginSource::Builtin);
        assert_eq!(list[0].version, "1.0.0");
        assert_eq!(f.svc.dir_of(&id), Some(PathBuf::from("app/builtin.a")));
    }

    #[test]
    fn app_update_with_newer_builtin_wins_over_old_zip() {
        for (zip, shipped, source) in [
            ("1.1.0", "1.0.0", PluginSource::Installed),
            ("1.1.0", "1.1.0", PluginSource::Builtin),
            ("1.1.0", "2.0.0", PluginSource::Builtin),
        ] {
            let f = fixture(vec![
                installed("builtin.a", zip),
                builtin("builtin.a", shipped),
            ]);
            assert_eq!(f.svc.list()[0].source, source, "{zip} / {shipped}");
        }
    }

    /// Đủ ba nguồn cùng id, như sau khi mở lại app (danh sách quét từ đĩa).
    #[test]
    fn all_three_sources_pick_dev_unless_zip_is_newer_than_builtin() {
        let mut dev = installed("builtin.a", "0.1.0");
        dev.source = PluginSource::DevFolder;
        for (zip, shipped, source) in [
            ("1.0.0", "3.0.0", PluginSource::DevFolder),
            ("4.0.0", "3.0.0", PluginSource::Installed),
        ] {
            let (z, b) = (installed("builtin.a", zip), builtin("builtin.a", shipped));
            for all in [
                vec![z.clone(), dev.clone(), b.clone()],
                vec![b, z, dev.clone()],
            ] {
                assert_eq!(
                    fixture(all).svc.list()[0].source,
                    source,
                    "{zip} / {shipped}"
                );
            }
        }
    }

    #[test]
    fn duplicate_builtin_ids_fall_back_to_the_same_one() {
        let mut second = builtin("builtin.a", "2.0.0");
        second.dir = PathBuf::from("app/copy");
        let f = fixture(vec![
            builtin("builtin.a", "1.0.0"),
            second,
            installed("builtin.a", "5.0.0"),
        ]);
        let id = PluginId::parse("builtin.a").unwrap();
        f.svc.remove(&id).unwrap();
        assert_eq!(f.svc.dir_of(&id), Some(PathBuf::from("app/builtin.a")));
    }

    #[test]
    fn dev_folder_can_stand_in_for_builtin() {
        let f = fixture(vec![builtin("dev.thing", "3.0.0")]);
        let s = f
            .svc
            .register_dev_folder(Path::new("D:/dev/thing"))
            .unwrap();
        assert_eq!(s.source, PluginSource::DevFolder);
        f.svc
            .remove(&PluginId::parse("dev.thing").unwrap())
            .unwrap();
        assert_eq!(f.svc.list()[0].source, PluginSource::Builtin);
    }

    #[test]
    fn slow_cleanup_runs_after_confirm_and_remove() {
        let f = fixture(vec![]);
        f.reader.put("a.zip", staged("stg/a", "nhat.snow", "1.0.0"));
        let p = f.svc.preview_import(Path::new("a.zip")).unwrap();
        f.svc.confirm_import(&p.preview_id).unwrap();
        f.svc
            .remove(&PluginId::parse("nhat.snow").unwrap())
            .unwrap();
        assert_eq!(f.repo.purges.load(Ordering::SeqCst), 2);
    }

    #[test]
    fn update_preview_lists_only_new_permissions() {
        let old = StoredPackage {
            dir: PathBuf::from("cu"),
            raw_manifest: raw("nhat.snow", "1.0.0"),
            files: HashSet::from([AssetPath::parse("index.html").unwrap()]),
            source: PluginSource::Installed,
        };
        let mut new = staged("moi", "nhat.snow", "2.0.0");
        new.raw_manifest = RawManifest::from_value(json!({
            "id": "nhat.snow", "name": "Plugin", "version": "2.0.0", "apiVersion": 1,
            "entry": "index.html", "layout": { "default": "full" },
            "signals": ["cursor", "audio"], "interactive": true, "icon": "i.PNG",
        }))
        .unwrap();
        new.files.insert(AssetPath::parse("i.PNG").unwrap());
        let zip = PathBuf::from("a.zip");

        let f = fixture(vec![old]);
        let mut packages = f.reader.packages.lock().unwrap();
        packages.insert(zip.clone(), new.clone());
        drop(packages);
        let p = f.svc.preview_import(&zip).unwrap();
        assert_eq!(p.capabilities.len(), 3);
        let added: Vec<_> = p.new_capabilities.iter().collect();
        assert_eq!(added.len(), 2, "{added:?}");
        assert!(!added
            .iter()
            .any(|c| matches!(c, Capability::Signal(n) if n.to_string() == "cursor")));
        let icon = p.icon.unwrap();
        assert_eq!(icon.mime, "image/png");
        assert_eq!(icon.bytes, b"moi/i.PNG");

        // Cài mới thì mọi quyền đều mới: không đánh dấu riêng cái nào.
        let f = fixture(Vec::new());
        f.reader.packages.lock().unwrap().insert(zip.clone(), new);
        let p = f.svc.preview_import(&zip).unwrap();
        assert!(p.new_capabilities.is_empty());
    }

    #[test]
    fn card_knows_it_hides_a_builtin() {
        let at = |dir: &str, id: &str, v: &str, source| StoredPackage {
            dir: PathBuf::from(dir),
            raw_manifest: raw(id, v),
            files: HashSet::from([AssetPath::parse("index.html").unwrap()]),
            source,
        };
        let f = fixture(vec![
            at("a1", "builtin.a", "1.0.0", PluginSource::Builtin),
            at("a2", "builtin.a", "2.0.0", PluginSource::Installed),
            at("b1", "builtin.b", "1.0.0", PluginSource::Builtin),
            at("c1", "nhat.c", "1.0.0", PluginSource::Installed),
        ]);
        let hides: Vec<bool> = f.svc.cards().iter().map(|c| c.hides_builtin).collect();
        assert_eq!(hides, [true, false, false]);
    }
}
