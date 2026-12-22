//! Registry tín hiệu (spec mục 5.1): nơi duy nhất biết app có những tín hiệu nào.
//! Validator, màn hình cài đặt và overlay đều đọc từ đây, không nơi nào hardcode danh sách.
//!
//! Provider chỉ chạy khi có instance nghe: overlay báo tập tín hiệu đang cần qua
//! `report_subscriptions`, registry `start`/`stop` provider cho khớp.

use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex, PoisonError};

use serde::Serialize;

use super::ports::{Clock, SignalProvider, SignalSink};
use crate::domain::catalog::capabilities::KnownCapabilities;
use crate::domain::signal::descriptor::SignalDescriptor;
use crate::domain::signal::name::SignalName;
use crate::domain::signal::subscription::SubscriptionSet;

/// Provider gọi `send` mỗi khi có giá trị mới. Emitter tự throttle theo `max_rate_hz`:
/// lần gửi tới sớm hơn khoảng tối thiểu bị bỏ, provider không cần tự đếm thời gian.
#[derive(Clone)]
pub struct SignalEmitter {
    name: SignalName,
    interval_ms: u64,
    last_ms: Arc<Mutex<Option<u64>>>,
    clock: Arc<dyn Clock>,
    sink: Arc<dyn SignalSink>,
}

impl SignalEmitter {
    pub fn new(d: &SignalDescriptor, clock: Arc<dyn Clock>, sink: Arc<dyn SignalSink>) -> Self {
        Self {
            name: d.name.clone(),
            interval_ms: d.min_interval_ms(),
            last_ms: Arc::new(Mutex::new(None)),
            clock,
            sink,
        }
    }

    /// Trả `true` nếu đã gửi, `false` nếu bị throttle hoặc không serialize được.
    pub fn send<T: Serialize>(&self, payload: &T) -> bool {
        let now = self.clock.now_ms();
        {
            let mut last = self.last_ms.lock().unwrap_or_else(PoisonError::into_inner);
            if let Some(prev) = *last {
                if now.saturating_sub(prev) < self.interval_ms {
                    return false;
                }
            }
            *last = Some(now);
        }
        match serde_json::to_value(payload) {
            Ok(v) => {
                self.sink.signal(&self.name, v);
                true
            }
            Err(e) => {
                tracing::error!(signal = %self.name, error = %e, "không serialize được payload tín hiệu");
                false
            }
        }
    }
}

struct Entry {
    descriptor: SignalDescriptor,
    provider: Mutex<Box<dyn SignalProvider>>,
    running: Mutex<bool>,
}

pub struct SignalRegistry {
    entries: Vec<Entry>,
    clock: Arc<dyn Clock>,
    sink: Arc<dyn SignalSink>,
    /// Hai lần `apply` không chạy chen nhau.
    apply_lock: Mutex<()>,
}

impl SignalRegistry {
    pub fn new(clock: Arc<dyn Clock>, sink: Arc<dyn SignalSink>) -> Self {
        Self {
            entries: Vec::new(),
            clock,
            sink,
            apply_lock: Mutex::new(()),
        }
    }

    /// Thêm một provider. Tên đã có thì bỏ qua (ghi log), provider đăng ký trước được giữ.
    pub fn register(&mut self, provider: Box<dyn SignalProvider>) {
        let descriptor = provider.descriptor();
        if self
            .entries
            .iter()
            .any(|e| e.descriptor.name == descriptor.name)
        {
            tracing::warn!(signal = %descriptor.name, "tín hiệu đăng ký hai lần, bỏ qua lần sau");
            return;
        }
        self.entries.push(Entry {
            descriptor,
            provider: Mutex::new(provider),
            running: Mutex::new(false),
        });
    }

    /// Theo thứ tự đăng ký.
    pub fn descriptors(&self) -> Vec<SignalDescriptor> {
        self.entries.iter().map(|e| e.descriptor.clone()).collect()
    }

