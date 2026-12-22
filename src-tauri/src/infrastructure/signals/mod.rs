//! Provider tín hiệu có sẵn. Thêm tín hiệu = thêm một file ở đây và một dòng trong
//! `register_builtin` (xem `docs/adding-a-signal.md`).

pub mod cursor;
pub mod system;
pub mod ticker;
pub mod time;

use std::sync::Arc;

use crate::application::ports::{Clock, OverlayGeometrySource};
use crate::application::signal_registry::SignalRegistry;

/// Những gì provider có sẵn cần từ phần còn lại của app.
pub struct BuiltinDeps {
    pub overlay: Arc<dyn OverlayGeometrySource>,
    pub clock: Arc<dyn Clock>,
}

pub fn register_builtin(r: &mut SignalRegistry, deps: &BuiltinDeps) {
    #[cfg(windows)]
    r.register(Box::new(cursor::CursorProvider::new(
        deps.overlay.clone(),
        deps.clock.clone(),
    )));
    #[cfg(not(windows))]
    let _ = deps;
    r.register(Box::<time::TimeProvider>::default());
    #[cfg(windows)]
    r.register(Box::<system::SystemProvider>::default());
}
