//! `src/shared/bindings.ts` phải khớp với những gì Rust export ra lúc này.
//! (Đặt ở tests/ thay vì trong presentation/, vì presentation/ không được đọc file.)

use std::path::Path;
use taskbar_decor_lib::presentation::commands::{specta_builder, typescript, BINDINGS_PATH};

#[test]
fn bindings_are_up_to_date() {
    let manifest = Path::new(env!("CARGO_MANIFEST_DIR"));
    let tmp = std::env::temp_dir().join(format!("bindings-{}.ts", std::process::id()));
    specta_builder()
        .export(typescript(), &tmp)
        .expect("export bindings ra file tạm");
    let fresh = std::fs::read_to_string(&tmp).expect("đọc file tạm");
    let _ = std::fs::remove_file(&tmp);
    let committed = std::fs::read_to_string(manifest.join(BINDINGS_PATH)).unwrap_or_default();
    assert_eq!(
        committed.replace("\r\n", "\n"),
        fresh.replace("\r\n", "\n"),
        "src/shared/bindings.ts đã cũ. Chạy `npm run tauri dev` (debug build tự export) rồi commit file đó."
    );
}
