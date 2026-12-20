// Spike bỏ đi (Task 0). Không test, không theo luật lớp.
//
// - Trang host (dist/index.html) nạp 3 iframe qua custom protocol.
//   SPIKE_FRAMES=same    (mặc định): cả 3 từ http://spike.localhost/<file>
//   SPIKE_FRAMES=perhost : A từ http://pa.localhost, B từ pb, C từ pc
//                          (mỗi plugin một scheme Tauri riêng → host riêng).
// - SPIKE_ARGS: thêm cờ cho trình duyệt WebView2 (ví dụ --site-per-process,
//   --isolate-origins=..., --enable-features=IsolateSandboxedIframes).
//   Cờ mặc định của wry (--disable-features=msWebOOUI,...) luôn được giữ.
// - SPIKE_AUTO=removeadd: trang tự gỡ B lúc 8 s và thêm lại lúc 14 s.
//   SPIKE_AUTO=hidea: trang ẩn A (display:none) lúc 5 s và hiện lại lúc 11 s.
// - SPIKE_RELOAD=1   : iframe nào im lặng > 5 s thì xin Rust navigate lại cả webview.
//   SPIKE_RELOAD=skip: như trên, nhưng Rust nhớ iframe đó là "hỏng" và lần tải
//                      sau trang bỏ qua nó.
// - SPIKE_RELOAD=kill: iframe nào im lặng > 5 s thì Rust hỏi WebView2
//   (GetProcessExtendedInfos) renderer nào chứa frame của plugin đó, giết đúng
//   renderer đó, rồi trang thêm lại iframe. Treo 3 lần thì đánh dấu hỏng.
// - Trang in trạng thái mỗi giây ra stdout qua lệnh `report` (dòng `[page]`),
//   để đo mà không cần nhìn màn hình.
// - Host gọi `heartbeat` mỗi 250 ms; watchdog cấp host và `cursor_toggle`
//   giữ nguyên như bản đầu (câu a, e).

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use tauri::http::Response;
use tauri::{Manager, State, WebviewUrl, WebviewWindowBuilder};

const FRAME_A: &str = include_str!("../../frames/a.html");
const FRAME_B: &str = include_str!("../../frames/b.html");
const FRAME_C: &str = include_str!("../../frames/c.html");
const WRY_DEFAULT_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection";

#[derive(Default)]
struct Spike {
    last_heartbeat_ms: AtomicU64,
    watchdog_on: AtomicBool,
    toggle_on: Arc<AtomicBool>,
    reloads: AtomicU64,
    reload_requested_ms: AtomicU64,
    failed: Mutex<Vec<String>>,
}


fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn env(name: &str, default: &str) -> String {
    std::env::var(name).unwrap_or_else(|_| default.to_string())
}

fn started_ms() -> u64 {
    static START: std::sync::OnceLock<u64> = std::sync::OnceLock::new();
    *START.get_or_init(now_ms)
}

#[tauri::command]
fn heartbeat(state: State<'_, Arc<Spike>>) -> u64 {
    state.last_heartbeat_ms.store(now_ms(), Ordering::SeqCst);
    state.reloads.load(Ordering::SeqCst)
}

/// JSON tự ghép (spike không thêm crate serde).
#[tauri::command]
fn config(state: State<'_, Arc<Spike>>) -> String {
    let q = |v: &str| format!("\"{}\"", v.replace('\\', "\\\\").replace('"', "\\\""));
    let failed: Vec<String> = state
        .failed
        .lock()
        .map(|f| f.iter().map(|x| q(x)).collect())
        .unwrap_or_default();
    format!(
        "{{\"frames\":{},\"auto\":{},\"reload\":{},\"args\":{},\"failed\":[{}],\"reload_requested_ms\":{},\"reloads\":{}}}",
        q(&env("SPIKE_FRAMES", "same")),
        q(&env("SPIKE_AUTO", "")),
        q(&env("SPIKE_RELOAD", "0")),
        q(&env("SPIKE_ARGS", "")),
        failed.join(","),
        state.reload_requested_ms.load(Ordering::SeqCst),
        state.reloads.load(Ordering::SeqCst)
    )
}

#[tauri::command]
fn report(line: String) {
    let t = now_ms().saturating_sub(started_ms()) as f64 / 1000.0;
    println!("[page {t:7.1}s] {line}");
}

/// Trang xin tải lại cả webview vì iframe `silent` im lặng quá lâu.
/// Navigate chạy phía controller (luồng Rust), không cần renderer nào trả lời.
#[tauri::command]
fn reload_webview(silent: String, mark_failed: bool, app: tauri::AppHandle, state: State<'_, Arc<Spike>>) {
    if mark_failed {
        if let Ok(mut f) = state.failed.lock() {
            if !f.contains(&silent) {
                f.push(silent.clone());
            }
        }
    }
    let n = state.reloads.fetch_add(1, Ordering::SeqCst) + 1;
    state.reload_requested_ms.store(now_ms(), Ordering::SeqCst);
    println!("[spike] reload-on-silence: {silent} im lặng → navigate lại (lần {n}, mark_failed={mark_failed})");
    navigate_again(&app);
}

