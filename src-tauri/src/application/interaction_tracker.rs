//! Theo dõi chuột để bật/tắt nhận click của overlay (plan Task 14).
//!
//! Một thread duy nhất giữ mọi trạng thái, nên không có khóa. Không ai được chờ
//! (`join`) thread này từ main thread: `set_click_through` gửi message đồng bộ sang main
//! thread, chờ nhau là khóa chết. Vì vậy thread không bị dừng mà ngủ khi không có vùng.
//!
//! Chỉ gọi `set_click_through` khi target đổi: bật/tắt theo nhịp làm mất click (QA M0,
//! câu (e)).

use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::sync::Arc;
use std::time::{Duration, Instant};

use serde::Deserialize;

use super::errors::AppError;
use super::ports::{CaptureTargetPublisher, OverlayGeometrySource, OverlaySurface, PointerProbe};
use crate::domain::display::interaction_policy::{
    HitRect, InstanceRegions, InteractionPolicy, Point, MAX_HIT_RECTS,
};
use crate::domain::shared::ids::InstanceId;

/// Nhịp đọc chuột khi có vùng nhận click.
const POLL: Duration = Duration::from_millis(16);

/// Một vùng, CSS px của overlay.
#[derive(Debug, Clone, Copy, PartialEq, Deserialize, specta::Type)]
pub struct HitRectDto {
    #[specta(type = specta_typescript::Number)]
    pub x: f64,
    #[specta(type = specta_typescript::Number)]
    pub y: f64,
    #[specta(type = specta_typescript::Number)]
    pub w: f64,
    #[specta(type = specta_typescript::Number)]
    pub h: f64,
}

/// Vùng của một instance, overlay gửi lên (`report_hit_regions`).
#[derive(Debug, Clone, PartialEq, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct InstanceRegionsDto {
    pub instance_id: String,
    pub rects: Vec<HitRectDto>,
}

impl InstanceRegionsDto {
    /// Bỏ rect hỏng rồi giữ tối đa 32 (overlay đã lọc; đây là lớp chặn thứ hai).
    pub fn into_domain(self) -> Result<InstanceRegions, AppError> {
        Ok(InstanceRegions {
            id: InstanceId::parse(&self.instance_id)?,
            rects: self
                .rects
                .into_iter()
                .filter_map(|r| HitRect::new(r.x, r.y, r.w, r.h))
                .take(MAX_HIT_RECTS)
                .collect(),
        })
    }
}

pub struct InteractionTracker {
    pointer: Arc<dyn PointerProbe>,
    geometry: Arc<dyn OverlayGeometrySource>,
    surface: Arc<dyn OverlaySurface>,
    publisher: Arc<dyn CaptureTargetPublisher>,
    regions: Vec<InstanceRegions>,
    target: Option<InstanceId>,
    was_down: bool,
    /// Lúc thấy nút vừa được nhả.
    released_at: Option<Instant>,
}

impl InteractionTracker {
    pub fn new(
        pointer: Arc<dyn PointerProbe>,
        geometry: Arc<dyn OverlayGeometrySource>,
        surface: Arc<dyn OverlaySurface>,
        publisher: Arc<dyn CaptureTargetPublisher>,
    ) -> Self {
        Self {
            pointer,
            geometry,
            surface,
            publisher,
            regions: Vec::new(),
            target: None,
            was_down: false,
            released_at: None,
        }
    }

    /// Không có vùng nào và không ai đang giữ chuột: không cần đọc chuột.
    fn idle(&self) -> bool {
        self.target.is_none() && self.regions.iter().all(|r| r.rects.is_empty())
    }

    /// Nhận danh sách vùng mới. Target không còn trong đó thì nhả ngay, không đợi nhịp
    /// đọc chuột: trang overlay nạp lại gửi `[]` rồi danh sách mới, và trang mới phải
    /// được báo target lại từ đầu.
    fn receive(&mut self, regions: Vec<InstanceRegions>) {
        self.regions = regions;
        if self
            .target
            .is_some_and(|t| self.regions.iter().all(|r| r.id != t))
        {
            self.set_target(None);
        }
    }

    fn tick(&mut self, now: Instant) {
        let next = self.pick(now);
        self.set_target(next);
    }

