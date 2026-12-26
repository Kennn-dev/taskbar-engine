//! Điều phối cửa sổ overlay (plan Task 10): đọc trạng thái hệ thống, đặt và hiện
//! overlay, báo `overlay-state` cho trang overlay khi có gì đổi.
//!
//! Mọi `refresh` chạy trên **một** thread riêng (`spawn`): nguồn tín hiệu (hook Win32,
//! đổi cài đặt) chỉ gửi vào channel, nên không ai bị chặn và thứ tự gọi Win32 được giữ.
//! Khóa `last` chỉ giữ trong lúc so sánh; `surface` và `publisher` gọi sau khi nhả khóa.

use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Arc, Mutex, PoisonError};

use super::overlay_state::{self, OverlayState};
use super::ports::{GlobalSettingsSource, OverlayStatePublisher, OverlaySurface, SystemProbe};
use crate::domain::display::geometry::{OverlayGeometry, OverlayLayout};
use crate::domain::display::visibility_policy::VisibilityPolicy;
#[cfg(test)]
use crate::domain::scene::global_settings::GlobalSettings;

/// Lý do cần làm mới. Nhiều tín hiệu tới dồn thì gộp lại một lần làm mới.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Signal {
    /// Cửa sổ foreground đổi: đặt lại topmost.
    pub foreground: bool,
    /// Taskbar được tạo lại (Explorer khởi động lại): đặt lại vị trí và topmost dù
    /// rect không đổi.
    pub taskbar_recreated: bool,
    /// Đặt lại vị trí dù rect không đổi (sau đổi DPI/màn hình, Tauri tự đổi cỡ cửa sổ).
    pub force_place: bool,
}

impl Signal {
    pub const REFRESH: Signal = Signal {
        foreground: false,
        taskbar_recreated: false,
        force_place: false,
    };

    fn merge(self, o: Signal) -> Signal {
        Signal {
            foreground: self.foreground || o.foreground,
            taskbar_recreated: self.taskbar_recreated || o.taskbar_recreated,
            force_place: self.force_place || o.force_place,
        }
    }
}

#[derive(Default)]
struct Last {
    /// Tín hiệu một lần (taskbar tạo lại, đặt lại) tới lúc chưa đọc được taskbar:
    /// giữ tới lần làm mới thành công.
    pending: Signal,
    /// Đang không đọc được taskbar (chỉ log một lần mỗi lần mất).
    missing: bool,
    /// Lần đặt gần nhất chưa gắn được vào taskbar (chỉ log một lần).
    unattached: bool,
    geometry: Option<OverlayGeometry>,
    shown: Option<bool>,
    state: Option<OverlayState>,
}

pub struct OverlayCoordinator {
    probe: Arc<dyn SystemProbe>,
    surface: Arc<dyn OverlaySurface>,
    publisher: Arc<dyn OverlayStatePublisher>,
    settings: Arc<dyn GlobalSettingsSource>,
    last: Mutex<Last>,
}

impl OverlayCoordinator {
    pub fn new(
        probe: Arc<dyn SystemProbe>,
        surface: Arc<dyn OverlaySurface>,
        publisher: Arc<dyn OverlayStatePublisher>,
        settings: Arc<dyn GlobalSettingsSource>,
    ) -> Self {
        Self {
            probe,
            surface,
            publisher,
            settings,
            last: Mutex::new(Last::default()),
        }
    }

    #[cfg(test)]
    fn refresh(&self) {
        self.handle(Signal::REFRESH);
    }

    /// Trạng thái gần nhất (cho lệnh `get_overlay_state`). Chưa làm mới lần nào thì
    /// tính tạm từ taskbar và cài đặt hiện có.
    pub fn state(&self) -> OverlayState {
        let last = self
            .last
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .state;
        last.unwrap_or_else(|| overlay_state::current(&*self.probe, &self.settings.global()))
    }

    /// Hình học overlay của lần làm mới gần nhất (`None` khi chưa đọc được taskbar).
    pub fn geometry(&self) -> Option<OverlayGeometry> {
        self.last
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .geometry
    }

