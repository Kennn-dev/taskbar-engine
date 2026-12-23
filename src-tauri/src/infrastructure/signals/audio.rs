//! Tín hiệu `audio` (spec mục 5): `{ level, bands }`. `level` 0–1, `bands` 32 số 0–1 từ trầm
//! tới cao. Gửi ~60 Hz khi có âm thanh, và đúng một gói toàn 0 khi chuyển sang im lặng.
//!
//! Phần tính toán (`compute_frame`, `should_emit`) là hàm thuần, chạy được trên mọi máy.
//! Phần thu âm (cpal WASAPI loopback trên thiết bị output mặc định) chỉ có trên Windows.

use std::sync::OnceLock;

use realfft::num_complex::Complex32;
use realfft::{RealFftPlanner, RealToComplex};
use serde::Serialize;

pub const FFT_SIZE: usize = 1024;
pub const BAND_COUNT: usize = 32;
const MIN_HZ: f32 = 20.0;
const MAX_HZ: f32 = 16_000.0;
/// Dưới mức này coi là im lặng (0); 0 dB là toàn dải (sóng sin biên độ 1).
const FLOOR_DB: f32 = -70.0;

#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
pub struct AudioPayload {
    #[specta(type = specta_typescript::Number)]
    pub level: f32,
    #[specta(type = Vec<specta_typescript::Number>)]
    pub bands: [f32; BAND_COUNT],
}

impl AudioPayload {
    pub fn silent() -> Self {
        Self {
            level: 0.0,
            bands: [0.0; BAND_COUNT],
        }
    }

    pub fn is_silent(&self) -> bool {
        self.level == 0.0 && self.bands.iter().all(|b| *b == 0.0)
    }
}

/// Biên độ (tuyến tính, 1 = toàn dải) → 0..1 theo thang −70..0 dB.
pub(super) fn to_unit(amplitude: f32) -> f32 {
    if amplitude.is_nan() || amplitude <= 0.0 {
        return 0.0;
    }
    let db = 20.0 * amplitude.log10();
    ((db - FLOOR_DB) / -FLOOR_DB).clamp(0.0, 1.0)
}

fn fft() -> &'static std::sync::Arc<dyn RealToComplex<f32>> {
    static FFT: OnceLock<std::sync::Arc<dyn RealToComplex<f32>>> = OnceLock::new();
    FFT.get_or_init(|| RealFftPlanner::<f32>::new().plan_fft_forward(FFT_SIZE))
}

fn hann() -> &'static [f32; FFT_SIZE] {
    static W: OnceLock<[f32; FFT_SIZE]> = OnceLock::new();
    W.get_or_init(|| {
        let mut w = [0.0; FFT_SIZE];
        for (i, v) in w.iter_mut().enumerate() {
            *v =
                0.5 - 0.5 * (2.0 * std::f32::consts::PI * i as f32 / (FFT_SIZE as f32 - 1.0)).cos();
        }
        w
    })
}

/// Mép các dải, chia đều theo thang log từ 20 Hz tới 16 kHz (`BAND_COUNT + 1` mép).
fn band_edges() -> [f32; BAND_COUNT + 1] {
    let mut e = [0.0; BAND_COUNT + 1];
    let ratio = (MAX_HZ / MIN_HZ).ln();
    for (i, v) in e.iter_mut().enumerate() {
        *v = MIN_HZ * (ratio * i as f32 / BAND_COUNT as f32).exp();
    }
    e
}

