//! Tín hiệu `media.nowPlaying` (spec mục 5): bài đang phát ở app nhạc hay trình duyệt.
//!
//! Phần đọc Windows ở `infrastructure/win32/media.rs`. Ở đây là phần quyết định (code thuần):
//! khi nào hỏi ảnh bìa, và thay đổi nào đáng gửi.

use std::time::Duration;

use serde::Serialize;

use crate::application::data_url::data_url;

/// Nhịp hỏi app nhạc.
pub const POLL_EVERY: Duration = Duration::from_millis(500);
/// Ảnh bìa lớn hơn mức này thì bỏ: mỗi lần đổi trạng thái nó được gửi lại cho plugin.
pub const MAX_COVER: usize = 1024 * 1024;
/// App nhạc báo tên bài trước, ảnh sau, và lúc đầu có khi còn là ảnh của bài cũ. Hỏi lại ở các
/// mốc này (mili giây sau khi đổi bài).
const COVER_AT_MS: [i64; 5] = [0, 1_000, 2_500, 5_000, 10_000];
/// Vị trí lệch quá mức này so với dự tính thì coi là người dùng vừa tua.
const SEEK_SECS: f64 = 1.5;
/// Lỗi liên tiếp chừng này lượt mới báo `supported: false`. App vừa đóng hay trả lời chậm một
/// lượt thì giữ gói cũ, để hình không chớp.
const FAILURES: u32 = 3;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub enum PlayStatus {
    Playing,
    Paused,
    Stopped,
}

#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct NowPlayingPayload {
    pub supported: bool,
    pub status: PlayStatus,
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    /// URL `data:` của ảnh bìa.
    pub cover: Option<String>,
    /// Giây, đúng tại `updated_at`.
    #[specta(type = Option<specta_typescript::Number>)]
    pub position: Option<f64>,
    #[specta(type = Option<specta_typescript::Number>)]
    pub duration: Option<f64>,
    /// Mili giây Unix.
    #[specta(type = specta_typescript::Number)]
    pub updated_at: i64,
    pub can_toggle: bool,
    pub can_next: bool,
    pub can_previous: bool,
}

impl NowPlayingPayload {
    fn nothing(supported: bool, now_ms: i64) -> Self {
        Self {
            supported,
            status: PlayStatus::Stopped,
            title: None,
            artist: None,
            album: None,
            cover: None,
            position: None,
            duration: None,
            updated_at: now_ms,
            can_toggle: false,
            can_next: false,
            can_previous: false,
        }
    }

    fn position_at(&self, ms: i64) -> Option<f64> {
        let run = match self.status {
            PlayStatus::Playing => (ms - self.updated_at) as f64 / 1000.0,
            _ => 0.0,
        };
        // Hết bài thì đứng ở cuối, không trôi tiếp.
        self.position
            .map(|p| (p + run).min(self.duration.unwrap_or(f64::MAX)))
    }

