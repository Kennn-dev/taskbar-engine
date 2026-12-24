//! Theo dõi thư mục dev bằng `notify`. Editor ghi một file thành nhiều sự kiện, nên gom
//! lại: im lặng đủ `QUIET` mới báo một lần cho mỗi thư mục.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::sync::{Arc, OnceLock};
use std::time::{Duration, Instant};

use notify::{EventKind, RecommendedWatcher, RecursiveMode, Watcher};

use crate::application::ports::{DevFolderWatch, FolderChanged};

const QUIET: Duration = Duration::from_millis(300);
/// Nhịp kiểm thư mục còn đó không (chỉ khi có thư mục dev).
const CHECK: Duration = Duration::from_secs(1);

/// Gom sự kiện theo thư mục. Thuần, nhận giờ từ ngoài.
struct Debouncer {
    quiet: Duration,
    due: HashMap<PathBuf, Instant>,
}

impl Debouncer {
    fn new(quiet: Duration) -> Self {
        Self {
            quiet,
            due: HashMap::new(),
        }
    }

    fn touch(&mut self, dir: PathBuf, now: Instant) {
        self.due.insert(dir, now + self.quiet);
    }

    fn wait(&self, now: Instant) -> Option<Duration> {
        self.due
            .values()
            .min()
            .map(|t| t.saturating_duration_since(now))
    }

    fn take_due(&mut self, now: Instant) -> Vec<PathBuf> {
        let ready: Vec<PathBuf> = self
            .due
            .iter()
            .filter(|(_, t)| **t <= now)
            .map(|(d, _)| d.clone())
            .collect();
        for d in &ready {
            self.due.remove(d);
        }
        ready
    }
}

/// File trong thư mục ẩn (`.git`…) hay `node_modules` không thuộc plugin.
fn matters(root: &Path, path: &Path) -> bool {
    path.strip_prefix(root).is_ok_and(|rel| {
        rel.components().all(|c| {
            let c = c.as_os_str().to_string_lossy();
            !c.starts_with('.') && c != "node_modules"
        })
    })
}

enum Msg {
    /// Đường dẫn vừa đổi.
    Path(PathBuf),
    /// Hệ điều hành bỏ sót sự kiện (đổi quá nhiều file cùng lúc).
    Missed,
    /// Theo dõi đúng các thư mục này.
    Only(Vec<PathBuf>),
    Stop,
}

/// Mọi trạng thái nằm trong một thread, nên không có khóa nào giữ khi gọi hệ điều hành.
struct Worker {
    watcher: RecommendedWatcher,
    /// `true`: đang theo dõi. `false`: thư mục chưa có hoặc vừa biến mất, còn thử lại.
    dirs: HashMap<PathBuf, bool>,
    pending: Debouncer,
    next_check: Instant,
}

impl Worker {
    fn run(mut self, rx: &Receiver<Msg>, on_change: &OnceLock<FolderChanged>) {
        loop {
            let now = Instant::now();
            // Không có thư mục dev nào thì ngủ hẳn.
            let check =
                (!self.dirs.is_empty()).then(|| self.next_check.saturating_duration_since(now));
            let got = match self.pending.wait(now).into_iter().chain(check).min() {
                None => rx.recv().map_err(|_| RecvTimeoutError::Disconnected),
                Some(t) => rx.recv_timeout(t),
            };
            match got {
                Ok(Msg::Path(p)) => self.path_changed(&p),
                Ok(Msg::Missed) => {
                    for d in self.dirs.keys() {
                        self.pending.touch(d.clone(), Instant::now());
                    }
                }
                Ok(Msg::Only(dirs)) => self.only(&dirs),
                Err(RecvTimeoutError::Timeout) => {}
                Ok(Msg::Stop) | Err(RecvTimeoutError::Disconnected) => return,
            }
            if Instant::now() >= self.next_check {
                self.check();
                self.next_check = Instant::now() + CHECK;
            }
            for dir in self.pending.take_due(Instant::now()) {
                if let Some(f) = on_change.get() {
                    f(&dir);
                }
            }
        }
    }

