//! Context Scene Composition: cảnh, instance, bố cục, cài đặt chung.

pub mod asset_ref;
pub mod avatar;
pub mod global_settings;
pub mod instance;
pub mod label;
pub mod layout;
pub mod preset;
// Tên file theo plan (`domain/scene/scene.rs`).
#[allow(clippy::module_inception)]
pub mod scene;
pub mod scene_book;
pub mod setting_values;

#[cfg(test)]
mod tests;