    /// Tín hiệu app này biết, cho validator và `SceneResolver`.
    pub fn known(&self) -> KnownCapabilities {
        KnownCapabilities::new(self.entries.iter().map(|e| e.descriptor.name.clone()))
    }

    /// Start provider đang có người nghe mà chưa chạy, stop provider không còn ai nghe.
    /// `stop` chờ thread của provider kết thúc (WMI, mở thiết bị âm thanh có thể lâu), nên
    /// **không gọi từ main thread**: gửi qua `SubscriptionQueue`.
    pub fn apply(&self, subs: &SubscriptionSet) {
        let _g = self
            .apply_lock
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        for e in &self.entries {
            let wanted = subs.contains(&e.descriptor.name);
            let mut running = e.running.lock().unwrap_or_else(PoisonError::into_inner);
            if wanted == *running {
                continue;
            }
            let mut p = e.provider.lock().unwrap_or_else(PoisonError::into_inner);
            if wanted {
                p.start(SignalEmitter::new(
                    &e.descriptor,
                    self.clock.clone(),
                    self.sink.clone(),
                ));
                tracing::debug!(signal = %e.descriptor.name, "start tín hiệu");
            } else {
                p.stop();
                tracing::debug!(signal = %e.descriptor.name, "stop tín hiệu");
            }
            *running = wanted;
        }
    }

    /// Dừng mọi provider (khi tắt app).
    pub fn stop_all(&self) {
        self.apply(&SubscriptionSet::default());
    }

    /// Chạy thread áp tập đăng ký. Thread dừng khi mọi đầu gửi bị drop.
    pub fn spawn(self: Arc<Self>) -> SubscriptionQueue {
        let (tx, rx) = mpsc::channel::<SubscriptionSet>();
        let spawned = std::thread::Builder::new()
            .name("signal-registry".into())
            .spawn(move || {
                // Không gộp: tập rỗng ở giữa (trang overlay nạp lại) phải thật sự dừng
                // provider, để lần start sau gửi lại giá trị đầu.
                while let Ok(subs) = rx.recv() {
                    self.apply(&subs);
                }
            });
        if let Err(e) = spawned {
            tracing::error!(error = %e, "không tạo được thread signal-registry");
        }
        SubscriptionQueue(tx)
    }
}

/// Đầu gửi tập tín hiệu đang cần. Gửi không bao giờ chặn; áp theo đúng thứ tự gửi.
#[derive(Clone)]
pub struct SubscriptionQueue(Sender<SubscriptionSet>);

