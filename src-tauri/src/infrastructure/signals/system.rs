//! Tín hiệu `system` (spec mục 5): `{ theme: "light"|"dark", accent: "#rrggbb", onBattery }`,
//! gửi lúc bắt đầu và mỗi khi đổi. Provider đọc lại mỗi 2 giây và chỉ gửi khi khác lần trước.

use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SystemPayload {
    /// `"light"` hoặc `"dark"` (theo chế độ màu của app trong Windows).
    pub theme: String,
    pub accent: String,
    pub on_battery: bool,
}

/// `colorization` là màu DWM dạng `0xAARRGGBB`; kênh alpha bị bỏ.
pub fn payload(light: bool, colorization: u32, on_battery: bool) -> SystemPayload {
    SystemPayload {
        theme: if light { "light" } else { "dark" }.into(),
        accent: format!("#{:06x}", colorization & 0x00ff_ffff),
        on_battery,
    }
}

#[cfg(windows)]
pub fn read() -> SystemPayload {
    use crate::infrastructure::win32::{system_probe, theme};
    payload(
        theme::apps_use_light_theme(),
        theme::colorization_color(),
        system_probe::on_battery(),
    )
}

#[cfg(windows)]
#[derive(Default)]
pub struct SystemProvider {
    ticker: super::ticker::Ticker,
}

#[cfg(windows)]
impl crate::application::ports::SignalProvider for SystemProvider {
    fn descriptor(&self) -> crate::domain::signal::descriptor::SignalDescriptor {
        descriptor()
    }

    fn start(&mut self, emit: crate::application::signal_registry::SignalEmitter) {
        let mut last: Option<SystemPayload> = None;
        self.ticker
            .start("system", std::time::Duration::from_secs(2), move || {
                let p = read();
                if last.as_ref() != Some(&p) && emit.send(&p) {
                    last = Some(p);
                }
            });
    }

    fn stop(&mut self) {
        self.ticker.stop();
    }
}

/// Mô tả tín hiệu `system` (dùng chung cho provider thật và bản không hỗ trợ).
pub fn descriptor() -> crate::domain::signal::descriptor::SignalDescriptor {
    crate::domain::signal::descriptor::SignalDescriptor {
        name: crate::domain::signal::name::SignalName::parse("system").expect("tên hợp lệ"),
        permission_label: crate::domain::shared::localized::LocalizedText::Map {
            vi: Some("Biết chế độ sáng/tối, màu nhấn và trạng thái pin".into()),
            en: Some("Know light/dark mode, accent color and battery state".into()),
        },
        max_rate_hz: 2,
    }
}
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn signal_system_payload_fields() {
        let p = payload(true, 0xc40078d4, false);
        assert_eq!(p.theme, "light");
        assert_eq!(p.accent, "#0078d4");
        let v = serde_json::to_value(payload(false, 0x00000a0b, true)).unwrap();
        assert_eq!(
            v,
            serde_json::json!({ "theme": "dark", "accent": "#000a0b", "onBattery": true })
        );
    }
}