    fn path_changed(&mut self, path: &Path) {
        let roots: Vec<PathBuf> = self
            .dirs
            .keys()
            .filter(|r| matters(r, path))
            .cloned()
            .collect();
        for r in roots {
            if r == path {
                // Chính thư mục gốc bị xóa: `notify` đã tự bỏ theo dõi. `check` sẽ nối lại.
                self.lost(&r);
            } else {
                self.pending.touch(r, Instant::now());
            }
        }
    }

    fn lost(&mut self, dir: &Path) {
        let _ = self.watcher.unwatch(dir);
        self.dirs.insert(dir.to_path_buf(), false);
    }

    /// Thư mục bị xóa hay đổi tên rồi có lại (công cụ build hay làm vậy): theo dõi lại,
    /// và báo đổi vì nội dung đã khác.
    fn check(&mut self) {
        for (dir, watching) in self.dirs.clone() {
            match (watching, dir.is_dir()) {
                (true, false) => self.lost(&dir),
                (false, true) if self.watch(&dir).is_ok() => {
                    self.dirs.insert(dir.clone(), true);
                    self.pending.touch(dir, Instant::now());
                }
                _ => {}
            }
        }
    }

    fn watch(&mut self, dir: &Path) -> notify::Result<()> {
        self.watcher.watch(dir, RecursiveMode::Recursive)
    }

    fn only(&mut self, dirs: &[PathBuf]) {
        let old: Vec<PathBuf> = self
            .dirs
            .keys()
            .filter(|d| !dirs.contains(d))
            .cloned()
            .collect();
        for d in old {
            let _ = self.watcher.unwatch(&d);
            self.dirs.remove(&d);
        }
        for d in dirs {
            if self.dirs.contains_key(d) {
                continue;
            }
            let made = self.watch(d);
            if let Err(e) = &made {
                tracing::warn!(dir = %d.display(), error = %e, "chưa theo dõi được thư mục dev, sẽ thử lại");
            }
            self.dirs.insert(d.clone(), made.is_ok());
        }
    }
}

pub struct DevFolderWatcher {
    tx: Sender<Msg>,
    on_change: Arc<OnceLock<FolderChanged>>,
}

impl DevFolderWatcher {
    /// Không tạo được bộ theo dõi thì app vẫn chạy, chỉ không tự tải lại.
    pub fn new() -> Self {
        let on_change: Arc<OnceLock<FolderChanged>> = Arc::default();
        let (tx, rx) = mpsc::channel::<Msg>();
        let send = tx.clone();
        let made = notify::recommended_watcher(move |ev: notify::Result<notify::Event>| match ev {
            Ok(ev) if ev.need_rescan() => {
                let _ = send.send(Msg::Missed);
            }
            Ok(ev) if !matches!(ev.kind, EventKind::Access(_)) => {
                for p in ev.paths {
                    let _ = send.send(Msg::Path(p));
                }
            }
            Ok(_) => {}
            Err(e) => tracing::warn!(error = %e, "lỗi theo dõi thư mục dev"),
        });
        match made {
            Ok(watcher) => {
                let worker = Worker {
                    watcher,
                    dirs: HashMap::new(),
                    pending: Debouncer::new(QUIET),
                    next_check: Instant::now(),
                };
                let cb = on_change.clone();
                let spawned = std::thread::Builder::new()
                    .name("dev-folder-watcher".into())
                    .spawn(move || worker.run(&rx, &cb));
                if let Err(e) = spawned {
                    tracing::warn!(error = %e, "không chạy được thread theo dõi thư mục dev");
                }
            }
            Err(e) => tracing::warn!(error = %e, "không theo dõi được thư mục dev"),
        }
        Self { tx, on_change }
    }
}

impl Default for DevFolderWatcher {
    fn default() -> Self {
        Self::new()
    }
}

impl Drop for DevFolderWatcher {
    fn drop(&mut self) {
        let _ = self.tx.send(Msg::Stop);
    }
}

impl DevFolderWatch for DevFolderWatcher {
    fn connect(&self, f: FolderChanged) {
        if self.on_change.set(f).is_err() {
            tracing::warn!("bộ theo dõi thư mục dev đã được nối");
        }
    }

