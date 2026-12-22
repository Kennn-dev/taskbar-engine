//! Phần quyết định của vòng lặp âm thanh, tách khỏi cpal để test được: mẫu nào còn mới,
//! và khi nào phải mở lại stream.

use std::collections::VecDeque;
use std::time::{Duration, Instant};

use super::audio::FFT_SIZE;

/// Quá lâu không có mẫu mới thì coi là im lặng. WASAPI loopback không giao gói nào khi
/// không ai phát, nên đoạn nhạc cuối sẽ nằm lại mãi nếu không có hạn này.
pub const STALE_AFTER: Duration = Duration::from_millis(100);

/// Các mẫu mono gần nhất.
#[derive(Debug, Default)]
pub struct SampleBuffer {
    samples: VecDeque<f32>,
    last_push: Option<Instant>,
}

impl SampleBuffer {
    pub fn push(&mut self, now: Instant, mono: &[f32]) {
        if mono.is_empty() {
            return;
        }
        self.last_push = Some(now);
        self.samples.extend(mono);
        let extra = self.samples.len().saturating_sub(FFT_SIZE * 4);
        self.samples.drain(..extra);
    }

    pub fn clear(&mut self) {
        self.samples.clear();
        self.last_push = None;
    }

    /// Chép mẫu vào `out`. Mẫu đã cũ thì bỏ hết, `out` rỗng (khung im lặng).
    pub fn copy_fresh(&mut self, now: Instant, out: &mut Vec<f32>) {
        out.clear();
        let fresh = self
            .last_push
            .is_some_and(|t| now.saturating_duration_since(t) < STALE_AFTER);
        if fresh {
            out.extend(&self.samples);
        } else {
            self.clear();
        }
    }
}

/// Nhịp kiểm thiết bị mặc định.
pub const CHECK_EVERY: Duration = Duration::from_secs(2);
/// Giãn cách tối đa giữa hai lần thử mở một thiết bị đang mở không được.
pub const MAX_RETRY: Duration = Duration::from_secs(30);

/// Khi nào mở lại stream loopback. `I` là id thiết bị.
#[derive(Debug)]
pub struct ReopenPolicy<I> {
    /// Thiết bị của lần mở gần nhất (kể cả khi mở không được).
    device: Option<I>,
    open: bool,
    next_check: Instant,
    retry_at: Instant,
    retry_delay: Duration,
}

impl<I: PartialEq> ReopenPolicy<I> {
    pub fn new(now: Instant) -> Self {
        Self {
            device: None,
            open: false,
            next_check: now,
            retry_at: now,
            retry_delay: CHECK_EVERY,
        }
    }

    /// Tới lúc hỏi thiết bị mặc định chưa (hỏi cpal không rẻ, không hỏi mỗi khung).
    pub fn check_due(&mut self, now: Instant) -> bool {
        if now < self.next_check {
            return false;
        }
        self.next_check = now + CHECK_EVERY;
        true
    }

    /// `default`: thiết bị mặc định lúc này. `failed`: stream đang mở đã báo lỗi và chết
    /// (đổi định dạng, dịch vụ âm thanh khởi động lại: id thiết bị không đổi).
    pub fn should_reopen(&self, now: Instant, default: Option<&I>, failed: bool) -> bool {
        if self.device.as_ref() != default {
            return true;
        }
        if self.open {
            return failed;
        }
        // Chưa mở được: không có thiết bị thì chờ, có thì thử lại thưa dần.
        default.is_some() && now >= self.retry_at
    }