fn navigate_again(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        match win.url() {
            Ok(url) => {
                if let Err(e) = win.navigate(url) {
                    println!("[spike] navigate lỗi: {e}");
                }
            }
            Err(e) => println!("[spike] không đọc được url: {e}"),
        }
    }
}

/// Hỏi WebView2 tiến trình renderer nào đang chứa frame có URL thuộc host của
/// plugin, rồi giết đúng các tiến trình đó (chỉ khi mọi frame trong tiến trình
/// đều thuộc plugin, để không giết nhầm host hay plugin khác).
/// Trả về một dòng mô tả để trang in ra.
#[tauri::command]
async fn kill_plugin_renderer(plugin: String, app: tauri::AppHandle) -> String {
    let t0 = Instant::now();
    let host = format!("p{}.localhost", plugin.to_lowercase());
    let Some(win) = app.get_webview_window("main") else {
        return "không thấy cửa sổ".into();
    };
    let (tx, rx) = std::sync::mpsc::channel::<Result<Vec<ProcInfo>, String>>();
    let r = win.with_webview(move |wv| {
        let tx2 = tx.clone();
        if let Err(e) = list_processes(wv.environment(), tx2) {
            let _ = tx.send(Err(e));
        }
    });
    if let Err(e) = r {
        return format!("with_webview lỗi: {e}");
    }
    let procs = match rx.recv_timeout(Duration::from_secs(3)) {
        Ok(Ok(p)) => p,
        Ok(Err(e)) => return format!("GetProcessExtendedInfos lỗi: {e}"),
        Err(_) => return "GetProcessExtendedInfos không trả lời trong 3 s".into(),
    };
    let t_query = t0.elapsed().as_millis();
    let mut desc = Vec::new();
    let mut targets = Vec::new();
    for p in &procs {
        if p.kind != "renderer" {
            continue;
        }
        desc.push(format!("pid {} [{}]", p.pid, p.frames.join(", ")));
        let mine = !p.frames.is_empty() && p.frames.iter().all(|f| f.contains(&host));
        if mine {
            targets.push(p.pid);
        }
    }
    let mut killed = Vec::new();
    for pid in &targets {
        let ok = std::process::Command::new("taskkill")
            .args(["/F", "/PID", &pid.to_string()])
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false);
        killed.push(format!("{pid}{}", if ok { "" } else { "(lỗi)" }));
    }
    let line = format!(
        "kill {plugin}: hỏi WebView2 mất {t_query} ms, giết [{}] sau tổng {} ms. Renderer: {}",
        killed.join(","),
        t0.elapsed().as_millis(),
        desc.join(" ; ")
    );
    println!("[spike] {line}");
    line
}

struct ProcInfo {
    pid: i32,
    kind: String,
    frames: Vec<String>,
}

fn list_processes(
    env: webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Environment,
    tx: std::sync::mpsc::Sender<Result<Vec<ProcInfo>, String>>,
) -> Result<(), String> {
    use webview2_com::Microsoft::Web::WebView2::Win32::*;
    use windows_core::Interface;
    let env13: ICoreWebView2Environment13 = env.cast().map_err(|e| format!("cast Environment13: {e}"))?;
    let handler = webview2_com::GetProcessExtendedInfosCompletedHandler::create(Box::new(move |hr, coll| {
        let res = (|| -> Result<Vec<ProcInfo>, String> {
            hr.map_err(|e| format!("hr: {e}"))?;
            let coll = coll.ok_or("không có collection")?;
            let mut out = Vec::new();
            unsafe {
                let mut n = 0u32;
                coll.Count(&mut n).map_err(|e| e.to_string())?;
                for i in 0..n {
                    let ext = coll.GetValueAtIndex(i).map_err(|e| e.to_string())?;
                    let info = ext.ProcessInfo().map_err(|e| e.to_string())?;
                    let mut pid = 0i32;
                    info.ProcessId(&mut pid).map_err(|e| e.to_string())?;
                    let mut kind = COREWEBVIEW2_PROCESS_KIND::default();
                    info.Kind(&mut kind).map_err(|e| e.to_string())?;
                    let kind = if kind == COREWEBVIEW2_PROCESS_KIND_RENDERER { "renderer" } else { "khác" };
                    let mut frames = Vec::new();
                    if let Ok(fc) = ext.AssociatedFrameInfos() {
                        let it = fc.GetIterator().map_err(|e| e.to_string())?;
                        let mut has = windows_core::BOOL::default();
                        it.HasCurrent(&mut has).map_err(|e| e.to_string())?;
                        while has.as_bool() {
                            let fi = it.GetCurrent().map_err(|e| e.to_string())?;
                            let mut src = windows_core::PWSTR::null();
                            let _ = fi.Source(&mut src);
                            frames.push(webview2_com::take_pwstr(src));
                            it.MoveNext(&mut has).map_err(|e| e.to_string())?;
                        }
                    }
                    out.push(ProcInfo { pid, kind: kind.into(), frames });
                }
            }
            Ok(out)
        })();
        let _ = tx.send(res);
        Ok(())
    }));
    unsafe { env13.GetProcessExtendedInfos(&handler) }.map_err(|e| format!("GetProcessExtendedInfos: {e}"))
}