    /// Plugin có thấy khác gì so với gói `sent` không. Vị trí tự trôi theo thời gian thì không.
    fn differs_from(&self, sent: &Self) -> bool {
        let moved = match (
            self.position_at(self.updated_at),
            sent.position_at(self.updated_at),
        ) {
            (Some(a), Some(b)) => (a - b).abs() > SEEK_SECS,
            (a, b) => a.is_some() != b.is_some(),
        };
        let same_rest = Self {
            position: sent.position,
            updated_at: sent.updated_at,
            ..self.clone()
        } == *sent;
        moved || !same_rest
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RawStatus {
    Playing,
    Paused,
    Stopped,
    /// Đang đổi bài: giữ trạng thái trước đó, để hình không chớp.
    Changing,
}

/// Những gì app nhạc nói, chưa xử lý.
#[derive(Debug, Clone, PartialEq)]
pub struct RawMedia {
    pub status: RawStatus,
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub position: Option<f64>,
    pub duration: Option<f64>,
    /// Lúc app nhạc cập nhật `position`, mili giây Unix.
    pub position_at: Option<i64>,
    pub can_toggle: bool,
    pub can_next: bool,
    pub can_previous: bool,
}

/// Nguồn đọc nhạc. Bản thật gọi Windows, bản giả dùng trong test.
pub trait MediaSource {
    /// `Ok(None)`: không có app nào phát. `Err`: máy không cho đọc lúc này.
    fn read(&mut self) -> Result<Option<RawMedia>, String>;
    /// Ảnh bìa của bài đang phát. Chưa có, hoặc lớn hơn `MAX_COVER`, thì `None`.
    fn cover(&mut self) -> Option<Vec<u8>>;
}

/// Loại ảnh theo mấy byte đầu. Không phải ảnh trình duyệt vẽ được thì `None`.
fn image_mime(b: &[u8]) -> Option<&'static str> {
    if b.starts_with(b"\xff\xd8\xff") {
        Some("image/jpeg")
    } else if b.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some("image/png")
    } else if b.starts_with(b"GIF8") {
        Some("image/gif")
    } else if b.starts_with(b"BM") {
        Some("image/bmp")
    } else if b.len() > 12 && b.starts_with(b"RIFF") && &b[8..12] == b"WEBP" {
        Some("image/webp")
    } else {
        None
    }
}

type Track = (Option<String>, Option<String>, Option<String>);

#[derive(Debug, Default)]
pub struct NowPlayingPoller {
    track: Option<Track>,
    changed_at: i64,
    cover_reads: usize,
    cover: Option<String>,
    status: Option<PlayStatus>,
    /// Vị trí thô, trạng thái, và lúc thấy cặp đó lần đầu.
    anchor: Option<(Option<f64>, PlayStatus, i64)>,
    failures: u32,
    sent: Option<NowPlayingPayload>,
}

impl NowPlayingPoller {
    /// Đọc một lượt và gửi nếu có gì đổi. `send` trả `false` thì coi như chưa gửi.
    pub fn poll(
        &mut self,
        now_ms: i64,
        source: &mut impl MediaSource,
        send: impl FnOnce(&NowPlayingPayload) -> bool,
    ) {
        let raw = source.read();
        self.failures = if raw.is_ok() { 0 } else { self.failures + 1 };
        if self.sent.is_some() && (1..FAILURES).contains(&self.failures) {
            return;
        }
        let next = self.build(now_ms, raw, source);
        if self.sent.as_ref().is_none_or(|s| next.differs_from(s)) && send(&next) {
            self.sent = Some(next);
        }
    }

    fn build(
        &mut self,
        now_ms: i64,
        raw: Result<Option<RawMedia>, String>,
        source: &mut impl MediaSource,
    ) -> NowPlayingPayload {
        let raw = match raw {
            Ok(r) => r,
            Err(e) => {
                tracing::debug!(error = %e, "không đọc được bài đang phát");
                self.forget();
                return NowPlayingPayload::nothing(false, now_ms);
            }
        };
        let Some(raw) = raw else {
            self.forget();
            return NowPlayingPayload::nothing(true, now_ms);
        };
        let status = match raw.status {
            RawStatus::Playing => PlayStatus::Playing,
            RawStatus::Paused => PlayStatus::Paused,
            RawStatus::Stopped => PlayStatus::Stopped,
            RawStatus::Changing => self.status.unwrap_or(PlayStatus::Paused),
        };
        if status == PlayStatus::Stopped {
            self.forget();
            return NowPlayingPayload::nothing(true, now_ms);
        }
        self.status = Some(status);
        self.follow_cover(now_ms, &raw, source);
        let duration = raw.duration.filter(|d| d.is_finite() && *d > 0.0);
        let first_seen = match self.anchor {
            Some((p, s, at)) if p == raw.position && s == status => at,
            _ => now_ms,
        };
        self.anchor = Some((raw.position, status, first_seen));
        // Mốc thời gian vô lý (app không điền, đồng hồ lệch): tính từ lúc vị trí này xuất hiện.
        let read_at = raw
            .position_at
            .filter(|t| (0..=24 * 3_600_000).contains(&(now_ms - t)))
            .unwrap_or(first_seen);
        let position = duration.and(raw.position).map(|p| {
            let run = match status {
                PlayStatus::Playing => (now_ms - read_at) as f64 / 1000.0,
                _ => 0.0,
            };
            (p + run).clamp(0.0, duration.unwrap_or(f64::MAX))
        });
        NowPlayingPayload {
            supported: true,
            status,
            title: raw.title,
            artist: raw.artist,
            album: raw.album,
            cover: self.cover.clone(),
            position,
            duration,
            updated_at: now_ms,
            can_toggle: raw.can_toggle,
            can_next: raw.can_next,
            can_previous: raw.can_previous,
        }
    }

