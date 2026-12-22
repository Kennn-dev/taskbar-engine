//! Thread chạy định kỳ cho provider, dừng hẳn khi `stop` (không để thread mồ côi).

use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::thread::{self, JoinHandle};
use std::time::Duration;

#[derive(Default)]
pub struct Ticker {
    stop: Option<Sender<()>>,
    handle: Option<JoinHandle<()>>,
}

impl Ticker {
    /// Gọi `tick` ngay, rồi mỗi `period`, cho tới khi `stop`. Đang chạy thì dừng bản cũ trước.
    pub fn start(&mut self, name: &str, period: Duration, mut tick: impl FnMut() + Send + 'static) {
        self.stop();
        let (tx, rx) = mpsc::channel::<()>();
        let spawned = thread::Builder::new()
            .name(format!("signal-{name}"))
            .spawn(move || loop {
                tick();
                match rx.recv_timeout(period) {
                    Err(RecvTimeoutError::Timeout) => continue,
                    _ => break,
                }
            });
        match spawned {
            Ok(h) => {
                self.stop = Some(tx);
                self.handle = Some(h);
            }
            Err(e) => tracing::error!(error = %e, signal = name, "không tạo được thread tín hiệu"),
        }
    }

    /// Dừng và chờ thread kết thúc. Chưa chạy thì không làm gì.
    pub fn stop(&mut self) {
        if let Some(tx) = self.stop.take() {
            let _ = tx.send(());
        }
        if let Some(h) = self.handle.take() {
            if h.join().is_err() {
                tracing::error!("thread tín hiệu panic");
            }
        }
    }

    pub fn is_running(&self) -> bool {
        self.handle.is_some()
    }
}

impl Drop for Ticker {
    fn drop(&mut self) {
        self.stop();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};
    use std::sync::Arc;

    #[test]
    fn signal_ticker_start_stop_start_without_leak() {
        let n = Arc::new(AtomicU32::new(0));
        let mut t = Ticker::default();
        let c = n.clone();
        t.start("t", Duration::from_millis(5), move || {
            c.fetch_add(1, Ordering::SeqCst);
        });
        thread::sleep(Duration::from_millis(30));
        t.stop();
        assert!(!t.is_running());
        let after_stop = n.load(Ordering::SeqCst);
        assert!(after_stop >= 2, "{after_stop}");
        thread::sleep(Duration::from_millis(20));
        assert_eq!(
            n.load(Ordering::SeqCst),
            after_stop,
            "thread vẫn chạy sau stop"
        );
        let c = n.clone();
        t.start("t", Duration::from_secs(60), move || {
            c.fetch_add(1, Ordering::SeqCst);
        });
        thread::sleep(Duration::from_millis(10));
        t.stop(); // không chờ hết 60 s
        assert_eq!(n.load(Ordering::SeqCst), after_stop + 1);
    }
}
