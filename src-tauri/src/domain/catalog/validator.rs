//! Kiểm manifest thô thành `Manifest` hợp lệ. Không đọc ổ đĩa: hỏi file có tồn tại
//! hay không qua closure `files`, do adapter cung cấp.

use serde_json::Value;
use std::collections::BTreeSet;

use super::capabilities::{HostAction, KnownCapabilities};
use super::manifest::{ApiVersion, LayoutKind, LayoutSpec, PluginVersion, RegionSpec};
pub use super::manifest::{Manifest, ManifestError, RawManifest};
use super::permissions::{Hostname, Permissions};
use super::setting_schema::SettingSchema;
use crate::domain::shared::ids::{AssetPath, PluginId};
use crate::domain::shared::localized::LocalizedText;
use crate::domain::shared::ratio::Fraction;
use crate::domain::signal::name::SignalName;

pub struct ManifestValidator<'a> {
    known: &'a KnownCapabilities,
}

impl<'a> ManifestValidator<'a> {
    pub fn new(known: &'a KnownCapabilities) -> Self {
        Self { known }
    }

    pub fn validate(
        &self,
        raw: RawManifest,
        files: &dyn Fn(&AssetPath) -> bool,
    ) -> Result<Manifest, ManifestError> {
        let bad = ManifestError::field;

        let id = raw
            .get("id")
            .as_str()
            .and_then(|s| PluginId::parse(s).ok())
            .ok_or_else(|| bad("id"))?;
        let name = LocalizedText::from_value(raw.get("name")).ok_or_else(|| bad("name"))?;
        let version = raw
            .get("version")
            .as_str()
            .and_then(PluginVersion::parse)
            .ok_or_else(|| bad("version"))?;
        let api = raw
            .get("apiVersion")
            .as_u64()
            .and_then(|n| u32::try_from(n).ok())
            .ok_or_else(|| bad("apiVersion"))?;
        let api_version = ApiVersion::new(api)?;
        let author = match raw.get("author") {
            Value::Null => None,
            Value::String(s) => Some(s.clone()),
            _ => return Err(bad("author")),
        };
        let description = match raw.get("description") {
            Value::Null => None,
            v => Some(LocalizedText::from_value(v).ok_or_else(|| bad("description"))?),
        };

        let entry = asset(raw.get("entry"), "entry")?;
        require_file(&entry, files)?;
        let icon = match raw.get("icon") {
            Value::Null => None,
            v => {
                let p = asset(v, "icon")?;
                require_file(&p, files)?;
                Some(p)
            }
        };

        let layout = layout(raw.get("layout"))?;
        let signals = self.required_signals(raw.get("signals"))?;
        let optional_signals = self.optional_signals(raw.get("optionalSignals"))?;
        let interactive = match raw.get("interactive") {
            Value::Null => false,
            v => v.as_bool().ok_or_else(|| bad("interactive"))?,
        };
        let actions = actions(raw.get("capabilities"), raw.get("optionalCapabilities"))?;
        if !interactive && actions.iter().any(|a| a.needs_interaction()) {
            return Err(bad("interactive"));
        }
        let permissions = permissions(raw.get("permissions"))?;
        let settings = SettingSchema::parse(raw.get("settings"), self.known, files)?;

        Ok(Manifest {
            id,
            name,
            version,
            api_version,
            author,
            description,
            entry,
            icon,
            layout,
            signals,
            optional_signals,
            interactive,
            actions,
            permissions,
            settings,
        })
    }

    /// Tên sai → `InvalidField`; tên đúng nhưng app chưa có → `NeedsNewerApp`.
    fn required_signals(&self, v: &Value) -> Result<BTreeSet<SignalName>, ManifestError> {
        let names = signal_names(v, "signals")?;
        let missing: Vec<String> = names
            .iter()
            .filter(|s| !self.known.knows_signal(s))
            .map(|s| s.as_str().to_owned())
            .collect();
        if missing.is_empty() {
            Ok(names)
        } else {
            Err(ManifestError::NeedsNewerApp { missing })
        }
    }

    /// Tín hiệu tùy chọn app chưa có thì bỏ qua (spec mục 5.1).
    fn optional_signals(&self, v: &Value) -> Result<BTreeSet<SignalName>, ManifestError> {
        Ok(signal_names(v, "optionalSignals")?
            .into_iter()
            .filter(|s| self.known.knows_signal(s))
            .collect())
    }
}

