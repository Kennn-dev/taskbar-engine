//! Adapter Win32 (skill `win32-adapter`): mỏng, `unsafe` chỉ ở đây, mỗi khối có `// SAFETY:`.

pub mod cursor;
pub mod fonts;
pub mod mic;
pub mod overlay_surface;
pub mod system_probe;
pub mod theme;
pub mod webview_processes;
pub mod win_events;
