//! Đồng hồ thật cho port `Clock`.

use std::sync::OnceLock;
use std::time::Instant;

use crate::application::ports::Clock;

/// Mili giây kể từ lần đọc đầu tiên. Đồng hồ đơn điệu: người dùng hay NTP chỉnh giờ hệ
/// thống không làm nó lùi (nếu lùi, throttle sẽ chặn tín hiệu tới khi đuổi kịp giờ cũ).
pub struct SystemClock;

impl Clock for SystemClock {
    fn now_ms(&self) -> u64 {
        static START: OnceLock<Instant> = OnceLock::new();
        START.get_or_init(Instant::now).elapsed().as_millis() as u64
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clock_counts_from_app_start_not_wall_time() {
        let a = SystemClock.now_ms();
        std::thread::sleep(std::time::Duration::from_millis(20));
        let b = SystemClock.now_ms();
        assert!(b >= a + 20);
        assert!(b < 86_400_000, "không phải giờ hệ thống: {b}");
    }
}
