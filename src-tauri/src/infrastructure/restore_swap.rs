//! Thay dữ liệu của app lúc mở, trước khi có gì đọc nó.
//!
//! ```text
//! <data>/restore/next/        dữ liệu sẽ dùng (từ file sao lưu, hoặc bản trước)
//! <data>/restore/ready        có file này thì lần mở kế tiếp thay dữ liệu
//! <data>/restore/out/         dữ liệu hiện tại đã cất ra (chỉ tồn tại giữa chừng)
//! <data>/restore/moved        đã cất xong mọi thứ, đang đưa bản mới vào
//! <data>/restore/previous/    dữ liệu trước lần thay gần nhất
//! <data>/restore/back         `next` lấy từ `previous`, không phải từ file sao lưu
//! <data>/restore/undo         thay không được, đang trả dữ liệu cũ về chỗ
//! <data>/restore/aside/       thứ app tự tạo khi chạy lúc dữ liệu cũ chưa về đủ
//! ```
//! Mỗi bước là một lần đổi tên, nên app tắt ở đâu thì lần mở sau làm tiếp từ đó. Đổi tên
//! không được (file đang bị khóa) thì trả mọi thứ về chỗ cũ.

use std::fs;
use std::io::{self, Write};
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
    fn back(&self) -> PathBuf {
        self.root.join("back")
    }
    fn undo(&self) -> PathBuf {
        self.root.join("undo")
    }

    pub fn has_previous(&self) -> bool {
        self.previous().is_dir()
    }

    /// Dùng thư mục `dir` (cùng ổ đĩa) ở lần mở kế tiếp.
    pub fn schedule(&self, dir: &Path) -> io::Result<()> {
        self.settle()?;
        self.schedule_as(dir, RESTORED)
    }

    /// Quay về bản trước ở lần mở kế tiếp.
    pub fn schedule_previous(&self) -> io::Result<()> {
        self.settle()?;
        // `next` sắp là bản duy nhất của dữ liệu đó: đánh dấu để `settle` biết mà trả lại.
        fs::create_dir_all(&self.root)?;
        write_synced(&self.back(), WENT_BACK)?;
        self.schedule_as(&self.previous(), WENT_BACK)
    }

    fn schedule_as(&self, dir: &Path, why: &str) -> io::Result<()> {
        let done = rename(dir, &self.next()).and_then(|()| {
            // `ready` có mặt là đủ mọi thứ: viết sau cùng, và viết nguyên tử.
            let tmp = self.root.join("ready.tmp");
            write_synced(&tmp, why)?;
            rename(&tmp, &self.ready())
        });
        if done.is_err() {
            if let Err(e) = self.settle() {
                tracing::warn!(error = %e, "chưa dọn được sau khi xếp lịch hỏng");
            }
        }
        done
    }

    /// Bỏ mọi lần thay còn dở mà không cần làm tiếp, và giữ lại bản trước dù nó đang nằm ở
    /// đâu. Chỉ gọi khi dữ liệu đang dùng đã đúng chỗ (sau `apply_pending`).
    fn settle(&self) -> io::Result<()> {
        if self.undo().is_file() {
            return Err(io::Error::other(
                "dữ liệu cũ chưa trả lại xong, cần mở lại app",
            ));
        }
        remove_file(&self.ready())?;
        remove_file(&self.moved())?;
        if self.out().is_dir() {
            // Thay xong nhưng chưa kịp cất: đây mới là bản trước gần nhất.
            remove_dir(&self.previous())?;
            rename(&self.out(), &self.previous())?;
        } else if self.back().is_file() && self.next().is_dir() && !self.has_previous() {
            rename(&self.next(), &self.previous())?;
        }
        remove_dir(&self.next())?;
        remove_file(&self.back())
    }

    /// Gọi một lần lúc mở app. `None`: không có gì phải thay.
    pub fn apply_pending(&self) -> Option<RestoreOutcome> {
        let _ = remove_dir(&self.staging());
        if self.undo().is_file() {
            return Some(self.give_back());
        }
        let marker = if self.moved().is_file() {
            self.moved()
        } else if self.ready().is_file() {
            self.ready()
        } else {
            if self.root.is_dir() {
                if let Err(e) = self.settle() {
                    tracing::warn!(error = %e, "chưa dọn được thư mục restore");
                }
            }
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
                // Từ đây chỉ có trả lại, không thay tiếp, kể cả khi app tắt giữa chừng.
                if let Err(e) = write_synced(&self.undo(), "") {
                    tracing::error!(error = %e, "không đánh dấu được việc trả lại");
                }
                Some(self.give_back())
            }
        }
    }

    fn give_back(&self) -> RestoreOutcome {
        match self.roll_back() {
            Ok(()) => RestoreOutcome::Failed,
            Err(e) => {
                tracing::error!(error = %e, "chưa trả lại hết dữ liệu cũ (restore/out), lần mở sau làm tiếp");
                RestoreOutcome::Stuck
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
        // Lần mở sau (hoặc lần xếp lịch sau) `settle` dọn nốt.
        if let Err(e) = self.finish() {
            tracing::warn!(error = %e, "chưa dọn xong sau khi thay dữ liệu");
            let _ = remove_file(&self.moved());
        }
        Ok(())
    }

    /// `out` thành bản trước. Không có `out` nghĩa là lần chạy trước đã làm bước đó rồi:
    /// lúc ấy `previous` chính là dữ liệu vừa bị thay, không được xóa.
    fn finish(&self) -> io::Result<()> {
        if self.out().is_dir() {
            remove_dir(&self.previous())?;
            rename(&self.out(), &self.previous())?;
        }
        remove_dir(&self.next())?;
        remove_file(&self.back())?;
        remove_file(&self.moved())
    }

    /// Trả dữ liệu cũ về chỗ. Dừng ở đâu thì gọi lại sẽ làm tiếp từ đó.
    fn roll_back(&self) -> io::Result<()> {
        if self.moved().is_file() {
            // Món nào đã thay bằng bản mới thì đưa bản mới về `next`.
            for item in ITEMS {
                if !self.next().join(item).exists() {
                    move_item(&self.data, &self.next(), item)?;
                }
            }
            // Từ đây thứ nằm trong `data` là dữ liệu cũ, không được chuyển đi nữa.
            remove_file(&self.moved())?;
        }
        for item in ITEMS {
            if self.out().join(item).exists() && self.data.join(item).exists() {
                // App đã chạy khi thiếu món này và tự tạo bản trống: cất riêng, bản cũ mới đúng.
                let aside = self.root.join("aside");
                remove_any(&aside.join(item))?;
                move_item(&self.data, &aside, item)?;
            }
            move_item(&self.out(), &self.data, item)?;
        }
        remove_dir(&self.out())?;
        // Lần quay về không được thì "bản trước" vẫn phải còn.
        if self.back().is_file() && self.next().is_dir() && !self.has_previous() {
            rename(&self.next(), &self.previous())?;
        }
        remove_file(&self.ready())?;
        remove_file(&self.undo())
        // `next` còn lại thì `settle` dọn.
    }
}

/// Chuyển `from/item` sang `to/item`. Không có thì bỏ qua; đích đã có thì báo lỗi, vì đổi
/// tên sẽ âm thầm đè mất file ở đích.
fn move_item(from: &Path, to: &Path, item: &str) -> io::Result<()> {
    let (src, dest) = (from.join(item), to.join(item));
    if !src.exists() {
        return Ok(());
    }
    if dest.exists() {
        return Err(io::Error::new(
            io::ErrorKind::AlreadyExists,
            format!("đã có {}", dest.display()),
        ));
    }
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent)?;
    }
    rename(&src, &dest)
}

