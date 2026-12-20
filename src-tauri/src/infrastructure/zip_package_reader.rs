//! Giải nén gói plugin an toàn (review #11) và nén thư mục plugin thành zip.
//!
//! - Đếm file và cộng `size()` khai báo **trước** khi giải nén.
//! - Lúc ghi vẫn đếm byte thật và dừng ngay khi vượt, vì `size()` có thể nói dối.
//! - Tên entry phải qua `enclosed_name()` và `AssetPath::parse`; symlink bị từ chối.
//! - Lỗi thì xóa thư mục staging, không để lại gì.

use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{self, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use zip::read::ZipArchive;
use zip::write::SimpleFileOptions;
use zip::CompressionMethod;

use crate::application::ports::{
    InstancePreset, PackageError, PackageReader, PackageWriter, StagedPackage, StorageError,
};
use crate::domain::catalog::manifest::RawManifest;
use crate::domain::shared::ids::AssetPath;

pub const MAX_PACKAGE_BYTES: u64 = 50 * 1024 * 1024;
pub const MAX_PACKAGE_FILES: usize = 5_000;
const MANIFEST: &str = "manifest.json";
const INSTANCE: &str = "instance.json";

pub struct ZipPackageReader {
    staging_root: PathBuf,
    limit_bytes: u64,
    limit_files: usize,
}

impl ZipPackageReader {
    /// `staging_root` phải cùng ổ đĩa với thư mục cài của `FsPluginRepository`, vì
    /// cài là một lần `rename`. `lib.rs` đặt cả hai dưới `app_data_dir()/plugins`.
    pub fn new(staging_root: PathBuf, limit_bytes: u64, limit_files: usize) -> Self {
        Self {
            staging_root,
            limit_bytes,
            limit_files,
        }
    }

    /// Xóa staging còn sót từ lần chạy trước (app tắt giữa chừng).
    pub fn clean_staging(&self) {
        let _ = fs::remove_dir_all(&self.staging_root);
    }

    fn new_staging_dir(&self) -> io::Result<PathBuf> {
        static N: AtomicU32 = AtomicU32::new(0);
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |d| d.as_nanos());
        let dir = self.staging_root.join(format!(
            "{}-{nanos}-{}",
            std::process::id(),
            N.fetch_add(1, Ordering::SeqCst)
        ));
        fs::create_dir_all(&dir)?;
        Ok(dir)
    }

    fn extract(
        &self,
        archive: &mut ZipArchive<BufReader<File>>,
        entries: &[(usize, AssetPath, bool)],
        dir: &Path,
    ) -> Result<HashSet<AssetPath>, PackageError> {
        let mut files = HashSet::new();
        let mut written: u64 = 0;
        for (index, rel, is_dir) in entries {
            let target = dir.join(rel.as_str());
            if *is_dir {
                fs::create_dir_all(&target).map_err(io_err)?;
                continue;
            }
            if let Some(parent) = target.parent() {
                fs::create_dir_all(parent).map_err(io_err)?;
            }
            let mut entry = archive.by_index(*index).map_err(zip_err)?;
            let mut out = File::create(&target).map_err(io_err)?;
            let remaining = self.limit_bytes - written;
            let n = io::copy(&mut (&mut entry).take(remaining + 1), &mut out).map_err(io_err)?;
            written += n;
            if written > self.limit_bytes {
                return Err(PackageError::TooLarge {
                    limit_bytes: self.limit_bytes,
                });
            }
            files.insert(rel.clone());
        }
        Ok(files)
    }
}

