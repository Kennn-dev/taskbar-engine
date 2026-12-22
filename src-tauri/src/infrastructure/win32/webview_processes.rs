//! Giết renderer của plugin treo (plan Task 11, ADR 0007). Hỏi WebView2 tiến trình nào
//! chứa frame nào (`GetProcessExtendedInfos`), chọn renderer bằng hàm thuần
//! `renderers_to_kill`, rồi giết bằng handle (`OpenProcess` + `TerminateProcess`).

use std::sync::mpsc;
use std::sync::{Arc, Mutex, OnceLock, PoisonError};
use std::time::Duration;

use tauri::Manager;
use webview2_com::Microsoft::Web::WebView2::Win32::{
    ICoreWebView2Environment, ICoreWebView2Environment13, ICoreWebView2FrameInfo,
    ICoreWebView2FrameInfo2, COREWEBVIEW2_PROCESS_KIND, COREWEBVIEW2_PROCESS_KIND_RENDERER,
};
use windows::Win32::Foundation::CloseHandle;
use windows::Win32::System::Threading::{OpenProcess, TerminateProcess, PROCESS_TERMINATE};
use windows_core::Interface;

use crate::application::errors::{AppError, AppErrorCode};
use crate::application::ports::{KillOutcome, PluginProcessControl};
use crate::domain::shared::ids::PluginId;
use crate::infrastructure::plugin_protocol::{Origin, OriginPool};

/// Chờ WebView2 trả danh sách tiến trình tối đa chừng này.
const QUERY_TIMEOUT: Duration = Duration::from_secs(3);
/// Giới hạn độ sâu khi đi lên frame cha (phòng vòng lặp lạ).
const MAX_FRAME_DEPTH: usize = 16;
/// Nhãn cửa sổ chứa iframe plugin.
const OVERLAY_LABEL: &str = "overlay";

/// Một frame: URL của nó, rồi URL của các frame cha lên tới gốc.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FrameRecord {
    pub chain: Vec<String>,
}

/// Một renderer và các frame nó đang chứa.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RendererInfo {
    pub pid: u32,
    pub frames: Vec<FrameRecord>,
}

/// Origin thật của frame. `about:blank`, `about:srcdoc`, `data:`, `blob:` không có
/// origin riêng (trả `None` khi parse) nên lấy theo frame cha gần nhất.
fn effective_origin(f: &FrameRecord) -> Option<Origin> {
    f.chain.iter().find_map(|src| Origin::parse(src))
}

/// PID cần giết: renderer có frame, và **mọi** frame thuộc đúng `origin`.
pub fn renderers_to_kill(procs: &[RendererInfo], origin: &Origin) -> Vec<u32> {
    procs
        .iter()
        .filter(|p| {
            !p.frames.is_empty()
                && p.frames
                    .iter()
                    .all(|f| effective_origin(f).as_ref() == Some(origin))
        })
        .map(|p| p.pid)
        .collect()
}

/// Có renderer chứa frame của `origin` mà không được giết (vì còn frame khác).
pub fn shared_renderer_skipped(procs: &[RendererInfo], origin: &Origin, kill: &[u32]) -> bool {
    procs.iter().any(|p| {
        !kill.contains(&p.pid)
            && p.frames
                .iter()
                .any(|f| effective_origin(f).as_ref() == Some(origin))
    })
}

/// Bản thật. `connect` gắn bể origin sau khi composition dựng xong `PluginProtocol`.
pub struct WebviewProcesses {
    app: tauri::AppHandle,
    pool: OnceLock<Arc<Mutex<OriginPool>>>,
}

impl WebviewProcesses {
    pub fn new(app: tauri::AppHandle) -> Self {
        Self {
            app,
            pool: OnceLock::new(),
        }
    }

    pub fn connect(&self, pool: Arc<Mutex<OriginPool>>) {
        if self.pool.set(pool).is_err() {
            tracing::warn!("WebviewProcesses đã nối bể origin");
        }
    }

    fn origin_of(&self, plugin: &PluginId) -> Option<Origin> {
        let pool = self.pool.get()?;
        let origin = pool
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .origin_of(plugin);
        origin
    }

