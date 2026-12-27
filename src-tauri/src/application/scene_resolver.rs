//! Dựng `ResolvedScene` (cái overlay cần để mount iframe) từ cảnh đang chạy.
//! Hàm thuần: không khóa, không IO; URL lấy qua port `AssetUrls`.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use super::ports::{AssetError, AssetUrls};
use crate::domain::catalog::capabilities::{HostAction, KnownCapabilities};
use crate::domain::catalog::plugin::Plugin;
use crate::domain::catalog::setting_schema::SettingKind;
use crate::domain::scene::asset_ref::AssetRef;
use crate::domain::scene::global_settings::GlobalSettings;
use crate::domain::scene::instance::{Instance, InstanceStatus};
use crate::domain::scene::layout::Layout;
use crate::domain::scene::scene::SceneError;
use crate::domain::scene::scene_book::SceneBook;
use crate::domain::shared::ids::InstanceId;
use crate::domain::shared::localized::Lang;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, specta::Type)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum LayoutDto {
    Full {
        #[specta(type = specta_typescript::Number)]
        height_ratio: f64,
    },
    Region {
        #[specta(type = specta_typescript::Number)]
        from: f64,
        #[specta(type = specta_typescript::Number)]
        to: f64,
        #[specta(type = specta_typescript::Number)]
        height_ratio: f64,
    },
}

impl From<&Layout> for LayoutDto {
    fn from(l: &Layout) -> Self {
        match l {
            Layout::Full { height_ratio } => Self::Full {
                height_ratio: height_ratio.get(),
            },
            Layout::Region {
                from,
                to,
                height_ratio,
            } => Self::Region {
                from: from.get(),
                to: to.get(),
                height_ratio: height_ratio.get(),
            },
        }
    }
}

