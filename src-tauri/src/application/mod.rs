//! Lớp application: use case và port (trait). Chỉ biết domain/.

pub mod backup_service;
pub mod catalog_service;
pub mod data_url;
pub mod dev_log;
pub mod dev_reload;
pub mod errors;
pub mod global_control;
pub mod instance_storage;
pub mod interaction_tracker;
pub mod overlay_coordinator;
pub mod overlay_state;
pub mod plugin_transfer;
pub mod ports;
pub mod scene_resolver;
pub mod scene_service;
pub mod scene_undo;
pub mod settings_dto;
pub mod signal_registry;
