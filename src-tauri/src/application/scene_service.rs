//! Use case của context Scene.
//!
//! Quy tắc khóa: khóa → sửa **bản sao** → lưu → thay bản thật → nhả khóa → publish.
//! Lưu lỗi thì bản trong bộ nhớ không đổi. Copy/xóa file ảnh và tra catalog làm
//! ngoài khóa.

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use serde_json::{Map, Value};

use super::errors::{AppError, AppErrorCode};
#[cfg(test)]
use super::ports::ImportError;
use super::ports::{
    AssetStore, AssetUrls, EventPublisher, ExtraContent, ExtraFile, InstancePreset, KillOutcome,
    PluginLookup, PluginProcessControl, SceneRepository, PRESET_FILE, PRESET_IMAGES_DIR,
};
use super::scene_resolver::{ResolvedScene, SceneResolver};
use super::scene_undo::UndoStep;
use crate::domain::catalog::capabilities::KnownCapabilities;
use crate::domain::catalog::plugin::Plugin;
use crate::domain::catalog::setting_schema::SettingKind;
use crate::domain::events::DomainEvent;
use crate::domain::scene::asset_ref::{is_image_file_name, AssetRef};
use crate::domain::scene::avatar::SceneAvatar;
use crate::domain::scene::global_settings::{GlobalPatch, GlobalSettings};
use crate::domain::scene::instance::{Instance, InstanceStatus, Opacity};
use crate::domain::scene::label::InstanceLabel;
use crate::domain::scene::layout::Layout;
use crate::domain::scene::preset::InstancePresetData;
use crate::domain::scene::scene::{Scene, SceneError, SceneName};
use crate::domain::scene::scene_book::SceneBook;
use crate::domain::shared::ids::{InstanceId, PluginId, SceneId};

pub struct SceneDeps {
    pub repo: Arc<dyn SceneRepository>,
    pub assets: Arc<dyn AssetStore>,
    pub plugins: Arc<dyn PluginLookup>,
    pub events: Arc<dyn EventPublisher>,
    pub processes: Arc<dyn PluginProcessControl>,
}

/// Cấu hình một instance, sẵn sàng đưa vào gói.
#[derive(Debug, Clone, PartialEq)]
pub struct InstanceExport {
    pub plugin_id: PluginId,
    pub files: Vec<ExtraFile>,
}

/// Mỗi ảnh là một instance riêng; quá số này một lần thì phần dư không được thêm.
pub const MAX_IMAGES_AT_ONCE: usize = 20;

/// Kết quả `add_images`.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct AddedImages {
    pub ids: Vec<InstanceId>,
    /// Tên những file không dùng được (không phải ảnh, quá lớn, không đọc được).
    pub failed: Vec<String>,
}

pub struct SceneService {
    book: Mutex<SceneBook>,
    /// Khi cần cả hai khóa thì luôn lấy `book` trước.
    undo: Mutex<Option<UndoStep>>,
    deps: SceneDeps,
}

impl SceneService {
    pub fn new(deps: SceneDeps) -> Self {
        let mut book = deps.repo.load();
        let plugins = deps.plugins.plugins();
        for scene in scene_ids(&book) {
            if let Some(s) = book.scene_mut(&scene) {
                s.reconcile(&plugins);
            }
        }
        Self {
            book: Mutex::new(book),
            undo: Mutex::new(None),
            deps,
        }
    }

    fn lock(&self) -> MutexGuard<'_, SceneBook> {
        self.book.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn lock_undo(&self) -> MutexGuard<'_, Option<UndoStep>> {
        self.undo.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Lần đầu mở app: chưa có gì được lưu thì thêm các plugin này vào cảnh đang chạy.
    /// Đã có dữ liệu thì không làm gì, nên người dùng gỡ khỏi cảnh rồi thì nó không quay lại.
    /// Plugin nào thiếu hay lỗi thì bỏ qua, app vẫn mở được. Trả `true` nếu đúng là lần đầu;
    /// dữ liệu được lưu luôn nên lần mở sau không còn là lần đầu.
    pub fn seed_first_run(&self, plugins: &[PluginId]) -> bool {
        if self.deps.repo.exists() {
            return false;
        }
        for id in plugins {
            if let Err(e) = self.add_instance(id) {
                tracing::warn!(plugin = %id, error = ?e, "không thêm được plugin có sẵn vào cảnh đầu tiên");
            }
        }
        if let Err(e) = self.mutate(&[], |_| Ok(())) {
            tracing::warn!(error = ?e, "không lưu được dữ liệu ở lần mở đầu");
        }
        true
    }

    pub fn snapshot(&self) -> SceneBook {
        self.lock().clone()
    }

    /// Plugin sở hữu instance (ở bất kỳ cảnh nào). Dùng cho protocol `/u/`.
    pub fn instance_owner(&self, id: &InstanceId) -> Option<PluginId> {
        let book = self.lock();
        book.scenes()
            .iter()
            .find_map(|s| s.instance(id))
            .map(|i| i.plugin_id().clone())
    }

    pub fn global(&self) -> GlobalSettings {
        *self.lock().global()
    }

    /// Khóa → sửa bản sao → lưu → thay → nhả khóa → publish.
    fn mutate<T>(
        &self,
        events: &[DomainEvent],
        f: impl FnOnce(&mut SceneBook) -> Result<T, AppError>,
    ) -> Result<T, AppError> {
        let out = {
            let mut book = self.lock();
            let mut next = book.clone();
            let out = f(&mut next)?;
            self.deps.repo.save(&next)?;
            *book = next;
            out
        };
        for e in events {
            self.deps.events.publish(e.clone());
        }
        Ok(out)
    }

    fn changed() -> [DomainEvent; 1] {
        [DomainEvent::SceneChanged]
    }

    /// Plugin của instance, tra ngoài khóa của service.
    fn plugin_of(&self, id: &InstanceId) -> Result<Plugin, AppError> {
        let plugin_id = {
            let book = self.lock();
            let scene = book.scene_of(id).ok_or(SceneError::InstanceNotFound)?;
            book.scene(&scene)
                .and_then(|s| s.instance(id))
                .map(|i| i.plugin_id().clone())
                .ok_or(SceneError::InstanceNotFound)?
        };
        self.plugin(&plugin_id)
    }

    fn plugin(&self, id: &PluginId) -> Result<Plugin, AppError> {
        self.deps
            .plugins
            .plugin(id)
            .ok_or_else(|| AppError::with(AppErrorCode::PluginNotFound, id.as_str()))
    }

    // ---- Dựng cảnh cho overlay -------------------------------------------------

    /// Dựng cảnh đang chạy. Instance không dựng được URL (hết origin) bị `mark_failed`.
    pub fn resolved(&self, known: &KnownCapabilities, urls: &dyn AssetUrls) -> ResolvedScene {
        let book = self.snapshot();
        let plugins = self.deps.plugins.plugins();
        let lang = book.global().language;
        let r = SceneResolver::resolve(&book, &plugins, known, lang, urls);
        for (id, err) in &r.failed {
            tracing::warn!(instance = %id, error = %err, "không mount được instance");
            let _ = self.mark_failed(id);
        }
        r.scene
    }

    // ---- Instance --------------------------------------------------------------

    /// Thêm plugin vào cảnh đang chạy (lên trên cùng).
    pub fn add_instance(&self, plugin_id: &PluginId) -> Result<InstanceId, AppError> {
        let plugin = self.plugin(plugin_id)?;
        let id = InstanceId::from_uuid(uuid::Uuid::new_v4());
        self.mutate(&Self::changed(), |b| {
            b.active_scene_mut().add_instance(&plugin, id);
            Ok(id)
        })
    }

