//! Tín hiệu `sys.load` (spec mục 5): `{ supported, cpu, memory }`, mức bận của cả máy, 0–1.
//! Đọc mỗi giây, chỉ gửi khi con số (làm tròn hai chữ số) đổi.

use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, specta::Type)]
pub struct SysLoadPayload {
    pub supported: bool,
    #[specta(type = specta_typescript::Number)]
    pub cpu: f64,
    #[specta(type = specta_typescript::Number)]
    pub memory: f64,
}

/// Thời gian CPU cộng dồn từ lúc mở máy, gộp mọi nhân (đơn vị nào cũng được).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CpuTimes {
    pub idle: u64,
    /// Gồm cả `idle`.
    pub total: u64,
}

fn round2(v: f64) -> f64 {
    (v.clamp(0.0, 1.0) * 100.0).round() / 100.0
}

/// Giữ lần đọc trước, vì mức bận là chênh lệch giữa hai lần.
#[derive(Debug, Default)]
pub struct LoadMeter {
    last: Option<CpuTimes>,
    cpu: f64,
}

impl LoadMeter {
    /// Lần đọc đầu chưa có gì để so nên trả `None`. Không đọc được thì báo `supported: false`.
    pub fn sample(&mut self, cpu: Option<CpuTimes>, memory: Option<f64>) -> Option<SysLoadPayload> {
        let (Some(now), Some(memory)) = (cpu, memory) else {
            self.last = None;
            return Some(SysLoadPayload {
                supported: false,
                cpu: 0.0,
                memory: 0.0,
            });
        };
        let before = self.last.replace(now)?;
        let total = now.total.saturating_sub(before.total);
        let idle = now.idle.saturating_sub(before.idle);
        // Hai lần đọc trùng nhau (đồng hồ chưa nhích): giữ số cũ.
        if total > 0 {
            self.cpu = 1.0 - idle.min(total) as f64 / total as f64;
        }
        Some(SysLoadPayload {
            supported: true,
            cpu: round2(self.cpu),
            memory: round2(memory),
        })
    }
}

pub fn descriptor() -> crate::domain::signal::descriptor::SignalDescriptor {
    crate::domain::signal::descriptor::SignalDescriptor {
        name: crate::domain::signal::name::SignalName::parse("sys.load").expect("tên hợp lệ"),
        permission_label: crate::domain::shared::localized::LocalizedText::Map {
            vi: Some("Biết máy đang bận tới đâu (CPU, bộ nhớ)".into()),
            en: Some("Know how busy the PC is (CPU, memory)".into()),
        },
        max_rate_hz: 2,
    }
}

#[cfg(windows)]
#[derive(Default)]
pub struct SysLoadProvider {
    ticker: super::ticker::Ticker,
}

#[cfg(windows)]
impl crate::application::ports::SignalProvider for SysLoadProvider {
    fn descriptor(&self) -> crate::domain::signal::descriptor::SignalDescriptor {
        descriptor()
    }

    fn start(&mut self, emit: crate::application::signal_registry::SignalEmitter) {
        use crate::infrastructure::win32::sys_load;
        let mut meter = LoadMeter::default();
        let mut last = super::on_change::OnChange::default();
        self.ticker
            .start("sys-load", std::time::Duration::from_secs(1), move || {
                if let Some(p) = meter.sample(sys_load::cpu_times(), sys_load::memory_used()) {
                    last.offer(p, |p| emit.send(p));
                }
            });
    }

    fn stop(&mut self) {
        self.ticker.stop();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(idle: u64, total: u64) -> Option<CpuTimes> {
        Some(CpuTimes { idle, total })
    }

    #[test]
    fn load_is_the_difference_between_two_readings() {
        let mut m = LoadMeter::default();
        assert_eq!(m.sample(at(900, 1000), Some(0.5)), None);
        let p = m.sample(at(975, 1100), Some(0.456)).unwrap();
        assert_eq!((p.supported, p.cpu, p.memory), (true, 0.25, 0.46));
        assert_eq!(m.sample(at(975, 1200), Some(0.4)).unwrap().cpu, 1.0);
        assert_eq!(m.sample(at(1075, 1300), Some(0.4)).unwrap().cpu, 0.0);
    }

    #[test]
    fn load_keeps_last_value_when_clock_did_not_move_and_never_leaves_range() {
        let mut m = LoadMeter::default();
        m.sample(at(0, 0), Some(0.0));
        assert_eq!(m.sample(at(50, 100), Some(2.0)).unwrap().cpu, 0.5);
        let same = m.sample(at(50, 100), Some(2.0)).unwrap();
        assert_eq!((same.cpu, same.memory), (0.5, 1.0));
        // Số lùi (đọc lỗi): không tràn, không âm.
        let p = m.sample(at(10, 20), Some(-1.0)).unwrap();
        assert_eq!((p.cpu, p.memory), (0.5, 0.0));
    }

    #[test]
    fn load_says_unsupported_then_recovers() {
        let mut m = LoadMeter::default();
        assert!(!m.sample(None, Some(0.5)).unwrap().supported);
        assert_eq!(m.sample(at(1, 2), Some(0.5)), None);
        assert!(!m.sample(at(1, 2), None).unwrap().supported);
        assert_eq!(m.sample(at(1, 2), Some(0.5)), None);
        assert!(m.sample(at(2, 4), Some(0.5)).unwrap().supported);
    }
}
