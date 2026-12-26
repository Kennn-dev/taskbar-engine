//! Đọc và điều khiển app nhạc đang phát, qua đúng nguồn mà bảng điều khiển nhạc của Windows
//! dùng (Global System Media Transport Controls).

use std::time::{Duration, Instant};

use windows::core::{Error, Result, HRESULT, HSTRING};
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession as Session,
    GlobalSystemMediaTransportControlsSessionManager as Manager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
};
use windows::Storage::Streams::DataReader;

use crate::application::errors::{AppError, AppErrorCode};
use crate::application::ports::{MediaAction, MediaController};
use crate::infrastructure::signals::now_playing::{MediaSource, RawMedia, RawStatus, MAX_COVER};

/// Một lượt đọc hay một lệnh chờ app nhạc tối đa chừng này (chung cho mọi bước): app treo không
/// được giữ thread mãi.
const TIMEOUT: Duration = Duration::from_secs(1);
const STEP: Duration = Duration::from_millis(5);
/// Từ 1601 (mốc của `DateTime`) tới 1970, mili giây.
const EPOCH_MS: i64 = 11_644_473_600_000;

fn error(text: &str) -> Error {
    // E_FAIL
    Error::new(HRESULT(0x8000_4005_u32 as i32), text)
}

/// Chờ thao tác WinRT xong, có hạn. Macro vì kiểu `IAsyncOperation` nằm ở crate không khai báo
/// trực tiếp.
macro_rules! wait {
    ($deadline:expr, $op:expr) => {{
        let op = $op?;
        loop {
            match op.Status()?.0 {
                0 if Instant::now() < $deadline => std::thread::sleep(STEP),
                0 => {
                    let _ = op.Cancel();
                    break Err(error("app nhạc không trả lời kịp"));
                }
                // Xong, hủy hay lỗi: `GetResults` trả đúng giá trị hoặc lỗi tương ứng.
                _ => break op.GetResults(),
            }
        }
    }};
}

fn text(s: Result<HSTRING>) -> Option<String> {
    s.ok()
        .map(|s| s.to_string_lossy())
        .filter(|s| !s.trim().is_empty())
}

/// Nguồn thật cho tín hiệu `media.nowPlaying`. Giữ bộ quản lý phiên giữa các lần đọc.
#[derive(Default)]
pub struct SystemMedia {
    manager: Option<Manager>,
}

impl SystemMedia {
    fn session(&mut self, deadline: Instant) -> Result<Option<Session>> {
        if self.manager.is_none() {
            self.manager = Some(wait!(deadline, Manager::RequestAsync())?);
        }
        let Some(manager) = &self.manager else {
            return Ok(None);
        };
        match manager.GetCurrentSession() {
            Ok(s) => Ok(Some(s)),
            // Không có app nhạc nào: Windows trả con trỏ rỗng, `windows` coi là lỗi mang mã S_OK.
            Err(e) if e.code().is_ok() => Ok(None),
            Err(e) => Err(e),
        }
    }

    fn try_read(&mut self) -> Result<Option<RawMedia>> {
        let deadline = Instant::now() + TIMEOUT;
        let Some(s) = self.session(deadline)? else {
            return Ok(None);
        };
        let info = s.GetPlaybackInfo()?;
        let controls = info.Controls()?;
        let props = wait!(deadline, s.TryGetMediaPropertiesAsync())?;
        let time = s.GetTimelineProperties().ok();
        let secs = |t: Result<windows::Foundation::TimeSpan>| {
            t.ok().map(|t| t.Duration as f64 / 10_000_000.0)
        };
        let start = time
            .as_ref()
            .and_then(|t| secs(t.StartTime()))
            .unwrap_or(0.0);
        Ok(Some(RawMedia {
            status: match info.PlaybackStatus()? {
                Status::Playing => RawStatus::Playing,
                Status::Paused => RawStatus::Paused,
                Status::Changing | Status::Opened => RawStatus::Changing,
                _ => RawStatus::Stopped,
            },
            title: text(props.Title()),
            artist: text(props.Artist()),
            album: text(props.AlbumTitle()),
            position: time
                .as_ref()
                .and_then(|t| secs(t.Position()))
                .map(|p| p - start),
            duration: time
                .as_ref()
                .and_then(|t| secs(t.EndTime()))
                .map(|e| e - start),
            position_at: time
                .as_ref()
                .and_then(|t| t.LastUpdatedTime().ok())
                .map(|t| t.UniversalTime / 10_000 - EPOCH_MS),
            can_toggle: controls.IsPlayPauseToggleEnabled().unwrap_or(false)
                || controls.IsPlayEnabled().unwrap_or(false)
                || controls.IsPauseEnabled().unwrap_or(false),
            can_next: controls.IsNextEnabled().unwrap_or(false),
            can_previous: controls.IsPreviousEnabled().unwrap_or(false),
        }))
    }

