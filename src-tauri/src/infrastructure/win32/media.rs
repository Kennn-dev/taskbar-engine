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

/// Chờ một thao tác của app nhạc tối đa chừng này: app treo không được giữ thread mãi.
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
    ($op:expr) => {{
        let op = $op?;
        let deadline = Instant::now() + TIMEOUT;
        loop {
            match op.Status()?.0 {
                0 if Instant::now() < deadline => std::thread::sleep(STEP),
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
    fn session(&mut self) -> Result<Option<Session>> {
        if self.manager.is_none() {
            self.manager = Some(wait!(Manager::RequestAsync())?);
        }
        // Không có app nhạc nào thì Windows trả con trỏ rỗng, `windows` coi là lỗi rỗng.
        Ok(self
            .manager
            .as_ref()
            .and_then(|m| m.GetCurrentSession().ok()))
    }

    fn try_read(&mut self) -> Result<Option<RawMedia>> {
        let Some(s) = self.session()? else {
            return Ok(None);
        };
        let info = s.GetPlaybackInfo()?;
        let controls = info.Controls()?;
        let props = wait!(s.TryGetMediaPropertiesAsync())?;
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
        let s = self.session()?.ok_or_else(|| error("không có app nhạc"))?;
        let props = wait!(s.TryGetMediaPropertiesAsync())?;
        let stream = wait!(props.Thumbnail()?.OpenReadAsync())?;
        let size = stream.Size()?;
        if size == 0 || size > MAX_COVER as u64 {
            return Err(error("ảnh bìa rỗng hoặc quá lớn"));
        }
        let reader = DataReader::CreateDataReader(&stream)?;
        let got = wait!(reader.LoadAsync(size as u32))?;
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
    fn send(action: MediaAction) -> Result<bool> {
        let Some(s) = SystemMedia::default().session()? else {
            return Ok(false);
        };
        match action {
            MediaAction::Toggle => wait!(s.TryTogglePlayPauseAsync()),
            MediaAction::Play => wait!(s.TryPlayAsync()),
            MediaAction::Pause => wait!(s.TryPauseAsync()),
            MediaAction::Next => wait!(s.TrySkipNextAsync()),
            MediaAction::Previous => wait!(s.TrySkipPreviousAsync()),
        }
    }
}

impl MediaController for SystemMediaController {
    fn control(&self, action: MediaAction) -> std::result::Result<bool, AppError> {
        Self::send(action).map_err(|e| AppError::with(AppErrorCode::Io, e.to_string()))
    }
}
