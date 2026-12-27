//! Icon ở khay hệ thống: bật/tắt decor, bật/tắt click, chọn cảnh, mở cài đặt, thoát.

use std::sync::{Mutex, PoisonError};

use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Listener, Manager};

use super::app_state::AppState;
use super::windows::open_settings;
use crate::application::errors::AppError;
use crate::domain::scene::global_settings::GlobalPatch;
use crate::domain::scene::scene_book::SceneBook;
use crate::domain::shared::ids::SceneId;
use crate::domain::shared::localized::Lang;

const TRAY_ID: &str = "main";
const SCENE_PREFIX: &str = "scene:";

/// Những gì menu đang hiện. So sánh được, để chỉ dựng lại menu khi có gì đổi.
#[derive(Debug, Clone, PartialEq)]
struct TrayModel {
    lang: Lang,
    enabled: bool,
    allow_clicks: bool,
    allow_sound: bool,
    /// (id, tên, đang chạy)
    scenes: Vec<(String, String, bool)>,
}

impl From<&SceneBook> for TrayModel {
    fn from(b: &SceneBook) -> Self {
        let g = b.global();
        let active = b.active_scene().id();
        Self {
            lang: g.language,
            enabled: g.enabled,
            allow_clicks: g.allow_clicks,
            allow_sound: g.allow_sound,
            scenes: b
                .scenes()
                .iter()
                .map(|s| {
                    // `&` trong menu Windows là phím tắt, phải viết đôi.
                    (
                        s.id().to_string(),
                        s.name().as_str().replace('&', "&&"),
                        s.id() == active,
                    )
                })
                .collect(),
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
enum TrayAction {
    ToggleEnabled,
    ToggleClicks,
    ToggleSound,
    Scene(SceneId),
    Settings,
    Quit,
}

impl TrayAction {
    fn parse(id: &str) -> Option<Self> {
        Some(match id {
            "enabled" => Self::ToggleEnabled,
            "clicks" => Self::ToggleClicks,
            "sound" => Self::ToggleSound,
            "settings" => Self::Settings,
            "quit" => Self::Quit,
            _ => Self::Scene(SceneId::parse(id.strip_prefix(SCENE_PREFIX)?).ok()?),
        })
    }

    /// Phần đổi dữ liệu. `Settings` và `Quit` do người gọi xử lý.
    fn apply(&self, state: &AppState) -> Result<(), AppError> {
        let g = state.scenes.global();
        match self {
            Self::ToggleEnabled => state.global.update(&GlobalPatch {
                enabled: Some(!g.enabled),
                ..GlobalPatch::default()
            }),
            Self::ToggleClicks => state.global.update(&GlobalPatch {
                allow_clicks: Some(!g.allow_clicks),
                ..GlobalPatch::default()
            }),
            Self::ToggleSound => state.global.update(&GlobalPatch {
                allow_sound: Some(!g.allow_sound),
                ..GlobalPatch::default()
            }),
            Self::Scene(id) => state.scenes.set_active(id),
            Self::Settings | Self::Quit => Ok(()),
        }
    }
}

struct Labels {
    enabled: &'static str,
    clicks: &'static str,
    sound: &'static str,
    scenes: &'static str,
    settings: &'static str,
    quit: &'static str,
}

fn labels(lang: Lang) -> Labels {
    match lang {
        Lang::Vi => Labels {
            enabled: "Bật trang trí",
            clicks: "Cho phép click",
            sound: "Cho phép tiếng",
            scenes: "Cảnh",
            settings: "Mở cài đặt",
            quit: "Thoát",
        },
        Lang::En => Labels {
            enabled: "Show decorations",
            clicks: "Allow clicks",
            sound: "Allow sound",
            scenes: "Scene",
            settings: "Open settings",
            quit: "Quit",
        },
    }
}

fn menu(app: &AppHandle, m: &TrayModel) -> tauri::Result<Menu<tauri::Wry>> {
    let l = labels(m.lang);
    let none = None::<&str>;
    let scenes = Submenu::new(app, l.scenes, true)?;
    for (id, name, active) in &m.scenes {
        let id = format!("{SCENE_PREFIX}{id}");
        scenes.append(&CheckMenuItem::with_id(app, id, name, true, *active, none)?)?;
    }
    Menu::with_items(
        app,
        &[
            &CheckMenuItem::with_id(app, "enabled", l.enabled, true, m.enabled, none)?,
            &CheckMenuItem::with_id(app, "clicks", l.clicks, true, m.allow_clicks, none)?,
            &CheckMenuItem::with_id(app, "sound", l.sound, true, m.allow_sound, none)?,
            &scenes,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "settings", l.settings, true, none)?,
            &MenuItem::with_id(app, "quit", l.quit, true, none)?,
        ],
    )
}

/// Menu đang hiện.
#[derive(Default)]
struct Shown(Mutex<Option<TrayModel>>);

impl Shown {
    fn get(&self) -> Option<TrayModel> {
        self.0
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }
    fn set(&self, m: TrayModel) {
        *self.0.lock().unwrap_or_else(PoisonError::into_inner) = Some(m);
    }
}

/// Dựng lại menu theo dữ liệu mới nhất. `force`: kể cả khi không có gì đổi (Windows tự
/// lật dấu tích lúc bấm, lệnh lỗi thì phải lật lại).
fn refresh(app: &AppHandle, force: bool) {
    let handle = app.clone();
    let sent = app.run_on_main_thread(move || {
        let model = TrayModel::from(&handle.state::<AppState>().scenes.snapshot());
        let shown = handle.state::<Shown>();
        if !force && shown.get().as_ref() == Some(&model) {
            return;
        }
        let Some(tray) = handle.tray_by_id(TRAY_ID) else {
            return;
        };
        match menu(&handle, &model).and_then(|m| tray.set_menu(Some(m))) {
            Ok(()) => shown.set(model),
            Err(e) => tracing::warn!(error = %e, "không cập nhật được menu khay"),
        }
    });
    if let Err(e) = sent {
        tracing::warn!(error = %e, "không cập nhật được menu khay");
    }
}

fn run(app: &AppHandle, action: TrayAction) {
    if action == TrayAction::Quit {
        app.exit(0);
        return;
    }
    // Có ghi file và tạo cửa sổ: không làm trong handler của main thread.
    let app = app.clone();
    std::thread::spawn(move || {
        if action == TrayAction::Settings {
            open_settings(&app);
            return;
        }
        if let Err(e) = action.apply(&app.state::<AppState>()) {
            tracing::warn!(?action, error = ?e, "lệnh từ khay lỗi");
        }
        refresh(&app, true);
    });
}

/// Gọi sau khi `AppState` đã `manage`.
pub fn build(app: &AppHandle) -> tauri::Result<()> {
    app.manage(Shown::default());
    let model = TrayModel::from(&app.state::<AppState>().scenes.snapshot());
    let mut tray = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("Bình Dân Engine Taskbar")
        .menu(&menu(app, &model)?)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, ev| {
            if let Some(a) = TrayAction::parse(ev.id().as_ref()) {
                run(app, a);
            }
        })
        .on_tray_icon_event(|tray, ev| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = ev
            {
                run(tray.app_handle(), TrayAction::Settings);
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    // Mọi thay đổi của cảnh và cài đặt chung đều phát `scene-changed`.
    let handle = app.clone();
    app.listen_any("scene-changed", move |_| refresh(&handle, false));
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::scene::scene::SceneName;

    fn scene_id(n: u8) -> SceneId {
        SceneId::from_uuid(uuid::Uuid::from_bytes([n; 16]))
    }
    fn book(n: u8) -> SceneBook {
        SceneBook::new(scene_id(n), SceneName::parse("A").unwrap())
    }

    #[test]
    fn model_marks_active_scene_and_escapes_ampersand() {
        let (mut b, id) = (book(1), scene_id(2));
        b.create_scene(id, SceneName::parse("Đêm & mưa").unwrap());
        let m = TrayModel::from(&b);
        assert_eq!(m.scenes.len(), 2);
        assert!(m.scenes[0].2);
        assert_eq!(m.scenes[1], (id.to_string(), "Đêm && mưa".into(), false));
        b.set_active(&id).unwrap();
        assert_ne!(TrayModel::from(&b), m);
        assert!(TrayModel::from(&b).scenes[1].2);
    }

    #[test]
    fn menu_ids_map_to_actions() {
        let b = book(1);
        let id = b.active_scene().id();
        assert_eq!(
            TrayAction::parse(&format!("{SCENE_PREFIX}{id}")),
            Some(TrayAction::Scene(*id))
        );
        assert_eq!(TrayAction::parse("sound"), Some(TrayAction::ToggleSound));
        assert_eq!(TrayAction::parse("quit"), Some(TrayAction::Quit));
        assert_eq!(TrayAction::parse("scene:lạ"), None);
        assert_eq!(TrayAction::parse("lạ"), None);
    }
}