impl PackageReader for ZipPackageReader {
    fn stage(&self, zip: &Path) -> Result<StagedPackage, PackageError> {
        let file = File::open(zip).map_err(io_err)?;
        let mut archive = ZipArchive::new(BufReader::new(file)).map_err(zip_err)?;

        // Thư mục cũng tốn tài nguyên khi tạo: tổng số entry (file + thư mục) tối đa
        // gấp đôi giới hạn file. Kiểm trước cả khi đọc header từng entry.
        let max_entries = self.limit_files.saturating_mul(2);
        if archive.len() > max_entries {
            return Err(PackageError::TooManyFiles {
                limit_files: self.limit_files,
            });
        }

        // Lượt 1: chỉ đọc header. Kiểm tên, số file, tổng kích thước khai báo.
        let mut entries = Vec::new();
        // NTFS không phân biệt hoa thường: `Index.html` và `index.html` là một file.
        let mut seen_lower = HashSet::new();
        let mut declared: u64 = 0;
        let mut count = 0usize;
        for i in 0..archive.len() {
            let entry = archive.by_index_raw(i).map_err(zip_err)?;
            let name = entry.name().map_err(zip_err)?.to_string();
            if name.starts_with("__MACOSX/") {
                continue;
            }
            let unsafe_path = || PackageError::UnsafePath(name.clone());
            if entry.is_symlink() {
                return Err(unsafe_path());
            }
            let enclosed = entry.enclosed_name().ok_or_else(unsafe_path)?;
            let rel = enclosed.to_string_lossy().replace('\\', "/");
            let rel = rel.trim_end_matches('/');
            if entry.is_dir() && rel.is_empty() {
                continue;
            }
            let rel = AssetPath::parse(rel).map_err(|_| unsafe_path())?;
            // `enclosed_name` âm thầm sửa tên (`/abs` → `abs`, `a/../b` → `b`). Gói đúng
            // không bao giờ cần sửa, nên tên đã chuẩn hóa phải khớp đúng tên gốc.
            if rel.as_str() != name.replace('\\', "/").trim_end_matches('/') {
                return Err(unsafe_path());
            }
            if !entry.is_dir() && !seen_lower.insert(rel.as_str().to_lowercase()) {
                return Err(unsafe_path());
            }
            if !entry.is_dir() {
                count += 1;
                declared = declared.saturating_add(entry.size());
            }
            entries.push((i, rel, entry.is_dir()));
        }
        if count > self.limit_files {
            return Err(PackageError::TooManyFiles {
                limit_files: self.limit_files,
            });
        }
        if declared > self.limit_bytes {
            return Err(PackageError::TooLarge {
                limit_bytes: self.limit_bytes,
            });
        }
        if !entries.iter().any(|(_, p, d)| !d && p.as_str() == MANIFEST) {
            return Err(PackageError::ManifestNotAtRoot);
        }

        // Lượt 2: giải nén vào staging mới.
        let dir = self.new_staging_dir().map_err(io_err)?;
        let result = self
            .extract(&mut archive, &entries, &dir)
            .and_then(|files| finish(&dir, files));
        if result.is_err() {
            let _ = fs::remove_dir_all(&dir);
            // Nếu staging_root rỗng thì xóa luôn, để không để lại dấu vết.
            let _ = fs::remove_dir(&self.staging_root);
        }
        result
    }

    fn discard(&self, staged: &StagedPackage) {
        if staged.staging_dir.starts_with(&self.staging_root) {
            let _ = fs::remove_dir_all(&staged.staging_dir);
        }
    }
}

fn finish(dir: &Path, files: HashSet<AssetPath>) -> Result<StagedPackage, PackageError> {
    let raw = fs::read(dir.join(MANIFEST)).map_err(|_| PackageError::ManifestNotAtRoot)?;
    let raw_manifest = RawManifest::from_json(&raw)?;
    let instance_preset = fs::read(dir.join(INSTANCE))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .map(InstancePreset);
    Ok(StagedPackage {
        staging_dir: dir.to_path_buf(),
        raw_manifest,
        files,
        instance_preset,
    })
}

fn io_err(e: io::Error) -> PackageError {
    PackageError::Io(e.to_string())
}

fn zip_err(e: zip::result::ZipError) -> PackageError {
    PackageError::Io(e.to_string())
}

/// Nén một thư mục plugin thành zip (để export). Ghi ra `.tmp` rồi đổi tên.
pub struct ZipPackageWriter;

