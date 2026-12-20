//! Nơi đăng ký mọi command và event cho `tauri-specta`.
//! Command của từng nhóm (catalog, scenes, global, overlay, dev) nằm ở module con.

use tauri_specta::{collect_commands, collect_events, Builder};

/// Đường dẫn file TS sinh ra, tính từ thư mục `src-tauri/`.
pub const BINDINGS_PATH: &str = "../src/shared/bindings.ts";

/// Mọi command và event của app. `lib.rs` dùng builder này để lấy invoke handler
/// và (ở debug build) để export `src/shared/bindings.ts`.
pub fn specta_builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new()
        .commands(collect_commands![])
        .events(collect_events![])
        // Kiểu dùng chung với overlay (Task 7); Task 8 thêm command trả về chúng.
        .typ::<crate::application::scene_resolver::ResolvedScene>()
        .typ::<crate::application::overlay_state::OverlayState>()
}

/// Cấu hình xuất TypeScript dùng chung cho app và test.
pub fn typescript() -> specta_typescript::Typescript {
    specta_typescript::Typescript::default()
        .header("// File sinh tự động từ Rust (tauri-specta). Không sửa tay.\n")
}