    /// Chỉ xếp việc cho thread theo dõi, không chờ.
    fn watch_only(&self, dirs: &[PathBuf]) {
        let _ = self.tx.send(Msg::Only(dirs.to_vec()));
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use super::*;
    use crate::infrastructure::test_support::TempDir;

    #[test]
    fn debounce_coalesces_events() {
        let t0 = Instant::now();
        let at = |ms| t0 + Duration::from_millis(ms);
        let mut d = Debouncer::new(Duration::from_millis(300));
        assert_eq!(d.wait(t0), None);
        d.touch("a".into(), at(0));
        d.touch("a".into(), at(200));
        d.touch("b".into(), at(250));
        assert!(d.take_due(at(400)).is_empty(), "còn đang ghi");
        assert_eq!(d.wait(at(400)), Some(Duration::from_millis(100)));
        assert_eq!(d.take_due(at(500)), vec![PathBuf::from("a")]);
        assert_eq!(d.take_due(at(600)), vec![PathBuf::from("b")]);
        assert!(d.take_due(at(9000)).is_empty(), "chỉ báo một lần");
    }

    #[test]
    fn ignores_hidden_and_node_modules() {
        let root = Path::new("p/plugin");
        assert!(matters(root, Path::new("p/plugin/src/a.js")));
        assert!(!matters(root, Path::new("p/plugin/.git/index")));
        assert!(!matters(root, Path::new("p/plugin/node_modules/x/a.js")));
        assert!(!matters(root, Path::new("p/khac/a.js")));
    }

    fn watching(dirs: &[PathBuf]) -> (DevFolderWatcher, mpsc::Receiver<PathBuf>) {
        let w = DevFolderWatcher::new();
        let (tx, rx) = mpsc::channel();
        let tx = Mutex::new(tx);
        w.connect(Box::new(move |d| {
            let _ = tx.lock().unwrap().send(d.to_path_buf());
        }));
        w.watch_only(dirs);
        std::thread::sleep(SETTLE);
        (w, rx)
    }
    /// `watch_only` chạy ở thread khác; chờ nó xong.
    const SETTLE: Duration = Duration::from_millis(300);
    const LONG: Duration = Duration::from_secs(5);

    #[test]
    fn reports_real_changes_only_in_watched_folders() {
        let tmp = TempDir::new("dev-watch");
        let (a, b) = (tmp.path().join("a"), tmp.path().join("b"));
        std::fs::create_dir_all(&a).unwrap();
        std::fs::create_dir_all(&b).unwrap();
        let (w, rx) = watching(&[a.clone(), b.clone()]);
        std::fs::write(a.join("x.js"), "1").unwrap();
        std::fs::write(a.join("x.js"), "2").unwrap();
        assert_eq!(rx.recv_timeout(LONG).unwrap(), a);
        assert!(rx.recv_timeout(Duration::from_millis(600)).is_err());

        w.watch_only(std::slice::from_ref(&b));
        std::thread::sleep(SETTLE);
        std::fs::write(a.join("x.js"), "3").unwrap();
        assert!(rx.recv_timeout(Duration::from_millis(600)).is_err());
        std::fs::write(b.join("y.js"), "1").unwrap();
        assert_eq!(rx.recv_timeout(LONG).unwrap(), b);
    }

    /// Công cụ build hay xóa rồi tạo lại `dist/`, hoặc đổi tên thư mục tạm thành `dist/`.
    #[test]
    fn keeps_watching_a_folder_that_was_replaced() {
        let tmp = TempDir::new("dev-watch-again");
        let a = tmp.path().join("a");
        std::fs::create_dir_all(&a).unwrap();
        let (_w, rx) = watching(std::slice::from_ref(&a));
        let drain = || while rx.recv_timeout(Duration::from_millis(1500)).is_ok() {};

        std::fs::remove_dir_all(&a).unwrap();
        drain();
        std::fs::create_dir_all(&a).unwrap();
        assert_eq!(rx.recv_timeout(LONG).unwrap(), a, "có lại thì báo một lần");
        drain();
        std::fs::write(a.join("x.js"), "1").unwrap();
        assert_eq!(rx.recv_timeout(LONG).unwrap(), a);

        std::fs::rename(&a, tmp.path().join("cu")).unwrap();
        drain();
        std::fs::create_dir_all(&a).unwrap();
        assert_eq!(rx.recv_timeout(LONG).unwrap(), a);
        drain();
        std::fs::write(a.join("x.js"), "2").unwrap();
        assert_eq!(rx.recv_timeout(LONG).unwrap(), a);
    }
}