impl TryFrom<&LayoutDto> for Layout {
    type Error = SceneError;
    fn try_from(l: &LayoutDto) -> Result<Self, SceneError> {
        match l {
            LayoutDto::Full { height_ratio } => Ok(Self::full(*height_ratio)),
            LayoutDto::Region {
                from,
                to,
                height_ratio,
            } => Self::region(*from, *to, *height_ratio),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedInstance {
    pub id: String,
    pub plugin_id: String,
    pub entry_url: String,
    pub signals: Vec<String>,
    /// `"vi"` hoặc `"en"`.
    pub locale: String,
    pub layout: LayoutDto,
    #[specta(type = specta_typescript::Number)]
    pub opacity: f32,
    /// Giá trị JSON tùy ý theo schema của plugin (ảnh đã đổi thành URL).
    #[specta(type = std::collections::HashMap<String, specta_typescript::Unknown>)]
    pub settings: Map<String, Value>,
    pub interaction_enabled: bool,
    /// Việc plugin nhờ host làm được **lúc này** (đã trừ những gì người dùng tắt).
    pub capabilities: Vec<String>,
}

/// Thứ tự mảng là thứ tự lớp: phần tử cuối nằm trên cùng.
#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedScene {
    pub id: String,
    pub instances: Vec<ResolvedInstance>,
}

/// Kết quả dựng cảnh: phần gửi overlay, và các instance không dựng được URL
/// (ví dụ hết origin) để service `mark_failed`.
#[derive(Debug, Clone, PartialEq)]
pub struct Resolution {
    pub scene: ResolvedScene,
    pub failed: Vec<(InstanceId, AssetError)>,
}

pub struct SceneResolver;

impl SceneResolver {
    /// Bỏ qua instance tắt, `Missing`, `Failed`, hoặc plugin không còn trong catalog.
    pub fn resolve(
        book: &SceneBook,
        catalog: &[Plugin],
        known: &KnownCapabilities,
        lang: Lang,
        urls: &dyn AssetUrls,
    ) -> Resolution {
        let scene = book.active_scene();
        let global = book.global();
        let mut instances = Vec::new();
        let mut failed = Vec::new();
        for inst in scene.instances() {
            if !inst.enabled() || inst.status() != InstanceStatus::Ok {
                continue;
            }
            let Some(plugin) = catalog.iter().find(|p| p.id() == inst.plugin_id()) else {
                continue;
            };
            match resolve_one(inst, plugin, known, lang, global, urls) {
                Ok(r) => instances.push(r),
                Err(e) => failed.push((*inst.id(), e)),
            }
        }
        Resolution {
            scene: ResolvedScene {
                id: scene.id().to_string(),
                instances,
            },
            failed,
        }
    }
}

fn resolve_one(
    inst: &Instance,
    plugin: &Plugin,
    known: &KnownCapabilities,
    lang: Lang,
    global: &GlobalSettings,
    urls: &dyn AssetUrls,
) -> Result<ResolvedInstance, AssetError> {
    let m = plugin.manifest();
    let entry_url = urls.entry_url(plugin.id(), m.entry())?;
    let signals = m
        .signals()
        .iter()
        .chain(m.optional_signals())
        .filter(|s| known.signals.contains(*s))
        .map(|s| s.as_str().to_owned())
        .collect();
    // Ảnh: AssetRef → URL. Ảnh không dựng được URL thì gửi null (plugin dùng mặc định).
    let mut settings = inst.values().as_map().clone();
    for def in m.settings().defs() {
        if !matches!(def.kind(), SettingKind::Image { .. }) {
            continue;
        }
        let url = inst
            .values()
            .image_ref(def.key())
            .and_then(|r: AssetRef| urls.asset_url(inst.id(), &r, plugin.id()).ok())
            .map_or(Value::Null, Value::String);
        settings.insert(def.key().to_owned(), url);
    }
    let interaction_enabled = global.allow_clicks && inst.interactive() && m.interactive();
    let capabilities = m
        .actions()
        .iter()
        .filter(|a| interaction_enabled || !a.needs_interaction())
        .filter(|a| match a {
            HostAction::AudioPlay => global.allow_sound && inst.sound(),
            HostAction::MediaControl => true,
        })
        .map(|a| a.as_str().to_owned())
        .collect();
    Ok(ResolvedInstance {
        id: inst.id().to_string(),
        plugin_id: plugin.id().as_str().to_owned(),
        entry_url,
        signals,
        locale: match lang {
            Lang::Vi => "vi".into(),
            Lang::En => "en".into(),
        },
        layout: inst.layout().into(),
        opacity: inst.opacity().get(),
        settings,
        interaction_enabled,
        capabilities,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::catalog::manifest::RawManifest;
    use crate::domain::catalog::plugin::PluginSource;
    use crate::domain::catalog::validator::ManifestValidator;
    use crate::domain::scene::scene::SceneName;
    use crate::domain::shared::ids::{AssetPath, PluginId, SceneId};
    use serde_json::json;

    fn plugin(id: &str, extra: Value) -> Plugin {
        let mut v = json!({
            "id": id, "name": "P", "version": "1.0.0", "apiVersion": 1, "entry": "index.html",
            "layout": { "default": "full" },
            "signals": ["cursor"], "optionalSignals": ["time", "media.nowPlaying", "audio"],
            "interactive": true,
            "settings": [
                { "key": "img", "type": "image", "label": "Ảnh", "default": "a.png" },
                { "key": "n", "type": "number", "label": "N", "default": 3 }
            ]
        });
        for (k, val) in extra.as_object().unwrap() {
            v[k] = val.clone();
        }
        let known = KnownCapabilities::v1_defaults();
        let raw = RawManifest::from_value(v).unwrap();
        Plugin::new(
            ManifestValidator::new(&known)
                .validate(raw, &|_| true)
                .unwrap(),
            PluginSource::Installed,
        )
    }

    fn iid(n: u8) -> InstanceId {
        InstanceId::from_uuid(uuid::Uuid::from_bytes([n; 16]))
    }

    fn book() -> SceneBook {
        let sid = SceneId::from_uuid(uuid::Uuid::from_bytes([9; 16]));
        SceneBook::new(sid, SceneName::parse("A").unwrap())
    }

    struct Urls {
        exhausted_for: Option<&'static str>,
    }
    impl AssetUrls for Urls {
        fn entry_url(&self, p: &PluginId, e: &AssetPath) -> Result<String, AssetError> {
            if self.exhausted_for == Some(p.as_str()) {
                return Err(AssetError::OriginPoolExhausted);
            }
            Ok(format!("http://x/{}/{}", p.as_str(), e.as_str()))
        }
        fn asset_url(
            &self,
            i: &InstanceId,
            r: &AssetRef,
            _p: &PluginId,
        ) -> Result<String, AssetError> {
            Ok(match r {
                AssetRef::Bundled(f) => format!("b:{f}"),
                AssetRef::UserFile(f) => format!("u:{i}:{f}"),
            })
        }
    }

    const OK_URLS: Urls = Urls {
        exhausted_for: None,
    };

    #[test]
    fn resolver_intersects_signals_with_known() {
        let p = plugin("nhat.a", json!({}));
        let mut b = book();
        b.active_scene_mut().add_instance(&p, iid(1));
        let mut known = KnownCapabilities::v1_defaults();
        known.signals.retain(|s| s.as_str() != "time");
        let r = SceneResolver::resolve(&b, &[p], &known, Lang::En, &OK_URLS);
        let i = &r.scene.instances[0];
        assert_eq!(i.signals, vec!["cursor", "audio"]);
        assert_eq!(i.locale, "en");
        assert_eq!(i.entry_url, "http://x/nhat.a/index.html");
        assert_eq!(i.settings["img"], json!("b:a.png"));
        assert_eq!(i.settings["n"], json!(3));
    }

    #[test]
    fn resolver_interaction_flag() {
        let yes = plugin("nhat.yes", json!({}));
        let no = plugin("nhat.no", json!({ "interactive": false }));
        let mut b = book();
        b.active_scene_mut().add_instance(&yes, iid(1));
        b.active_scene_mut().add_instance(&no, iid(2));
        b.active_scene_mut().add_instance(&yes, iid(3));
        b.active_scene_mut()
            .set_interactive(&iid(3), false)
            .unwrap();
        let known = KnownCapabilities::v1_defaults();
        let cat = [yes, no];
        let flags = |b: &SceneBook| -> Vec<bool> {
            SceneResolver::resolve(b, &cat, &known, Lang::Vi, &OK_URLS)
                .scene
                .instances
                .iter()
                .map(|i| i.interaction_enabled)
                .collect()
        };
        assert_eq!(flags(&b), vec![true, false, false]);
        b.update_global(GlobalSettings {
            allow_clicks: false,
            ..GlobalSettings::default()
        });
        assert_eq!(flags(&b), vec![false, false, false]);
    }

    #[test]
    fn resolver_drops_actions_the_user_turned_off() {
        let p = plugin(
            "nhat.a",
            json!({ "capabilities": ["audio.play"], "optionalCapabilities": ["media.control"] }),
        );
        let mut b = book();
        b.active_scene_mut().add_instance(&p, iid(1));
        let known = KnownCapabilities::v1_defaults();
        let usable = |b: &SceneBook| {
            SceneResolver::resolve(b, std::slice::from_ref(&p), &known, Lang::Vi, &OK_URLS)
                .scene
                .instances[0]
                .capabilities
                .clone()
        };
        assert_eq!(usable(&b), vec!["media.control", "audio.play"]);

        b.active_scene_mut().set_sound(&iid(1), false).unwrap();
        assert_eq!(usable(&b), vec!["media.control"]);
        b.active_scene_mut().set_sound(&iid(1), true).unwrap();
        b.update_global(GlobalSettings {
            allow_sound: false,
            ..GlobalSettings::default()
        });
        assert_eq!(usable(&b), vec!["media.control"]);

        // Tắt click thì không còn cách nào biết người dùng đang đụng tới plugin.
        b.update_global(GlobalSettings::default());
        b.active_scene_mut()
            .set_interactive(&iid(1), false)
            .unwrap();
        assert!(usable(&b).is_empty());
    }

    #[test]
    fn resolver_skips_missing_failed_disabled() {
        let a = plugin("nhat.a", json!({}));
        let gone = plugin("nhat.gone", json!({}));
        let mut b = book();
        let s = b.active_scene_mut();
        for n in 1..=4 {
            s.add_instance(&a, iid(n));
        }
        s.add_instance(&gone, iid(5));
        s.set_enabled(&iid(2), false).unwrap();
        s.mark_failed(&iid(3)).unwrap();
        s.reconcile(std::slice::from_ref(&a)); // nhat.gone → Missing
        let known = KnownCapabilities::v1_defaults();
        let r = SceneResolver::resolve(&b, &[a], &known, Lang::Vi, &OK_URLS);
        let ids: Vec<String> = r.scene.instances.iter().map(|i| i.id.clone()).collect();
        assert_eq!(ids, vec![iid(1).to_string(), iid(4).to_string()]);
        assert!(r.failed.is_empty());
    }

    #[test]
    fn resolver_reports_pool_exhaustion_per_instance() {
        let a = plugin("nhat.a", json!({}));
        let z = plugin("nhat.z", json!({}));
        let mut b = book();
        b.active_scene_mut().add_instance(&a, iid(1));
        b.active_scene_mut().add_instance(&z, iid(2));
        let urls = Urls {
            exhausted_for: Some("nhat.z"),
        };
        let known = KnownCapabilities::v1_defaults();
        let r = SceneResolver::resolve(&b, &[a, z], &known, Lang::Vi, &urls);
        assert_eq!(r.scene.instances.len(), 1);
        assert_eq!(r.failed, vec![(iid(2), AssetError::OriginPoolExhausted)]);
    }
}