    fn try_cover(&mut self) -> Result<Vec<u8>> {
        let deadline = Instant::now() + TIMEOUT;
        let s = self
            .session(deadline)?
            .ok_or_else(|| error("không có app nhạc"))?;
        let props = wait!(deadline, s.TryGetMediaPropertiesAsync())?;
        let stream = wait!(deadline, props.Thumbnail()?.OpenReadAsync())?;
        let size = stream.Size()?;
        if size == 0 || size > MAX_COVER as u64 {
            return Err(error("ảnh bìa rỗng hoặc quá lớn"));
        }
        let reader = DataReader::CreateDataReader(&stream)?;
        let got = wait!(deadline, reader.LoadAsync(size as u32))?;
        let mut bytes = vec![0; got as usize];
        reader.ReadBytes(&mut bytes)?;
        Ok(bytes)
    }
}

impl MediaSource for SystemMedia {
    fn read(&mut self) -> std::result::Result<Option<RawMedia>, String> {
        self.try_read().map_err(|e| {
            // Dịch vụ nhạc của Windows khởi động lại: lần sau hỏi lại từ đầu.
            self.manager = None;
            e.to_string()
        })
    }
    fn cover(&mut self) -> Option<Vec<u8>> {
        self.try_cover()
            .map_err(|e| tracing::debug!(error = %e, "chưa có ảnh bìa"))
            .ok()
    }
}

/// Lệnh cho app nhạc (`media.control`). Mỗi lần gọi hỏi lại app nào đang phát.
pub struct SystemMediaController;

impl SystemMediaController {
    /// App chỉ có nút Phát hoặc Dừng riêng thì `toggle` đổi thành nút hợp với lúc này.
    fn supported(s: &Session, action: MediaAction) -> Result<MediaAction> {
        let info = s.GetPlaybackInfo()?;
        if action != MediaAction::Toggle || info.Controls()?.IsPlayPauseToggleEnabled()? {
            return Ok(action);
        }
        Ok(match info.PlaybackStatus()? {
            Status::Playing => MediaAction::Pause,
            _ => MediaAction::Play,
        })
    }

    fn send(action: MediaAction) -> Result<bool> {
        let deadline = Instant::now() + TIMEOUT;
        let Some(s) = SystemMedia::default().session(deadline)? else {
            return Ok(false);
        };
        match Self::supported(&s, action)? {
            MediaAction::Toggle => wait!(deadline, s.TryTogglePlayPauseAsync()),
            MediaAction::Play => wait!(deadline, s.TryPlayAsync()),
            MediaAction::Pause => wait!(deadline, s.TryPauseAsync()),
            MediaAction::Next => wait!(deadline, s.TrySkipNextAsync()),
            MediaAction::Previous => wait!(deadline, s.TrySkipPreviousAsync()),
        }
    }
}

impl MediaController for SystemMediaController {
    fn control(&self, action: MediaAction) -> std::result::Result<bool, AppError> {
        Self::send(action).map_err(|e| AppError::with(AppErrorCode::Io, e.to_string()))
    }
}