    /// Thêm instance theo cấu hình kèm trong gói (`plugin_dir` là thư mục plugin vừa cài).
    /// Ảnh được copy vào dữ liệu của instance; ảnh nào không copy được thì dùng mặc định.
    pub fn add_instance_from_preset(
        &self,
        plugin_id: &PluginId,
        preset: &InstancePreset,
        plugin_dir: &Path,
    ) -> Result<InstanceId, AppError> {
        let plugin = self.plugin(plugin_id)?;
        let schema = plugin.manifest().settings();
        let preset = InstancePresetData::from_json(&preset.0);
        let id = InstanceId::from_uuid(uuid::Uuid::new_v4());
        let mut images = Vec::new();
        for (key, file) in &preset.images {
            let is_image = schema
                .get(key)
                .is_some_and(|d| matches!(d.kind(), SettingKind::Image { .. }));
            if !is_image {
                continue;
            }
            let src = plugin_dir.join(PRESET_IMAGES_DIR).join(file);
            match self.deps.assets.import(&id, &src) {
                Ok(name) => images.push((key, AssetRef::UserFile(name))),
                Err(e) => tracing::warn!(%key, error = %e, "không lấy được ảnh kèm trong gói"),
            }
        }
        let res = self.mutate(&Self::changed(), |b| {
            let s = b.active_scene_mut();
            s.add_instance_with_preset(&plugin, id, &preset);
            for (key, r) in images {
                s.set_image(&id, key, r, schema)?;
            }
            Ok(id)
        });
        if res.is_err() {
            self.deps.assets.remove_instance(&id);
        }
        res
    }

    /// Cấu hình của instance để đóng gói: `instance.json` và ảnh người dùng chọn.
    pub fn export_instance(&self, id: &InstanceId) -> Result<InstanceExport, AppError> {
        let (plugin_id, preset) = {
            let book = self.lock();
            let scene = book.scene_of(id).ok_or(SceneError::InstanceNotFound)?;
            book.scene(&scene)
                .and_then(|s| s.instance(id))
                .map(|i| (i.plugin_id().clone(), InstancePresetData::of(i)))
                .ok_or(SceneError::InstanceNotFound)?
        };
        let mut files = vec![ExtraFile {
            name: PRESET_FILE.to_owned(),
            content: ExtraContent::Bytes(preset.to_json().to_string().into_bytes()),
        }];
        for file in preset.images.values() {
            // Ảnh đã mất trên ổ đĩa: người nhận dùng ảnh mặc định.
            if let Some(path) = self.deps.assets.path_of(id, file) {
                files.push(ExtraFile {
                    name: format!("{PRESET_IMAGES_DIR}/{file}"),
                    content: ExtraContent::File(path),
                });
            }
        }
        Ok(InstanceExport { plugin_id, files })
    }

    pub fn update_values(
        &self,
        id: &InstanceId,
        patch: &Map<String, Value>,
    ) -> Result<(), AppError> {
        let plugin = self.plugin_of(id)?;
        self.with_instance_scene(id, |s| {
            s.update_values(id, patch, plugin.manifest().settings())
        })
    }

    pub fn set_layout(&self, id: &InstanceId, layout: Layout) -> Result<(), AppError> {
        let plugin = self.plugin_of(id)?;
        self.with_instance_scene(id, |s| s.set_layout(id, layout, &plugin))
    }

    pub fn set_enabled(&self, id: &InstanceId, v: bool) -> Result<(), AppError> {
        self.with_instance_scene(id, |s| s.set_enabled(id, v))
    }

    pub fn set_interactive(&self, id: &InstanceId, v: bool) -> Result<(), AppError> {
        self.with_instance_scene(id, |s| s.set_interactive(id, v))
    }

    pub fn set_sound(&self, id: &InstanceId, v: bool) -> Result<(), AppError> {
        self.with_instance_scene(id, |s| s.set_sound(id, v))
    }

    pub fn set_opacity(&self, id: &InstanceId, o: f32) -> Result<(), AppError> {
        self.with_instance_scene(id, |s| s.set_opacity(id, Opacity::new(o)))
    }

    /// Đổi thứ tự lớp của cảnh đang chạy.
    pub fn reorder(&self, order: &[InstanceId]) -> Result<(), AppError> {
        self.mutate(&Self::changed(), |b| {
            Ok(b.active_scene_mut().reorder(order)?)
        })
    }

    pub fn mark_failed(&self, id: &InstanceId) -> Result<(), AppError> {
        self.mutate(
            &[DomainEvent::InstanceFailed(*id), DomainEvent::SceneChanged],
            |b| Ok(scene_with(b, id)?.mark_failed(id)?),
        )
    }

    /// Plugin treo (watchdog, ADR 0007): giết renderer của nó **ngoài khóa**, rồi đánh
    /// dấu mọi instance của plugin là lỗi. Giết không được thì vẫn đánh dấu và ghi log.
    pub fn plugin_hung(&self, plugin: &PluginId) -> Result<(), AppError> {
        match self.deps.processes.kill_renderer_of(plugin) {
            Ok(KillOutcome {
                killed,
                skipped_shared,
            }) => {
                tracing::warn!(%plugin, ?killed, "plugin treo: đã giết renderer");
                if skipped_shared {
                    tracing::warn!(%plugin, "renderer dùng chung với frame khác, không giết");
                }
            }
            Err(e) => tracing::warn!(%plugin, error = ?e, "plugin treo: không giết được renderer"),
        }
        // Chỉ instance đang chạy (cảnh active, đang bật). Instance tắt hay ở cảnh khác
        // không treo, bật lại phải chạy được.
        let running = |b: &SceneBook| -> Vec<InstanceId> {
            b.active_scene()
                .instances()
                .iter()
                .filter(|i| {
                    i.plugin_id() == plugin && i.enabled() && i.status() != InstanceStatus::Failed
                })
                .map(|i| *i.id())
                .collect()
        };
        if running(&self.snapshot()).is_empty() {
            return Ok(());
        }
        let failed = self.mutate(&[], |b| {
            let ids = running(b);
            let s = b.active_scene_mut();
            for id in &ids {
                s.mark_failed(id)?;
            }
            Ok(ids)
        })?;
        if !failed.is_empty() {
            for id in failed {
                self.deps.events.publish(DomainEvent::InstanceFailed(id));
            }
            self.deps.events.publish(DomainEvent::SceneChanged);
        }
        Ok(())
    }

    /// Giết renderer của plugin mà không coi là lỗi (sắp dựng lại). Không giết được thì
    /// chỉ ghi log. Có thể chờ tới vài giây.
    pub fn stop_renderer(&self, plugin: &PluginId) {
        if let Err(e) = self.deps.processes.kill_renderer_of(plugin) {
            tracing::warn!(%plugin, error = ?e, "không giết được renderer cũ");
        }
    }

    /// Chạy lại mọi instance đang lỗi của plugin, ở mọi cảnh.
    pub fn retry_plugin(&self, plugin: &PluginId) -> Result<(), AppError> {
        let failed = |b: &SceneBook| -> Vec<InstanceId> {
            b.scenes()
                .iter()
                .flat_map(Scene::instances)
                .filter(|i| i.plugin_id() == plugin && i.status() == InstanceStatus::Failed)
                .map(|i| *i.id())
                .collect()
        };
        if failed(&self.snapshot()).is_empty() {
            return Ok(());
        }
        self.mutate(&Self::changed(), |b| {
            for id in failed(b) {
                scene_with(b, &id)?.retry(&id)?;
            }
            Ok(())
        })
    }

    pub fn retry(&self, id: &InstanceId) -> Result<(), AppError> {
        self.with_instance_scene(id, |s| s.retry(id))
    }