    fn forget(&mut self) {
        self.track = None;
        self.cover = None;
        self.status = None;
        self.anchor = None;
    }

    fn follow_cover(&mut self, now_ms: i64, raw: &RawMedia, source: &mut impl MediaSource) {
        let track = (raw.title.clone(), raw.artist.clone(), raw.album.clone());
        if self.track.as_ref() != Some(&track) {
            self.track = Some(track);
            self.changed_at = now_ms;
            self.cover_reads = 0;
            self.cover = None;
            self.anchor = None;
        }
        let due = COVER_AT_MS
            .get(self.cover_reads)
            .is_some_and(|at| now_ms - self.changed_at >= *at);
        if !due {
            return;
        }
        self.cover_reads += 1;
        // Lần này chưa đọc được thì giữ ảnh đã có.
        if let Some(bytes) = source.cover().filter(|b| b.len() <= MAX_COVER) {
            if let Some(mime) = image_mime(&bytes) {
                self.cover = Some(data_url(mime, &bytes));
            }
        }
    }
}

pub fn descriptor() -> crate::domain::signal::descriptor::SignalDescriptor {
    crate::domain::signal::descriptor::SignalDescriptor {
        name: crate::domain::signal::name::SignalName::parse("media.nowPlaying")
            .expect("tên hợp lệ"),
        permission_label: crate::domain::shared::localized::LocalizedText::Map {
            vi: Some("Biết bạn đang nghe hay xem gì (tên, nghệ sĩ, ảnh bìa)".into()),
            en: Some("Know what you are playing (title, artist, cover)".into()),
        },
        max_rate_hz: 4,
    }
}

#[cfg(windows)]
#[derive(Default)]
pub struct NowPlayingProvider {
    ticker: super::ticker::Ticker,
}

#[cfg(windows)]
impl crate::application::ports::SignalProvider for NowPlayingProvider {
    fn descriptor(&self) -> crate::domain::signal::descriptor::SignalDescriptor {
        descriptor()
    }

    fn start(&mut self, emit: crate::application::signal_registry::SignalEmitter) {
        let mut source = crate::infrastructure::win32::media::SystemMedia::default();
        let mut poller = NowPlayingPoller::default();
        self.ticker.start("now-playing", POLL_EVERY, move || {
            // Plugin so với `Date.now()`, nên dùng giờ thật chứ không dùng đồng hồ đơn điệu.
            let now = chrono::Utc::now().timestamp_millis();
            poller.poll(now, &mut source, |p| emit.send(p));
        });
    }

