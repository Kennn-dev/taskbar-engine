//! Cấu hình đóng gói (Task 20): bộ cài đòi đúng version WebView2 mà app cần, kèm plugin có sẵn.

use std::path::Path;

fn read(path: &str) -> String {
    std::fs::read_to_string(Path::new(env!("CARGO_MANIFEST_DIR")).join(path)).unwrap()
}

fn conf() -> serde_json::Value {
    serde_json::from_str(&read("tauri.conf.json")).unwrap()
}

#[test]
fn installer_requires_the_webview2_the_app_needs() {
    let src = read("src/infrastructure/plugin_protocol.rs");
    let min = src
        .split("const ALLOWLIST_MIN_MAJOR: u32 = ")
        .nth(1)
        .and_then(|s| s.split(';').next())
        .unwrap();
    let win = &conf()["bundle"]["windows"];
    assert_eq!(win["minimumWebview2Version"], format!("{min}.0.0.0"));
    // Tauri chỉ cố cập nhật; hook mới là chỗ dừng cài khi vẫn còn cũ.
    let hooks = read(win["nsis"]["installerHooks"].as_str().unwrap());
    assert!(
        hooks.starts_with('\u{feff}'),
        "NSIS cần BOM để đọc tiếng Việt"
    );
    assert!(hooks.contains("!macro NSIS_HOOK_PREINSTALL"));
    assert!(hooks.contains("${MINIMUMWEBVIEW2VERSION}"));
    for stop in ["${If} $R1 = 1", "SetErrorLevel 2", "Abort"] {
        assert!(hooks.contains(stop), "hook không dừng cài: thiếu {stop}");
    }
}

#[test]
fn installs_for_the_current_user_with_builtin_plugins() {
    let b = &conf()["bundle"];
    assert_eq!(b["targets"], serde_json::json!(["nsis"]));
    assert_eq!(b["windows"]["nsis"]["installMode"], "currentUser");
    assert_eq!(b["resources"]["../plugins/builtin/"], "plugins/");
}

#[test]
fn versions_match() {
    let pkg: serde_json::Value = serde_json::from_str(&read("../package.json")).unwrap();
    assert_eq!(conf()["version"], env!("CARGO_PKG_VERSION"));
    assert_eq!(pkg["version"], env!("CARGO_PKG_VERSION"));
}

/// Đổi tên app thì Windows coi là app khác: bộ cài phải tự gỡ bản tên cũ, và thư mục dữ
/// liệu (theo `identifier`) không được đổi.
#[test]
fn renamed_app_replaces_the_old_install_and_keeps_its_data() {
    let c = conf();
    let name = c["productName"].as_str().unwrap();
    assert_eq!(name, "Bình Dân Engine Taskbar");
    assert_eq!(c["identifier"], "app.decorhost.desktop");
    for page in ["../src/settings/index.html", "../src/overlay/index.html"] {
        assert!(read(page).contains(&format!("<title>{name}")), "{page}");
    }
    let hooks = read("installer/hooks.nsh");
    let pre = hooks.split("!macroend").next().unwrap();
    assert!(pre.contains("!insertmacro REMOVE_OLD_NAME"));
    assert!(hooks.contains(r"CurrentVersion\Uninstall\Taskbar Decor"));
    assert!(!hooks.contains("/DELETEAPPDATA"));
}

/// Thiếu dòng này thì Windows mở kèm một cửa sổ cmd, và tắt cửa sổ đó là tắt luôn app.
#[test]
fn release_build_opens_no_console_window() {
    let main = read("src/main.rs");
    assert!(main
        .lines()
        .any(|l| l == r#"#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]"#));
}