    /// Ghi kết quả một lần mở.
    pub fn attempted(&mut self, now: Instant, device: Option<I>, open: bool) {
        let same = self.device == device;
        self.retry_delay = if open || !same {
            CHECK_EVERY
        } else {
            (self.retry_delay * 2).min(MAX_RETRY)
        };
        self.retry_at = now + self.retry_delay;
        self.device = device;
        self.open = open;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const MS: Duration = Duration::from_millis(1);

    #[test]
    fn audio_samples_expire_when_nothing_plays() {
        let t0 = Instant::now();
        let mut b = SampleBuffer::default();
        let mut out = vec![9.0];
        b.copy_fresh(t0, &mut out);
        assert!(out.is_empty());
        b.push(t0, &[0.5; 2000]);
        b.copy_fresh(t0 + 99 * MS, &mut out);
        assert_eq!(out.len(), 2000);
        // Nhạc dừng, WASAPI không giao gói nào nữa: khung phải thành im lặng.
        b.copy_fresh(t0 + 100 * MS, &mut out);
        assert!(out.is_empty());
        assert!(super::super::audio::compute_frame(&out, 48_000).is_silent());
        // Phát lại: không trộn với đoạn cũ.
        b.push(t0 + 500 * MS, &[0.1; 10]);
        b.copy_fresh(t0 + 501 * MS, &mut out);
        assert_eq!(out, vec![0.1; 10]);
    }

    #[test]
    fn audio_empty_packets_do_not_keep_samples_alive() {
        let t0 = Instant::now();
        let mut b = SampleBuffer::default();
        let mut out = Vec::new();
        b.push(t0, &[0.5; 10]);
        b.push(t0 + 90 * MS, &[]);
        b.copy_fresh(t0 + 120 * MS, &mut out);
        assert!(out.is_empty());
    }

    #[test]
    fn audio_buffer_is_bounded() {
        let t0 = Instant::now();
        let mut b = SampleBuffer::default();
        for _ in 0..100 {
            b.push(t0, &[0.5; 1000]);
        }
        let mut out = Vec::new();
        b.copy_fresh(t0, &mut out);
        assert_eq!(out.len(), FFT_SIZE * 4);
    }

    #[test]
    fn audio_reopens_on_device_change_or_dead_stream() {
        let t0 = Instant::now();
        let mut p = ReopenPolicy::new(t0);
        assert!(p.should_reopen(t0, Some(&1), false), "lần đầu");
        p.attempted(t0, Some(1), true);
        assert!(!p.should_reopen(t0, Some(&1), false));
        assert!(p.should_reopen(t0, Some(&2), false), "đổi loa");
        assert!(p.should_reopen(t0, None, false), "rút hết thiết bị");
        assert!(
            p.should_reopen(t0, Some(&1), true),
            "stream chết, cùng thiết bị"
        );
    }

    #[test]
    fn audio_without_device_waits_quietly() {
        let t0 = Instant::now();
        let mut p = ReopenPolicy::<u8>::new(t0);
        assert!(!p.should_reopen(t0, None, false));
        p.attempted(t0, None, false);
        assert!(!p.should_reopen(t0 + MAX_RETRY * 2, None, false));
        assert!(p.should_reopen(t0, Some(&1), false), "cắm thiết bị vào");
    }

    #[test]
    fn audio_failed_open_backs_off() {
        let mut now = Instant::now();
        let mut p = ReopenPolicy::new(now);
        p.attempted(now, Some(1), false);
        let mut waits = Vec::new();
        for _ in 0..6 {
            let start = now;
            while !p.should_reopen(now, Some(&1), false) {
                now += Duration::from_secs(1);
            }
            waits.push((now - start).as_secs());
            p.attempted(now, Some(1), false);
        }
        assert_eq!(waits, vec![2, 4, 8, 16, 30, 30]);
        // Mở được rồi chết: thử lại ngay ở nhịp kiểm kế tiếp.
        p.attempted(now, Some(1), true);
        assert!(p.should_reopen(now, Some(&1), true));
    }

    #[test]
    fn audio_device_checked_every_two_seconds() {
        let t0 = Instant::now();
        let mut p = ReopenPolicy::<u8>::new(t0);
        assert!(p.check_due(t0));
        assert!(!p.check_due(t0 + 1999 * MS));
        assert!(p.check_due(t0 + 2000 * MS));
        assert!(!p.check_due(t0 + 2001 * MS));
    }
}