    fn set_target(&mut self, next: Option<InstanceId>) {
        if next == self.target {
            return;
        }
        // Vào: báo overlay trước rồi mới bắt chuột, để click đầu tiên tới đúng iframe.
        // Ra: trả click xuyên trước, taskbar không phải chờ overlay.
        match (&self.target, &next) {
            (None, _) => {
                self.publisher.capture_target(next.as_ref());
                self.surface.set_click_through(false);
            }
            (_, None) => {
                self.surface.set_click_through(true);
                self.publisher.capture_target(None);
            }
            _ => self.publisher.capture_target(next.as_ref()),
        }
        self.target = next;
    }

    fn pick(&mut self, now: Instant) -> Option<InstanceId> {
        let (Some(p), Some(g)) = (self.pointer.pointer(), self.geometry.geometry()) else {
            self.was_down = false;
            self.released_at = None;
            return None;
        };
        // Vừa nhả thì coi như còn giữ thêm một nhịp, để `pointerup` kịp tới iframe. Tính
        // theo thời gian: vùng mới tới cũng đánh thức thread, sớm hơn nhịp 16 ms.
        if self.was_down && !p.button_down {
            self.released_at = Some(now);
        }
        self.was_down = p.button_down;
        let grace = self
            .released_at
            .is_some_and(|t| now.saturating_duration_since(t) < POLL);
        let held = p.button_down || grace;
        let (x, y) = g.to_css((p.x, p.y));
        InteractionPolicy::pick_target(Point { x, y }, &self.regions, held, self.target.as_ref())
    }

    /// Chạy thread theo dõi. Thread dừng khi mọi đầu gửi bị drop.
    pub fn spawn(self) -> HitRegionQueue {
        let (tx, rx) = mpsc::channel();
        let spawned = std::thread::Builder::new()
            .name("interaction-tracker".into())
            .spawn(move || run(self, &rx));
        if let Err(e) = spawned {
            tracing::error!(error = %e, "không tạo được thread interaction-tracker");
        }
        HitRegionQueue(tx)
    }
}

fn run(mut t: InteractionTracker, rx: &Receiver<Vec<InstanceRegions>>) {
    loop {
        let next = if t.idle() {
            rx.recv().map_err(|_| RecvTimeoutError::Disconnected)
        } else {
            rx.recv_timeout(POLL)
        };
        match next {
            Ok(first) => {
                t.receive(first);
                rx.try_iter().for_each(|r| t.receive(r));
            }
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => return,
        }
        if !t.idle() {
            t.tick(Instant::now());
        }
    }
}

/// Đầu gửi vùng mới cho thread theo dõi. Gửi không bao giờ chặn.
#[derive(Clone)]
pub struct HitRegionQueue(Sender<Vec<InstanceRegions>>);

impl HitRegionQueue {
    /// Thay toàn bộ danh sách vùng (thứ tự lớp, cuối là trên cùng).
    pub fn replace(&self, regions: Vec<InstanceRegions>) {
        if self.0.send(regions).is_err() {
            tracing::warn!("thread interaction-tracker đã dừng");
        }
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicU32, Ordering};
    use std::sync::Mutex;
    use std::time::Instant;

    use super::*;
    use crate::application::ports::PointerState;
    use crate::domain::display::geometry::{
        Dpi, OverlayGeometry, OverlayLayout, ScreenRect, TaskbarGeometry,
    };
    use crate::domain::scene::global_settings::GlobalSettings;
    use crate::domain::shared::ratio::Ratio;

    #[derive(Debug, Clone, PartialEq)]
    enum Call {
        ClickThrough(bool),
        Target(Option<InstanceId>),
    }

    #[derive(Default)]
    struct Log(Mutex<Vec<Call>>);
    impl Log {
        fn take(&self) -> Vec<Call> {
            std::mem::take(&mut *self.0.lock().unwrap())
        }
    }
    impl OverlaySurface for Log {
        fn place(&self, _g: &OverlayGeometry) -> bool {
            true
        }
        fn set_click_through(&self, on: bool) {
            self.0.lock().unwrap().push(Call::ClickThrough(on));
        }
        fn reassert_topmost(&self) {}
        fn show(&self, _v: bool) {}
    }
    impl CaptureTargetPublisher for Log {
        fn capture_target(&self, id: Option<&InstanceId>) {
            self.0.lock().unwrap().push(Call::Target(id.cloned()));
        }
    }