impl PackageWriter for ZipPackageWriter {
    fn write(
        &self,
        dir: &Path,
        extra: &[(String, Vec<u8>)],
        dest: &Path,
    ) -> Result<(), StorageError> {
        let err = |e: &dyn std::fmt::Display| StorageError(e.to_string());
        let tmp = dest.with_extension("zip.tmp");
        let result = (|| -> Result<(), StorageError> {
            let mut w = zip::ZipWriter::new(File::create(&tmp).map_err(|e| err(&e))?);
            let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
            let skip: HashSet<&str> = extra.iter().map(|(n, _)| n.as_str()).collect();
            for rel in walk_files(dir).map_err(|e| err(&e))? {
                if skip.contains(rel.as_str()) {
                    continue;
                }
                w.start_file(rel.as_str(), opts).map_err(|e| err(&e))?;
                let mut f = File::open(dir.join(&rel)).map_err(|e| err(&e))?;
                io::copy(&mut f, &mut w).map_err(|e| err(&e))?;
            }
            for (name, bytes) in extra {
                w.start_file(name.as_str(), opts).map_err(|e| err(&e))?;
                w.write_all(bytes).map_err(|e| err(&e))?;
            }
            w.finish().map_err(|e| err(&e))?;
            Ok(())
        })();
        match result {
            Ok(()) => fs::rename(&tmp, dest).map_err(|e| err(&e)),
            Err(e) => {
                let _ = fs::remove_file(&tmp);
                Err(e)
            }
        }
    }
}