    /// Gỡ instance khỏi cảnh. Dữ liệu của nó được giữ cho `undo`, tới khi có việc khác
    /// thay chỗ hoặc app thoát.
    pub fn remove_instance(&self, id: &InstanceId) -> Result<(), AppError> {
        self.undoable(|b| {
            let scene = b.scene_of(id).ok_or(SceneError::InstanceNotFound)?;
            let s = b.scene_mut(&scene).ok_or(SceneError::InstanceNotFound)?;
            let index = s.instances().iter().position(|i| i.id() == id);
            Ok(UndoStep::Removed {
                scene,
                index: index.unwrap_or(usize::MAX),
                instance: s.remove_instance(id)?,
            })
        })
    }

    /// Đưa mọi tùy chỉnh của instance về mặc định. Hoàn tác được bằng `undo`.
    pub fn reset_values(&self, id: &InstanceId) -> Result<(), AppError> {
        let plugin = self.plugin_of(id)?;
        self.undoable(|b| {
            let values = scene_with(b, id)?.reset_values(id, plugin.manifest().settings())?;
            Ok(UndoStep::Reset { id: *id, values })
        })
    }

    /// Như `mutate`, và nhớ việc này để hoàn tác. Ghi nhớ khi còn giữ khóa của `book`:
    /// không lúc nào instance vừa mất khỏi cảnh mà `can_come_back` lại trả `false`.
    fn undoable(
        &self,
        f: impl FnOnce(&mut SceneBook) -> Result<UndoStep, AppError>,
    ) -> Result<(), AppError> {
        let old = {
            let mut book = self.lock();
            let mut next = book.clone();
            let step = f(&mut next)?;
            self.deps.repo.save(&next)?;
            *book = next;
            self.lock_undo().replace(step)
        };
        self.expire(old);
        self.deps.events.publish(DomainEvent::SceneChanged);
        Ok(())
    }

    /// Hoàn tác việc mới nhất, nếu đó đúng là việc của instance `id`.
    pub fn undo(&self, id: &InstanceId) -> Result<(), AppError> {
        let nothing = || AppError::with(AppErrorCode::NothingToUndo, id.to_string());
        let step = self
            .lock_undo()
            .clone()
            .filter(|s| s.instance_id() == id)
            .ok_or_else(nothing)?;
        let unused = match &step {
            UndoStep::Removed {
                scene,
                index,
                instance,
            } => {
                let plugins = self.deps.plugins.plugins();
                self.mutate(&Self::changed(), |b| {
                    let s = b.scene_mut(scene).ok_or(SceneError::SceneNotFound)?;
                    s.put_back(*index, instance.clone());
                    // Plugin có thể đã bị gỡ hoặc cập nhật trong lúc chờ.
                    s.reconcile(&plugins);
                    Ok(Vec::new())
                })?
            }
            UndoStep::Reset { id, values } => {
                let plugin = self.plugin_of(id)?;
                self.mutate(&Self::changed(), |b| {
                    let s = scene_with(b, id)?;
                    let now = s.put_back_values(id, values, plugin.manifest().settings())?;
                    Ok(now.user_files())
                })?
            }
        };
        // Đúng việc vừa hoàn tác: trong lúc đó có thể đã có việc mới của cùng instance.
        self.lock_undo().take_if(|s| *s == step);
        // Ảnh chọn sau khi đặt lại mặc định không còn ai dùng.
        self.delete_unused(id, unused);
        Ok(())
    }

    /// Thôi giữ việc hoàn tác được, xóa dữ liệu đang giữ cho nó. Gọi khi app thoát.
    pub fn forget_undo(&self) {
        let old = self.lock_undo().take();
        self.expire(old);
    }

    /// Xóa file của một việc không hoàn tác được nữa. Gọi khi không giữ khóa nào.
    fn expire(&self, step: Option<UndoStep>) {
        match step {
            None => {}
            Some(UndoStep::Removed { instance, .. }) => {
                // Có thể vừa được hoàn tác ở một thread khác: đang ở trong cảnh thì giữ.
                if !self.in_a_scene(instance.id()) {
                    self.deps.assets.remove_instance(instance.id());
                }
            }
            Some(UndoStep::Reset { id, values }) => self.delete_unused(&id, values.user_files()),
        }
    }

    fn in_a_scene(&self, id: &InstanceId) -> bool {
        self.lock().scene_of(id).is_some()
    }

    /// Xóa các ảnh trong `files` mà instance không còn dùng.
    fn delete_unused(&self, id: &InstanceId, files: Vec<String>) {
        let used = {
            let book = self.lock();
            book.scenes()
                .iter()
                .find_map(|s| s.instance(id))
                .map(|i| i.values().user_files())
                .unwrap_or_default()
        };
        for f in files.iter().filter(|f| !used.contains(f)) {
            self.deps.assets.delete(id, f);
        }
    }

    /// Copy ảnh người dùng chọn vào thư mục của instance, đặt cho `key`, xóa ảnh
    /// người dùng cũ. Copy và xóa làm ngoài khóa.
    pub fn set_instance_image(
        &self,
        id: &InstanceId,
        key: &str,
        src: &Path,
    ) -> Result<AssetRef, AppError> {
        let plugin = self.plugin_of(id)?;
        let name = src.file_name().and_then(|n| n.to_str()).unwrap_or("");
        if !is_image_file_name(name) {
            return Err(AppError::with(
                AppErrorCode::InvalidValue,
                format!("không phải file ảnh: {name}"),
            ));
        }
        let file = self.deps.assets.import(id, src)?;
        let new_ref = AssetRef::UserFile(file.clone());
        let r = new_ref.clone();
        let schema = plugin.manifest().settings();
        let main = schema.first_image().is_some_and(|d| d.key() == key);
        let res = self.mutate(&Self::changed(), |b| {
            let s = scene_with(b, id)?;
            // Tên đang lấy theo ảnh cũ thì đổi theo ảnh mới.
            if main && s.instance(id).is_some_and(|i| i.label().is_some()) {
                s.set_label(id, InstanceLabel::from_file_name(name))?;
            }
            Ok(s.set_image(id, key, r, schema)?)
        });
        match res {
            Ok(old) => {
                if let Some(AssetRef::UserFile(old)) = old {
                    if old != file {
                        self.deps.assets.delete(id, &old);
                    }
                }
                Ok(new_ref)
            }
            Err(e) => {
                self.deps.assets.delete(id, &file);
                Err(e)
            }
        }
    }