    fn stop(&mut self) {
        self.ticker.stop();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const T0: i64 = 1_800_000_000_000;
    const JPEG: &[u8] = b"\xff\xd8\xff\xe0abc";

    struct Fake {
        media: Result<Option<RawMedia>, String>,
        cover: Option<Vec<u8>>,
        cover_calls: u32,
    }
    impl MediaSource for Fake {
        fn read(&mut self) -> Result<Option<RawMedia>, String> {
            self.media.clone()
        }
        fn cover(&mut self) -> Option<Vec<u8>> {
            self.cover_calls += 1;
            self.cover.clone()
        }
    }

    fn song(title: &str) -> RawMedia {
        RawMedia {
            status: RawStatus::Playing,
            title: Some(title.into()),
            artist: Some("Trịnh".into()),
            album: None,
            position: Some(10.0),
            duration: Some(200.0),
            position_at: Some(T0),
            can_toggle: true,
            can_next: true,
            can_previous: false,
        }
    }
    fn playing(title: &str) -> Fake {
        Fake {
            media: Ok(Some(song(title))),
            cover: None,
            cover_calls: 0,
        }
    }
    impl Fake {
        fn song(&mut self) -> &mut RawMedia {
            self.media.as_mut().unwrap().as_mut().unwrap()
        }
    }

    /// Gửi được gì ở lượt này.
    fn poll(p: &mut NowPlayingPoller, at: i64, f: &mut Fake) -> Option<NowPlayingPayload> {
        let mut out = None;
        p.poll(T0 + at, f, |x| {
            out = Some(x.clone());
            true
        });
        out
    }

    #[test]
    fn now_playing_sends_once_while_the_song_just_plays_on() {
        let (mut p, mut f) = (NowPlayingPoller::default(), playing("A"));
        let first = poll(&mut p, 2_000, &mut f).unwrap();
        // App báo vị trí lúc T0; gói gửi đi đã tính tới lúc gửi.
        assert_eq!((first.position, first.updated_at), (Some(12.0), T0 + 2_000));
        for at in (2_500..60_000).step_by(500) {
            assert_eq!(poll(&mut p, at, &mut f), None, "{at}");
        }
    }

    #[test]
    fn now_playing_reports_seek_pause_and_resume() {
        let (mut p, mut f) = (NowPlayingPoller::default(), playing("A"));
        poll(&mut p, 0, &mut f);
        f.song().position = Some(100.0);
        f.song().position_at = Some(T0 + 1_000);
        assert_eq!(poll(&mut p, 1_000, &mut f).unwrap().position, Some(100.0));
        f.song().status = RawStatus::Paused;
        f.song().position = Some(101.0);
        let paused = poll(&mut p, 2_000, &mut f).unwrap();
        assert_eq!(
            (paused.status, paused.position),
            (PlayStatus::Paused, Some(101.0))
        );
        assert_eq!(
            poll(&mut p, 50_000, &mut f),
            None,
            "dừng thì vị trí đứng yên"
        );
        f.song().status = RawStatus::Playing;
        f.song().position_at = Some(T0 + 60_000);
        assert_eq!(
            poll(&mut p, 60_000, &mut f).unwrap().status,
            PlayStatus::Playing
        );
    }

    #[test]
    fn now_playing_cover_arrives_late_and_replaces_the_old_one() {
        let (mut p, mut f) = (NowPlayingPoller::default(), playing("A"));
        assert_eq!(poll(&mut p, 0, &mut f).unwrap().cover, None);
        assert_eq!(poll(&mut p, 500, &mut f), None);
        f.cover = Some(JPEG.to_vec());
        let with = poll(&mut p, 1_000, &mut f).unwrap().cover.unwrap();
        assert!(with.starts_with("data:image/jpeg;base64,"), "{with}");
        // Đổi bài: lúc đầu app còn trả ảnh cũ, rồi mới có ảnh đúng.
        f.song().title = Some("B".into());
        f.cover_calls = 0;
        assert_eq!(poll(&mut p, 20_000, &mut f).unwrap().cover, Some(with));
        f.cover = Some(b"\x89PNG\r\n\x1a\nnew".to_vec());
        let new = poll(&mut p, 21_000, &mut f).unwrap().cover.unwrap();
        assert!(new.starts_with("data:image/png"));
        f.cover = None;
        for at in (21_500..80_000).step_by(500) {
            assert_eq!(poll(&mut p, at, &mut f), None, "không mất ảnh đã có");
        }
        assert_eq!(f.cover_calls, 5, "chỉ hỏi ảnh vài lần mỗi bài");
    }

    #[test]
    fn now_playing_ignores_covers_that_are_too_big_or_not_images() {
        for bad in [b"<svg onload=x>".to_vec(), {
            let mut v = JPEG.to_vec();
            v.resize(MAX_COVER + 1, 0);
            v
        }] {
            let (mut p, mut f) = (NowPlayingPoller::default(), playing("A"));
            f.cover = Some(bad);
            assert_eq!(poll(&mut p, 0, &mut f).unwrap().cover, None);
        }
    }

    #[test]
    fn now_playing_changing_keeps_status_and_stopped_clears_everything() {
        let (mut p, mut f) = (NowPlayingPoller::default(), playing("A"));
        poll(&mut p, 0, &mut f);
        f.song().status = RawStatus::Changing;
        assert_eq!(poll(&mut p, 500, &mut f), None);
        f.song().status = RawStatus::Stopped;
        let off = poll(&mut p, 1_000, &mut f).unwrap();
        assert_eq!(off, NowPlayingPayload::nothing(true, T0 + 1_000));
        f.media = Ok(None);
        assert_eq!(poll(&mut p, 1_500, &mut f), None);
        f.media = Err("x".into());
        // Lỗi một hai lượt thì giữ gói cũ; lỗi mãi mới báo.
        assert_eq!(poll(&mut p, 2_000, &mut f), None);
        assert_eq!(poll(&mut p, 2_500, &mut f), None);
        assert!(!poll(&mut p, 3_000, &mut f).unwrap().supported);
        f.media = Ok(Some(song("A")));
        assert!(poll(&mut p, 3_500, &mut f).unwrap().supported);
        f.media = Err("x".into());
        assert_eq!(poll(&mut p, 4_000, &mut f), None);
        let mut fresh = NowPlayingPoller::default();
        assert!(!poll(&mut fresh, 0, &mut f).unwrap().supported);
    }

    #[test]
    fn now_playing_without_a_timeline_has_no_position() {
        let (mut p, mut f) = (NowPlayingPoller::default(), playing("A"));
        f.song().duration = Some(0.0);
        let x = poll(&mut p, 0, &mut f).unwrap();
        assert_eq!((x.position, x.duration), (None, None));
        // Mốc cập nhật vô lý (năm 1601) không làm vị trí nhảy tới cuối bài.
        let mut p = NowPlayingPoller::default();
        f.song().duration = Some(200.0);
        f.song().position_at = Some(-11_644_473_600_000);
        assert_eq!(poll(&mut p, 500, &mut f).unwrap().position, Some(10.0));
        for at in (1_000..60_000).step_by(500) {
            assert_eq!(
                poll(&mut p, at, &mut f),
                None,
                "{at}: không gửi lại mỗi giây"
            );
        }
        f.song().position = Some(90.0);
        assert_eq!(poll(&mut p, 60_000, &mut f).unwrap().position, Some(90.0));
    }

    #[test]
    fn now_playing_stays_quiet_when_the_song_loops_without_a_new_timestamp() {
        let (mut p, mut f) = (NowPlayingPoller::default(), playing("A"));
        assert!(poll(&mut p, 0, &mut f).is_some());
        for at in (500..400_000).step_by(500) {
            assert_eq!(poll(&mut p, at, &mut f), None, "{at}");
        }
    }

    #[test]
    fn now_playing_retries_a_throttled_packet() {
        let (mut p, mut f) = (NowPlayingPoller::default(), playing("A"));
        p.poll(T0, &mut f, |_| false);
        assert!(poll(&mut p, 500, &mut f).is_some());
    }

    #[test]
    fn now_playing_field_names_match_the_spec() {
        let v = serde_json::to_value(NowPlayingPayload::nothing(true, 5)).unwrap();
        assert_eq!(
            v,
            serde_json::json!({
                "supported": true, "status": "stopped", "title": null, "artist": null,
                "album": null, "cover": null, "position": null, "duration": null,
                "updatedAt": 5, "canToggle": false, "canNext": false, "canPrevious": false
            })
        );
    }
}
