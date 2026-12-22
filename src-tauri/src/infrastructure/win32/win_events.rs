//! Nguồn tín hiệu Win32 cho `OverlayCoordinator` (plan Task 10). Chạy trên thread
//! `win32-events` có message loop riêng; callback chỉ gửi `Signal` vào hàng đợi,
//! không quyết định gì (skill `win32-adapter`).
//!
//! - Hook `EVENT_SYSTEM_FOREGROUND` → đưa overlay lên trên cùng và làm mới.
//! - Hook `EVENT_OBJECT_LOCATIONCHANGE` (chỉ cửa sổ top-level) → làm mới, gộp 100 ms.
//! - Cửa sổ ẩn nhận `TaskbarCreated`, `WM_DISPLAYCHANGE`, `WM_DPICHANGED`,
//!   `WM_SETTINGCHANGE`, `WM_POWERBROADCAST` → làm mới.
//! - Timer 500 ms → làm mới (fullscreen, pin, taskbar chưa sẵn sàng lúc autostart).

use std::cell::RefCell;

use windows::core::w;
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DispatchMessageW, GetAncestor, GetMessageW, KillTimer,
    RegisterClassW, RegisterWindowMessageW, SetTimer, TranslateMessage, CHILDID_SELF,
    EVENT_OBJECT_LOCATIONCHANGE, EVENT_SYSTEM_FOREGROUND, GA_ROOT, MSG, OBJID_WINDOW,
    WINDOW_EX_STYLE, WINEVENT_OUTOFCONTEXT, WINEVENT_SKIPOWNPROCESS, WM_DISPLAYCHANGE,
    WM_DPICHANGED, WM_POWERBROADCAST, WM_SETTINGCHANGE, WM_TIMER, WNDCLASSW, WS_OVERLAPPED,
};

use crate::application::overlay_coordinator::{RefreshQueue, Signal};

const TIMER_THROTTLE: usize = 1;
const TIMER_POLL: usize = 2;
/// Đổi DPI / màn hình: Tauri tự `SetWindowPos` overlay theo rect nó đề xuất, nên đặt
/// lại vị trí sau khi việc đó xong.
const FORCE_PLACE_DELAY: std::time::Duration = std::time::Duration::from_millis(300);
const THROTTLE_MS: u32 = 100;
const POLL_MS: u32 = 500;

struct ThreadState {
    queue: RefreshQueue,
    hwnd: HWND,
    taskbar_created: u32,
    throttle_pending: bool,
}

thread_local! {
    // Hook out-of-context và window proc đều chạy trên thread đã tạo chúng.
    static STATE: RefCell<Option<ThreadState>> = const { RefCell::new(None) };
}

fn with_state(f: impl FnOnce(&mut ThreadState)) {
    STATE.with(|s| {
        if let Some(st) = s.borrow_mut().as_mut() {
            f(st);
        }
    });
}

/// Gỡ hook khi thread kết thúc.
struct HookGuard(HWINEVENTHOOK);

impl Drop for HookGuard {
    fn drop(&mut self) {
        // SAFETY: handle do SetWinEventHook trả về trên chính thread này.
        if !unsafe { UnhookWinEvent(self.0) }.as_bool() {
            tracing::warn!("UnhookWinEvent thất bại");
        }
    }
}

/// Chạy thread `win32-events`. Thread sống tới khi app thoát.
pub fn spawn(queue: RefreshQueue) {
    let spawned = std::thread::Builder::new()
        .name("win32-events".into())
        .spawn(move || run(queue));
    if let Err(e) = spawned {
        tracing::error!(error = %e, "không tạo được thread win32-events");
    }
}