    /// Thêm nhiều ảnh một lần, mỗi ảnh một instance của cùng plugin với `id`, xếp cạnh nhau
    /// và mang tên file. `id` còn dùng ảnh mặc định thì nó nhận ảnh đầu tiên. File hỏng thì
    /// bỏ qua và báo tên, không chặn các file khác.
    pub fn add_images(&self, id: &InstanceId, files: &[PathBuf]) -> Result<AddedImages, AppError> {
        let plugin = self.plugin_of(id)?;
        let schema = plugin.manifest().settings();
        let key = schema
            .first_image()
            .map(|d| d.key().to_owned())
            .ok_or_else(|| AppError::with(AppErrorCode::InvalidValue, "plugin không nhận ảnh"))?;
        let mut free = {
            let book = self.lock();
            let scene = book.scene_of(id).ok_or(SceneError::InstanceNotFound)?;
            let inst = book.scene(&scene).and_then(|s| s.instance(id));
            let image = inst.and_then(|i| i.values().image_ref(&key));
            !matches!(image, Some(AssetRef::UserFile(_)))
        };
        let mut out = AddedImages::default();
        let mut copied: Vec<(InstanceId, String, Option<InstanceLabel>)> = Vec::new();
        for (n, src) in files.iter().enumerate() {
            let name = src.file_name().and_then(|n| n.to_str()).unwrap_or("");
            let target = if free {
                *id
            } else {
                InstanceId::from_uuid(uuid::Uuid::new_v4())
            };
            let file = if n < MAX_IMAGES_AT_ONCE && is_image_file_name(name) {
                self.deps.assets.import(&target, src).map_err(|e| {
                    tracing::warn!(error = %e, "không lấy được ảnh người dùng chọn");
                })
            } else {
                Err(())
            };
            match file {
                Ok(file) => {
                    free = false;
                    copied.push((target, file, InstanceLabel::from_file_name(name)));
                }
                Err(()) => out.failed.push(name.to_owned()),
            }
        }
        if copied.is_empty() {
            return Ok(out);
        }
        out.ids = copied.iter().map(|(i, ..)| *i).collect();
        let res = self.mutate(&Self::changed(), |b| {
            let s = scene_with(b, id)?;
            for (new, file, label) in &copied {
                if s.instance(new).is_none() {
                    let same = |i: &&Instance| i.plugin_id() == plugin.id();
                    let before = s.instances().iter().filter(same).count();
                    s.add_instance(&plugin, *new);
                    let place = Layout::default_for(plugin.manifest()).beside(before);
                    s.set_layout(new, place, &plugin)?;
                }
                s.set_image(new, &key, AssetRef::UserFile(file.clone()), schema)?;
                s.set_label(new, label.clone())?;
            }
            Ok(())
        });
        if let Err(e) = res {
            for (new, file, _) in &copied {
                if new == id {
                    self.deps.assets.delete(new, file);
                } else {
                    self.deps.assets.remove_instance(new);
                }
            }
            return Err(e);
        }
        Ok(out)
    }

    /// Sửa cảnh chứa instance `id`.
    fn with_instance_scene(
        &self,
        id: &InstanceId,
        f: impl FnOnce(&mut Scene) -> Result<(), SceneError>,
    ) -> Result<(), AppError> {
        self.mutate(&Self::changed(), |b| Ok(f(scene_with(b, id)?)?))
    }

    // ---- Cảnh và cài đặt chung -------------------------------------------------

    pub fn create_scene(&self, name: &str) -> Result<SceneId, AppError> {
        let name = SceneName::parse(name)?;
        let id = SceneId::from_uuid(uuid::Uuid::new_v4());
        self.mutate(&Self::changed(), |b| {
            b.create_scene(id, name);
            Ok(id)
        })
    }

    pub fn rename_scene(&self, id: &SceneId, name: &str) -> Result<(), AppError> {
        let name = SceneName::parse(name)?;
        self.mutate(&Self::changed(), |b| Ok(b.rename_scene(id, name)?))
    }

    pub fn set_scene_avatar(&self, id: &SceneId, avatar: Option<&str>) -> Result<(), AppError> {
        let avatar = avatar.map(SceneAvatar::parse).transpose()?;
        self.mutate(&Self::changed(), |b| Ok(b.set_scene_avatar(id, avatar)?))
    }

    /// Xóa cảnh; sau khi nhả khóa thì xóa dữ liệu các instance của nó.
    pub fn delete_scene(&self, id: &SceneId) -> Result<(), AppError> {
        let removed = self.mutate(&Self::changed(), |b| Ok(b.delete_scene(id)?))?;
        for inst in removed.instances() {
            self.deps.assets.remove_instance(inst.id());
        }
        Ok(())
    }

    pub fn set_active(&self, id: &SceneId) -> Result<(), AppError> {
        self.mutate(&Self::changed(), |b| Ok(b.set_active(id)?))
    }

    pub fn update_global(&self, g: GlobalSettings) -> Result<(), AppError> {
        self.mutate(
            &[DomainEvent::GlobalChanged, DomainEvent::SceneChanged],
            |b| {
                b.update_global(g);
                Ok(())
            },
        )
    }

    /// Đổi vài mục, tính trên bản mới nhất ngay trong khóa.
    pub fn patch_global(&self, p: &GlobalPatch) -> Result<(), AppError> {
        self.mutate(
            &[DomainEvent::GlobalChanged, DomainEvent::SceneChanged],
            |b| {
                b.update_global(b.global().patched(p));
                Ok(())
            },
        )
    }

    /// Catalog vừa đổi: đánh dấu Missing/Ok và đưa giá trị về schema mới.
    pub fn on_catalog_changed(&self) -> Result<(), AppError> {
        let plugins = self.deps.plugins.plugins();
        self.mutate(&Self::changed(), |b| {
            for id in scene_ids(b) {
                if let Some(s) = b.scene_mut(&id) {
                    s.reconcile(&plugins);
                }
            }
            Ok(())
        })
    }
}

fn scene_ids(b: &SceneBook) -> Vec<SceneId> {
    b.scenes().iter().map(|s| *s.id()).collect()
}

fn scene_with<'a>(b: &'a mut SceneBook, id: &InstanceId) -> Result<&'a mut Scene, SceneError> {
    let sid = b.scene_of(id).ok_or(SceneError::InstanceNotFound)?;
    b.scene_mut(&sid).ok_or(SceneError::InstanceNotFound)
}

impl super::ports::InstanceLookup for SceneService {
    fn plugin_of(&self, id: &InstanceId) -> Option<PluginId> {
        self.instance_owner(id)
    }
    fn can_come_back(&self, id: &InstanceId) -> bool {
        matches!(&*self.lock_undo(), Some(UndoStep::Removed { instance, .. }) if instance.id() == id)
    }
    fn instances_of(&self, plugin: &PluginId) -> Vec<InstanceId> {
        self.lock()
            .scenes()
            .iter()
            .flat_map(Scene::instances)
            .filter(|i| i.plugin_id() == plugin)
            .map(|i| *i.id())
            .collect()
    }
}

