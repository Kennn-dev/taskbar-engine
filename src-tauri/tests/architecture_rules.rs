//! Luật kiến trúc (docs/architecture.md mục 1.4): phụ thuộc chỉ đi vào trong.
//! Quét mã nguồn theo chuỗi, giống `check-architecture.mjs`, để `cargo test` cũng bắt được.

use std::fs;
use std::path::{Path, PathBuf};

fn rust_files(dir: &Path) -> Vec<PathBuf> {
    let mut out = Vec::new();
    let Ok(entries) = fs::read_dir(dir) else {
        return out;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            out.extend(rust_files(&path));
        } else if path.extension().is_some_and(|e| e == "rs") {
            out.push(path);
        }
    }
    out
}

/// Trả về các dòng (không phải comment) chứa một trong các chuỗi bị cấm.
fn violations(layer: &str, forbidden: &[&str]) -> Vec<String> {
    let dir = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("src")
        .join(layer);
    let mut found = Vec::new();
    for file in rust_files(&dir) {
        let text = fs::read_to_string(&file).expect("đọc được file nguồn");
        for (i, line) in text.lines().enumerate() {
            let code = line.trim_start();
            if code.starts_with("//") {
                continue;
            }
            for f in forbidden {
                if code.contains(f) {
                    found.push(format!("{}:{}: `{f}` → {}", file.display(), i + 1, code));
                }
            }
        }
    }
    found
}

#[test]
fn domain_is_pure() {
    let v = violations(
        "domain",
        &[
            "tauri::",
            "windows::",
            "std::fs",
            "cpal::",
            "wmi::",
            "zip::",
            "notify::",
            "crate::application",
            "crate::infrastructure",
            "crate::presentation",
        ],
    );
    assert!(
        v.is_empty(),
        "domain/ phải là Rust thuần:\n{}",
        v.join("\n")
    );
}

#[test]
fn application_has_no_infra() {
    let v = violations(
        "application",
        &["crate::infrastructure", "crate::presentation"],
    );
    assert!(
        v.is_empty(),
        "application/ không được biết infrastructure/ hay presentation/:\n{}",
        v.join("\n")
    );
}