    #[derive(Default)]
    struct Pointer {
        state: Mutex<Option<PointerState>>,
        reads: AtomicU32,
    }
    impl Pointer {
        fn set(&self, x: i32, y: i32, button_down: bool) {
            *self.state.lock().unwrap() = Some(PointerState { x, y, button_down });
        }
    }
    impl PointerProbe for Pointer {
        fn pointer(&self) -> Option<PointerState> {
            self.reads.fetch_add(1, Ordering::SeqCst);
            *self.state.lock().unwrap()
        }
    }

    /// Overlay ở (0, 1440) cao 144 px vật lý, DPI 144 (1 CSS px = 1,5 px).
    struct Geometry;
    impl OverlayGeometrySource for Geometry {
        fn geometry(&self) -> Option<OverlayGeometry> {
            let t = TaskbarGeometry {
                rect: ScreenRect::new(0, 1512, 2880, 72),
                monitor: ScreenRect::new(0, 0, 2880, 1584),
                dpi: Dpi::new(144),
                autohide: false,
            };
            let g = GlobalSettings {
                overflow_max_ratio: Ratio::new(1.0),
                ..GlobalSettings::default()
            };
            Some(OverlayLayout::compute(&t, &g))
        }
    }

    fn id(n: u8) -> InstanceId {
        InstanceId::parse(&format!("00000000-0000-4000-8000-0000000000{n:02}")).unwrap()
    }

    /// Vùng CSS (100, 40) 20×20, tức px vật lý (150, 1500) 30×30.
    fn one(n: u8) -> Vec<InstanceRegions> {
        vec![InstanceRegions {
            id: id(n),
            rects: vec![HitRect::new(100.0, 40.0, 20.0, 20.0).unwrap()],
        }]
    }

    fn fx() -> (InteractionTracker, Arc<Pointer>, Arc<Log>) {
        let pointer = Arc::new(Pointer::default());
        let log = Arc::new(Log::default());
        let t = InteractionTracker::new(
            pointer.clone(),
            Arc::new(Geometry),
            log.clone(),
            log.clone(),
        );
        (t, pointer, log)
    }

    /// Thời điểm của nhịp poll kế tiếp.
    fn now(clock: &mut Instant) -> Instant {
        *clock += POLL;
        *clock
    }

    fn released() -> Vec<Call> {
        vec![Call::ClickThrough(true), Call::Target(None)]
    }

    #[test]
    fn toggles_only_when_target_changes() {
        let (mut t, p, log) = fx();
        let mut clock = Instant::now();
        t.regions = one(1);
        p.set(140, 1510, false);
        t.tick(now(&mut clock));
        assert_eq!(log.take(), vec![], "ngoài vùng: không gọi gì");
        p.set(160, 1510, false);
        t.tick(now(&mut clock));
        // Báo overlay trước khi bắt chuột, để click đầu tiên tới đúng iframe.
        assert_eq!(
            log.take(),
            vec![Call::Target(Some(id(1))), Call::ClickThrough(false)]
        );
        for _ in 0..10 {
            t.tick(now(&mut clock));
        }
        assert_eq!(log.take(), vec![], "đứng yên trong vùng: không bật/tắt lại");
        p.set(140, 1510, false);
        t.tick(now(&mut clock));
        assert_eq!(log.take(), released());
    }

    #[test]
    fn moving_between_instances_keeps_capture() {
        let (mut t, p, log) = fx();
        let mut clock = Instant::now();
        let both = |top: u8, below: u8| [one(below), one(top)].concat();
        t.regions = both(1, 2);
        p.set(160, 1510, false);
        t.tick(now(&mut clock));
        log.take();
        t.receive(both(2, 1));
        t.tick(now(&mut clock));
        assert_eq!(log.take(), vec![Call::Target(Some(id(2)))]);
    }

    #[test]
    fn drag_holds_until_one_tick_after_release() {
        let (mut t, p, log) = fx();
        let mut clock = Instant::now();
        t.regions = one(1);
        p.set(160, 1510, false);
        t.tick(now(&mut clock));
        p.set(160, 1510, true);
        t.tick(now(&mut clock));
        log.take();
        p.set(900, 200, true);
        t.tick(now(&mut clock));
        // Nhả: giữ thêm một nhịp để overlay nhận nốt `pointerup`.
        p.set(900, 200, false);
        t.tick(now(&mut clock));
        assert_eq!(log.take(), vec![]);
        t.tick(now(&mut clock));
        assert_eq!(log.take(), released());
    }