    /// Làm mới theo một tín hiệu. Gọi Win32 (probe, surface) ngoài khóa. Chỉ thread
    /// `overlay-coordinator` gọi (qua `RefreshQueue`), để giữ thứ tự lời gọi Win32.
    fn handle(&self, sig: Signal) {
        let sig = {
            let mut last = self.last.lock().unwrap_or_else(PoisonError::into_inner);
            std::mem::take(&mut last.pending).merge(sig)
        };
        let global = self.settings.global();
        let Some(snap) = self.probe.snapshot(&global) else {
            // Explorer chưa sẵn sàng: giữ tín hiệu, poll 500 ms thử lại.
            let mut last = self.last.lock().unwrap_or_else(PoisonError::into_inner);
            // Giữ cả `foreground`: lần sau đặt lại topmost (chỉ một SetWindowPos async).
            last.pending = sig;
            if !last.missing {
                last.missing = true;
                drop(last);
                tracing::warn!("không đọc được taskbar, chờ Explorer");
            }
            return;
        };
        let geometry = OverlayLayout::compute(&snap.taskbar, &global);
        let d = VisibilityPolicy::decide(&snap, &global);
        let state = OverlayState::new(&geometry, d.visible, d.paused, d.overflow_allowed);

        let (place, show, shown_again, publish) = {
            let mut last = self.last.lock().unwrap_or_else(PoisonError::into_inner);
            last.missing = false;
            let place = sig.taskbar_recreated || sig.force_place || last.geometry != Some(geometry);
            let show = last.shown != Some(d.visible);
            // Thoát F11 không đổi foreground, mà shell nâng taskbar lên trên overlay.
            let shown_again = show && d.visible && last.shown.is_some();
            // Shell có thể nâng taskbar sau lần làm mới này: đặt lại thêm một lần nữa.
            last.pending.foreground = shown_again;
            let publish = last.state != Some(state);
            last.geometry = Some(geometry);
            last.shown = Some(d.visible);
            last.state = Some(state);
            (place, show, shown_again, publish)
        };

        if place {
            self.place(&geometry);
        }
        if show {
            self.surface.show(d.visible);
        }
        if sig.taskbar_recreated || sig.foreground || shown_again {
            self.surface.reassert_topmost();
        }
        if publish {
            self.publisher.overlay_state(&state);
        }
    }

    /// Đặt overlay; chưa gắn được vào taskbar (Start đang mở) thì hẹn đặt lại ở lần làm
    /// mới sau (poll 500 ms).
    fn place(&self, geometry: &OverlayGeometry) {
        let attached = self.surface.place(geometry);
        let was_unattached = {
            let mut last = self.last.lock().unwrap_or_else(PoisonError::into_inner);
            last.pending.force_place |= !attached;
            std::mem::replace(&mut last.unattached, !attached)
        };
        if !was_unattached {
            tracing::info!(?geometry, attached, "đặt overlay");
        } else if attached {
            tracing::info!("đã gắn overlay vào taskbar");
        }
    }

    /// Chạy thread làm mới. Trả đầu gửi tín hiệu; thread dừng khi mọi đầu gửi bị drop.
    pub fn spawn(self: Arc<Self>) -> RefreshQueue {
        let (tx, rx) = mpsc::channel::<Signal>();
        let me = self;
        let spawned = std::thread::Builder::new()
            .name("overlay-coordinator".into())
            .spawn(move || run(&me, &rx));
        if let Err(e) = spawned {
            tracing::error!(error = %e, "không tạo được thread overlay-coordinator");
        }
        RefreshQueue(tx)
    }
}

fn run(c: &OverlayCoordinator, rx: &Receiver<Signal>) {
    while let Ok(first) = rx.recv() {
        // Gộp mọi tín hiệu đang chờ thành một lần làm mới.
        let sig = rx.try_iter().fold(first, Signal::merge);
        c.handle(sig);
    }
}

/// Đầu gửi tín hiệu cho thread làm mới. Clone thoải mái; gửi không bao giờ chặn.
#[derive(Clone)]
pub struct RefreshQueue(Sender<Signal>);

impl RefreshQueue {
    pub fn send(&self, s: Signal) {
        if self.0.send(s).is_err() {
            tracing::warn!("thread overlay-coordinator đã dừng");
        }
    }

