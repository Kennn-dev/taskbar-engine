//! Provider tín hiệu có sẵn. Thêm tín hiệu = thêm một file ở đây và một dòng trong
//! `register_builtin` (xem `docs/adding-a-signal.md`).

pub mod audio;
pub mod audio_loop;
pub mod brightness;
pub mod cursor;
pub mod mic;
pub mod now_playing;
pub mod on_change;
pub mod sys_load;
pub mod system;
pub mod ticker;
pub mod time;

use std::sync::Arc;

#[cfg(not(windows))]
use crate::application::ports::SignalProvider;
use crate::application::ports::{Clock, OverlayGeometrySource};
#[cfg(not(windows))]
use crate::application::signal_registry::SignalEmitter;
use crate::application::signal_registry::SignalRegistry;
use crate::domain::catalog::capabilities::KnownCapabilities;
use crate::domain::signal::descriptor::SignalDescriptor;

/// Mô tả mọi tín hiệu có sẵn, trên mọi nền tảng. Catalog dùng danh sách này để biết
/// plugin khai báo tín hiệu nào là hợp lệ (catalog được dựng trước registry vì cursor
/// cần overlay, mà overlay cần catalog); test `builtin_known_matches_registry` giữ hai
/// bên khớp nhau.
pub fn builtin_descriptors() -> Vec<SignalDescriptor> {
    vec![
        cursor::descriptor(),
        time::descriptor(),
        system::descriptor(),
        audio::descriptor(),
        brightness::descriptor(),
        mic::descriptor(),
        now_playing::descriptor(),
        sys_load::descriptor(),
    ]
}

pub fn builtin_known() -> KnownCapabilities {
    KnownCapabilities::new(builtin_descriptors().into_iter().map(|d| d.name))
}

/// Ngoài Windows (build/test trên Linux): tín hiệu chỉ có trên Windows vẫn được đăng ký
/// nhưng không gửi gì, để registry và catalog giống nhau trên mọi nền tảng.
#[cfg(not(windows))]
struct Unsupported(SignalDescriptor);

#[cfg(not(windows))]
impl SignalProvider for Unsupported {
    fn descriptor(&self) -> SignalDescriptor {
        self.0.clone()
    }
    fn start(&mut self, _emit: SignalEmitter) {}
    fn stop(&mut self) {}
}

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
    {
        let _ = deps;
        r.register(Box::new(Unsupported(cursor::descriptor())));
    }
    r.register(Box::<time::TimeProvider>::default());
    #[cfg(not(windows))]
    for d in [
        system::descriptor(),
        audio::descriptor(),
        brightness::descriptor(),
        mic::descriptor(),
        now_playing::descriptor(),
        sys_load::descriptor(),
    ] {
        r.register(Box::new(Unsupported(d)));
    }
    #[cfg(windows)]
    r.register(Box::<system::SystemProvider>::default());
    #[cfg(windows)]
    r.register(Box::<audio::AudioProvider>::default());
    #[cfg(windows)]
    r.register(Box::<brightness::BrightnessProvider>::default());
    #[cfg(windows)]
    r.register(Box::<mic::MicProvider>::default());
    #[cfg(windows)]
    r.register(Box::<now_playing::NowPlayingProvider>::default());
    #[cfg(windows)]
    r.register(Box::<sys_load::SysLoadProvider>::default());
}
