//! Thay dữ liệu của app lúc mở, trước khi có gì đọc nó.
//!
//! ```text
//! <data>/restore/next/        dữ liệu sẽ dùng (từ file sao lưu, hoặc bản trước)
//! <data>/restore/ready        có file này thì lần mở kế tiếp thay dữ liệu
//! <data>/restore/out/         dữ liệu hiện tại đã cất ra (chỉ tồn tại giữa chừng)
//! <data>/restore/moved        đã cất xong mọi thứ, đang đưa bản mới vào
//! <data>/restore/previous/    dữ liệu trước lần thay gần nhất
//! ```
//! Mỗi bước là một lần đổi tên, nên app tắt ở đâu thì lần mở sau làm tiếp từ đó. Đổi tên
//! không được (file đang bị khóa) thì trả mọi thứ về chỗ cũ.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::time::Duration;

use crate::application::ports::RestoreOutcome;

/// Những thứ thuộc về dữ liệu của người dùng, đường dẫn tính từ thư mục dữ liệu.
/// `dev-folders.json` không nằm đây: nó là đường dẫn trên đúng máy này.
pub const ITEMS: [&str; 4] = [
    "app-data.json",
    "instances",
    "plugin-data",
    "plugins/installed",
];

const RESTORED: &str = "restored";
const WENT_BACK: &str = "went-back";

pub struct SwapDirs {
    data: PathBuf,
    root: PathBuf,
}

impl SwapDirs {
    pub fn new(data: &Path) -> Self {
        Self {
            data: data.to_path_buf(),
            root: data.join("restore"),
        }
    }

    pub fn staging(&self) -> PathBuf {
        self.root.join("staging")
    }
    fn next(&self) -> PathBuf {
        self.root.join("next")
    }
    fn out(&self) -> PathBuf {
        self.root.join("out")
    }
    fn previous(&self) -> PathBuf {
        self.root.join("previous")
    }
    fn ready(&self) -> PathBuf {
        self.root.join("ready")
    }
    fn moved(&self) -> PathBuf {
        self.root.join("moved")
    }

    pub fn has_previous(&self) -> bool {
        self.previous().is_dir()
    }

    /// Dùng thư mục `dir` (cùng ổ đĩa) ở lần mở kế tiếp.
    pub fn schedule(&self, dir: &Path) -> io::Result<()> {
        self.schedule_as(dir, RESTORED)
    }

    /// Quay về bản trước ở lần mở kế tiếp.
    pub fn schedule_previous(&self) -> io::Result<()> {
        self.schedule_as(&self.previous(), WENT_BACK)
    }

    fn schedule_as(&self, dir: &Path, why: &str) -> io::Result<()> {
        remove_file(&self.ready())?;
        // Còn sót từ một lần thay chưa dọn xong: để lại thì lần sau tưởng là dữ liệu vừa cất.
        remove_file(&self.moved())?;
        remove_dir(&self.out())?;
        remove_dir(&self.next())?;
        fs::rename(dir, self.next())?;
        // `ready` có mặt là đủ mọi thứ: viết sau cùng, và viết nguyên tử.
        let tmp = self.root.join("ready.tmp");
        fs::write(&tmp, why)?;
        fs::rename(&tmp, self.ready())
    }

    /// Gọi một lần lúc mở app. `None`: không có gì phải thay.
    pub fn apply_pending(&self) -> Option<RestoreOutcome> {
        let _ = remove_dir(&self.staging());
        let marker = if self.moved().is_file() {
            self.moved()
        } else if self.ready().is_file() {
            self.ready()
        } else {
            return None;
        };
        let why = fs::read_to_string(marker).unwrap_or_default();
        match self.swap() {
            Ok(()) => {
                tracing::info!(%why, "đã thay dữ liệu của app");
                Some(if why.trim() == WENT_BACK {
                    RestoreOutcome::WentBack
                } else {
                    RestoreOutcome::Restored
                })
            }
            Err(e) => {
                tracing::error!(error = %e, "không thay được dữ liệu, trả lại bản cũ");
                if let Err(e) = self.roll_back(why.trim() == WENT_BACK) {
                    tracing::error!(error = %e, "không trả lại hết được dữ liệu cũ, xem thư mục restore/out");
                }
                Some(RestoreOutcome::Failed)
            }
        }
    }

