//! Aggregate gốc của context Scene: mọi cảnh, cảnh đang chạy, cài đặt chung.
//! Bất biến: luôn có ít nhất một cảnh, và `active` là một cảnh có thật.

use serde::{Deserialize, Serialize};

use super::avatar::SceneAvatar;
use super::global_settings::GlobalSettings;
use super::scene::{Scene, SceneError, SceneName};
use crate::domain::shared::ids::{InstanceId, SceneId};

pub const SCHEMA_VERSION: u32 = 1;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", try_from = "RawSceneBook")]
pub struct SceneBook {
    schema_version: u32,
    scenes: Vec<Scene>,
    active: SceneId,
    global: GlobalSettings,
}

impl SceneBook {
    pub fn new(id: SceneId, name: SceneName) -> Self {
        Self {
            schema_version: SCHEMA_VERSION,
            scenes: vec![Scene::new(id, name)],
            active: id,
            global: GlobalSettings::default(),
        }
    }

    pub fn schema_version(&self) -> u32 {
        self.schema_version
    }
    pub fn scenes(&self) -> &[Scene] {
        &self.scenes
    }
    pub fn global(&self) -> &GlobalSettings {
        &self.global
    }

    pub fn active_scene(&self) -> &Scene {
        self.scenes
            .iter()
            .find(|s| s.id() == &self.active)
            .unwrap_or(&self.scenes[0])
    }

    pub fn active_scene_mut(&mut self) -> &mut Scene {
        let i = self
            .scenes
            .iter()
            .position(|s| s.id() == &self.active)
            .unwrap_or(0);
        &mut self.scenes[i]
    }

    pub fn scene(&self, id: &SceneId) -> Option<&Scene> {
        self.scenes.iter().find(|s| s.id() == id)
    }

    pub fn scene_mut(&mut self, id: &SceneId) -> Option<&mut Scene> {
        self.scenes.iter_mut().find(|s| s.id() == id)
    }

    /// Cảnh chứa instance này.
    pub fn scene_of(&self, id: &InstanceId) -> Option<SceneId> {
        self.scenes
            .iter()
            .find(|s| s.instance(id).is_some())
            .map(|s| *s.id())
    }

    pub fn create_scene(&mut self, id: SceneId, name: SceneName) {
        self.scenes.push(Scene::new(id, name));
    }

    pub fn rename_scene(&mut self, id: &SceneId, name: SceneName) -> Result<(), SceneError> {
        self.scene_mut(id)
            .ok_or(SceneError::SceneNotFound)?
            .rename(name);
        Ok(())
    }

    /// `None`: bỏ ảnh, quay về chữ cái đầu của tên.
    pub fn set_scene_avatar(
        &mut self,
        id: &SceneId,
        avatar: Option<SceneAvatar>,
    ) -> Result<(), SceneError> {
        self.scene_mut(id)
            .ok_or(SceneError::SceneNotFound)?
            .set_avatar(avatar);
        Ok(())
    }

    /// Xóa cảnh, trả cảnh đã xóa (để service dọn file của các instance).
    /// Xóa cảnh đang chạy thì cảnh đầu tiên còn lại thành cảnh chạy.
    pub fn delete_scene(&mut self, id: &SceneId) -> Result<Scene, SceneError> {
        let pos = self
            .scenes
            .iter()
            .position(|s| s.id() == id)
            .ok_or(SceneError::SceneNotFound)?;
        if self.scenes.len() == 1 {
            return Err(SceneError::LastSceneCannotBeDeleted);
        }
        let removed = self.scenes.remove(pos);
        if self.active == *id {
            self.active = *self.scenes[0].id();
        }
        Ok(removed)
    }

    pub fn set_active(&mut self, id: &SceneId) -> Result<(), SceneError> {
        if self.scene(id).is_none() {
            return Err(SceneError::SceneNotFound);
        }
        self.active = *id;
        Ok(())
    }

    pub fn update_global(&mut self, g: GlobalSettings) {
        self.global = g;
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawSceneBook {
    schema_version: u32,
    scenes: Vec<Scene>,
    active: SceneId,
    #[serde(default)]
    global: GlobalSettings,
}

impl TryFrom<RawSceneBook> for SceneBook {
    type Error = SceneError;
    fn try_from(r: RawSceneBook) -> Result<Self, Self::Error> {
        if r.schema_version != SCHEMA_VERSION {
            return Err(SceneError::Invalid(format!(
                "schemaVersion {} (cần {SCHEMA_VERSION})",
                r.schema_version
            )));
        }
        if r.scenes.is_empty() {
            return Err(SceneError::Invalid("không có cảnh nào".into()));
        }
        if !r.scenes.iter().any(|s| s.id() == &r.active) {
            return Err(SceneError::Invalid("cảnh đang chạy không tồn tại".into()));
        }
        let mut seen = std::collections::HashSet::new();
        let all_unique = r
            .scenes
            .iter()
            .flat_map(|s| s.instances().iter().map(|i| *i.id()))
            .all(|id| seen.insert(id));
        if !all_unique {
            return Err(SceneError::Invalid("trùng id instance".into()));
        }
        Ok(Self {
            schema_version: r.schema_version,
            scenes: r.scenes,
            active: r.active,
            global: r.global,
        })
    }
}