    /// Hỏi WebView2 các renderer. Callback chạy trên main thread; ở đây chỉ chờ kết quả
    /// qua channel (có timeout), nên **không được gọi từ main thread**.
    fn renderers(&self) -> Result<Vec<RendererInfo>, AppError> {
        let fail = |d: String| AppError::with(AppErrorCode::RendererKillFailed, d);
        let win = self
            .app
            .get_webview_window(OVERLAY_LABEL)
            .ok_or_else(|| fail("không có cửa sổ overlay".into()))?;
        let (tx, rx) = mpsc::channel::<Result<Vec<RendererInfo>, String>>();
        win.with_webview(move |wv| {
            let done = tx.clone();
            if let Err(e) = query_processes(wv.environment(), done) {
                let _ = tx.send(Err(e));
            }
        })
        .map_err(|e| fail(format!("with_webview: {e}")))?;
        match rx.recv_timeout(QUERY_TIMEOUT) {
            Ok(Ok(p)) => Ok(p),
            Ok(Err(e)) => Err(fail(e)),
            Err(_) => Err(fail("WebView2 không trả lời trong 3 s".into())),
        }
    }
}

impl PluginProcessControl for WebviewProcesses {
    fn kill_renderer_of(&self, plugin: &PluginId) -> Result<KillOutcome, AppError> {
        let Some(origin) = self.origin_of(plugin) else {
            // Plugin chưa từng được cấp origin: không có renderer nào của nó.
            return Ok(KillOutcome {
                killed: Vec::new(),
                skipped_shared: false,
            });
        };
        let procs = self.renderers()?;
        let targets = renderers_to_kill(&procs, &origin);
        let skipped_shared = shared_renderer_skipped(&procs, &origin, &targets);
        if targets.is_empty() {
            tracing::warn!(%plugin, %origin, renderers = ?procs, "không có renderer nào chỉ chứa frame của plugin");
        }
        let mut killed = Vec::new();
        let mut errors = Vec::new();
        for pid in targets {
            match terminate(pid) {
                Ok(()) => killed.push(pid),
                Err(e) => errors.push(format!("pid {pid}: {e}")),
            }
        }
        if killed.is_empty() && !errors.is_empty() {
            return Err(AppError::with(
                AppErrorCode::RendererKillFailed,
                errors.join("; "),
            ));
        }
        for e in &errors {
            tracing::warn!(%plugin, error = %e, "không giết được một renderer");
        }
        Ok(KillOutcome {
            killed,
            skipped_shared,
        })
    }
}

/// Mở handle ngay rồi giết theo handle, để không giết nhầm khi PID bị tái dùng.
fn terminate(pid: u32) -> Result<(), String> {
    // SAFETY: chỉ xin quyền PROCESS_TERMINATE; handle được đóng ngay bên dưới.
    let h = unsafe { OpenProcess(PROCESS_TERMINATE, false, pid) }.map_err(|e| e.to_string())?;
    // SAFETY: `h` hợp lệ (vừa mở thành công).
    let res = unsafe { TerminateProcess(h, 1) }.map_err(|e| e.to_string());
    // SAFETY: đóng đúng handle vừa mở, một lần.
    if let Err(e) = unsafe { CloseHandle(h) } {
        tracing::debug!(error = %e, "CloseHandle lỗi");
    }
    res
}

fn frame_chain(first: ICoreWebView2FrameInfo) -> Vec<String> {
    let mut chain = Vec::new();
    let mut cur = Some(first);
    while let Some(fi) = cur.take() {
        if chain.len() >= MAX_FRAME_DEPTH {
            break;
        }
        let mut src = windows_core::PWSTR::null();
        // SAFETY: `src` là out-param; chuỗi do WebView2 cấp được `take_pwstr` giải phóng.
        let ok = unsafe { fi.Source(&mut src) }.is_ok();
        chain.push(if ok {
            webview2_com::take_pwstr(src)
        } else {
            String::new()
        });
        cur = fi
            .cast::<ICoreWebView2FrameInfo2>()
            .ok()
            // SAFETY: gọi COM trên main thread (trong callback của WebView2).
            .and_then(|f2| unsafe { f2.ParentFrameInfo() }.ok());
    }
    chain
}