    pub fn refresh(&self) {
        self.send(Signal::REFRESH);
    }

    /// Gửi tín hiệu sau `delay` (vd. chờ Tauri xử lý xong `WM_DPICHANGED` của chính nó).
    pub fn send_after(&self, s: Signal, delay: std::time::Duration) {
        let q = self.clone();
        let spawned = std::thread::Builder::new()
            .name("overlay-delay".into())
            .spawn(move || {
                std::thread::sleep(delay);
                q.send(s);
            });
        if let Err(e) = spawned {
            tracing::warn!(error = %e, "không hẹn giờ được, làm mới ngay");
            self.send(s);
        }
    }
}

impl super::ports::OverlayGeometrySource for OverlayCoordinator {
    fn geometry(&self) -> Option<OverlayGeometry> {
        OverlayCoordinator::geometry(self)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::display::geometry::{Dpi, ScreenRect, TaskbarGeometry};
    use crate::domain::display::visibility_policy::SystemSnapshot;

    #[derive(Debug, Clone, PartialEq)]
    enum Call {
        Place(OverlayGeometry),
        Show(bool),
        Topmost,
    }

    #[derive(Default)]
    struct Surface(Mutex<Vec<Call>>, std::sync::atomic::AtomicBool);
    impl OverlaySurface for Surface {
        fn place(&self, g: &OverlayGeometry) -> bool {
            self.0.lock().unwrap().push(Call::Place(*g));
            !self.1.load(std::sync::atomic::Ordering::SeqCst)
        }
        fn set_click_through(&self, _on: bool) {}
        fn reassert_topmost(&self) {
            self.0.lock().unwrap().push(Call::Topmost);
        }
        fn show(&self, v: bool) {
            self.0.lock().unwrap().push(Call::Show(v));
        }
    }

    #[derive(Default)]
    struct Publisher(Mutex<Vec<OverlayState>>);
    impl OverlayStatePublisher for Publisher {
        fn overlay_state(&self, s: &OverlayState) {
            self.0.lock().unwrap().push(*s);
        }
    }

    /// Probe giả: trả snapshot đặt sẵn (`None` = Explorer chưa sẵn sàng).
    struct Probe(Mutex<Option<SystemSnapshot>>);
    impl SystemProbe for Probe {
        fn taskbar(&self) -> Option<TaskbarGeometry> {
            self.0.lock().unwrap().map(|s| s.taskbar)
        }
        fn snapshot(&self, _g: &GlobalSettings) -> Option<SystemSnapshot> {
            *self.0.lock().unwrap()
        }
    }

    struct Settings(Mutex<GlobalSettings>);
    impl GlobalSettingsSource for Settings {
        fn global(&self) -> GlobalSettings {
            *self.0.lock().unwrap()
        }
    }

    fn taskbar(y: i32, dpi: u32) -> TaskbarGeometry {
        TaskbarGeometry {
            rect: ScreenRect::new(0, y, 1920, 1080 - y),
            monitor: ScreenRect::new(0, 0, 1920, 1080),
            dpi: Dpi::new(dpi),
            autohide: false,
        }
    }

    fn snap(t: TaskbarGeometry) -> SystemSnapshot {
        SystemSnapshot {
            taskbar: t,
            fullscreen: false,
            taskbar_hidden: false,
            on_battery: false,
            window_touching: false,
        }
    }

    struct Fx {
        c: OverlayCoordinator,
        probe: Arc<Probe>,
        surface: Arc<Surface>,
        publisher: Arc<Publisher>,
        settings: Arc<Settings>,
    }

    fn fx(first: Option<SystemSnapshot>) -> Fx {
        let probe = Arc::new(Probe(Mutex::new(first)));
        let surface = Arc::new(Surface::default());
        let publisher = Arc::new(Publisher::default());
        let settings = Arc::new(Settings(Mutex::new(GlobalSettings::default())));
        let c = OverlayCoordinator::new(
            probe.clone(),
            surface.clone(),
            publisher.clone(),
            settings.clone(),
        );
        Fx {
            c,
            probe,
            surface,
            publisher,
            settings,
        }
    }

    fn calls(f: &Fx) -> Vec<Call> {
        std::mem::take(&mut *f.surface.0.lock().unwrap())
    }

    fn published(f: &Fx) -> Vec<OverlayState> {
        std::mem::take(&mut *f.publisher.0.lock().unwrap())
    }

    #[test]
    fn places_overlay_on_first_refresh() {
        let f = fx(Some(snap(taskbar(1032, 96))));
        f.c.refresh();
        let g = OverlayLayout::compute(&taskbar(1032, 96), &GlobalSettings::default());
        assert_eq!(calls(&f), vec![Call::Place(g), Call::Show(true)]);
        let p = published(&f);
        assert_eq!(p.len(), 1);
        assert!(p[0].visible && !p[0].paused && p[0].overflow_allowed);
        assert_eq!(f.c.state(), p[0]);
    }

    #[test]
    fn retries_placement_when_taskbar_not_ready() {
        // Autostart: Explorer chưa có taskbar. Không đặt gì, lần sau có thì đặt.
        let f = fx(None);
        f.c.refresh();
        assert!(calls(&f).is_empty());
        assert!(published(&f).is_empty());
        *f.probe.0.lock().unwrap() = Some(snap(taskbar(1032, 96)));
        f.c.refresh();
        assert!(matches!(calls(&f)[..], [Call::Place(_), Call::Show(true)]));
        assert_eq!(published(&f).len(), 1);
    }

    #[test]
    fn no_publish_when_nothing_changed() {
        let f = fx(Some(snap(taskbar(1032, 96))));
        f.c.refresh();
        calls(&f);
        published(&f);
        f.c.refresh();
        f.c.refresh();
        assert!(calls(&f).is_empty());
        assert!(published(&f).is_empty());
    }

    #[test]
    fn taskbar_recreated_replaces_and_reasserts() {
        let f = fx(Some(snap(taskbar(1032, 96))));
        f.c.refresh();
        calls(&f);
        published(&f);
        // Explorer khởi động lại với taskbar cao hơn.
        *f.probe.0.lock().unwrap() = Some(snap(taskbar(1020, 96)));
        f.c.handle(Signal {
            taskbar_recreated: true,
            ..Signal::REFRESH
        });
        let g = OverlayLayout::compute(&taskbar(1020, 96), &GlobalSettings::default());
        assert_eq!(calls(&f), vec![Call::Place(g), Call::Topmost]);
        assert_eq!(published(&f).len(), 1);
        // Tạo lại mà rect y nguyên: vẫn đặt lại và đưa lên trên cùng.
        f.c.handle(Signal {
            taskbar_recreated: true,
            ..Signal::REFRESH
        });
        assert_eq!(calls(&f), vec![Call::Place(g), Call::Topmost]);
        assert!(published(&f).is_empty());
    }

    #[test]
    fn foreground_change_reasserts_topmost_only() {
        let f = fx(Some(snap(taskbar(1032, 96))));
        f.c.refresh();
        calls(&f);
        f.c.handle(Signal {
            foreground: true,
            ..Signal::REFRESH
        });
        assert_eq!(calls(&f), vec![Call::Topmost]);
    }

    #[test]
    fn place_is_retried_until_it_sticks() {
        // Mở app lúc Start đang mở: chưa gắn được vào taskbar, phải thử lại sau.
        let f = fx(Some(snap(taskbar(1032, 96))));
        let failing = &f.surface.1;
        failing.store(true, std::sync::atomic::Ordering::SeqCst);
        f.c.refresh();
        calls(&f);
        f.c.refresh();
        assert!(matches!(calls(&f)[..], [Call::Place(_)]));
        failing.store(false, std::sync::atomic::Ordering::SeqCst);
        f.c.refresh();
        assert!(matches!(calls(&f)[..], [Call::Place(_)]));
        f.c.refresh();
        assert!(calls(&f).is_empty(), "gắn được rồi thì thôi");
    }

    #[test]
    fn shown_again_reasserts_topmost_now_and_on_next_refresh() {
        // Thoát F11: foreground không đổi, mà shell nâng taskbar lên trên overlay.
        let f = fx(Some(snap(taskbar(1032, 96))));
        f.c.refresh();
        let full = SystemSnapshot {
            fullscreen: true,
            ..snap(taskbar(1032, 96))
        };
        *f.probe.0.lock().unwrap() = Some(full);
        f.c.refresh();
        calls(&f);
        *f.probe.0.lock().unwrap() = Some(snap(taskbar(1032, 96)));
        f.c.refresh();
        assert_eq!(calls(&f), vec![Call::Show(true), Call::Topmost]);
        f.c.refresh();
        assert_eq!(
            calls(&f),
            vec![Call::Topmost],
            "shell có thể nâng taskbar trễ"
        );
        f.c.refresh();
        assert!(calls(&f).is_empty());
    }

    #[test]
    fn dpi_change_republishes_geometry() {
        let f = fx(Some(snap(taskbar(1032, 96))));
        f.c.refresh();
        calls(&f);
        published(&f);
        *f.probe.0.lock().unwrap() = Some(snap(taskbar(1008, 144)));
        f.c.refresh();
        let c = calls(&f);
        assert!(matches!(c[..], [Call::Place(_)]), "{c:?}");
        let p = published(&f);
        assert_eq!(p.len(), 1);
        assert!((p[0].dpr - 1.5).abs() < 1e-9);
    }

    #[test]
    fn global_change_triggers_refresh() {
        let f = fx(Some(snap(taskbar(1032, 96))));
        f.c.refresh();
        calls(&f);
        published(&f);
        f.settings.0.lock().unwrap().enabled = false;
        f.c.refresh();
        assert_eq!(calls(&f), vec![Call::Show(false)]);
        let p = published(&f);
        assert_eq!(p.len(), 1);
        assert!(!p[0].visible && p[0].paused);
    }

    #[test]
    fn touching_window_clips_without_moving_overlay() {
        let f = fx(Some(snap(taskbar(1032, 96))));
        f.c.refresh();
        calls(&f);
        published(&f);
        *f.probe.0.lock().unwrap() = Some(SystemSnapshot {
            window_touching: true,
            ..snap(taskbar(1032, 96))
        });
        f.c.refresh();
        assert!(calls(&f).is_empty(), "chỉ đổi clip, không đặt lại cửa sổ");
        let p = published(&f);
        assert_eq!(p.len(), 1);
        assert!(!p[0].overflow_allowed);
    }

    #[test]
    fn queue_runs_refresh_on_its_thread() {
        let f = fx(Some(snap(taskbar(1032, 96))));
        let publisher = f.publisher.clone();
        let q = Arc::new(f.c).spawn();
        q.refresh();
        q.refresh();
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
        while publisher.0.lock().unwrap().is_empty() && std::time::Instant::now() < deadline {
            std::thread::sleep(std::time::Duration::from_millis(5));
        }
        assert_eq!(publisher.0.lock().unwrap().len(), 1);
    }

    #[test]
    fn taskbar_recreated_survives_probe_not_ready() {
        // TaskbarCreated tới khi Explorer chưa trả vị trí: cờ phải giữ tới lần sau.
        let f = fx(Some(snap(taskbar(1032, 96))));
        f.c.handle(Signal::REFRESH);
        calls(&f);
        *f.probe.0.lock().unwrap() = None;
        f.c.handle(Signal {
            taskbar_recreated: true,
            ..Signal::REFRESH
        });
        assert!(calls(&f).is_empty());
        *f.probe.0.lock().unwrap() = Some(snap(taskbar(1032, 96)));
        f.c.handle(Signal::REFRESH);
        let c = calls(&f);
        assert!(c.contains(&Call::Topmost), "{c:?}");
        assert!(matches!(c.first(), Some(Call::Place(_))), "{c:?}");
    }

    #[test]
    fn force_place_places_even_when_geometry_unchanged() {
        // Sau WM_DPICHANGED, Tauri tự đổi kích thước overlay: phải đặt lại dù rect như cũ.
        let f = fx(Some(snap(taskbar(1032, 96))));
        f.c.handle(Signal::REFRESH);
        calls(&f);
        f.c.handle(Signal {
            force_place: true,
            ..Signal::REFRESH
        });
        assert!(matches!(calls(&f)[..], [Call::Place(_)]));
    }
}