/// Một khung 1024 mẫu mono (lấy 1024 mẫu cuối; thiếu thì đệm 0 ở đầu).
pub fn compute_frame(samples: &[f32], sample_rate: u32) -> AudioPayload {
    let take = &samples[samples.len().saturating_sub(FFT_SIZE)..];
    let mut buf = vec![0.0f32; FFT_SIZE];
    buf[FFT_SIZE - take.len()..].copy_from_slice(take);
    // Mẫu hỏng (NaN, vô cực) coi như 0, để một gói lỗi không lan ra cả khung.
    for v in &mut buf {
        if !v.is_finite() {
            *v = 0.0;
        }
    }

    let rms = (buf.iter().map(|v| v * v).sum::<f32>() / FFT_SIZE as f32).sqrt();
    // Sóng sin biên độ A có RMS = A/√2: nhân √2 để toàn dải là 0 dB.
    let level = to_unit(rms * std::f32::consts::SQRT_2);
    if level == 0.0 {
        return AudioPayload::silent();
    }

    let w = hann();
    let window_sum: f32 = w.iter().sum();
    for (v, k) in buf.iter_mut().zip(w.iter()) {
        *v *= k;
    }
    let mut spectrum = vec![Complex32::new(0.0, 0.0); FFT_SIZE / 2 + 1];
    if fft().process(&mut buf, &mut spectrum).is_err() {
        return AudioPayload::silent();
    }
    // Biên độ từng bin: 2·|X| / Σw (sin biên độ 1 → ~1).
    let mags: Vec<f32> = spectrum
        .iter()
        .map(|c| 2.0 * c.norm() / window_sum)
        .collect();

    let bin_hz = sample_rate.max(1) as f32 / FFT_SIZE as f32;
    let edges = band_edges();
    let mut bands = [0.0; BAND_COUNT];
    for (b, out) in bands.iter_mut().enumerate() {
        let (lo, hi) = (edges[b], edges[b + 1]);
        let first = (lo / bin_hz).ceil() as usize;
        let last = ((hi / bin_hz).ceil() as usize).min(mags.len());
        let peak = if first < last {
            mags[first..last].iter().copied().fold(0.0, f32::max)
        } else {
            // Dải hẹp hơn một bin (tần số thấp): lấy bin gần tâm dải nhất.
            let center = ((lo * hi).sqrt() / bin_hz).round() as usize;
            mags.get(center).copied().unwrap_or(0.0)
        };
        *out = to_unit(peak);
    }
    AudioPayload { level, bands }
}

/// Có âm thanh thì luôn gửi; im lặng thì chỉ gửi khung đầu tiên (gói toàn 0).
pub fn should_emit(prev_silent: bool, now_silent: bool) -> bool {
    !(prev_silent && now_silent)
}

/// Gộp các kênh thành mono.
pub fn mixdown(interleaved: &[f32], channels: usize, out: &mut Vec<f32>) {
    let ch = channels.max(1);
    out.extend(
        interleaved
            .chunks(ch)
            .map(|frame| frame.iter().sum::<f32>() / ch as f32),
    );
}

/// Mô tả tín hiệu `audio` (dùng chung cho provider thật và bản không hỗ trợ).
pub fn descriptor() -> crate::domain::signal::descriptor::SignalDescriptor {
    crate::domain::signal::descriptor::SignalDescriptor {
        name: crate::domain::signal::name::SignalName::parse("audio").expect("tên hợp lệ"),
        permission_label: crate::domain::shared::localized::LocalizedText::Map {
            vi: Some("Nghe mức âm thanh đang phát (không ghi âm micro)".into()),
            en: Some("Hear the level of audio being played (not the microphone)".into()),
        },
        max_rate_hz: 60,
    }
}

#[cfg(windows)]
pub use provider::AudioProvider;

#[cfg(windows)]
mod provider {
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::mpsc::{self, RecvTimeoutError, Sender};
    use std::sync::{Arc, Mutex, PoisonError};
    use std::thread::{self, JoinHandle};
    use std::time::{Duration, Instant};