#[tauri::command]
fn set_watchdog(on: bool, state: State<'_, Arc<Spike>>) {
    state.last_heartbeat_ms.store(now_ms(), Ordering::SeqCst);
    state.watchdog_on.store(on, Ordering::SeqCst);
    println!("[spike] watchdog = {on}");
}

#[tauri::command]
fn cursor_toggle(on: bool, app: tauri::AppHandle, state: State<'_, Arc<Spike>>) {
    let flag = state.toggle_on.clone();
    let was_on = flag.swap(on, Ordering::SeqCst);
    println!("[spike] cursor_toggle = {on}");
    if on && !was_on {
        thread::spawn(move || {
            let Some(win) = app.get_webview_window("main") else {
                return;
            };
            let mut ignore = false;
            let mut ticks: u64 = 0;
            let started = Instant::now();
            while flag.load(Ordering::SeqCst) {
                ignore = !ignore;
                let _ = win.set_ignore_cursor_events(ignore);
                ticks += 1;
                thread::sleep(Duration::from_millis(16));
            }
            let _ = win.set_ignore_cursor_events(false);
            let secs = started.elapsed().as_secs_f64().max(0.001);
            println!(
                "[spike] cursor_toggle stopped: {ticks} lần đổi trong {secs:.1} s ({:.1}/s)",
                ticks as f64 / secs
            );
        });
    }
}

fn spawn_monitor(app: tauri::AppHandle, state: Arc<Spike>) {
    thread::spawn(move || {
        let mut worst_gap = 0u64;
        let mut last_report = Instant::now();
        loop {
            thread::sleep(Duration::from_millis(100));
            let last = state.last_heartbeat_ms.load(Ordering::SeqCst);
            if last == 0 {
                continue;
            }
            let gap = now_ms().saturating_sub(last);
            worst_gap = worst_gap.max(gap);
            if last_report.elapsed() >= Duration::from_secs(1) {
                if worst_gap > 600 {
                    println!("[spike] host heartbeat trễ tối đa {worst_gap} ms trong 1 s vừa qua");
                }
                worst_gap = 0;
                last_report = Instant::now();
            }
            if gap > 3000 && state.watchdog_on.load(Ordering::SeqCst) {
                let n = state.reloads.fetch_add(1, Ordering::SeqCst) + 1;
                println!("[spike] watchdog: host im lặng {gap} ms → navigate lại (lần {n})");
                state.last_heartbeat_ms.store(now_ms(), Ordering::SeqCst);
                navigate_again(&app);
            }
        }
    });
}

fn serve(path: &str) -> Response<Vec<u8>> {
    let (status, body) = match path {
        "/a.html" => (200, FRAME_A),
        "/b.html" => (200, FRAME_B),
        "/c.html" => (200, FRAME_C),
        _ => (404, "not found"),
    };
    Response::builder()
        .status(status)
        .header("Content-Type", "text/html; charset=utf-8")
        .body(body.as_bytes().to_vec())
        .expect("response")
}

fn main() {
    started_ms();
    let state = Arc::new(Spike::default());
    let mut builder = tauri::Builder::default().manage(state.clone());
    // `spike` cho chế độ same; pa/pb/pc cho chế độ perhost (mỗi plugin một host).
    for scheme in ["spike", "pa", "pb", "pc"] {
        builder = builder.register_uri_scheme_protocol(scheme, |_ctx, request| serve(request.uri().path()));
    }
    builder
        .invoke_handler(tauri::generate_handler![
            heartbeat,
            config,
            report,
            reload_webview,
            kill_plugin_renderer,
            set_watchdog,
            cursor_toggle
        ])
        .setup(move |app| {
            let extra = env("SPIKE_ARGS", "");
            let args = format!("{WRY_DEFAULT_ARGS} {extra}").trim().to_string();
            println!(
                "[spike] SPIKE_FRAMES={} SPIKE_RELOAD={} SPIKE_AUTO={} browser args: {args}",
                env("SPIKE_FRAMES", "same"),
                env("SPIKE_RELOAD", "0"),
                env("SPIKE_AUTO", "")
            );
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Spike: cách ly iframe")
                .inner_size(1100.0, 640.0)
                .additional_browser_args(&args)
                .build()?;
            spawn_monitor(app.handle().clone(), state.clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running spike");
}