/// Mọi file trong `dir`, đường dẫn tương đối dùng `/`.
pub(crate) fn walk_files(dir: &Path) -> io::Result<Vec<String>> {
    fn walk(base: &Path, dir: &Path, out: &mut Vec<String>) -> io::Result<()> {
        for e in fs::read_dir(dir)? {
            let e = e?;
            let ty = e.file_type()?;
            let p = e.path();
            if ty.is_dir() {
                walk(base, &p, out)?;
            } else if ty.is_file() {
                let rel = p.strip_prefix(base).unwrap_or(&p);
                out.push(rel.to_string_lossy().replace('\\', "/"));
            }
        }
        Ok(())
    }
    let mut out = Vec::new();
    walk(dir, dir, &mut out)?;
    out.sort();
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infrastructure::test_support::{tree, TempDir};
    use zip::write::SimpleFileOptions;
    use zip::CompressionMethod;

    const MANIFEST: &str = r#"{ "id": "nhat.snow", "name": "Tuyết", "version": "1.0.0",
        "apiVersion": 1, "entry": "index.html", "layout": { "default": "full" } }"#;

    fn make_zip(path: &Path, entries: &[(&str, &[u8])]) {
        let mut w = zip::ZipWriter::new(File::create(path).unwrap());
        let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        for (name, data) in entries {
            if name.ends_with('/') {
                w.add_directory(*name, opts).unwrap();
            } else {
                w.start_file(*name, opts).unwrap();
                w.write_all(data).unwrap();
            }
        }
        w.finish().unwrap();
    }

    struct Env {
        tmp: TempDir,
    }
    impl Env {
        fn new() -> Self {
            Self {
                tmp: TempDir::new("zip"),
            }
        }
        fn staging(&self) -> PathBuf {
            self.tmp.path().join("staging")
        }
        fn zip(&self, entries: &[(&str, &[u8])]) -> PathBuf {
            let p = self.tmp.path().join("in.zip");
            make_zip(&p, entries);
            p
        }
        fn reader(&self, bytes: u64, files: usize) -> ZipPackageReader {
            ZipPackageReader::new(self.staging(), bytes, files)
        }
    }

    #[test]
    fn stages_valid_package() {
        let env = Env::new();
        let zip = env.zip(&[
            ("manifest.json", MANIFEST.as_bytes()),
            ("index.html", b"<p>hi</p>"),
            ("img/", b""),
            ("img/a.png", b"png"),
            ("__MACOSX/._index.html", b"junk"),
            ("instance.json", br#"{ "opacity": 0.5 }"#),
        ]);
        let staged = env.reader(1_000_000, 100).stage(&zip).unwrap();
        let mut files: Vec<&str> = staged.files.iter().map(|p| p.as_str()).collect();
        files.sort();
        assert_eq!(
            files,
            vec!["img/a.png", "index.html", "instance.json", "manifest.json"]
        );
        assert_eq!(
            staged.instance_preset,
            Some(InstancePreset(serde_json::json!({ "opacity": 0.5 })))
        );
        assert!(staged.staging_dir.starts_with(env.staging()));
        assert_eq!(
            std::fs::read(staged.staging_dir.join("img/a.png")).unwrap(),
            b"png"
        );
        assert!(!staged.staging_dir.join("__MACOSX").exists());

        ZipPackageReader::new(env.staging(), 1, 1).discard(&staged);
        assert!(!staged.staging_dir.exists());
    }

    #[test]
    fn rejects_traversal_entry() {
        for evil in [
            "../evil.txt",
            "a/../../evil.txt",
            "/abs.txt",
            "C:/win.txt",
            "a:stream.txt",
        ] {
            let env = Env::new();
            let zip = env.zip(&[("manifest.json", MANIFEST.as_bytes()), (evil, b"x")]);
            let err = env.reader(1_000_000, 100).stage(&zip).unwrap_err();
            assert!(
                matches!(err, PackageError::UnsafePath(_)),
                "{evil}: {err:?}"
            );
            // Không có file nào bị ghi, kể cả trong staging.
            assert!(tree(&env.staging()).is_empty(), "{evil}");
            assert_eq!(tree(env.tmp.path()), vec!["in.zip"], "{evil}");
        }
    }

    #[test]
    fn rejects_declared_size_over_limit_before_extract() {
        let env = Env::new();
        let big = vec![0u8; 5_000];
        let zip = env.zip(&[("manifest.json", MANIFEST.as_bytes()), ("big.bin", &big)]);
        let err = env.reader(1_000, 100).stage(&zip).unwrap_err();
        assert_eq!(err, PackageError::TooLarge { limit_bytes: 1_000 });
        assert!(tree(&env.staging()).is_empty());
    }

    /// Sửa trường "uncompressed size" trong local header và central directory
    /// thành `fake`, để giả một zip bomb khai kích thước nhỏ.
    fn lie_about_sizes(path: &Path, fake: u32) {
        let mut b = std::fs::read(path).unwrap();
        let mut i = 0;
        while i + 4 <= b.len() {
            match &b[i..i + 4] {
                b"PK\x03\x04" => b[i + 22..i + 26].copy_from_slice(&fake.to_le_bytes()),
                b"PK\x01\x02" => b[i + 24..i + 28].copy_from_slice(&fake.to_le_bytes()),
                _ => {}
            }
            i += 1;
        }
        std::fs::write(path, b).unwrap();
    }

    /// Zip khai kích thước nhỏ hơn thật. Thực tế thư viện zip tự phát hiện (lỗi `Io`);
    /// bộ đếm byte thật của mình được kiểm riêng ở `extract_counts_real_bytes`.
    #[test]
    fn stops_when_actual_bytes_exceed_limit() {
        let env = Env::new();
        let bomb = vec![b'a'; 200_000];
        let zip = env.zip(&[("bomb.bin", &bomb), ("manifest.json", MANIFEST.as_bytes())]);
        lie_about_sizes(&zip, 10);
        let err = env.reader(50_000, 100).stage(&zip).unwrap_err();
        // Hoặc bị chặn vì vượt giới hạn, hoặc thư viện zip phát hiện dữ liệu sai:
        // điều bắt buộc là không ghi quá giới hạn và không để lại gì.
        assert!(
            matches!(err, PackageError::TooLarge { .. } | PackageError::Io(_)),
            "{err:?}"
        );
        assert!(tree(&env.staging()).is_empty());
    }

    /// Lớp chặn thứ hai: kể cả khi kích thước khai báo lọt qua (và thư viện zip không
    /// bắt được), bộ đếm byte thật lúc ghi vẫn dừng ở giới hạn.
    #[test]
    fn extract_counts_real_bytes() {
        let env = Env::new();
        let data = vec![b'a'; 5_000];
        let zip = env.zip(&[("manifest.json", MANIFEST.as_bytes()), ("a.bin", &data)]);
        let mut archive = ZipArchive::new(BufReader::new(File::open(&zip).unwrap())).unwrap();
        let entries = vec![
            (0, AssetPath::parse("manifest.json").unwrap(), false),
            (1, AssetPath::parse("a.bin").unwrap(), false),
        ];
        let dir = env.tmp.path().join("out");
        std::fs::create_dir_all(&dir).unwrap();
        let err = env
            .reader(1_000, 100)
            .extract(&mut archive, &entries, &dir)
            .unwrap_err();
        assert_eq!(err, PackageError::TooLarge { limit_bytes: 1_000 });
        let written = std::fs::metadata(dir.join("a.bin")).map_or(0, |m| m.len());
        assert!(written <= 1_001, "đã ghi {written} byte");
    }

    #[test]
    fn rejects_over_5000_files() {
        let env = Env::new();
        let mut entries: Vec<(String, Vec<u8>)> = vec![("manifest.json".into(), MANIFEST.into())];
        for i in 0..5_000 {
            entries.push((format!("f/{i}.txt"), b"x".to_vec()));
        }
        let refs: Vec<(&str, &[u8])> = entries
            .iter()
            .map(|(n, d)| (n.as_str(), d.as_slice()))
            .collect();
        let zip = env.zip(&refs);
        let err = env
            .reader(MAX_PACKAGE_BYTES, MAX_PACKAGE_FILES)
            .stage(&zip)
            .unwrap_err();
        assert_eq!(err, PackageError::TooManyFiles { limit_files: 5_000 });
        assert!(tree(&env.staging()).is_empty());
    }

    #[test]
    fn rejects_too_many_dir_entries() {
        let env = Env::new();
        let mut entries: Vec<(String, Vec<u8>)> = vec![("manifest.json".into(), MANIFEST.into())];
        for i in 0..20 {
            entries.push((format!("d{i}/"), Vec::new()));
        }
        let refs: Vec<(&str, &[u8])> = entries
            .iter()
            .map(|(n, d)| (n.as_str(), d.as_slice()))
            .collect();
        let zip = env.zip(&refs);
        let err = env.reader(1_000_000, 5).stage(&zip).unwrap_err();
        assert_eq!(err, PackageError::TooManyFiles { limit_files: 5 });
        assert!(tree(&env.staging()).is_empty());
    }

    #[test]
    fn rejects_names_differing_only_in_case() {
        let env = Env::new();
        let zip = env.zip(&[
            ("manifest.json", MANIFEST.as_bytes()),
            ("index.html", b"a"),
            ("Index.html", b"b"),
        ]);
        let err = env.reader(1_000_000, 100).stage(&zip).unwrap_err();
        assert!(matches!(err, PackageError::UnsafePath(_)), "{err:?}");
    }

    #[test]
    fn manifest_not_at_root() {
        let env = Env::new();
        let zip = env.zip(&[
            ("snow/manifest.json", MANIFEST.as_bytes()),
            ("snow/index.html", b"x"),
        ]);
        let err = env.reader(1_000_000, 100).stage(&zip).unwrap_err();
        assert_eq!(err, PackageError::ManifestNotAtRoot);
        assert!(tree(&env.staging()).is_empty());
    }

    #[test]
    fn invalid_manifest_json_is_manifest_error() {
        let env = Env::new();
        let zip = env.zip(&[("manifest.json", b"{ not json")]);
        let err = env.reader(1_000_000, 100).stage(&zip).unwrap_err();
        assert!(matches!(err, PackageError::Manifest(_)), "{err:?}");
    }

    #[test]
    fn writer_roundtrip() {
        let env = Env::new();
        let src = env.tmp.path().join("src");
        std::fs::create_dir_all(src.join("img")).unwrap();
        std::fs::write(src.join("manifest.json"), MANIFEST).unwrap();
        std::fs::write(src.join("index.html"), "x").unwrap();
        std::fs::write(src.join("img/a.png"), "png").unwrap();
        let out = env.tmp.path().join("out.zip");
        ZipPackageWriter
            .write(&src, &[("instance.json".into(), b"{}".to_vec())], &out)
            .unwrap();
        let staged = env.reader(1_000_000, 100).stage(&out).unwrap();
        assert_eq!(staged.files.len(), 4);
        assert_eq!(
            staged.instance_preset,
            Some(InstancePreset(serde_json::json!({})))
        );
    }
}
