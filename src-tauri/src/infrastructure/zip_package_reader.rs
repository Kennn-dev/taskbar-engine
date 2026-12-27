//! Giải nén gói plugin an toàn (review #11) và nén thư mục plugin thành zip.
//!
//! - Đếm file và cộng `size()` khai báo **trước** khi giải nén.
//! - Lúc ghi vẫn đếm byte thật và dừng ngay khi vượt, vì `size()` có thể nói dối.
//! - Tên entry phải qua `enclosed_name()` và `AssetPath::parse`; symlink bị từ chối.
//! - Lỗi thì xóa thư mục staging, không để lại gì.

use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{self, BufReader, Read};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use zip::read::ZipArchive;
use zip::write::SimpleFileOptions;
use zip::CompressionMethod;

use crate::application::ports::{
    ExtraContent, ExtraFile, InnerPackage, InstancePreset, PackageError, PackageReader,
    PackageWriter, StagedPackage, PRESET_FILE, PRESET_IMAGES_DIR,
};
use crate::domain::catalog::manifest::RawManifest;
use crate::domain::shared::ids::AssetPath;

pub const MAX_PACKAGE_BYTES: u64 = 50 * 1024 * 1024;
pub const MAX_PACKAGE_FILES: usize = 5_000;
/// Số gói plugin tối đa trong một file zip ngoài: mỗi gói xem trước chiếm một staging.
pub const MAX_INNER_PACKAGES: usize = 100;
/// `instance.json` lớn hơn mức này thì bỏ qua cấu hình, plugin vẫn cài được.
const MAX_PRESET_BYTES: u64 = 1024 * 1024;
const MANIFEST: &str = "manifest.json";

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
            let n = io::copy(&mut (&mut entry).take(remaining + 1), &mut out).map_err(read_err)?;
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

impl ZipPackageReader {
    /// Mở zip. Thư mục cũng tốn tài nguyên khi tạo: tổng số entry (file + thư mục) tối đa
    /// gấp đôi giới hạn file. Kiểm trước cả khi đọc header từng entry.
    fn open(&self, zip: &Path) -> Result<ZipArchive<BufReader<File>>, PackageError> {
        let file = File::open(zip).map_err(io_err)?;
        let archive = ZipArchive::new(BufReader::new(file)).map_err(zip_err)?;
        if archive.len() > self.limit_files.saturating_mul(2) {
            return Err(PackageError::TooManyFiles {
                limit_files: self.limit_files,
            });
        }
        Ok(archive)
    }

    /// Chép gói thứ `index` ra `dest`, dừng khi vượt giới hạn (kích thước khai báo có thể sai).
    fn copy_inner(
        &self,
        archive: &mut ZipArchive<BufReader<File>>,
        index: u32,
        dest: &Path,
    ) -> Result<(), PackageError> {
        let entry = archive.by_index(index as usize).map_err(zip_err)?;
        let mut out = File::create(dest).map_err(io_err)?;
        let n = io::copy(&mut entry.take(self.limit_bytes + 1), &mut out).map_err(read_err)?;
        if n > self.limit_bytes {
            return Err(PackageError::TooLarge {
                limit_bytes: self.limit_bytes,
            });
        }
        Ok(())
    }

    /// Giải nén an toàn vào một thư mục staging mới, `then` đọc kết quả. Zip phải có file
    /// `must_have` ở gốc. Lỗi ở đâu cũng không để lại gì trên ổ đĩa.
    pub(crate) fn unpack<T>(
        &self,
        zip: &Path,
        must_have: &str,
        then: impl FnOnce(&Path, HashSet<AssetPath>) -> Result<T, PackageError>,
    ) -> Result<T, PackageError> {
        let mut archive = self.open(zip)?;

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
        if !entries
            .iter()
            .any(|(_, p, d)| !d && p.as_str() == must_have)
        {
            return Err(PackageError::ManifestNotAtRoot);
        }

        // Lượt 2: giải nén vào staging mới.
        let dir = self.new_staging_dir().map_err(io_err)?;
        let result = self
            .extract(&mut archive, &entries, &dir)
            .and_then(|files| then(&dir, files));
        if result.is_err() {
            let _ = fs::remove_dir_all(&dir);
            // Nếu staging_root rỗng thì xóa luôn, để không để lại dấu vết.
            let _ = fs::remove_dir(&self.staging_root);
        }
        result
    }
}

impl PackageReader for ZipPackageReader {
    fn stage(&self, zip: &Path) -> Result<StagedPackage, PackageError> {
        self.unpack(zip, MANIFEST, finish)
    }