fn run(queue: RefreshQueue) {
    let Some(hwnd) = create_hidden_window() else {
        return;
    };
    // SAFETY: chuỗi hằng kết thúc bằng NUL.
    let taskbar_created = unsafe { RegisterWindowMessageW(w!("TaskbarCreated")) };
    STATE.with(|s| {
        *s.borrow_mut() = Some(ThreadState {
            queue,
            hwnd,
            taskbar_created,
            throttle_pending: false,
        })
    });

    let _hooks: Vec<HookGuard> = [EVENT_SYSTEM_FOREGROUND, EVENT_OBJECT_LOCATIONCHANGE]
        .into_iter()
        .filter_map(|ev| {
            // SAFETY: callback là hàm `extern "system"` tĩnh; hook out-of-context gọi lại
            // trên thread này qua message loop bên dưới.
            let h = unsafe {
                SetWinEventHook(
                    ev,
                    ev,
                    None,
                    Some(win_event_cb),
                    0,
                    0,
                    WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS,
                )
            };
            if h.is_invalid() {
                tracing::warn!(event = ev, "SetWinEventHook thất bại");
                None
            } else {
                Some(HookGuard(h))
            }
        })
        .collect();

    // SAFETY: `hwnd` là cửa sổ của thread này; timer không có callback (nhận WM_TIMER).
    if unsafe { SetTimer(Some(hwnd), TIMER_POLL, POLL_MS, None) } == 0 {
        tracing::warn!("SetTimer poll thất bại");
    }
    tracing::info!("win32-events đã chạy");

    let mut msg = MSG::default();
    loop {
        // SAFETY: vòng lặp message chuẩn trên thread sở hữu cửa sổ và hook.
        match unsafe { GetMessageW(&mut msg, None, 0, 0) }.0 {
            0 => break,
            -1 => {
                tracing::warn!("GetMessageW lỗi, dừng win32-events");
                break;
            }
            _ => {}
        }
        // SAFETY: `msg` vừa được GetMessageW điền.
        unsafe {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    }
}

fn create_hidden_window() -> Option<HWND> {
    // SAFETY: lấy handle module của chính exe.
    let instance = match unsafe { GetModuleHandleW(None) } {
        Ok(h) => h,
        Err(e) => {
            tracing::warn!(error = %e, "GetModuleHandleW thất bại");
            return None;
        }
    };
    let class = w!("TaskbarDecorEvents");
    let wc = WNDCLASSW {
        lpfnWndProc: Some(wnd_proc),
        hInstance: instance.into(),
        lpszClassName: class,
        ..Default::default()
    };
    // SAFETY: `wc` hợp lệ, tên lớp là chuỗi hằng.
    if unsafe { RegisterClassW(&wc) } == 0 {
        tracing::warn!("RegisterClassW thất bại");
        return None;
    }
    // Cửa sổ top-level ẩn (không phải HWND_MESSAGE): chỉ cửa sổ top-level nhận được
    // broadcast như TaskbarCreated, WM_DISPLAYCHANGE, WM_SETTINGCHANGE.
    // SAFETY: lớp vừa đăng ký; không có cửa sổ cha, menu hay dữ liệu tạo.
    match unsafe {
        CreateWindowExW(
            WINDOW_EX_STYLE(0),
            class,
            w!("Taskbar Decor events"),
            WS_OVERLAPPED,
            0,
            0,
            0,
            0,
            None,
            None,
            Some(instance.into()),
            None,
        )
    } {
        Ok(h) => Some(h),
        Err(e) => {
            tracing::warn!(error = %e, "không tạo được cửa sổ nhận sự kiện");
            None
        }
    }
}

unsafe extern "system" fn win_event_cb(
    _hook: HWINEVENTHOOK,
    event: u32,
    hwnd: HWND,
    id_object: i32,
    id_child: i32,
    _thread: u32,
    _time: u32,
) {
    if event == EVENT_SYSTEM_FOREGROUND {
        with_state(|st| {
            st.queue.send(Signal {
                foreground: true,
                ..Signal::REFRESH
            })
        });
        return;
    }
    // LOCATIONCHANGE bắn cả cho con trỏ, caret, control con: chỉ lấy cửa sổ top-level.
    if id_object != OBJID_WINDOW.0 || id_child != CHILDID_SELF as i32 || hwnd.is_invalid() {
        return;
    }
    // SAFETY: chỉ đọc quan hệ cửa sổ; handle đã đóng thì trả null.
    if unsafe { GetAncestor(hwnd, GA_ROOT) } != hwnd {
        return;
    }
    with_state(|st| {
        if !st.throttle_pending {
            st.throttle_pending = true;
            // SAFETY: cửa sổ của thread này.
            if unsafe { SetTimer(Some(st.hwnd), TIMER_THROTTLE, THROTTLE_MS, None) } == 0 {
                st.throttle_pending = false;
                st.queue.refresh();
            }
        }
    });
}

unsafe extern "system" fn wnd_proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    let mut handled = false;
    with_state(|st| {
        if msg == WM_TIMER && wp.0 == TIMER_THROTTLE {
            // SAFETY: timer của chính cửa sổ này.
            let _ = unsafe { KillTimer(Some(hwnd), TIMER_THROTTLE) };
            st.throttle_pending = false;
            st.queue.refresh();
            handled = true;
        } else if msg == WM_TIMER && wp.0 == TIMER_POLL {
            st.queue.refresh();
            handled = true;
        } else if st.taskbar_created != 0 && msg == st.taskbar_created {
            tracing::info!("Explorer tạo lại taskbar");
            st.queue.send(Signal {
                taskbar_recreated: true,
                ..Signal::REFRESH
            });
            handled = true;
        } else if matches!(msg, WM_DISPLAYCHANGE | WM_DPICHANGED) {
            st.queue.refresh();
            st.queue.send_after(
                Signal {
                    force_place: true,
                    ..Signal::REFRESH
                },
                FORCE_PLACE_DELAY,
            );
        } else if matches!(msg, WM_SETTINGCHANGE | WM_POWERBROADCAST) {
            st.queue.refresh();
        }
    });
    if handled {
        return LRESULT(0);
    }
    // SAFETY: chuyển tiếp nguyên tham số cho xử lý mặc định.
    unsafe { DefWindowProcW(hwnd, msg, wp, lp) }
}
