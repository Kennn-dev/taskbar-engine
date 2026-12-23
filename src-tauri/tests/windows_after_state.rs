//! Trang web gọi lệnh ngay khi nạp. Cửa sổ phải được tạo sau khi `AppState` đã `manage`,
//! nếu không lệnh đầu tiên lỗi "state not managed" và overlay trống (gặp trên máy thật).

use std::path::Path;

fn read(path: &str) -> String {
    std::fs::read_to_string(Path::new(env!("CARGO_MANIFEST_DIR")).join(path)).unwrap()
}

#[test]
fn config_windows_are_not_created_before_setup() {
    let conf: serde_json::Value = serde_json::from_str(&read("tauri.conf.json")).unwrap();
    let windows = conf["app"]["windows"].as_array().unwrap();
    assert!(!windows.is_empty());
    for w in windows {
        assert_eq!(
            w["create"], false,
            "{}: Tauri sẽ tạo trước `setup`",
            w["label"]
        );
    }
}

#[test]
fn setup_creates_windows_only_after_managing_state() {
    let lib = read("src/lib.rs");
    let at = |s: &str| lib.find(s).unwrap_or_else(|| panic!("không thấy `{s}`"));
    // Cửa sổ overlay, rồi khay (từ đó mới mở được cửa sổ cài đặt).
    let create = at("windows::create(app.handle()");
    assert!(at("tray::build(app.handle())") > create);
    assert!(at("windows::open_settings(app.handle())") > create);
    assert!(at("app.manage(composition::build(adapters))") < create);
    assert!(at("app.manage(state.protocol.clone())") < create);
}
