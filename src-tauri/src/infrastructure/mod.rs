//! Lớp infrastructure: adapter cài đặt port (file, Win32, Tauri events, log).

pub mod autostart;
pub mod dev_folder_watcher;
pub mod fs_asset_store;
pub mod fs_backup_store;
pub mod fs_plugin_repository;
pub mod json_kv_store;
pub mod json_scene_repository;
pub mod log_files;
pub mod log_sink;
pub mod migrations;
pub mod plugin_protocol;
pub mod restore_swap;
pub mod signals;
pub mod system_clock;
pub mod tauri_event_publisher;
#[cfg(windows)]
pub mod win32;
pub mod zip_package_reader;

#[cfg(test)]
pub(crate) mod test_support;