fn query_processes(
    env: ICoreWebView2Environment,
    tx: mpsc::Sender<Result<Vec<RendererInfo>, String>>,
) -> Result<(), String> {
    let env13: ICoreWebView2Environment13 =
        env.cast().map_err(|e| format!("cast Environment13: {e}"))?;
    let handler =
        webview2_com::GetProcessExtendedInfosCompletedHandler::create(Box::new(move |hr, coll| {
            let res = (|| -> Result<Vec<RendererInfo>, String> {
                hr.map_err(|e| format!("hr: {e}"))?;
                let coll = coll.ok_or("không có danh sách tiến trình")?;
                let mut out = Vec::new();
                // SAFETY: các lời gọi COM chạy trên main thread trong callback của
                // WebView2; mọi out-param là biến trên stack.
                unsafe {
                    let mut n = 0u32;
                    coll.Count(&mut n).map_err(|e| e.to_string())?;
                    for i in 0..n {
                        let ext = coll.GetValueAtIndex(i).map_err(|e| e.to_string())?;
                        let info = ext.ProcessInfo().map_err(|e| e.to_string())?;
                        let mut kind = COREWEBVIEW2_PROCESS_KIND::default();
                        info.Kind(&mut kind).map_err(|e| e.to_string())?;
                        if kind != COREWEBVIEW2_PROCESS_KIND_RENDERER {
                            continue;
                        }
                        let mut pid = 0i32;
                        info.ProcessId(&mut pid).map_err(|e| e.to_string())?;
                        let mut frames = Vec::new();
                        if let Ok(fc) = ext.AssociatedFrameInfos() {
                            let it = fc.GetIterator().map_err(|e| e.to_string())?;
                            let mut has = windows_core::BOOL::default();
                            it.HasCurrent(&mut has).map_err(|e| e.to_string())?;
                            while has.as_bool() {
                                let fi = it.GetCurrent().map_err(|e| e.to_string())?;
                                frames.push(FrameRecord {
                                    chain: frame_chain(fi),
                                });
                                it.MoveNext(&mut has).map_err(|e| e.to_string())?;
                            }
                        }
                        out.push(RendererInfo {
                            pid: pid as u32,
                            frames,
                        });
                    }
                }
                Ok(out)
            })();
            let _ = tx.send(res);
            Ok(())
        }));
    // SAFETY: handler sống tới khi WebView2 gọi xong (COM giữ tham chiếu).
    unsafe { env13.GetProcessExtendedInfos(&handler) }
        .map_err(|e| format!("GetProcessExtendedInfos: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn frame(urls: &[&str]) -> FrameRecord {
        FrameRecord {
            chain: urls.iter().map(|s| s.to_string()).collect(),
        }
    }

    fn proc(pid: u32, frames: Vec<FrameRecord>) -> RendererInfo {
        RendererInfo { pid, frames }
    }

    const P1: &str = "http://tdp1.localhost/p/index.html";

    #[test]
    fn kills_only_renderer_with_all_frames_in_origin() {
        let procs = [
            proc(10, vec![frame(&[P1]), frame(&[P1])]),
            proc(20, vec![frame(&["http://tdp2.localhost/p/index.html"])]),
        ];
        let o = Origin::for_slot(1);
        assert_eq!(renderers_to_kill(&procs, &o), vec![10]);
        assert!(!shared_renderer_skipped(&procs, &o, &[10]));
    }

    #[test]
    fn skips_renderer_shared_with_overlay() {
        let procs = [proc(
            10,
            vec![
                frame(&[P1]),
                frame(&["http://tauri.localhost/overlay/index.html"]),
            ],
        )];
        let o = Origin::for_slot(1);
        assert!(renderers_to_kill(&procs, &o).is_empty());
        assert!(shared_renderer_skipped(&procs, &o, &[]));
    }

    #[test]
    fn tdp1_is_not_tdp10() {
        let procs = [proc(
            10,
            vec![frame(&["http://tdp10.localhost/p/index.html"])],
        )];
        assert!(renderers_to_kill(&procs, &Origin::for_slot(1)).is_empty());
        assert_eq!(renderers_to_kill(&procs, &Origin::for_slot(10)), vec![10]);
    }

    #[test]
    fn about_blank_child_counts_as_parent_origin() {
        let procs = [proc(
            10,
            vec![
                frame(&[P1]),
                frame(&["about:blank", P1]),
                frame(&["about:srcdoc", "data:text/html,x", P1]),
                frame(&["blob:http://tdp1.localhost/0b1c", P1]),
            ],
        )];
        assert_eq!(renderers_to_kill(&procs, &Origin::for_slot(1)), vec![10]);
        // `about:blank` không có cha thì không thuộc plugin nào: không giết.
        let orphan = [proc(11, vec![frame(&[P1]), frame(&["about:blank"])])];
        assert!(renderers_to_kill(&orphan, &Origin::for_slot(1)).is_empty());
    }

    #[test]
    fn empty_frame_list_not_killed() {
        let procs = [proc(10, vec![])];
        assert!(renderers_to_kill(&procs, &Origin::for_slot(1)).is_empty());
    }
}