/// Việc bắt buộc mà app chưa biết → `NeedsNewerApp`; việc tùy chọn chưa biết thì bỏ qua.
/// Tên cùng dạng với tên tín hiệu.
fn actions(required: &Value, optional: &Value) -> Result<BTreeSet<HostAction>, ManifestError> {
    let mut found = BTreeSet::new();
    let mut missing = Vec::new();
    for name in signal_names(required, "capabilities")? {
        match HostAction::from_name(name.as_str()) {
            Some(a) => {
                found.insert(a);
            }
            None => missing.push(name.as_str().to_owned()),
        }
    }
    if !missing.is_empty() {
        return Err(ManifestError::NeedsNewerApp { missing });
    }
    found.extend(
        signal_names(optional, "optionalCapabilities")?
            .iter()
            .filter_map(|n| HostAction::from_name(n.as_str())),
    );
    Ok(found)
}

fn asset(v: &Value, field: &str) -> Result<AssetPath, ManifestError> {
    v.as_str()
        .and_then(|s| AssetPath::parse(s).ok())
        .ok_or_else(|| ManifestError::field(field))
}

fn require_file(p: &AssetPath, files: &dyn Fn(&AssetPath) -> bool) -> Result<(), ManifestError> {
    if files(p) {
        Ok(())
    } else {
        Err(ManifestError::MissingFile(p.as_str().to_owned()))
    }
}

fn signal_names(v: &Value, field: &str) -> Result<BTreeSet<SignalName>, ManifestError> {
    match v {
        Value::Null => Ok(BTreeSet::new()),
        Value::Array(items) => items
            .iter()
            .map(|s| {
                s.as_str()
                    .and_then(|s| SignalName::parse(s).ok())
                    .ok_or_else(|| ManifestError::field(field))
            })
            .collect(),
        _ => Err(ManifestError::field(field)),
    }
}

fn layout_kind(v: &Value) -> Option<LayoutKind> {
    match v.as_str()? {
        "full" => Some(LayoutKind::Full),
        "region" => Some(LayoutKind::Region),
        _ => None,
    }
}

fn layout(v: &Value) -> Result<LayoutSpec, ManifestError> {
    let bad = ManifestError::field;
    let obj = v.as_object().ok_or_else(|| bad("layout"))?;
    let get = |k: &str| obj.get(k).unwrap_or(&Value::Null);

    let default = layout_kind(get("default")).ok_or_else(|| bad("layout.default"))?;
    let allowed = match get("allowed") {
        Value::Null => vec![default],
        Value::Array(items) => {
            let mut out = Vec::new();
            for k in items {
                let k = layout_kind(k).ok_or_else(|| bad("layout.allowed"))?;
                if !out.contains(&k) {
                    out.push(k);
                }
            }
            if !out.contains(&default) {
                return Err(bad("layout.allowed"));
            }
            out
        }
        _ => return Err(bad("layout.allowed")),
    };
    let default_region = match get("defaultRegion") {
        Value::Null => None,
        r => {
            let frac = |k: &str| {
                r.get(k)
                    .and_then(Value::as_f64)
                    .and_then(|f| Fraction::parse(f).ok())
            };
            match (frac("from"), frac("to")) {
                (Some(from), Some(to)) if from < to => Some(RegionSpec { from, to }),
                _ => return Err(bad("layout.defaultRegion")),
            }
        }
    };
    let wants_overflow = match get("wantsOverflow") {
        Value::Null => false,
        b => b.as_bool().ok_or_else(|| bad("layout.wantsOverflow"))?,
    };
    Ok(LayoutSpec {
        default,
        allowed,
        default_region,
        wants_overflow,
    })
}