    fn inner_packages(&self, zip: &Path) -> Result<Vec<InnerPackage>, PackageError> {
        let mut archive = self.open(zip)?;
        let mut found = Vec::new();
        for i in 0..archive.len() {
            let entry = archive.by_index_raw(i).map_err(zip_err)?;
            let name = entry.name().map_err(zip_err)?.replace('\\', "/");
            if name == MANIFEST {
                return Ok(Vec::new());
            }
            let base = name.rsplit('/').next().unwrap_or(&name);
            let is_package = entry.is_file()
                && base.to_ascii_lowercase().ends_with(".zip")
                && !base.starts_with('.')
                && !name.starts_with("__MACOSX/");
            if let (true, Ok(index)) = (is_package, u32::try_from(i)) {
                found.push(InnerPackage { index, name });
            }
        }
        if found.len() > MAX_INNER_PACKAGES {
            return Err(PackageError::TooManyPackages {
                limit: MAX_INNER_PACKAGES,
            });
        }
        Ok(found)
    }

    fn stage_inner(&self, zip: &Path, index: u32) -> Result<StagedPackage, PackageError> {
        let mut archive = self.open(zip)?;
        let dir = self.new_staging_dir().map_err(io_err)?;
        // Tên trong zip không được dùng làm đường dẫn: file tạm luôn tên `inner.zip`.
        let tmp = dir.join("inner.zip");
        let result = self
            .copy_inner(&mut archive, index, &tmp)
            .and_then(|()| self.stage(&tmp));
        let _ = fs::remove_dir_all(&dir);
        if result.is_err() {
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
    let preset = dir.join(PRESET_FILE);
    let instance_preset = fs::metadata(&preset)
        .ok()
        .filter(|m| m.len() <= MAX_PRESET_BYTES)
        .and_then(|_| fs::read(&preset).ok())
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
    match e {
        zip::result::ZipError::Io(e) => read_err(e),
        e => PackageError::BadZip(e.to_string()),
    }
}

/// Lỗi khi đọc nội dung zip: dữ liệu hỏng (sai checksum, cụt) khác với lỗi ổ đĩa.
fn read_err(e: io::Error) -> PackageError {
    match e.kind() {
        io::ErrorKind::InvalidData | io::ErrorKind::InvalidInput | io::ErrorKind::UnexpectedEof => {
            PackageError::BadZip(e.to_string())
        }
        _ => io_err(e),
    }
}

/// Nén một thư mục plugin thành zip (để export). Ghi ra file tạm tên ngẫu nhiên cạnh
/// `dest` rồi đổi tên, nên không đụng file nào khác của người dùng.
pub struct ZipPackageWriter {
    limit_bytes: u64,
    limit_files: usize,
}

impl ZipPackageWriter {
    /// Trần giống lúc import: gói vượt trần thì người nhận không mở được.
    pub fn new(limit_bytes: u64, limit_files: usize) -> Self {
        Self {
            limit_bytes,
            limit_files,
        }
    }
}

impl ZipPackageWriter {
    /// Ghi các file `sources` thành zip ở `dest`, qua file tạm cạnh nó.
    pub(crate) fn write_files(
        &self,
        sources: &[(String, ExtraContent)],
        dest: &Path,
    ) -> Result<(), PackageError> {
        if sources.len() > self.limit_files {
            return Err(PackageError::TooManyFiles {
                limit_files: self.limit_files,
            });
        }
        let tmp = dest.with_file_name(format!("{}.tmp", uuid::Uuid::new_v4()));
        let result = self
            .pack(sources, &tmp)
            .and_then(|()| fs::rename(&tmp, dest).map_err(io_err));
        if result.is_err() {
            let _ = fs::remove_file(&tmp);
        }
        result
    }

    fn pack(&self, sources: &[(String, ExtraContent)], tmp: &Path) -> Result<(), PackageError> {
        let mut w = zip::ZipWriter::new(File::create_new(tmp).map_err(io_err)?);
        let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        let mut total: u64 = 0;
        for (name, content) in sources {
            w.start_file(name.as_str(), opts).map_err(write_err)?;
            // Đọc dư một byte để biết đã vượt trần mà không nén cả file lớn.
            let room = self.limit_bytes - total + 1;
            total += match content {
                ExtraContent::Bytes(b) => io::copy(&mut b.as_slice().take(room), &mut w),
                ExtraContent::File(p) => {
                    File::open(p).and_then(|f| io::copy(&mut f.take(room), &mut w))
                }
            }
            .map_err(io_err)?;
            if total > self.limit_bytes {
                return Err(PackageError::TooLarge {
                    limit_bytes: self.limit_bytes,
                });
            }
        }
        w.finish().map_err(write_err)?;
        Ok(())
    }
}

fn write_err(e: zip::result::ZipError) -> PackageError {
    PackageError::Io(e.to_string())
}

/// Cấu hình instance kèm trong gói, không phải file của plugin.
fn is_preset_path(rel: &str) -> bool {
    let first = rel.split('/').next().unwrap_or(rel);
    first.eq_ignore_ascii_case(PRESET_FILE) || first.eq_ignore_ascii_case(PRESET_IMAGES_DIR)
}

/// File không thuộc về plugin khi export: file ẩn (`.env`, `.git`), `node_modules`, và mọi
/// file zip (gói đã xuất trước đó, có thể chứa ảnh riêng).
fn is_private_path(rel: &str) -> bool {
    rel.to_ascii_lowercase().ends_with(".zip")
        || rel
            .split('/')
            .any(|s| s.starts_with('.') || s.eq_ignore_ascii_case("node_modules"))
}

/// NTFS không phân biệt hoa thường, và `/` với `\` là một.
fn same_path(a: &Path, b: &Path) -> bool {
    let norm = |p: &Path| p.to_string_lossy().replace('\\', "/").to_lowercase();
    norm(a) == norm(b)
}

impl PackageWriter for ZipPackageWriter {
    fn write(&self, dir: &Path, extra: &[ExtraFile], dest: &Path) -> Result<(), PackageError> {
        // Liệt kê trước khi tạo file tạm: `dest` có thể nằm ngay trong `dir`.
        let mut sources: Vec<(String, ExtraContent)> = walk_files(dir)
            .map_err(io_err)?
            .into_iter()
            .filter(|rel| {
                !is_preset_path(rel) && !is_private_path(rel) && !same_path(&dir.join(rel), dest)
            })
            .map(|rel| {
                let path = dir.join(&rel);
                (rel, ExtraContent::File(path))
            })
            .collect();
        sources.extend(extra.iter().map(|x| (x.name.clone(), x.content.clone())));
        self.write_files(&sources, dest)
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
    use std::io::Write;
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

    fn zip_bytes(entries: &[(&str, &[u8])]) -> Vec<u8> {
        let tmp = TempDir::new("inner");
        let p = tmp.path().join("x.zip");
        make_zip(&p, entries);
        fs::read(p).unwrap()
    }

    #[test]
    fn finds_and_stages_packages_inside_a_zip() {
        let env = Env::new();
        let plugin = zip_bytes(&[
            ("manifest.json", MANIFEST.as_bytes()),
            ("index.html", b"<p>hi</p>"),
        ]);
        let set = env.zip(&[
            ("bo/", b""),
            ("bo/doc-truoc.txt", b"x"),
            ("bo/tuyet.ZIP", &plugin),
            ("../thoat.zip", &plugin),
            ("bo/.an.zip", &plugin),
            ("__MACOSX/bo/tuyet.zip", b"junk"),
        ]);
        let reader = env.reader(1_000_000, 100);
        let inner = reader.inner_packages(&set).unwrap();
        let names: Vec<&str> = inner.iter().map(|p| p.name.as_str()).collect();
        assert_eq!(names, vec!["bo/tuyet.ZIP", "../thoat.zip"]);
        for p in &inner {
            let staged = reader.stage_inner(&set, p.index).unwrap();
            assert!(staged.staging_dir.starts_with(env.staging()));
            assert!(staged.staging_dir.join("index.html").exists());
            // Chỉ còn gói đã giải nén, file zip tạm đã mất.
            assert_eq!(fs::read_dir(env.staging()).unwrap().count(), 1);
            reader.discard(&staged);
        }
        assert!(!env.tmp.path().join("thoat.zip").exists());
    }

    #[test]
    fn a_plugin_has_no_inner_packages() {
        let env = Env::new();
        let zip = env.zip(&[("data.zip", b"x"), ("manifest.json", MANIFEST.as_bytes())]);
        assert_eq!(env.reader(1_000, 10).inner_packages(&zip), Ok(vec![]));
    }

    #[test]
    fn bad_inner_packages_leave_nothing_behind() {
        let env = Env::new();
        let big = vec![0u8; 2_000];
        let nested = zip_bytes(&[("again.zip", b"x")]);
        let set = env.zip(&[("a.zip", &big), ("b.zip", b"junk"), ("c.zip", &nested)]);
        let reader = env.reader(1_000, 10);
        assert_eq!(
            reader.stage_inner(&set, 0).unwrap_err(),
            PackageError::TooLarge { limit_bytes: 1_000 }
        );
        assert!(matches!(
            reader.stage_inner(&set, 1).unwrap_err(),
            PackageError::BadZip(_)
        ));
        assert_eq!(
            reader.stage_inner(&set, 2).unwrap_err(),
            PackageError::ManifestNotAtRoot
        );
        assert!(reader.stage_inner(&set, 9).is_err());
        assert!(!env.staging().exists());
    }

    #[test]
    fn too_many_inner_packages_are_refused() {
        let env = Env::new();
        let names: Vec<String> = (0..=MAX_INNER_PACKAGES)
            .map(|i| format!("{i}.zip"))
            .collect();
        let entries: Vec<(&str, &[u8])> = names.iter().map(|n| (n.as_str(), &b"x"[..])).collect();
        assert_eq!(
            env.reader(1_000, 1_000).inner_packages(&env.zip(&entries)),
            Err(PackageError::TooManyPackages {
                limit: MAX_INNER_PACKAGES
            })
        );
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
            matches!(err, PackageError::TooLarge { .. } | PackageError::BadZip(_)),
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
        // Cấu hình của người chia sẻ trước còn nằm trong thư mục plugin đã cài.
        std::fs::write(src.join("instance.json"), r#"{ "values": { "cũ": 1 } }"#).unwrap();
        std::fs::create_dir_all(src.join("instance-files")).unwrap();
        std::fs::write(src.join("instance-files/rieng-tu.png"), "cũ").unwrap();
        let photo = env.tmp.path().join("photo.png");
        std::fs::write(&photo, "ảnh").unwrap();
        let writer = ZipPackageWriter::new(1_000_000, 100);
        let out = env.tmp.path().join("out.zip");

        writer.write(&src, &[], &out).unwrap();
        let staged = env.reader(1_000_000, 100).stage(&out).unwrap();
        assert_eq!(staged.files.len(), 3, "{:?}", staged.files);
        assert_eq!(staged.instance_preset, None);

        let extra = [
            ExtraFile {
                name: "instance.json".into(),
                content: ExtraContent::Bytes(b"{}".to_vec()),
            },
            ExtraFile {
                name: "instance-files/a.png".into(),
                content: ExtraContent::File(photo),
            },
        ];
        // Ghi đè lên file có sẵn.
        writer.write(&src, &extra, &out).unwrap();
        let staged = env.reader(1_000_000, 100).stage(&out).unwrap();
        assert_eq!(staged.files.len(), 5, "{:?}", staged.files);
        assert_eq!(
            staged.instance_preset,
            Some(InstancePreset(serde_json::json!({})))
        );
        assert_eq!(
            std::fs::read_to_string(staged.staging_dir.join("instance-files/a.png")).unwrap(),
            "ảnh"
        );
    }

    #[test]
    fn writer_refuses_package_nobody_can_import() {
        let env = Env::new();
        let src = env.tmp.path().join("src");
        std::fs::create_dir_all(&src).unwrap();
        std::fs::write(src.join("manifest.json"), MANIFEST).unwrap();
        std::fs::write(src.join("big.bin"), vec![0u8; 5_000]).unwrap();
        let out = env.tmp.path().join("out.zip");
        std::fs::write(&out, "bản cũ").unwrap();
        assert_eq!(
            ZipPackageWriter::new(4_000, 100).write(&src, &[], &out),
            Err(PackageError::TooLarge { limit_bytes: 4_000 })
        );
        assert_eq!(
            ZipPackageWriter::new(1_000_000, 1).write(&src, &[], &out),
            Err(PackageError::TooManyFiles { limit_files: 1 })
        );
        // Lỗi thì file cũ còn nguyên, không để lại file tạm.
        assert_eq!(std::fs::read_to_string(&out).unwrap(), "bản cũ");
        assert_eq!(
            tree(env.tmp.path()),
            vec!["out.zip", "src", "src/big.bin", "src/manifest.json"]
        );
    }

    #[test]
    fn writer_into_its_own_folder_does_not_pack_itself() {
        // Thư mục dev: người dùng lưu gói ngay trong thư mục plugin.
        let env = Env::new();
        let src = env.tmp.path().join("src");
        std::fs::create_dir_all(&src).unwrap();
        std::fs::write(src.join("manifest.json"), MANIFEST).unwrap();
        let out = src.join("out.zip");
        let writer = ZipPackageWriter::new(1_000_000, 100);
        writer.write(&src, &[], &out).unwrap();
        writer.write(&src, &[], &out).unwrap();
        let staged = env.reader(1_000_000, 100).stage(&out).unwrap();
        assert_eq!(staged.files.len(), 1, "{:?}", staged.files);
    }

    #[test]
    fn not_a_zip_or_damaged_zip_is_bad_zip() {
        let env = Env::new();
        let p = env.tmp.path().join("in.zip");
        std::fs::write(&p, "không phải zip").unwrap();
        let err = env.reader(1_000_000, 100).stage(&p).unwrap_err();
        assert!(matches!(err, PackageError::BadZip(_)), "{err:?}");

        let mut w = zip::ZipWriter::new(File::create(&p).unwrap());
        let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
        w.start_file("manifest.json", opts).unwrap();
        w.write_all(MANIFEST.as_bytes()).unwrap();
        w.finish().unwrap();
        let mut bytes = std::fs::read(&p).unwrap();
        let at = bytes.windows(9).position(|w| w == b"nhat.snow").unwrap();
        bytes[at] = b'X';
        std::fs::write(&p, bytes).unwrap();
        let err = env.reader(1_000_000, 100).stage(&p).unwrap_err();
        assert!(matches!(err, PackageError::BadZip(_)), "{err:?}");

        let missing = env.tmp.path().join("khong-co.zip");
        let err = env.reader(1_000_000, 100).stage(&missing).unwrap_err();
        assert!(matches!(err, PackageError::Io(_)), "{err:?}");
    }

    #[test]
    fn writer_leaves_out_private_and_build_files() {
        let env = Env::new();
        let src = env.tmp.path().join("src");
        for (f, body) in [
            ("manifest.json", MANIFEST),
            ("index.html", "x"),
            ("lib/a.js", "x"),
            (".env", "TOKEN=1"),
            (".git/config", "email"),
            ("lib/.secret", "x"),
            ("node_modules/x/index.js", "x"),
            ("shared.ZIP", "gói chia sẻ cũ, có ảnh riêng"),
        ] {
            let p = src.join(f);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, body).unwrap();
        }
        let out = env.tmp.path().join("out.zip");
        ZipPackageWriter::new(1_000_000, 100)
            .write(&src, &[], &out)
            .unwrap();
        let staged = env.reader(1_000_000, 100).stage(&out).unwrap();
        let mut files: Vec<&str> = staged.files.iter().map(|p| p.as_str()).collect();
        files.sort_unstable();
        assert_eq!(files, vec!["index.html", "lib/a.js", "manifest.json"]);
    }

    #[test]
    fn writer_never_touches_other_files_next_to_dest() {
        let env = Env::new();
        let src = env.tmp.path().join("src");
        std::fs::create_dir_all(&src).unwrap();
        std::fs::write(src.join("manifest.json"), MANIFEST).unwrap();
        let mine = env.tmp.path().join("out.zip.tmp");
        std::fs::write(&mine, "của người dùng").unwrap();
        ZipPackageWriter::new(1_000_000, 100)
            .write(&src, &[], &env.tmp.path().join("out.zip"))
            .unwrap();
        assert_eq!(std::fs::read_to_string(&mine).unwrap(), "của người dùng");
        assert_eq!(
            tree(env.tmp.path()),
            vec!["out.zip", "out.zip.tmp", "src", "src/manifest.json"]
        );
    }

    #[test]
    fn writer_never_packs_an_older_package_from_a_subfolder() {
        let env = Env::new();
        let src = env.tmp.path().join("Nguồn");
        std::fs::create_dir_all(src.join("dist")).unwrap();
        std::fs::write(src.join("manifest.json"), MANIFEST).unwrap();
        let w = ZipPackageWriter::new(1_000_000, 100);
        w.write(&src, &[], &src.join("dist").join("chia-se.zip"))
            .unwrap();
        let out = src.join("dist").join("a.zip");
        w.write(&src, &[], &out).unwrap();
        w.write(&src, &[], &out).unwrap();
        let staged = env.reader(1_000_000, 100).stage(&out).unwrap();
        let files: Vec<&str> = staged.files.iter().map(|p| p.as_str()).collect();
        assert_eq!(files, vec!["manifest.json"]);
    }
}