impl super::ports::GlobalSettingsSource for SceneService {
    fn global(&self) -> GlobalSettings {
        SceneService::global(self)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::application::ports::{InstanceLookup, StorageError};
    use crate::domain::catalog::manifest::RawManifest;
    use crate::domain::catalog::plugin::PluginSource;
    use crate::domain::catalog::validator::ManifestValidator;
    use serde_json::json;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::OnceLock;

    fn snow() -> Plugin {
        let known = KnownCapabilities::v1_defaults();
        let raw = RawManifest::from_value(json!({
            "id": "nhat.snow", "name": "Tuyết", "version": "1.0.0", "apiVersion": 1,
            "entry": "index.html", "layout": { "default": "full" },
            "settings": [
                { "key": "flake", "type": "image", "label": "Ảnh", "default": "f.png" },
                { "key": "n", "type": "number", "label": "N", "default": 1, "min": 0, "max": 5 }
            ]
        }))
        .unwrap();
        Plugin::new(
            ManifestValidator::new(&known)
                .validate(raw, &|_| true)
                .unwrap(),
            PluginSource::Installed,
        )
    }

    #[derive(Default)]
    struct Repo {
        saved: Mutex<Vec<SceneBook>>,
        fail: AtomicBool,
    }
    impl SceneRepository for Repo {
        fn load(&self) -> SceneBook {
            let sid = SceneId::from_uuid(uuid::Uuid::from_bytes([1; 16]));
            SceneBook::new(sid, SceneName::parse("Mặc định").unwrap())
        }
        fn exists(&self) -> bool {
            !self.saved.lock().unwrap().is_empty()
        }
        fn save(&self, b: &SceneBook) -> Result<(), StorageError> {
            if self.fail.load(Ordering::SeqCst) {
                return Err(StorageError("đĩa đầy".into()));
            }
            self.saved.lock().unwrap().push(b.clone());
            Ok(())
        }
    }

    #[derive(Default)]
    struct Assets {
        files: Mutex<Vec<(InstanceId, String)>>,
        removed_dirs: Mutex<Vec<InstanceId>>,
        imported: Mutex<Vec<std::path::PathBuf>>,
        next: Mutex<u32>,
    }
    impl AssetStore for Assets {
        fn import(&self, i: &InstanceId, src: &Path) -> Result<String, ImportError> {
            self.imported.lock().unwrap().push(src.to_path_buf());
            if src.to_string_lossy().contains("missing") {
                return Err(StorageError("không có file".into()).into());
            }
            let mut n = self.next.lock().unwrap();
            *n += 1;
            let ext = src.extension().and_then(|e| e.to_str()).unwrap_or("bin");
            let name = format!("f{n}.{ext}");
            self.files.lock().unwrap().push((*i, name.clone()));
            Ok(name)
        }
        fn path_of(&self, i: &InstanceId, file: &str) -> Option<std::path::PathBuf> {
            let files = self.files.lock().unwrap();
            files
                .iter()
                .any(|(x, f)| x == i && f == file)
                .then(|| std::path::PathBuf::from(format!("data/{file}")))
        }
        fn delete(&self, i: &InstanceId, file: &str) {
            self.files
                .lock()
                .unwrap()
                .retain(|(x, f)| !(x == i && f == file));
        }
        fn remove_instance(&self, i: &InstanceId) {
            self.files.lock().unwrap().retain(|(x, _)| x != i);
            self.removed_dirs.lock().unwrap().push(*i);
        }
    }

    struct Plugins(Vec<Plugin>);
    impl PluginLookup for Plugins {
        fn plugin(&self, id: &PluginId) -> Option<Plugin> {
            self.0.iter().find(|p| p.id() == id).cloned()
        }
        fn plugins(&self) -> Vec<Plugin> {
            self.0.clone()
        }
    }

    /// Publisher đọc lại service ngay trong `publish`: nếu service còn giữ khóa thì
    /// test treo (deadlock), nên test này chứng minh publish chạy sau khi nhả khóa.
    #[derive(Default)]
    struct Reentrant {
        svc: OnceLock<Arc<SceneService>>,
        seen: Mutex<Vec<(DomainEvent, usize)>>,
    }
    impl EventPublisher for Reentrant {
        fn publish(&self, e: DomainEvent) {
            let n = self
                .svc
                .get()
                .map_or(0, |s| s.snapshot().active_scene().instances().len());
            self.seen.lock().unwrap().push((e, n));
        }
    }

    /// Port giết renderer giả: ghi lại lời gọi và lúc đó khóa service có rảnh không.
    #[derive(Default)]
    struct Procs {
        svc: OnceLock<Arc<SceneService>>,
        calls: Mutex<Vec<(PluginId, bool)>>,
        fail: AtomicBool,
    }
    impl PluginProcessControl for Procs {
        fn kill_renderer_of(&self, plugin: &PluginId) -> Result<KillOutcome, AppError> {
            let lock_free = self.svc.get().is_none_or(|s| s.book.try_lock().is_ok());
            self.calls.lock().unwrap().push((plugin.clone(), lock_free));
            if self.fail.load(Ordering::SeqCst) {
                return Err(AppError::new(AppErrorCode::RendererKillFailed));
            }
            Ok(KillOutcome {
                killed: vec![42],
                skipped_shared: false,
            })
        }
    }

    struct Fx {
        svc: Arc<SceneService>,
        repo: Arc<Repo>,
        assets: Arc<Assets>,
        events: Arc<Reentrant>,
        procs: Arc<Procs>,
    }

    fn fx() -> Fx {
        let repo = Arc::new(Repo::default());
        let assets = Arc::new(Assets::default());
        let events = Arc::new(Reentrant::default());
        let procs = Arc::new(Procs::default());
        let svc = Arc::new(SceneService::new(SceneDeps {
            repo: repo.clone(),
            assets: assets.clone(),
            plugins: Arc::new(Plugins(vec![snow()])),
            events: events.clone(),
            processes: procs.clone(),
        }));
        let _ = events.svc.set(svc.clone());
        let _ = procs.svc.set(svc.clone());
        Fx {
            svc,
            repo,
            assets,
            events,
            procs,
        }
    }

    fn snow_id() -> PluginId {
        PluginId::parse("nhat.snow").unwrap()
    }

    #[test]
    fn events_published_after_unlock() {
        let f = fx();
        f.svc.add_instance(&snow_id()).unwrap();
        // Publisher thấy trạng thái mới (đã lưu, đã nhả khóa).
        assert_eq!(
            *f.events.seen.lock().unwrap(),
            vec![(DomainEvent::SceneChanged, 1)]
        );
        assert_eq!(f.repo.saved.lock().unwrap().len(), 1);
    }

    #[test]
    fn failed_save_changes_nothing_and_publishes_nothing() {
        let f = fx();
        f.repo.fail.store(true, Ordering::SeqCst);
        let err = f.svc.add_instance(&snow_id()).unwrap_err();
        assert_eq!(err.code, AppErrorCode::Io);
        assert!(f.svc.snapshot().active_scene().instances().is_empty());
        assert!(f.events.seen.lock().unwrap().is_empty());
    }

    #[test]
    fn set_image_replaces_old_asset() {
        let f = fx();
        let id = f.svc.add_instance(&snow_id()).unwrap();
        let a = f
            .svc
            .set_instance_image(&id, "flake", Path::new("C:/x/a.png"))
            .unwrap();
        let b = f
            .svc
            .set_instance_image(&id, "flake", Path::new("C:/x/b.png"))
            .unwrap();
        assert_eq!(a, AssetRef::UserFile("f1.png".into()));
        assert_eq!(b, AssetRef::UserFile("f2.png".into()));
        assert_eq!(
            *f.assets.files.lock().unwrap(),
            vec![(id, "f2.png".to_owned())]
        );
        let book = f.svc.snapshot();
        let inst = book.active_scene().instance(&id).unwrap();
        assert_eq!(inst.values().image_ref("flake"), Some(b));

        // Key không phải ảnh: lỗi, và file vừa copy bị xóa.
        let err = f
            .svc
            .set_instance_image(&id, "n", Path::new("C:/x/c.png"))
            .unwrap_err();
        assert_eq!(err.code, AppErrorCode::InvalidValue);
        assert_eq!(f.assets.files.lock().unwrap().len(), 1);
    }

    #[test]
    fn set_instance_image_rejects_non_image_extension() {
        let f = fx();
        let id = f.svc.add_instance(&snow_id()).unwrap();
        for bad in ["evil.svg", "clip.mp4", "noext"] {
            let e = f
                .svc
                .set_instance_image(&id, "flake", Path::new(bad))
                .unwrap_err();
            assert_eq!(e.code, AppErrorCode::InvalidValue, "{bad}");
        }
        assert!(f.assets.files.lock().unwrap().is_empty());
        assert!(f
            .svc
            .set_instance_image(&id, "flake", Path::new("Mèo.WEBP"))
            .is_ok());
    }

    #[test]
    fn many_images_become_instances_side_by_side_named_after_the_files() {
        let f = fx();
        let first = f.svc.add_instance(&snow_id()).unwrap();
        let pick = |names: &[&str]| -> Vec<PathBuf> { names.iter().map(PathBuf::from).collect() };
        let got = f
            .svc
            .add_images(&first, &pick(&["Mèo.gif", "x.txt", "Chó.png"]))
            .unwrap();
        assert_eq!(got.failed, ["x.txt"]);
        // Bản đang dùng ảnh mặc định nhận ảnh đầu tiên.
        assert_eq!(got.ids.len(), 2);
        assert_eq!(got.ids[0], first);
        let names = || -> Vec<String> {
            let book = f.svc.snapshot();
            let all = book.active_scene().instances();
            all.iter()
                .map(|i| i.label().map_or("-", |l| l.as_str()).to_owned())
                .collect()
        };
        assert_eq!(names(), ["Mèo", "Chó"]);
        // Lần sau thì chỉ thêm, không đè.
        let more = f.svc.add_images(&first, &pick(&["Chim.webp"])).unwrap();
        assert_ne!(more.ids, [first]);
        assert_eq!(names(), ["Mèo", "Chó", "Chim"]);
        // Đổi ảnh thì tên đổi theo.
        f.svc
            .set_instance_image(&first, "flake", Path::new("Voi.png"))
            .unwrap();
        assert_eq!(names(), ["Voi", "Chó", "Chim"]);
        let saved = serde_json::to_string(&f.svc.snapshot()).unwrap();
        let back: SceneBook = serde_json::from_str(&saved).unwrap();
        assert_eq!(back, f.svc.snapshot());

        let many: Vec<String> = (0..25).map(|n| format!("{n}.png")).collect();
        let many: Vec<PathBuf> = many.iter().map(PathBuf::from).collect();
        let got = f.svc.add_images(&first, &many).unwrap();
        assert_eq!((got.ids.len(), got.failed.len()), (20, 5));
    }

    #[test]
    fn images_that_cannot_be_saved_leave_nothing_behind() {
        let f = fx();
        let first = f.svc.add_instance(&snow_id()).unwrap();
        f.repo.fail.store(true, Ordering::SeqCst);
        let files = [PathBuf::from("a.png"), PathBuf::from("b.png")];
        assert!(f.svc.add_images(&first, &files).is_err());
        assert!(f.assets.files.lock().unwrap().is_empty());
        assert_eq!(f.svc.snapshot().active_scene().instances().len(), 1);
    }

    #[test]
    fn scene_avatar_is_saved_and_a_broken_one_does_not_cost_the_scene() {
        let f = fx();
        let id = *f.svc.snapshot().active_scene().id();
        let url = "data:image/webp;base64,AAAA";
        f.svc.set_scene_avatar(&id, Some(url)).unwrap();
        let e = f.svc.set_scene_avatar(&id, Some("x")).unwrap_err();
        assert_eq!(e.code, AppErrorCode::InvalidValue);
        let saved = serde_json::to_string(&f.svc.snapshot()).unwrap();
        let read = |s: &str| -> SceneBook { serde_json::from_str(s).unwrap() };
        assert_eq!(read(&saved), f.svc.snapshot());
        let broken = read(&saved.replace(url, "hỏng"));
        assert_eq!(broken.active_scene().avatar(), None);

        f.svc.set_scene_avatar(&id, None).unwrap();
        assert_eq!(f.svc.snapshot().active_scene().avatar(), None);
        assert!(!serde_json::to_string(&f.svc.snapshot())
            .unwrap()
            .contains("avatar"));
    }

    #[test]
    fn removed_instance_loses_its_data_when_it_cannot_come_back() {
        let f = fx();
        let id = f.svc.add_instance(&snow_id()).unwrap();
        f.svc
            .set_instance_image(&id, "flake", Path::new("a.png"))
            .unwrap();
        f.svc.remove_instance(&id).unwrap();
        assert!(f.svc.can_come_back(&id));
        assert!(f.assets.removed_dirs.lock().unwrap().is_empty());
        f.svc.forget_undo();
        assert!(!f.svc.can_come_back(&id));
        assert!(f.assets.files.lock().unwrap().is_empty());
        assert_eq!(*f.assets.removed_dirs.lock().unwrap(), vec![id]);
        assert_eq!(
            f.svc.undo(&id).unwrap_err().code,
            AppErrorCode::NothingToUndo
        );
        assert_eq!(
            f.svc.remove_instance(&id).unwrap_err().code,
            AppErrorCode::InstanceNotFound
        );
    }

    fn order(f: &Fx) -> Vec<InstanceId> {
        let book = f.svc.snapshot();
        let s = book.active_scene();
        s.instances().iter().map(|i| *i.id()).collect()
    }

    fn n_of(f: &Fx, id: &InstanceId) -> Option<f64> {
        let book = f.svc.snapshot();
        let i = book.active_scene().instance(id)?;
        i.values().get("n").and_then(Value::as_f64)
    }

    fn set_n(f: &Fx, id: &InstanceId, n: u32) {
        let patch = json!({ "n": n });
        f.svc.update_values(id, patch.as_object().unwrap()).unwrap();
    }

    #[test]
    fn undo_puts_removed_instance_back_in_place_with_its_data() {
        let f = fx();
        let ids: Vec<_> = (0..3)
            .map(|_| f.svc.add_instance(&snow_id()).unwrap())
            .collect();
        set_n(&f, &ids[1], 4);
        f.svc.set_opacity(&ids[1], 0.5).unwrap();
        f.svc
            .set_instance_image(&ids[1], "flake", Path::new("a.png"))
            .unwrap();
        f.svc.remove_instance(&ids[1]).unwrap();
        assert_eq!(order(&f), [ids[0], ids[2]]);
        f.svc.undo(&ids[1]).unwrap();
        assert_eq!(order(&f), ids);
        assert_eq!(n_of(&f, &ids[1]), Some(4.0));
        let book = f.svc.snapshot();
        let i = book.active_scene().instance(&ids[1]).unwrap();
        assert_eq!(i.opacity().get(), 0.5);
        assert_eq!(f.assets.files.lock().unwrap().len(), 1);
        // Đã hoàn tác thì không còn gì để hoàn tác, và không ai xóa dữ liệu nữa.
        assert!(f.svc.undo(&ids[1]).is_err());
        f.svc.forget_undo();
        assert!(f.assets.removed_dirs.lock().unwrap().is_empty());
    }

    #[test]
    fn only_the_latest_change_can_be_undone() {
        let f = fx();
        let a = f.svc.add_instance(&snow_id()).unwrap();
        let b = f.svc.add_instance(&snow_id()).unwrap();
        f.svc.remove_instance(&a).unwrap();
        f.svc.remove_instance(&b).unwrap();
        assert_eq!(*f.assets.removed_dirs.lock().unwrap(), vec![a]);
        assert_eq!(
            f.svc.undo(&a).unwrap_err().code,
            AppErrorCode::NothingToUndo
        );
        f.svc.undo(&b).unwrap();
        assert_eq!(order(&f), [b]);
    }

    #[test]
    fn failed_remove_keeps_the_earlier_undo() {
        let f = fx();
        let a = f.svc.add_instance(&snow_id()).unwrap();
        let b = f.svc.add_instance(&snow_id()).unwrap();
        f.svc.remove_instance(&a).unwrap();
        f.repo.fail.store(true, Ordering::SeqCst);
        assert!(f.svc.remove_instance(&b).is_err());
        assert!(f.svc.undo(&a).is_err(), "lưu lỗi");
        f.repo.fail.store(false, Ordering::SeqCst);
        f.svc.undo(&a).unwrap();
        assert_eq!(order(&f), [a, b]);
    }

    #[test]
    fn undo_after_its_scene_is_gone_fails() {
        let f = fx();
        let s2 = f.svc.create_scene("Đêm").unwrap();
        f.svc.set_active(&s2).unwrap();
        let id = f.svc.add_instance(&snow_id()).unwrap();
        f.svc.remove_instance(&id).unwrap();
        f.svc.delete_scene(&s2).unwrap();
        assert_eq!(
            f.svc.undo(&id).unwrap_err().code,
            AppErrorCode::SceneNotFound
        );
    }

    #[test]
    fn reset_brings_back_defaults_and_can_be_undone() {
        let f = fx();
        let id = f.svc.add_instance(&snow_id()).unwrap();
        set_n(&f, &id, 4);
        f.svc.set_opacity(&id, 0.5).unwrap();
        let mine = f
            .svc
            .set_instance_image(&id, "flake", Path::new("a.png"))
            .unwrap();
        let image = || {
            let book = f.svc.snapshot();
            let i = book.active_scene().instance(&id).unwrap();
            (i.values().image_ref("flake"), i.opacity().get())
        };
        f.svc.reset_values(&id).unwrap();
        assert_eq!(n_of(&f, &id), Some(1.0));
        assert_eq!(image(), (Some(AssetRef::Bundled("f.png".into())), 0.5));

        // Chọn ảnh khác rồi mới hoàn tác: ảnh đó không còn ai dùng nên bị xóa.
        f.svc
            .set_instance_image(&id, "flake", Path::new("b.png"))
            .unwrap();
        f.svc.undo(&id).unwrap();
        assert_eq!(n_of(&f, &id), Some(4.0));
        assert_eq!(image(), (Some(mine), 0.5));
        let files = || f.assets.files.lock().unwrap().clone();
        assert_eq!(files(), vec![(id, "f1.png".to_owned())]);

        // Không hoàn tác: ảnh cũ bị xóa khi hết hạn, dữ liệu khác của instance còn nguyên.
        f.svc.reset_values(&id).unwrap();
        assert_eq!(files().len(), 1);
        f.svc.forget_undo();
        assert!(files().is_empty());
        assert!(f.assets.removed_dirs.lock().unwrap().is_empty());
    }

    #[test]
    fn first_run_is_reported_once() {
        let f = fx();
        assert!(f.svc.seed_first_run(&[]));
        assert!(!f.svc.seed_first_run(&[]));
    }

    #[test]
    fn delete_scene_cleans_its_instances() {
        let f = fx();
        let s2 = f.svc.create_scene("Đêm").unwrap();
        f.svc.set_active(&s2).unwrap();
        let id = f.svc.add_instance(&snow_id()).unwrap();
        f.svc.delete_scene(&s2).unwrap();
        assert_eq!(*f.assets.removed_dirs.lock().unwrap(), vec![id]);
        let only = *f.svc.snapshot().scenes()[0].id();
        assert_eq!(
            f.svc.delete_scene(&only).unwrap_err().code,
            AppErrorCode::LastSceneCannotBeDeleted
        );
    }

    #[test]
    fn update_values_and_unknown_plugin() {
        let f = fx();
        let id = f.svc.add_instance(&snow_id()).unwrap();
        let patch = json!({ "n": 9 }).as_object().unwrap().clone();
        f.svc.update_values(&id, &patch).unwrap();
        let book = f.svc.snapshot();
        assert_eq!(
            book.active_scene().instance(&id).unwrap().values().get("n"),
            Some(&json!(5))
        );
        let err = f
            .svc
            .add_instance(&PluginId::parse("nhat.none").unwrap())
            .unwrap_err();
        assert_eq!(err.code, AppErrorCode::PluginNotFound);
    }

    #[test]
    fn mark_failed_publishes_instance_failed() {
        let f = fx();
        let id = f.svc.add_instance(&snow_id()).unwrap();
        f.svc.mark_failed(&id).unwrap();
        let seen = f.events.seen.lock().unwrap();
        assert!(seen.contains(&(DomainEvent::InstanceFailed(id), 1)));
    }

    fn statuses(f: &Fx) -> Vec<InstanceStatus> {
        f.svc
            .snapshot()
            .active_scene()
            .instances()
            .iter()
            .map(|i| i.status())
            .collect()
    }

    #[test]
    fn plugin_hung_kills_then_marks_all_instances_failed() {
        let f = fx();
        let a = f.svc.add_instance(&snow_id()).unwrap();
        let b = f.svc.add_instance(&snow_id()).unwrap();
        f.events.seen.lock().unwrap().clear();
        f.svc.plugin_hung(&snow_id()).unwrap();
        assert_eq!(f.procs.calls.lock().unwrap().len(), 1);
        assert_eq!(statuses(&f), vec![InstanceStatus::Failed; 2]);
        let seen: Vec<DomainEvent> = f
            .events
            .seen
            .lock()
            .unwrap()
            .iter()
            .map(|(e, _)| e.clone())
            .collect();
        assert!(seen.contains(&DomainEvent::InstanceFailed(a)));
        assert!(seen.contains(&DomainEvent::InstanceFailed(b)));
        assert!(seen.contains(&DomainEvent::SceneChanged));
    }

    #[test]
    fn plugin_hung_marks_only_running_instances() {
        // Instance tắt không chạy nên không treo; bật lại phải chạy bình thường.
        let f = fx();
        f.svc.add_instance(&snow_id()).unwrap();
        let off = f.svc.add_instance(&snow_id()).unwrap();
        f.svc.set_enabled(&off, false).unwrap();
        f.svc.plugin_hung(&snow_id()).unwrap();
        let st = statuses(&f);
        assert_eq!(st[0], InstanceStatus::Failed);
        assert_ne!(st[1], InstanceStatus::Failed);
    }

    #[test]
    fn kill_error_still_marks_failed() {
        let f = fx();
        f.svc.add_instance(&snow_id()).unwrap();
        f.procs.fail.store(true, Ordering::SeqCst);
        f.svc.plugin_hung(&snow_id()).unwrap();
        assert_eq!(statuses(&f), vec![InstanceStatus::Failed]);
    }

    #[test]
    fn no_lock_held_while_killing() {
        let f = fx();
        f.svc.add_instance(&snow_id()).unwrap();
        f.svc.plugin_hung(&snow_id()).unwrap();
        assert_eq!(*f.procs.calls.lock().unwrap(), vec![(snow_id(), true)]);
    }

    #[test]
    fn export_carries_values_and_user_images_only() {
        let f = fx();
        let id = f.svc.add_instance(&snow_id()).unwrap();
        f.svc
            .update_values(&id, json!({ "n": 3 }).as_object().unwrap())
            .unwrap();
        let e = f.svc.export_instance(&id).unwrap();
        assert_eq!(e.plugin_id, snow_id());
        assert_eq!(e.files.len(), 1, "ảnh mặc định đã có trong gói");

        f.svc
            .set_instance_image(&id, "flake", Path::new("C:/anh.png"))
            .unwrap();
        let e = f.svc.export_instance(&id).unwrap();
        let names: Vec<&str> = e.files.iter().map(|x| x.name.as_str()).collect();
        assert_eq!(names, vec!["instance.json", "instance-files/f1.png"]);
        assert_eq!(e.files[1].content, ExtraContent::File("data/f1.png".into()));
        let ExtraContent::Bytes(b) = &e.files[0].content else {
            panic!("instance.json phải là bytes")
        };
        let v: Value = serde_json::from_slice(b).unwrap();
        assert_eq!(v["values"]["n"].as_f64(), Some(3.0));
        assert_eq!(v["values"]["flake"]["path"], "f1.png");
        // Không lộ id nội bộ hay đường dẫn trên máy.
        assert!(!String::from_utf8_lossy(b).contains(&id.to_string()));
    }

    #[test]
    fn preset_adds_instance_and_copies_images() {
        let f = fx();
        let preset = InstancePreset(json!({
            "opacity": 0.5,
            "values": { "n": 4, "flake": { "kind": "userFile", "path": "a.png" } }
        }));
        let id = f
            .svc
            .add_instance_from_preset(&snow_id(), &preset, Path::new("plugins/nhat.snow"))
            .unwrap();
        assert_eq!(
            *f.assets.imported.lock().unwrap(),
            vec![Path::new("plugins/nhat.snow")
                .join("instance-files")
                .join("a.png")]
        );
        let book = f.svc.snapshot();
        let i = book.active_scene().instance(&id).unwrap();
        assert_eq!(i.values().get("n").and_then(Value::as_f64), Some(4.0));
        assert_eq!(
            i.values().image_ref("flake"),
            Some(AssetRef::UserFile("f1.png".into()))
        );
        // Một lần lưu, một event: overlay không dựng iframe hai lần.
        assert_eq!(f.repo.saved.lock().unwrap().len(), 1);
        assert_eq!(
            *f.events.seen.lock().unwrap(),
            vec![(DomainEvent::SceneChanged, 1)]
        );
    }

    #[test]
    fn preset_image_that_cannot_be_copied_falls_back_to_default() {
        let f = fx();
        let preset = InstancePreset(json!({
            "values": {
                "flake": { "kind": "userFile", "path": "missing.png" },
                "n": { "kind": "userFile", "path": "b.png" }
            }
        }));
        let id = f
            .svc
            .add_instance_from_preset(&snow_id(), &preset, Path::new("p"))
            .unwrap();
        let book = f.svc.snapshot();
        let i = book.active_scene().instance(&id).unwrap();
        assert_eq!(
            i.values().image_ref("flake"),
            Some(AssetRef::Bundled("f.png".into()))
        );
        assert_eq!(i.values().get("n").and_then(Value::as_f64), Some(1.0));
        // `n` không phải ảnh: không copy file cho nó.
        assert_eq!(f.assets.imported.lock().unwrap().len(), 1);
    }

    #[test]
    fn preset_save_error_leaves_no_files() {
        let f = fx();
        f.repo.fail.store(true, Ordering::SeqCst);
        let preset = InstancePreset(json!({
            "values": { "flake": { "kind": "userFile", "path": "a.png" } }
        }));
        let err = f
            .svc
            .add_instance_from_preset(&snow_id(), &preset, Path::new("p"))
            .unwrap_err();
        assert_eq!(err.code, AppErrorCode::Io);
        assert!(f.assets.files.lock().unwrap().is_empty());
        assert!(f.svc.snapshot().active_scene().instances().is_empty());
    }

    #[test]
    fn counts_instances_in_every_scene() {
        let f = fx();
        assert_eq!(f.svc.instances_of(&snow_id()).len(), 0);
        f.svc.add_instance(&snow_id()).unwrap();
        let other = f.svc.create_scene("Khác").unwrap();
        f.svc.set_active(&other).unwrap();
        f.svc.add_instance(&snow_id()).unwrap();
        assert_eq!(f.svc.instances_of(&snow_id()).len(), 2);
        let none = PluginId::parse("nhat.none").unwrap();
        assert_eq!(f.svc.instances_of(&none).len(), 0);
    }

    #[derive(Default)]
    struct Autostart {
        on: AtomicBool,
        calls: Mutex<Vec<bool>>,
        fail: AtomicBool,
    }
    impl crate::application::ports::AutostartControl for Autostart {
        fn is_enabled(&self) -> Result<bool, AppError> {
            Ok(self.on.load(Ordering::SeqCst))
        }
        fn set(&self, on: bool) -> Result<(), AppError> {
            if self.fail.load(Ordering::SeqCst) {
                return Err(AppError::new(AppErrorCode::AutostartFailed));
            }
            self.calls.lock().unwrap().push(on);
            self.on.store(on, Ordering::SeqCst);
            Ok(())
        }
    }

    #[test]
    fn autostart_takes_the_real_state_at_startup() {
        use crate::application::global_control::GlobalControl;
        let f = fx();
        let os = Arc::new(Autostart::default());
        let c = GlobalControl::new(f.svc.clone(), os.clone());
        // Dữ liệu app mất nhưng khóa Run còn: công tắc phải hiện "bật".
        os.on.store(true, Ordering::SeqCst);
        c.sync_autostart(false);
        assert!(f.svc.global().autostart);
        assert!(os.calls.lock().unwrap().is_empty());
        // Bản cài ghi lại khóa để trỏ tới chính nó.
        c.sync_autostart(true);
        assert_eq!(*os.calls.lock().unwrap(), vec![true]);
        // Người dùng tắt trong Task Manager: không tự bật lại.
        os.on.store(false, Ordering::SeqCst);
        c.sync_autostart(true);
        assert!(!f.svc.global().autostart);
        assert_eq!(*os.calls.lock().unwrap(), vec![true]);
        // Cài đặt đã ghi "bật" mà Windows đang tắt: bật lại vẫn phải gọi Windows.
        let on = GlobalPatch {
            autostart: Some(true),
            ..GlobalPatch::default()
        };
        f.svc.patch_global(&on).unwrap();
        c.update(&on).unwrap();
        assert!(os.on.load(Ordering::SeqCst));
    }

    #[test]
    fn autostart_follows_the_switch_and_never_lies() {
        use crate::application::global_control::GlobalControl;
        let f = fx();
        let os = Arc::new(Autostart::default());
        let c = GlobalControl::new(f.svc.clone(), os.clone());
        let on = |v| GlobalPatch {
            autostart: Some(v),
            ..GlobalPatch::default()
        };
        assert!(!f.svc.global().autostart);
        // Đổi mục khác không động tới hệ điều hành.
        c.update(&GlobalPatch {
            allow_clicks: Some(false),
            ..GlobalPatch::default()
        })
        .unwrap();
        assert!(os.calls.lock().unwrap().is_empty());

        c.update(&on(true)).unwrap();
        assert!(f.svc.global().autostart);
        assert!(!f.svc.global().allow_clicks);
        assert_eq!(*os.calls.lock().unwrap(), vec![true]);

        // Lưu lỗi: trả hệ điều hành về như cũ.
        f.repo.fail.store(true, Ordering::SeqCst);
        assert!(c.update(&on(false)).is_err());
        assert_eq!(*os.calls.lock().unwrap(), vec![true, false, true]);
        assert!(f.svc.global().autostart);
        f.repo.fail.store(false, Ordering::SeqCst);

        // Hệ điều hành từ chối: công tắc giữ nguyên.
        os.fail.store(true, Ordering::SeqCst);
        let e = c.update(&on(false)).unwrap_err();
        assert_eq!(e.code, AppErrorCode::AutostartFailed);
        assert!(f.svc.global().autostart);
    }

    #[test]
    fn book_dto_describes_scenes_layout_and_limit() {
        use crate::application::scene_resolver::LayoutDto;
        use crate::application::settings_dto::SceneBookDto;
        let f = fx();
        let id = f.svc.add_instance(&snow_id()).unwrap();
        f.svc.set_opacity(&id, 0.5).unwrap();
        let night = f.svc.create_scene("Đêm").unwrap();
        let dto = SceneBookDto::new(&f.svc.snapshot(), false);
        let names: Vec<&str> = dto.scenes.iter().map(|s| s.name.as_str()).collect();
        assert_eq!(names, vec!["Mặc định", "Đêm"]);
        assert_eq!(dto.scenes[1].id, night.to_string());
        assert_eq!(dto.instances[0].opacity, 0.5);
        assert!(matches!(dto.instances[0].layout, LayoutDto::Full { .. }));
        assert!(!dto.too_many);
        for _ in 0..8 {
            f.svc.add_instance(&snow_id()).unwrap();
        }
        assert!(SceneBookDto::new(&f.svc.snapshot(), false).too_many);
        // Vùng ngược không lọt qua DTO.
        let bad = LayoutDto::Region {
            from: 0.6,
            to: 0.4,
            height_ratio: 1.0,
        };
        assert!(Layout::try_from(&bad).is_err());
    }
}