fn permissions(v: &Value) -> Result<Permissions, ManifestError> {
    let bad = || ManifestError::field("permissions.network");
    let network = match v {
        Value::Null => return Ok(Permissions::default()),
        Value::Object(o) => o.get("network").unwrap_or(&Value::Null),
        _ => return Err(ManifestError::field("permissions")),
    };
    let hosts = match network {
        Value::Null => Vec::new(),
        Value::Array(items) => items
            .iter()
            .map(|h| {
                h.as_str()
                    .and_then(|s| Hostname::parse(s).ok())
                    .ok_or_else(bad)
            })
            .collect::<Result<_, _>>()?,
        _ => return Err(bad()),
    };
    Ok(Permissions::new(hosts))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::catalog::manifest::RawManifest;
    use crate::domain::catalog::setting_schema::SettingKind;
    use crate::domain::shared::ids::AssetPath;
    use serde_json::{json, Value};

    const FULL: &str = include_str!("../../../tests/fixtures/manifests/full.json");

    fn full() -> Value {
        serde_json::from_str(FULL).unwrap()
    }

    fn all_files(_: &AssetPath) -> bool {
        true
    }

    fn validate(v: Value) -> Result<Manifest, ManifestError> {
        let known = KnownCapabilities::v1_defaults();
        let raw = RawManifest::from_value(v)?;
        ManifestValidator::new(&known).validate(raw, &all_files)
    }

    fn with(mut v: Value, path: &str, new: Value) -> Value {
        *v.pointer_mut(path).unwrap() = new;
        v
    }

    #[test]
    fn parses_full_manifest_from_spec() {
        let m = validate(full()).unwrap();
        assert_eq!(m.id().as_str(), "nhat.snowfall");
        assert_eq!(m.version().to_string(), "1.0.0");
        assert_eq!(m.entry().as_str(), "index.html");
        assert_eq!(m.settings().defs().len(), 10);
        assert!(m.layout().wants_overflow());
        assert_eq!(m.optional_signals().len(), 1);
    }

    #[test]
    fn rejects_bad_id() {
        for bad in ["Nhat.Snow", "a", ".snow", "nhat_snow", "nhat/snow"] {
            let err = validate(with(full(), "/id", json!(bad))).unwrap_err();
            assert_eq!(
                err,
                ManifestError::InvalidField { field: "id".into() },
                "{bad}"
            );
        }
    }

    #[test]
    fn rejects_api_2() {
        let err = validate(with(full(), "/apiVersion", json!(2))).unwrap_err();
        assert_eq!(err, ManifestError::UnsupportedApi(2));
    }

    #[test]
    fn rejects_missing_entry_file() {
        let known = KnownCapabilities::v1_defaults();
        let raw = RawManifest::from_value(full()).unwrap();
        let files = |p: &AssetPath| p.as_str() != "index.html";
        let err = ManifestValidator::new(&known)
            .validate(raw, &files)
            .unwrap_err();
        assert_eq!(err, ManifestError::MissingFile("index.html".into()));
    }

    #[test]
    fn rejects_range_without_step() {
        let mut v = full();
        v.pointer_mut("/settings/3")
            .unwrap()
            .as_object_mut()
            .unwrap()
            .remove("step");
        let err = validate(v).unwrap_err();
        assert_eq!(
            err,
            ManifestError::InvalidField {
                field: "settings[3].step".into()
            }
        );
    }

    #[test]
    fn rejects_duplicate_setting_keys() {
        let v = with(full(), "/settings/1/key", json!("title"));
        let err = validate(v).unwrap_err();
        assert_eq!(err, ManifestError::DuplicateSettingKey("title".into()));
    }

    #[test]
    fn rejects_unknown_required_signal() {
        let v = with(full(), "/signals", json!(["cursor", "gps"]));
        let err = validate(v).unwrap_err();
        assert_eq!(
            err,
            ManifestError::NeedsNewerApp {
                missing: vec!["gps".into()]
            }
        );
    }

    #[test]
    fn ignores_unknown_optional_signal() {
        let v = with(
            full(),
            "/optionalSignals",
            json!(["audio", "media.nowPlaying"]),
        );
        let m = validate(v).unwrap();
        let names: Vec<&str> = m.optional_signals().iter().map(|s| s.as_str()).collect();
        assert_eq!(names, vec!["audio"]);
    }

    fn acting(capabilities: Value, optional: Value) -> Value {
        let mut v = full();
        v["interactive"] = json!(true);
        v["capabilities"] = capabilities;
        v["optionalCapabilities"] = optional;
        v
    }

    #[test]
    fn collects_required_and_optional_actions() {
        let m = validate(acting(
            json!(["audio.play"]),
            json!(["media.control", "lamp.blink"]),
        ))
        .unwrap();
        assert_eq!(
            m.actions().iter().copied().collect::<Vec<_>>(),
            HostAction::ALL
        );
        assert!(validate(full()).unwrap().actions().is_empty());
    }

    #[test]
    fn rejects_unknown_required_action() {
        assert_eq!(
            validate(acting(json!(["audio.play", "lamp.blink"]), json!([]))).unwrap_err(),
            ManifestError::NeedsNewerApp {
                missing: vec!["lamp.blink".into()]
            }
        );
    }

    #[test]
    fn rejects_malformed_action_lists_and_actions_without_clicks() {
        let field = |v: Value| match validate(v).unwrap_err() {
            ManifestError::InvalidField { field } => field,
            e => panic!("{e:?}"),
        };
        assert_eq!(
            field(acting(json!("audio.play"), json!([]))),
            "capabilities"
        );
        assert_eq!(
            field(acting(json!([]), json!(["Audio Play"]))),
            "optionalCapabilities"
        );
        for (req, opt) in [
            (json!(["audio.play"]), json!([])),
            (json!([]), json!(["media.control"])),
        ] {
            assert_eq!(
                field(with(acting(req, opt), "/interactive", json!(false))),
                "interactive"
            );
        }
    }

    #[test]
    fn rejects_bad_signal_name() {
        for (path, bad) in [("/signals", "Cursor"), ("/optionalSignals", "media..x")] {
            let err = validate(with(full(), path, json!([bad]))).unwrap_err();
            assert!(
                matches!(err, ManifestError::InvalidField { ref field } if field.starts_with(&path[1..])),
                "{path}: {err:?}"
            );
        }
    }

    #[test]
    fn unknown_setting_type_is_unsupported_with_default() {
        let v = with(
            full(),
            "/settings/0",
            json!({ "key": "pos", "type": "map", "label": "Vị trí", "default": [10, 20] }),
        );
        let m = validate(v).unwrap();
        let def = &m.settings().defs()[0];
        assert!(matches!(
            def.kind(),
            SettingKind::Unsupported { type_name, default } if type_name == "map" && *default == json!([10, 20])
        ));

        let v = with(
            full(),
            "/settings/0",
            json!({ "key": "pos", "type": "map", "label": "Vị trí" }),
        );
        let err = validate(v).unwrap_err();
        assert_eq!(
            err,
            ManifestError::InvalidField {
                field: "settings[0].default".into()
            }
        );
    }

    #[test]
    fn rejects_bad_network_domain() {
        for bad in [
            "https://api.x.com",
            "api.x.com/path",
            "*.x.com",
            "localhost",
            "tdp3.localhost",
            "a.b.localhost",
            "a..b.com",
        ] {
            let v = with(full(), "/permissions/network", json!([bad]));
            let err = validate(v).unwrap_err();
            assert_eq!(
                err,
                ManifestError::InvalidField {
                    field: "permissions.network".into()
                },
                "{bad}"
            );
        }
        let m = validate(with(
            full(),
            "/permissions/network",
            json!(["api.open-meteo.com"]),
        ))
        .unwrap();
        assert_eq!(m.permissions().network()[0].as_str(), "api.open-meteo.com");
    }

    #[test]
    fn rejects_entry_with_dotdot() {
        let err = validate(with(full(), "/entry", json!("../index.html"))).unwrap_err();
        assert_eq!(
            err,
            ManifestError::InvalidField {
                field: "entry".into()
            }
        );
    }

    #[test]
    fn rejects_default_layout_not_in_allowed() {
        let err = validate(with(full(), "/layout/allowed", json!(["region"]))).unwrap_err();
        assert_eq!(
            err,
            ManifestError::InvalidField {
                field: "layout.allowed".into()
            }
        );
    }

    #[test]
    fn rejects_inverted_default_region() {
        let v = with(
            full(),
            "/layout/defaultRegion",
            json!({ "from": 0.5, "to": 0.2 }),
        );
        let err = validate(v).unwrap_err();
        assert_eq!(
            err,
            ManifestError::InvalidField {
                field: "layout.defaultRegion".into()
            }
        );
    }

    #[test]
    fn rejects_select_default_not_in_options() {
        let v = with(full(), "/settings/5/default", json!("heart"));
        let err = validate(v).unwrap_err();
        assert_eq!(
            err,
            ManifestError::InvalidField {
                field: "settings[5].default".into()
            }
        );
    }

    #[test]
    fn missing_required_field_is_invalid_field() {
        let mut v = full();
        v.as_object_mut().unwrap().remove("version");
        let err = RawManifest::from_value(v).unwrap_err();
        assert_eq!(
            err,
            ManifestError::InvalidField {
                field: "version".into()
            }
        );
    }
}
