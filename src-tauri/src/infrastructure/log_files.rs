//! Đọc lại file log của app và mở thư mục chứa nó.

use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::PathBuf;

use crate::application::errors::{AppError, AppErrorCode};
use crate::application::ports::LogFiles;

/// Đủ cho vài nghìn dòng; không đọc cả 3 MB mỗi lần UI làm mới.
const TAIL_BYTES: u64 = 512 * 1024;

pub struct FsLogFiles {
    dir: PathBuf,
}

impl FsLogFiles {
    pub fn new(dir: PathBuf) -> Self {
        Self { dir }
    }
}

impl LogFiles for FsLogFiles {
    fn tail(&self) -> String {
        let mut left = TAIL_BYTES;
        let mut parts = Vec::new();
        for name in ["app.log", "app.1.log"] {
            let Ok(mut f) = File::open(self.dir.join(name)) else {
                continue;
            };
            let len = f.metadata().map(|m| m.len()).unwrap_or(0);
            let take = len.min(left);
            let mut buf = Vec::new();
            if f.seek(SeekFrom::Start(len - take)).is_ok() {
                let _ = f.take(take).read_to_end(&mut buf);
            }
            parts.push(String::from_utf8_lossy(&buf).into_owned());
            left -= take;
            if left == 0 {
                break;
            }
        }
        parts.reverse();
        parts.concat()
    }

    fn open_folder(&self) -> Result<(), AppError> {
        let program = if cfg!(windows) {
            "explorer"
        } else {
            "xdg-open"
        };
        std::process::Command::new(program)
            .arg(&self.dir)
            .spawn()
            .map(|_| ())
            .map_err(|e| AppError::with(AppErrorCode::Io, e.to_string()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infrastructure::test_support::TempDir;

    #[test]
    fn tail_joins_old_file_before_current_and_is_bounded() {
        let tmp = TempDir::new("log-files");
        let logs = FsLogFiles::new(tmp.path().to_path_buf());
        assert_eq!(logs.tail(), "");
        std::fs::write(tmp.path().join("app.1.log"), "cũ\n").unwrap();
        std::fs::write(tmp.path().join("app.log"), "mới\n").unwrap();
        assert_eq!(logs.tail(), "cũ\nmới\n");
        std::fs::write(tmp.path().join("app.log"), vec![b'a'; 600 * 1024]).unwrap();
        assert_eq!(logs.tail().len() as u64, TAIL_BYTES);
    }
}
