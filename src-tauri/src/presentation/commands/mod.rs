//! Nơi đăng ký mọi command và event cho `tauri-specta`.
//! Command của từng nhóm (backup, catalog, scenes, global, overlay, dev) nằm ở module con.

pub mod backup;
pub mod catalog;
pub mod dev;
pub mod global;
pub mod overlay;
pub mod scenes;

use tauri_specta::{collect_commands, collect_events, Builder};

/// Đường dẫn file TS sinh ra, tính từ thư mục `src-tauri/`.
pub const BINDINGS_PATH: &str = "../src/shared/bindings.ts";

/// Mọi command và event của app. `lib.rs` dùng builder này để lấy invoke handler
/// và (ở debug build) để export `src/shared/bindings.ts`.
pub fn specta_builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new()
        .commands(collect_commands![
            overlay::get_resolved_scene,
            overlay::get_overlay_state,
            overlay::storage_get,
            overlay::storage_set,
            overlay::storage_remove,
            overlay::report_subscriptions,
            overlay::report_hit_regions,
            overlay::media_control,
            overlay::set_overlay_audible,
            overlay::instance_failed,
            overlay::plugin_hung,
            dev::plugin_log,
            dev::load_dev_plugin,
            dev::open_overlay_devtools,
            dev::open_log_folder,
            dev::read_recent_logs,
            scenes::get_scene_book,
            scenes::add_instance,
            scenes::remove_instance,
            scenes::reset_instance_values,
            scenes::undo_instance_change,
            scenes::set_instance_enabled,
            scenes::update_instance_values,
            scenes::set_instance_image,
            scenes::add_images,
            scenes::reorder_instances,
            scenes::set_instance_layout,
            scenes::set_instance_opacity,
            scenes::set_instance_interactive,
            scenes::set_instance_sound,
            scenes::retry_instance,
            scenes::highlight_instance,
            scenes::create_scene,
            scenes::rename_scene,
            scenes::set_scene_avatar,
            scenes::delete_scene,
            scenes::set_active_scene,
            global::update_global,
            catalog::list_plugins,
            catalog::list_system_fonts,
            catalog::image_extensions,
            catalog::list_signal_descriptors,
            catalog::list_inner_packages,
            catalog::preview_import,
            catalog::confirm_import,
            catalog::cancel_import,
            catalog::remove_plugin,
            catalog::export_plugin,
            catalog::export_instance,
            backup::get_backup_status,
            backup::take_restore_outcome,
            backup::create_backup,
            backup::preview_backup,
            backup::cancel_backup_preview,
            backup::restore_backup,
            backup::undo_restore,
        ])
        .events(collect_events![])
}

/// Cấu hình xuất TypeScript dùng chung cho app và test.
pub fn typescript() -> specta_typescript::Typescript {
    specta_typescript::Typescript::default()
        .header("// File sinh tự động từ Rust (tauri-specta). Không sửa tay.\n")
}