    fn swap(&self) -> io::Result<()> {
        if !self.moved().is_file() {
            for item in ITEMS {
                move_item(&self.data, &self.out(), item)?;
            }
            fs::create_dir_all(self.out())?;
            rename(&self.ready(), &self.moved())?;
        }
        for item in ITEMS {
            move_item(&self.next(), &self.data, item)?;
        }
        // Từ đây dữ liệu mới đã ở đúng chỗ: không còn gì để trả lại, lỗi chỉ ghi log.
        let finish = remove_dir(&self.previous())
            .and_then(|()| {
                if self.out().is_dir() {
                    rename(&self.out(), &self.previous())?;
                }
                Ok(())
            })
            .and_then(|()| remove_file(&self.moved()))
            .and_then(|()| remove_dir(&self.next()));
        if let Err(e) = finish {
            tracing::warn!(error = %e, "chưa dọn xong sau khi thay dữ liệu");
            let _ = remove_file(&self.moved());
        }
        Ok(())
    }

    /// Trả dữ liệu cũ về chỗ. Món nào đã thay bằng bản mới thì đưa bản mới về `next`.
    fn roll_back(&self, going_back: bool) -> io::Result<()> {
        if self.moved().is_file() {
            for item in ITEMS {
                if !self.next().join(item).exists() {
                    move_item(&self.data, &self.next(), item)?;
                }
            }
        }
        for item in ITEMS {
            move_item(&self.out(), &self.data, item)?;
        }
        remove_file(&self.moved())?;
        remove_file(&self.ready())?;
        remove_dir(&self.out())?;
        // Lần quay về không được thì "bản trước" vẫn phải còn.
        if going_back && self.next().is_dir() && !self.previous().exists() {
            rename(&self.next(), &self.previous())?;
        }
        remove_dir(&self.next())
    }
}

/// Chuyển `from/item` sang `to/item`. Không có thì bỏ qua.
fn move_item(from: &Path, to: &Path, item: &str) -> io::Result<()> {
    let (src, dest) = (from.join(item), to.join(item));
    if !src.exists() {
        return Ok(());
    }
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent)?;
    }
    rename(&src, &dest)
}

/// Phần mềm diệt virus hay giữ file vừa đóng trong giây lát: thử lại vài lần.
fn rename(from: &Path, to: &Path) -> io::Result<()> {
    let mut tries = 0;
    loop {
        match fs::rename(from, to) {
            Err(e) if tries < 10 && e.kind() == io::ErrorKind::PermissionDenied => {
                tries += 1;
                std::thread::sleep(Duration::from_millis(100));
            }
            other => return other,
        }
    }
}

fn remove_file(p: &Path) -> io::Result<()> {
    ignore_missing(fs::remove_file(p))
}

fn remove_dir(p: &Path) -> io::Result<()> {
    ignore_missing(fs::remove_dir_all(p))
}

