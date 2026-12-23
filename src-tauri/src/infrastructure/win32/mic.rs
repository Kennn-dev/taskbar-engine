//! Đọc trạng thái micro qua Core Audio, **không mở luồng thu nào**: danh sách phiên thu
//! (`IAudioSessionControl::GetState`) và đồng hồ đo mức của thiết bị (`IAudioMeterInformation`).

use windows::core::Result;
use windows::Win32::Media::Audio::Endpoints::IAudioMeterInformation;
use windows::Win32::Media::Audio::{
    eCapture, AudioSessionStateActive, IAudioSessionManager2, IMMDevice, IMMDeviceEnumerator,
    MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
};

/// COM của thread hiện tại, trả lại khi drop.
struct Com;

impl Com {
    fn init() -> Option<Self> {
        // SAFETY: không truyền con trỏ; mỗi lần thành công được trả bằng đúng một
        // CoUninitialize trong Drop, trên cùng thread (`CaptureMeters` không `Send`).
        let hr = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
        match hr.ok() {
            Ok(()) => Some(Self),
            Err(e) => {
                tracing::warn!(error = %e, "không khởi tạo được COM cho micro");
                None
            }
        }
    }
}

impl Drop for Com {
    fn drop(&mut self) {
        // SAFETY: cặp với CoInitializeEx đã thành công ở `init`.
        unsafe { CoUninitialize() }
    }
}

struct Endpoint {
    sessions: IAudioSessionManager2,
    meter: IAudioMeterInformation,
    /// Có phiên đang thu ở lần kiểm gần nhất.
    in_use: bool,
}

impl Endpoint {
    fn open(device: &IMMDevice) -> Result<Self> {
        // SAFETY: `device` là đối tượng COM sống; Activate chỉ tạo đối tượng điều khiển,
        // không mở luồng âm thanh.
        unsafe {
            Ok(Self {
                sessions: device.Activate(CLSCTX_ALL, None)?,
                meter: device.Activate(CLSCTX_ALL, None)?,
                in_use: false,
            })
        }
    }

    fn has_active_session(&self) -> Result<bool> {
        // SAFETY: các đối tượng COM đều do `self` hoặc biến cục bộ giữ; chỉ số luôn < count.
        unsafe {
            let list = self.sessions.GetSessionEnumerator()?;
            for i in 0..list.GetCount()? {
                // Một phiên vừa kết thúc có thể báo lỗi: bỏ qua, phiên khác vẫn có thể đang thu.
                let state = list.GetSession(i).and_then(|s| s.GetState());
                if state.is_ok_and(|s| s == AudioSessionStateActive) {
                    return Ok(true);
                }
            }
        }
        Ok(false)
    }
}

/// Mọi micro đang bật. Phải tạo và dùng trên cùng một thread.
pub struct CaptureMeters {
    // Thứ tự trường là thứ tự drop: nhả đối tượng COM trước, đóng COM sau cùng.
    endpoints: Vec<Endpoint>,
    enumerator: Option<IMMDeviceEnumerator>,
    com: Option<Com>,
}

impl CaptureMeters {
    pub fn new() -> Self {
        Self {
            endpoints: Vec::new(),
            enumerator: None,
            com: Com::init(),
        }
    }

    fn enumerate(&mut self) -> Result<Vec<Endpoint>> {
        if self.enumerator.is_none() {
            // SAFETY: COM đã khởi tạo trên thread này (`refresh_devices` kiểm trước).
            self.enumerator =
                Some(unsafe { CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)? });
        }
        let Some(enumerator) = &self.enumerator else {
            return Ok(Vec::new());
        };
        let mut found = Vec::new();
        // SAFETY: `enumerator` và `devices` còn sống suốt vòng lặp; chỉ số luôn < count.
        unsafe {
            let devices = enumerator.EnumAudioEndpoints(eCapture, DEVICE_STATE_ACTIVE)?;
            for i in 0..devices.GetCount()? {
                // Một thiết bị vừa rút hay không cho mở thì bỏ qua, các thiết bị khác vẫn dùng.
                match devices.Item(i).and_then(|d| Endpoint::open(&d)) {
                    Ok(e) => found.push(e),
                    Err(e) => tracing::debug!(error = %e, "bỏ qua một micro không mở được"),
                }
            }
        }
        Ok(found)
    }

    /// Liệt kê lại micro; `true` nếu đọc được ít nhất một cái.
    pub fn refresh_devices(&mut self) -> bool {
        if self.com.is_none() {
            return false;
        }
        self.endpoints = self.enumerate().unwrap_or_else(|e| {
            tracing::debug!(error = %e, "không liệt kê được micro");
            // Dịch vụ âm thanh khởi động lại: lần sau tạo lại từ đầu.
            self.enumerator = None;
            Vec::new()
        });
        !self.endpoints.is_empty()
    }

    /// Cập nhật micro nào đang được thu; `true` nếu có ít nhất một.
    pub fn refresh_sessions(&mut self) -> bool {
        for e in &mut self.endpoints {
            e.in_use = e.has_active_session().unwrap_or_else(|err| {
                tracing::debug!(error = %err, "không đọc được phiên thu");
                false
            });
        }
        self.endpoints.iter().any(|e| e.in_use)
    }

    /// Đỉnh lớn nhất của các micro đang được thu.
    pub fn peak(&self) -> f32 {
        self.endpoints
            .iter()
            .filter(|e| e.in_use)
            // SAFETY: `meter` do `e` giữ; hàm chỉ đọc một số thực.
            .map(|e| unsafe { e.meter.GetPeakValue() }.unwrap_or(0.0))
            .fold(0.0, f32::max)
    }
}

impl Default for CaptureMeters {
    fn default() -> Self {
        Self::new()
    }
}