impl SubscriptionQueue {
    pub fn replace(&self, subs: SubscriptionSet) {
        if self.0.send(subs).is_err() {
            tracing::warn!("thread signal-registry đã dừng");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::application::scene_resolver::SceneResolver;
    use crate::domain::catalog::manifest::RawManifest;
    use crate::domain::catalog::plugin::{Plugin, PluginSource};
    use crate::domain::catalog::validator::ManifestValidator;
    use crate::domain::scene::scene::SceneName;
    use crate::domain::scene::scene_book::SceneBook;
    use crate::domain::shared::ids::{AssetPath, InstanceId, PluginId, SceneId};
    use crate::domain::shared::localized::{Lang, LocalizedText};
    use serde_json::{json, Value};
    use std::sync::atomic::{AtomicU64, Ordering};

    #[derive(Default)]
    struct TestClock(AtomicU64);
    impl Clock for TestClock {
        fn now_ms(&self) -> u64 {
            self.0.load(Ordering::SeqCst)
        }
    }

    #[derive(Default)]
    struct Sink(Mutex<Vec<(String, Value)>>);
    impl SignalSink for Sink {
        fn signal(&self, name: &SignalName, payload: Value) {
            self.0.lock().unwrap().push((name.to_string(), payload));
        }
    }

    #[derive(Default)]
    struct Log(Mutex<Vec<String>>);

    struct Fake {
        name: &'static str,
        hz: u32,
        log: Arc<Log>,
    }
    impl SignalProvider for Fake {
        fn descriptor(&self) -> SignalDescriptor {
            SignalDescriptor {
                name: SignalName::parse(self.name).unwrap(),
                permission_label: LocalizedText::Plain("fake".into()),
                max_rate_hz: self.hz,
            }
        }
        fn start(&mut self, emit: SignalEmitter) {
            self.log
                .0
                .lock()
                .unwrap()
                .push(format!("start {}", self.name));
            emit.send(&json!({ "hello": self.name }));
        }
        fn stop(&mut self) {
            self.log
                .0
                .lock()
                .unwrap()
                .push(format!("stop {}", self.name));
        }
    }

    fn registry(names: &[&'static str]) -> (SignalRegistry, Arc<Log>, Arc<Sink>) {
        let log = Arc::new(Log::default());
        let sink = Arc::new(Sink::default());
        let mut r = SignalRegistry::new(Arc::new(TestClock::default()), sink.clone());
        for n in names {
            r.register(Box::new(Fake {
                name: n,
                hz: 10,
                log: log.clone(),
            }));
        }
        (r, log, sink)
    }

    fn subs(names: &[&str]) -> SubscriptionSet {
        SubscriptionSet::from_names(names.iter().copied())
    }

    fn take(log: &Log) -> Vec<String> {
        std::mem::take(&mut *log.0.lock().unwrap())
    }

    #[test]
    fn signal_starts_only_subscribed() {
        let (r, log, sink) = registry(&["cursor", "time", "system"]);
        r.apply(&subs(&["time", "gps"]));
        assert_eq!(take(&log), vec!["start time"]);
        assert_eq!(
            sink.0.lock().unwrap()[0],
            ("time".into(), json!({ "hello": "time" }))
        );
        // Áp lại cùng tập: không start lần hai.
        r.apply(&subs(&["time"]));
        assert!(take(&log).is_empty());
    }

    #[test]
    fn signal_stops_when_last_leaves() {
        let (r, log, _) = registry(&["cursor", "time"]);
        r.apply(&subs(&["cursor", "time"]));
        take(&log);
        r.apply(&subs(&["cursor"]));
        assert_eq!(take(&log), vec!["stop time"]);
        r.apply(&subs(&[]));
        assert_eq!(take(&log), vec!["stop cursor"]);
        // start → stop → start lại được.
        r.apply(&subs(&["time"]));
        assert_eq!(take(&log), vec!["start time"]);
        r.stop_all();
        assert_eq!(take(&log), vec!["stop time"]);
    }

    #[test]
    fn signal_queue_applies_every_set_in_order() {
        let (r, log, sink) = registry(&["system"]);
        let q = Arc::new(r).spawn();
        q.replace(subs(&["system"]));
        // Trang overlay nạp lại rồi báo cùng tập: provider phải gửi lại giá trị đầu.
        q.replace(subs(&[]));
        q.replace(subs(&["system"]));
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
        while sink.0.lock().unwrap().len() < 2 && std::time::Instant::now() < deadline {
            std::thread::sleep(std::time::Duration::from_millis(2));
        }
        assert_eq!(
            take(&log),
            vec!["start system", "stop system", "start system"]
        );
    }

    #[test]
    fn signal_queue_does_not_wait_for_a_slow_stop() {
        struct SlowStop(mpsc::Receiver<()>, mpsc::Sender<()>);
        impl SignalProvider for SlowStop {
            fn descriptor(&self) -> SignalDescriptor {
                SignalDescriptor {
                    name: SignalName::parse("slow").unwrap(),
                    permission_label: LocalizedText::Plain("x".into()),
                    max_rate_hz: 1,
                }
            }
            fn start(&mut self, _: SignalEmitter) {}
            fn stop(&mut self) {
                let _ = self.0.recv();
                let _ = self.1.send(());
            }
        }
        let (release, gate) = mpsc::channel();
        let (stopped_tx, stopped) = mpsc::channel();
        let (mut r, _, _) = registry(&[]);
        r.register(Box::new(SlowStop(gate, stopped_tx)));
        let q = Arc::new(r).spawn();
        q.replace(subs(&["slow"]));
        // `stop` còn đang chờ `release`: nếu `replace` tự áp thì test treo ở đây.
        let (done_tx, done) = mpsc::channel();
        std::thread::spawn(move || {
            q.replace(subs(&[]));
            let _ = done_tx.send(q);
        });
        let wait = std::time::Duration::from_secs(5);
        let q = done.recv_timeout(wait).expect("replace không được chặn");
        assert!(stopped.try_recv().is_err());
        release.send(()).unwrap();
        stopped.recv_timeout(wait).expect("stop phải chạy xong");
        drop(q);
    }

    #[test]
    fn signal_duplicate_name_keeps_first() {
        let (mut r, _, _) = registry(&["time"]);
        r.register(Box::new(Fake {
            name: "time",
            hz: 1,
            log: Arc::new(Log::default()),
        }));
        let d = r.descriptors();
        assert_eq!(d.len(), 1);
        assert_eq!(d[0].max_rate_hz, 10);
    }

    #[test]
    fn signal_emitter_throttles() {
        let clock = Arc::new(TestClock::default());
        let sink = Arc::new(Sink::default());
        let d = SignalDescriptor {
            name: SignalName::parse("cursor").unwrap(),
            permission_label: LocalizedText::Plain("x".into()),
            max_rate_hz: 60, // 16 ms
        };
        let e = SignalEmitter::new(&d, clock.clone(), sink.clone());
        let at = |ms| clock.0.store(ms, Ordering::SeqCst);
        at(1000);
        assert!(e.send(&1));
        at(1010);
        assert!(!e.send(&2));
        at(1016);
        assert!(e.send(&3));
        // Bản clone dùng chung mốc thời gian (provider chuyển emitter sang thread khác).
        let e2 = e.clone();
        at(1020);
        assert!(!e2.send(&4));
        let got: Vec<Value> = sink
            .0
            .lock()
            .unwrap()
            .iter()
            .map(|(_, v)| v.clone())
            .collect();
        assert_eq!(got, vec![json!(1), json!(3)]);
    }

    #[test]
    fn signal_new_provider_needs_no_other_changes() {
        let (r, _, _) = registry(&["test.fake"]);
        let known = r.known();
        assert!(known.knows_signal(&SignalName::parse("test.fake").unwrap()));

        let raw = RawManifest::from_value(json!({
            "id": "nhat.fake", "name": "F", "version": "1.0.0", "apiVersion": 1,
            "entry": "index.html", "layout": { "default": "full" },
            "signals": ["test.fake"]
        }))
        .unwrap();
        let plugin = Plugin::new(
            ManifestValidator::new(&known)
                .validate(raw, &|_| true)
                .expect("manifest dùng tín hiệu mới phải hợp lệ"),
            PluginSource::Installed,
        );

        struct Urls;
        impl crate::application::ports::AssetUrls for Urls {
            fn entry_url(
                &self,
                p: &PluginId,
                e: &AssetPath,
            ) -> Result<String, crate::application::ports::AssetError> {
                Ok(format!("http://x/{p}/{}", e.as_str()))
            }
            fn asset_url(
                &self,
                _: &InstanceId,
                _: &crate::domain::scene::asset_ref::AssetRef,
                _: &PluginId,
            ) -> Result<String, crate::application::ports::AssetError> {
                Ok(String::new())
            }
        }
        let mut book = SceneBook::new(
            SceneId::from_uuid(uuid::Uuid::from_bytes([9; 16])),
            SceneName::parse("A").unwrap(),
        );
        book.active_scene_mut().add_instance(
            &plugin,
            InstanceId::from_uuid(uuid::Uuid::from_bytes([1; 16])),
        );
        let resolved = SceneResolver::resolve(&book, &[plugin], &known, Lang::Vi, &Urls);
        assert_eq!(resolved.scene.instances[0].signals, vec!["test.fake"]);
    }
}