    use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};

    use super::super::audio_loop::{ReopenPolicy, SampleBuffer};
    use super::*;
    use crate::application::ports::SignalProvider;
    use crate::application::signal_registry::SignalEmitter;

    type Ring = Arc<Mutex<SampleBuffer>>;

    struct Open {
        _stream: cpal::Stream,
        rate: u32,
        /// Stream đã báo lỗi và dừng (thread thu của cpal kết thúc sau lỗi).
        failed: Arc<AtomicBool>,
    }

    /// Lỗi này có làm thread thu của cpal kết thúc không. Loại chưa biết thì coi là có:
    /// mở lại thừa vô hại, còn sót thì `audio` im mãi.
    fn kills_stream(kind: cpal::ErrorKind) -> bool {
        !matches!(
            kind,
            cpal::ErrorKind::Xrun
                | cpal::ErrorKind::RealtimeDenied
                | cpal::ErrorKind::DeviceChanged
        )
    }

    /// Mở stream loopback trên thiết bị output mặc định. Không có thiết bị hoặc định dạng
    /// không hỗ trợ thì trả `None` (thử lại sau).
    fn open(ring: &Ring) -> Option<Open> {
        let host = cpal::default_host();
        let device = host.default_output_device()?;
        let supported = device
            .default_output_config()
            .map_err(|e| tracing::debug!(error = %e, "không đọc được cấu hình output"))
            .ok()?;
        let channels = usize::from(supported.channels());
        let rate = supported.sample_rate();
        let config = supported.config();
        let failed = Arc::new(AtomicBool::new(false));
        let flag = failed.clone();
        let err = move |e: cpal::Error| {
            if kills_stream(e.kind()) {
                tracing::warn!(error = %e, "stream âm thanh lỗi, sẽ mở lại");
                flag.store(true, Ordering::Relaxed);
            } else {
                tracing::debug!(error = %e, "stream âm thanh trục trặc nhẹ");
            }
        };
        let stream = match supported.sample_format() {
            cpal::SampleFormat::F32 => {
                let ring = ring.clone();
                device.build_input_stream(
                    config,
                    move |data: &[f32], _: &cpal::InputCallbackInfo| push(&ring, data, channels),
                    err,
                    None,
                )
            }
            cpal::SampleFormat::I16 => {
                let ring = ring.clone();
                device.build_input_stream(
                    config,
                    move |data: &[i16], _: &cpal::InputCallbackInfo| {
                        let f: Vec<f32> = data
                            .iter()
                            .map(|s| f32::from(*s) / f32::from(i16::MAX))
                            .collect();
                        push(&ring, &f, channels);
                    },
                    err,
                    None,
                )
            }
            other => {
                tracing::warn!(format = ?other, "định dạng âm thanh chưa hỗ trợ");
                return None;
            }
        };
        let stream = stream
            .map_err(|e| tracing::warn!(error = %e, "không mở được loopback"))
            .ok()?;
        if let Err(e) = stream.play() {
            tracing::warn!(error = %e, "không chạy được stream âm thanh");
            return None;
        }
        Some(Open {
            _stream: stream,
            rate,
            failed,
        })
    }

    fn push(ring: &Ring, data: &[f32], channels: usize) {
        let mut mono = Vec::with_capacity(data.len() / channels.max(1));
        mixdown(data, channels, &mut mono);
        ring.lock()
            .unwrap_or_else(PoisonError::into_inner)
            .push(Instant::now(), &mono);
    }

    fn default_output_id() -> Option<cpal::DeviceId> {
        cpal::default_host().default_output_device()?.id().ok()
    }

    /// Thread riêng giữ `cpal::Stream` (không `Send`), đọc khung mỗi 16 ms, kiểm thiết bị
    /// mặc định mỗi 2 s và mở lại stream khi đổi (rút tai nghe, đổi loa) hoặc khi stream
    /// chết. Quyết định nằm ở `audio_loop`.
    #[derive(Default)]
    pub struct AudioProvider {
        stop: Option<Sender<()>>,
        handle: Option<JoinHandle<()>>,
    }

    impl SignalProvider for AudioProvider {
        fn descriptor(&self) -> crate::domain::signal::descriptor::SignalDescriptor {
            super::descriptor()
        }

        fn start(&mut self, emit: SignalEmitter) {
            self.stop();
            let (tx, rx) = mpsc::channel::<()>();
            let spawned = thread::Builder::new()
                .name("signal-audio".into())
                .spawn(move || {
                    let ring: Ring = Arc::default();
                    let mut current: Option<Open> = None;
                    let mut policy = ReopenPolicy::new(Instant::now());
                    let mut prev_silent = false;
                    let mut frame = Vec::with_capacity(FFT_SIZE);
                    while let Err(RecvTimeoutError::Timeout) =
                        rx.recv_timeout(Duration::from_millis(16))
                    {
                        let now = Instant::now();
                        if policy.check_due(now) {
                            let device = default_output_id();
                            let failed = current
                                .as_ref()
                                .is_some_and(|o| o.failed.load(Ordering::Relaxed));
                            if policy.should_reopen(now, device.as_ref(), failed) {
                                drop(current.take());
                                ring.lock().unwrap_or_else(PoisonError::into_inner).clear();
                                current = open(&ring);
                                tracing::info!(open = current.is_some(), "mở loopback âm thanh");
                                policy.attempted(now, device, current.is_some());
                            }
                        }
                        let rate = current.as_ref().map_or(48_000, |o| o.rate);
                        ring.lock()
                            .unwrap_or_else(PoisonError::into_inner)
                            .copy_fresh(now, &mut frame);
                        let p = compute_frame(&frame, rate);
                        let silent = p.is_silent();
                        if should_emit(prev_silent, silent) && emit.send(&p) {
                            prev_silent = silent;
                        }
                    }
                });
            match spawned {
                Ok(h) => {
                    self.stop = Some(tx);
                    self.handle = Some(h);
                }
                Err(e) => tracing::error!(error = %e, "không tạo được thread âm thanh"),
            }
        }

        fn stop(&mut self) {
            if let Some(tx) = self.stop.take() {
                let _ = tx.send(());
            }
            if let Some(h) = self.handle.take() {
                if h.join().is_err() {
                    tracing::error!("thread âm thanh panic");
                }
            }
        }
    }

    impl Drop for AudioProvider {
        fn drop(&mut self) {
            self.stop();
        }
    }

    #[cfg(test)]
    mod tests {
        use super::kills_stream;
        use cpal::ErrorKind;

        #[test]
        fn audio_only_transient_errors_keep_the_stream() {
            for k in [
                ErrorKind::Xrun,
                ErrorKind::RealtimeDenied,
                ErrorKind::DeviceChanged,
            ] {
                assert!(!kills_stream(k), "{k:?}");
            }
            for k in [
                ErrorKind::StreamInvalidated,
                ErrorKind::DeviceNotAvailable,
                ErrorKind::HostUnavailable,
                ErrorKind::BackendError,
            ] {
                assert!(kills_stream(k), "{k:?}");
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const RATE: u32 = 48_000;

    fn sine(hz: f32, amp: f32) -> Vec<f32> {
        (0..FFT_SIZE * 2)
            .map(|i| amp * (2.0 * std::f32::consts::PI * hz * i as f32 / RATE as f32).sin())
            .collect()
    }

    fn band_of(hz: f32) -> usize {
        let e = band_edges();
        (0..BAND_COUNT)
            .find(|&b| hz >= e[b] && hz < e[b + 1])
            .unwrap()
    }

    fn argmax(b: &[f32]) -> usize {
        (0..b.len()).max_by(|&i, &j| b[i].total_cmp(&b[j])).unwrap()
    }

    #[test]
    fn audio_silence_zero() {
        assert!(compute_frame(&[0.0; FFT_SIZE], RATE).is_silent());
        assert!(compute_frame(&[], RATE).is_silent());
        // Nhiễu rất nhỏ (dưới −70 dB) vẫn là im lặng.
        assert!(compute_frame(&vec![1e-5; FFT_SIZE], RATE).is_silent());
    }

    #[test]
    fn audio_sine_1khz_peaks_matching_band() {
        let p = compute_frame(&sine(1000.0, 0.5), RATE);
        assert_eq!(argmax(&p.bands), band_of(1000.0), "{:?}", p.bands);
        assert!(p.bands[band_of(1000.0)] > 0.8, "{:?}", p.bands);
        assert!(p.bands[band_of(8000.0)] < 0.3, "{:?}", p.bands);
    }

    #[test]
    fn audio_sine_60hz_low_band() {
        let p = compute_frame(&sine(60.0, 0.5), RATE);
        let top = argmax(&p.bands);
        assert!(top <= band_of(120.0), "đỉnh ở dải {top}: {:?}", p.bands);
        assert!(p.bands[band_of(4000.0)] < 0.3, "{:?}", p.bands);
    }

    #[test]
    fn audio_level_unit_range() {
        let loud = compute_frame(&sine(440.0, 5.0), RATE);
        assert_eq!(loud.level, 1.0);
        assert!(loud.bands.iter().all(|b| (0.0..=1.0).contains(b)));
        let quiet = compute_frame(&sine(440.0, 0.01), RATE);
        assert!(quiet.level > 0.0 && quiet.level < 0.8, "{}", quiet.level);
        let full = compute_frame(&sine(440.0, 1.0), RATE);
        assert!(full.level > 0.95, "{}", full.level);
        let bad = compute_frame(&[f32::NAN, f32::INFINITY, 0.5, -0.5], RATE);
        assert!((0.0..=1.0).contains(&bad.level));
    }

    #[test]
    fn audio_single_zero_frame_on_silence() {
        // âm thanh → im lặng: gửi một gói 0; im lặng tiếp: không gửi; có lại: gửi.
        assert!(should_emit(false, false));
        assert!(should_emit(false, true));
        assert!(!should_emit(true, true));
        assert!(should_emit(true, false));
        let v = serde_json::to_value(AudioPayload::silent()).unwrap();
        assert_eq!(v["bands"].as_array().unwrap().len(), 32);
    }

    #[test]
    fn audio_mixdown_averages_channels() {
        let mut out = Vec::new();
        mixdown(&[1.0, 0.0, 0.5, 0.5, -1.0, 1.0], 2, &mut out);
        assert_eq!(out, vec![0.5, 0.5, 0.0]);
    }
}