    #[test]
    fn region_updates_do_not_shorten_release_grace() {
        let (mut t, p, log) = fx();
        let mut clock = Instant::now();
        t.receive(one(1));
        p.set(160, 1510, false);
        t.tick(now(&mut clock));
        p.set(900, 200, true);
        t.tick(now(&mut clock));
        log.take();
        p.set(900, 200, false);
        let up = now(&mut clock);
        t.tick(up);
        // Vùng mới tới ngay sau khi nhả đánh thức thread sớm: vẫn phải giữ đủ một nhịp.
        for ms in [1, 2, 15] {
            t.receive(one(1));
            t.tick(up + Duration::from_millis(ms));
            assert_eq!(log.take(), vec![], "sau {ms} ms");
        }
        t.tick(up + POLL);
        assert_eq!(log.take(), released());
    }

    #[test]
    fn list_without_target_releases_at_once() {
        // Trang overlay nạp lại gửi `[]` rồi `[1]` dồn vào nhau: trang mới chưa biết ai
        // là target nên phải được báo lại.
        let (mut t, p, log) = fx();
        let mut clock = Instant::now();
        t.receive(one(1));
        p.set(160, 1510, false);
        t.tick(now(&mut clock));
        log.take();
        t.receive(Vec::new());
        t.receive(one(1));
        assert_eq!(log.take(), released());
        t.tick(now(&mut clock));
        assert_eq!(
            log.take(),
            vec![Call::Target(Some(id(1))), Call::ClickThrough(false)]
        );
    }

    #[test]
    fn removed_instance_releases_even_while_dragging() {
        let (mut t, p, log) = fx();
        let mut clock = Instant::now();
        t.regions = one(1);
        p.set(160, 1510, false);
        t.tick(now(&mut clock));
        p.set(160, 1510, true);
        t.tick(now(&mut clock));
        log.take();
        t.receive(Vec::new());
        assert_eq!(log.take(), released());
        assert!(t.idle());
    }

    #[test]
    fn unreadable_pointer_releases() {
        let (mut t, p, log) = fx();
        let mut clock = Instant::now();
        t.regions = one(1);
        p.set(160, 1510, false);
        t.tick(now(&mut clock));
        log.take();
        *p.state.lock().unwrap() = None;
        t.tick(now(&mut clock));
        assert_eq!(log.take(), released());
    }

    fn wait_two(log: &Log) -> Vec<Call> {
        let deadline = Instant::now() + Duration::from_secs(5);
        let mut got = Vec::new();
        while got.len() < 2 && Instant::now() < deadline {
            got.extend(log.take());
            std::thread::sleep(Duration::from_millis(5));
        }
        got
    }

    #[test]
    fn thread_reads_pointer_only_with_regions() {
        let (t, p, log) = fx();
        p.set(160, 1510, false);
        let q = t.spawn();
        q.replace(vec![InstanceRegions {
            id: id(1),
            rects: Vec::new(),
        }]);
        std::thread::sleep(Duration::from_millis(80));
        assert_eq!(p.reads.load(Ordering::SeqCst), 0, "không có rect thì ngủ");

        q.replace(one(1));
        assert_eq!(
            wait_two(&log),
            vec![Call::Target(Some(id(1))), Call::ClickThrough(false)]
        );

        q.replace(Vec::new());
        assert_eq!(wait_two(&log), released());
        std::thread::sleep(Duration::from_millis(50));
        let n = p.reads.load(Ordering::SeqCst);
        std::thread::sleep(Duration::from_millis(80));
        assert_eq!(p.reads.load(Ordering::SeqCst), n, "hết vùng thì ngủ lại");
    }

    #[test]
    fn dto_drops_bad_rects_then_caps_at_32() {
        let r = |w: f64| HitRectDto {
            x: 0.0,
            y: 0.0,
            w,
            h: 1.0,
        };
        let mut rects = vec![r(0.0), r(-1.0), r(f64::NAN)];
        rects.extend((0..40).map(|_| r(2.0)));
        let dto = |instance_id: String, rects| InstanceRegionsDto { instance_id, rects };
        let d = dto(id(1).to_string(), rects).into_domain().unwrap();
        assert_eq!((d.id, d.rects.len()), (id(1), 32));
        assert!(dto("x".into(), vec![]).into_domain().is_err());
    }
}
