//! Plugin đã cài (aggregate root của catalog).

use thiserror::Error;

use super::capabilities::Capability;
use super::manifest::Manifest;
use crate::domain::shared::ids::PluginId;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PluginSource {
    /// Đi kèm app, chỉ đọc. Bản app mới mang theo bản mới của nó.
    Builtin,
    /// Cài từ zip, nằm trong thư mục dữ liệu của app.
    Installed,
    /// Thư mục dev của người viết plugin, tự tải lại khi file đổi.
    DevFolder,
}

#[derive(Debug, Clone, PartialEq, Eq, Error)]
pub enum CatalogError {
    #[error("gói có id `{incoming}`, khác plugin `{installed}`")]
    IdMismatch {
        installed: PluginId,
        incoming: PluginId,
    },
    #[error("bản {incoming} không mới hơn bản đã cài {installed}")]
    NotNewer { installed: String, incoming: String },
}

#[derive(Debug, Clone, PartialEq)]
pub struct Plugin {
    manifest: Manifest,
    source: PluginSource,
}

impl Plugin {
    pub fn new(manifest: Manifest, source: PluginSource) -> Self {
        Self { manifest, source }
    }

    pub fn id(&self) -> &PluginId {
        self.manifest.id()
    }

    pub fn manifest(&self) -> &Manifest {
        &self.manifest
    }

    pub fn source(&self) -> PluginSource {
        self.source
    }

    /// Có hai bản cùng id trên máy: bản này có được dùng thay `other` không.
    /// Thư mục dev luôn hơn bản có sẵn; bản cài từ zip chỉ hơn bản có sẵn khi mới hơn
    /// (cập nhật app xong thì bản có sẵn mới thay bản zip cũ). Còn lại giữ bản đọc trước.
    pub fn takes_precedence_over(&self, other: &Plugin) -> bool {
        use PluginSource::{Builtin, DevFolder, Installed};
        match (self.source, other.source) {
            (DevFolder, Builtin) => true,
            (Installed, Builtin) => self.manifest.version() > other.manifest.version(),
            (Builtin, Installed) => self.manifest.version() >= other.manifest.version(),
            _ => false,
        }
    }

    /// Chỉ thay bằng gói cùng id và version cao hơn.
    pub fn can_be_replaced_by(&self, incoming: &Manifest) -> Result<(), CatalogError> {
        if incoming.id() != self.id() {
            return Err(CatalogError::IdMismatch {
                installed: self.id().clone(),
                incoming: incoming.id().clone(),
            });
        }
        if incoming.version() <= self.manifest.version() {
            return Err(CatalogError::NotNewer {
                installed: self.manifest.version().to_string(),
                incoming: incoming.version().to_string(),
            });
        }
        Ok(())
    }

    /// Quyền plugin xin, để hiện cho người dùng: tín hiệu (bắt buộc rồi tùy chọn),
    /// domain mạng, và click/kéo.
    pub fn capabilities(&self) -> Vec<Capability> {
        let m = &self.manifest;
        let mut out: Vec<Capability> = m
            .signals()
            .iter()
            .chain(m.optional_signals())
            .cloned()
            .map(Capability::Signal)
            .collect();
        out.extend(
            m.permissions()
                .network()
                .iter()
                .cloned()
                .map(Capability::Network),
        );
        if m.interactive() {
            out.push(Capability::Interactive);
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::catalog::capabilities::KnownCapabilities;
    use crate::domain::catalog::manifest::RawManifest;
    use crate::domain::catalog::permissions::Hostname;
    use crate::domain::catalog::validator::ManifestValidator;
    use crate::domain::signal::name::SignalName;
    use serde_json::{json, Value};

    fn manifest(patch: Value) -> Manifest {
        let mut v = json!({
            "id": "nhat.snow", "name": "Tuyết", "version": "1.2.0", "apiVersion": 1,
            "entry": "index.html", "layout": { "default": "full" }
        });
        for (k, val) in patch.as_object().unwrap() {
            v[k] = val.clone();
        }
        let known = KnownCapabilities::v1_defaults();
        ManifestValidator::new(&known)
            .validate(RawManifest::from_value(v).unwrap(), &|_| true)
            .unwrap()
    }

    #[test]
    fn replace_only_with_higher_version() {
        let installed = Plugin::new(manifest(json!({})), PluginSource::Installed);
        assert!(installed
            .can_be_replaced_by(&manifest(json!({ "version": "1.10.0" })))
            .is_ok());
        assert_eq!(
            installed.can_be_replaced_by(&manifest(json!({ "version": "1.2.0" }))),
            Err(CatalogError::NotNewer {
                installed: "1.2.0".into(),
                incoming: "1.2.0".into()
            })
        );
        assert!(matches!(
            installed.can_be_replaced_by(&manifest(json!({ "version": "1.1.9" }))),
            Err(CatalogError::NotNewer { .. })
        ));
        assert!(matches!(
            installed
                .can_be_replaced_by(&manifest(json!({ "id": "nhat.rain", "version": "9.0.0" }))),
            Err(CatalogError::IdMismatch { .. })
        ));
    }

    #[test]
    fn builtin_yields_to_dev_folder_and_newer_install_only() {
        let p = |v: &str, s| Plugin::new(manifest(json!({ "version": v })), s);
        use PluginSource::{Builtin, DevFolder, Installed};
        let shipped = p("1.2.0", Builtin);
        for (other, wins) in [
            (p("1.3.0", Installed), true),
            (p("1.2.0", Installed), false),
            (p("1.1.0", Installed), false),
            (p("0.1.0", DevFolder), true),
        ] {
            assert_eq!(other.takes_precedence_over(&shipped), wins, "{other:?}");
            assert_eq!(shipped.takes_precedence_over(&other), !wins, "{other:?}");
        }
        assert!(!p("9.0.0", DevFolder).takes_precedence_over(&p("1.0.0", Installed)));
        assert!(!shipped.takes_precedence_over(&shipped));
    }

    #[test]
    fn capabilities_list_signals_network_interactive() {
        let p = Plugin::new(
            manifest(json!({
                "signals": ["time", "cursor"],
                "optionalSignals": ["audio", "gps"],
                "permissions": { "network": ["api.open-meteo.com"] },
                "interactive": true
            })),
            PluginSource::DevFolder,
        );
        let sig = |s: &str| Capability::Signal(SignalName::parse(s).unwrap());
        assert_eq!(
            p.capabilities(),
            vec![
                sig("cursor"),
                sig("time"),
                sig("audio"),
                Capability::Network(Hostname::parse("api.open-meteo.com").unwrap()),
                Capability::Interactive,
            ]
        );

        let plain = Plugin::new(manifest(json!({})), PluginSource::Installed);
        assert!(plain.capabilities().is_empty());
    }
}
