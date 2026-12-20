//! Log của app ra file xoay vòng theo dung lượng (review #9): `app.log` là file đang ghi,
//! `app.1.log`, `app.2.log` là các file cũ hơn. Tổng cộng tối đa 3 file × 1 MB.

use std::fs::{self, File, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};

use tracing_appender::non_blocking::WorkerGuard;
use tracing_subscriber::{fmt, prelude::*, EnvFilter};

pub const MAX_FILE_BYTES: u64 = 1024 * 1024;
pub const MAX_FILES: usize = 3;
const BASE: &str = "app";

/// Bật `tracing` ghi vào file xoay vòng trong `dir`. Giữ `WorkerGuard` sống suốt
/// thời gian chạy app; drop nó thì log còn trong hàng đợi được ghi nốt.
pub fn init(dir: &Path) -> io::Result<WorkerGuard> {
    let writer = SizeRotatingFile::open(dir, MAX_FILE_BYTES, MAX_FILES)?;
    let (non_blocking, guard) = tracing_appender::non_blocking(writer);
    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));
    let file_layer = fmt::layer().with_writer(non_blocking).with_ansi(false);
    // `try_init` để test hoặc lần gọi thứ hai không làm panic.
    let _ = tracing_subscriber::registry()
        .with(filter)
        .with(file_layer)
        .try_init();
    Ok(guard)
}

/// Writer ghi vào `<dir>/app.log`; vượt `max_bytes` thì đẩy file cũ lên
/// `app.1.log`, `app.2.log`… và bỏ file thứ `max_files` trở đi.
pub struct SizeRotatingFile {
    dir: PathBuf,
    max_bytes: u64,
    max_files: usize,
    file: File,
    written: u64,
}

impl SizeRotatingFile {
    pub fn open(dir: &Path, max_bytes: u64, max_files: usize) -> io::Result<Self> {
        fs::create_dir_all(dir)?;
        let path = file_path(dir, 0);
        let file = OpenOptions::new().create(true).append(true).open(&path)?;
        let written = file.metadata()?.len();
        Ok(Self {
            dir: dir.to_path_buf(),
            max_bytes,
            max_files: max_files.max(1),
            file,
            written,
        })
    }

    fn rotate(&mut self) -> io::Result<()> {
        self.file.flush()?;
        let oldest = file_path(&self.dir, self.max_files - 1);
        if oldest.exists() {
            fs::remove_file(&oldest)?;
        }
        for i in (0..self.max_files - 1).rev() {
            let from = file_path(&self.dir, i);
            if from.exists() {
                fs::rename(&from, file_path(&self.dir, i + 1))?;
            }
        }
        self.file = OpenOptions::new()
            .create(true)
            .write(true)
            .truncate(true)
            .open(file_path(&self.dir, 0))?;
        self.written = 0;
        Ok(())
    }
}

impl Write for SizeRotatingFile {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        if self.written > 0 && self.written + buf.len() as u64 > self.max_bytes {
            self.rotate()?;
        }
        let n = self.file.write(buf)?;
        self.written += n as u64;
        Ok(n)
    }

    fn flush(&mut self) -> io::Result<()> {
        self.file.flush()
    }
}

fn file_path(dir: &Path, index: usize) -> PathBuf {
    if index == 0 {
        dir.join(format!("{BASE}.log"))
    } else {
        dir.join(format!("{BASE}.{index}.log"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("log-sink-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    fn log_files(dir: &Path) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(dir)
            .unwrap()
            .flatten()
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .collect();
        names.sort();
        names
    }

    #[test]
    fn writes_to_app_log() {
        let dir = temp_dir("writes");
        let mut w = SizeRotatingFile::open(&dir, 100, 3).unwrap();
        w.write_all(b"hello\n").unwrap();
        w.flush().unwrap();
        assert_eq!(fs::read_to_string(dir.join("app.log")).unwrap(), "hello\n");
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn rotates_when_size_exceeded() {
        let dir = temp_dir("rotates");
        let mut w = SizeRotatingFile::open(&dir, 10, 3).unwrap();
        w.write_all(b"aaaaaaaa\n").unwrap(); // 9 byte
        w.write_all(b"bbbbbbbb\n").unwrap(); // vượt 10 → xoay
        w.flush().unwrap();
        assert_eq!(
            fs::read_to_string(dir.join("app.1.log")).unwrap(),
            "aaaaaaaa\n"
        );
        assert_eq!(
            fs::read_to_string(dir.join("app.log")).unwrap(),
            "bbbbbbbb\n"
        );
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn keeps_at_most_max_files() {
        let dir = temp_dir("keeps");
        let mut w = SizeRotatingFile::open(&dir, 4, 3).unwrap();
        for c in *b"12345" {
            w.write_all(&[c, c, c, b'\n']).unwrap();
        }
        w.flush().unwrap();
        assert_eq!(log_files(&dir), vec!["app.1.log", "app.2.log", "app.log"]);
        assert_eq!(fs::read_to_string(dir.join("app.log")).unwrap(), "555\n");
        assert_eq!(fs::read_to_string(dir.join("app.2.log")).unwrap(), "333\n");
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn appends_to_existing_log_on_reopen() {
        let dir = temp_dir("reopen");
        {
            let mut w = SizeRotatingFile::open(&dir, 100, 3).unwrap();
            w.write_all(b"one\n").unwrap();
        }
        let mut w = SizeRotatingFile::open(&dir, 100, 3).unwrap();
        w.write_all(b"two\n").unwrap();
        w.flush().unwrap();
        assert_eq!(
            fs::read_to_string(dir.join("app.log")).unwrap(),
            "one\ntwo\n"
        );
        fs::remove_dir_all(&dir).unwrap();
    }
}