fn ignore_missing(r: io::Result<()>) -> io::Result<()> {
    match r {
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
        other => other,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infrastructure::test_support::TempDir;

    fn put(dir: &Path, rel: &str, text: &str) {
        let p = dir.join(rel);
        fs::create_dir_all(p.parent().unwrap()).unwrap();
        fs::write(p, text).unwrap();
    }
    fn read(dir: &Path, rel: &str) -> Option<String> {
        fs::read_to_string(dir.join(rel)).ok()
    }

    /// Máy đang có dữ liệu "cũ"; `staged` là dữ liệu "mới", không có `plugin-data`.
    fn fixture() -> (TempDir, SwapDirs, PathBuf) {
        let tmp = TempDir::new("swap");
        let data = tmp.path().to_path_buf();
        put(&data, "app-data.json", "cũ");
        put(&data, "plugin-data/p_a.json", "cũ");
        put(&data, "plugins/installed/a/manifest.json", "cũ");
        put(&data, "plugins/dev-folders.json", "máy này");
        let d = SwapDirs::new(&data);
        let staged = d.staging().join("x");
        put(&staged, "app-data.json", "mới");
        put(&staged, "instances/i/files/a.png", "mới");
        put(&staged, "plugins/installed/b/manifest.json", "mới");
        (tmp, d, staged)
    }

    fn assert_new(data: &Path) {
        assert_eq!(read(data, "app-data.json").as_deref(), Some("mới"));
        assert_eq!(
            read(data, "instances/i/files/a.png").as_deref(),
            Some("mới")
        );
        assert!(!data.join("plugin-data").exists());
        assert!(!data.join("plugins/installed/a").exists());
        assert!(data.join("plugins/installed/b").exists());
        assert_eq!(
            read(data, "plugins/dev-folders.json").as_deref(),
            Some("máy này")
        );
    }
    fn assert_old(data: &Path) {
        assert_eq!(read(data, "app-data.json").as_deref(), Some("cũ"));
        assert_eq!(read(data, "plugin-data/p_a.json").as_deref(), Some("cũ"));
        assert!(!data.join("instances").exists());
        assert!(data.join("plugins/installed/a").exists());
        assert!(!data.join("plugins/installed/b").exists());
    }

    #[test]
    fn nothing_scheduled_changes_nothing() {
        let (tmp, d, _) = fixture();
        assert_eq!(d.apply_pending(), None);
        assert_old(tmp.path());
        assert!(!d.staging().exists(), "dọn file tạm của lần chạy trước");
    }

    #[test]
    fn restore_then_go_back_and_forth() {
        let (tmp, d, staged) = fixture();
        d.schedule(&staged).unwrap();
        assert_old(tmp.path());
        assert_eq!(d.apply_pending(), Some(RestoreOutcome::Restored));
        assert_new(tmp.path());
        assert!(d.has_previous());
        assert_eq!(d.apply_pending(), None);

        d.schedule_previous().unwrap();
        assert_eq!(d.apply_pending(), Some(RestoreOutcome::WentBack));
        assert_old(tmp.path());
        d.schedule_previous().unwrap();
        assert_eq!(d.apply_pending(), Some(RestoreOutcome::WentBack));
        assert_new(tmp.path());
    }

    /// App tắt sau bất kỳ lần đổi tên nào thì lần mở sau vẫn tới cùng một kết quả.
    #[test]
    fn interrupted_anywhere_it_finishes_next_time() {
        for stop in 0..8 {
            let (tmp, d, staged) = fixture();
            d.schedule(&staged).unwrap();
            let data = tmp.path();
            let mut steps: Vec<Box<dyn Fn()>> = Vec::new();
            for item in ITEMS {
                steps.push(Box::new(|| move_item(data, &d.out(), item).unwrap()));
            }
            steps.push(Box::new(|| fs::rename(d.ready(), d.moved()).unwrap()));
            for item in &ITEMS[..3] {
                steps.push(Box::new(|| move_item(&d.next(), data, item).unwrap()));
            }
            for s in &steps[..stop] {
                s();
            }
            assert_eq!(
                d.apply_pending(),
                Some(RestoreOutcome::Restored),
                "dừng sau bước {stop}"
            );
            assert_new(data);
            assert!(d.has_previous());
        }
    }

    /// Không đưa được bản mới vào (ở đây: chỗ đặt đã bị thứ khác chiếm) thì bản cũ còn
    /// nguyên và chạy tiếp.
    #[test]
    fn failure_rolls_back() {
        let (tmp, d, staged) = fixture();
        d.schedule(&staged).unwrap();
        // `out/instances/...` là file nên không tạo được thư mục cha cho `plugins/installed`.
        put(&d.root, "out/plugins", "chặn");
        assert_eq!(d.apply_pending(), Some(RestoreOutcome::Failed));
        assert_old(tmp.path());
        assert_eq!(d.apply_pending(), None, "không thử lại mãi");
    }

    #[test]
    fn failed_go_back_keeps_the_previous_version() {
        let (tmp, d, staged) = fixture();
        d.schedule(&staged).unwrap();
        d.apply_pending();
        d.schedule_previous().unwrap();
        put(&d.root, "out/plugins", "chặn");
        assert_eq!(d.apply_pending(), Some(RestoreOutcome::Failed));
        assert_new(tmp.path());
        assert!(d.has_previous());
    }
}