fn write_synced(p: &Path, text: &str) -> io::Result<()> {
    let mut f = fs::File::create(p)?;
    f.write_all(text.as_bytes())?;
    f.sync_all()
}

fn remove_any(p: &Path) -> io::Result<()> {
    if p.is_dir() {
        remove_dir(p)
    } else {
        remove_file(p)
    }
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

    type Step<'a> = Box<dyn Fn() + 'a>;

    /// Từng bước của một lần thay, đúng thứ tự của `swap` và `finish`.
    fn swap_steps<'a>(d: &'a SwapDirs, data: &'a Path) -> Vec<Step<'a>> {
        let mut steps: Vec<Step> = Vec::new();
        for item in ITEMS {
            steps.push(Box::new(move || move_item(data, &d.out(), item).unwrap()));
        }
        steps.push(Box::new(|| fs::rename(d.ready(), d.moved()).unwrap()));
        for item in ITEMS {
            steps.push(Box::new(move || move_item(&d.next(), data, item).unwrap()));
        }
        steps.push(Box::new(|| remove_dir(&d.previous()).unwrap()));
        steps.push(Box::new(|| fs::rename(d.out(), d.previous()).unwrap()));
        steps.push(Box::new(|| remove_dir(&d.next()).unwrap()));
        steps.push(Box::new(|| remove_file(&d.back()).unwrap()));
        steps
    }

    /// App tắt sau bất kỳ bước nào, kể cả lúc dọn, thì lần mở sau vẫn tới cùng một kết quả.
    #[test]
    fn interrupted_anywhere_it_finishes_next_time() {
        for stop in 0..=13 {
            let (tmp, d, staged) = fixture();
            let data = tmp.path();
            put(&d.previous(), "app-data.json", "cũ hơn nữa");
            d.schedule(&staged).unwrap();
            let steps = swap_steps(&d, data);
            assert_eq!(steps.len(), 13);
            for s in &steps[..stop] {
                s();
            }
            assert_eq!(
                d.apply_pending(),
                Some(RestoreOutcome::Restored),
                "dừng sau bước {stop}"
            );
            assert_new(data);
            assert_old(&d.previous());
            assert_eq!(d.apply_pending(), None);
            assert_old(&d.previous());
        }
    }

    /// Thay không được rồi app tắt giữa lúc trả lại: lần mở sau trả lại tiếp, không thay tiếp.
    #[test]
    fn interrupted_giving_back_never_loses_the_old_data() {
        for swapped in 0..=9 {
            for stop in 0..=9 {
                let (tmp, d, staged) = fixture();
                let data = tmp.path();
                d.schedule(&staged).unwrap();
                for s in &swap_steps(&d, data)[..swapped] {
                    s();
                }
                fs::write(d.undo(), "").unwrap();
                let (dirs, mut steps) = (&d, Vec::<Step>::new());
                if d.moved().is_file() {
                    for item in ITEMS {
                        steps.push(Box::new(move || {
                            if !dirs.next().join(item).exists() {
                                move_item(data, &dirs.next(), item).unwrap();
                            }
                        }));
                    }
                    steps.push(Box::new(|| remove_file(&d.moved()).unwrap()));
                }
                for item in ITEMS {
                    steps.push(Box::new(move || {
                        move_item(&dirs.out(), data, item).unwrap()
                    }));
                }
                for s in steps.iter().take(stop) {
                    s();
                }
                assert_eq!(d.apply_pending(), Some(RestoreOutcome::Failed));
                assert_old(data);
                assert_eq!(d.apply_pending(), None, "{swapped}/{stop}");
                assert_old(data);
            }
        }
    }

    /// Chưa trả lại hết mà app vẫn chạy và tự lưu dữ liệu trống: lần mở sau bản cũ thắng.
    #[test]
    fn data_saved_while_stuck_does_not_replace_the_old_data() {
        let (tmp, d, staged) = fixture();
        let data = tmp.path();
        d.schedule(&staged).unwrap();
        for s in &swap_steps(&d, data)[..2] {
            s();
        }
        put(data, "app-data.json", "trống");
        put(&d.root, "aside", "chặn");
        assert_eq!(d.apply_pending(), Some(RestoreOutcome::Stuck));
        assert!(
            d.schedule_previous().is_err(),
            "chưa xong thì không xếp lịch mới"
        );
        assert_eq!(read(&d.out(), "app-data.json").as_deref(), Some("cũ"));

        fs::remove_file(d.root.join("aside")).unwrap();
        assert_eq!(d.apply_pending(), Some(RestoreOutcome::Failed));
        assert_old(data);
        assert_eq!(
            read(&d.root, "aside/app-data.json").as_deref(),
            Some("trống")
        );
    }

    /// Xếp lịch quay về mà dừng giữa chừng, hoặc không ghi được `ready`: bản trước vẫn còn.
    #[test]
    fn half_scheduled_go_back_keeps_the_previous_version() {
        let (tmp, d, staged) = fixture();
        d.schedule(&staged).unwrap();
        d.apply_pending();
        fs::write(d.back(), WENT_BACK).unwrap();
        fs::rename(d.previous(), d.next()).unwrap();
        assert_eq!(d.apply_pending(), None);
        assert_new(tmp.path());
        assert_old(&d.previous());

        fs::create_dir(d.root.join("ready.tmp")).unwrap();
        assert!(d.schedule_previous().is_err());
        assert_old(&d.previous());
        assert_eq!(d.apply_pending(), None);
        assert_old(&d.previous());
    }

    /// Đang chờ quay về mà lại khôi phục từ file: bản đang chờ không bị mất oan.
    #[test]
    fn scheduling_again_replaces_the_earlier_schedule() {
        let (tmp, d, staged) = fixture();
        put(&d.previous(), "app-data.json", "cũ hơn nữa");
        d.schedule_previous().unwrap();
        d.schedule(&staged).unwrap();
        assert_eq!(
            read(&d.previous(), "app-data.json").as_deref(),
            Some("cũ hơn nữa")
        );
        assert_eq!(d.apply_pending(), Some(RestoreOutcome::Restored));
        assert_new(tmp.path());
        assert_old(&d.previous());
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
