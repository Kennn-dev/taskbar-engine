//! Phục vụ file plugin qua bể scheme `tdp0` … `tdp31` (ADR 0007): mỗi plugin một
//! origin `http://tdpN.localhost`, nên mỗi plugin một renderer.
//!
//! - `/p/<path>`: file trong gói plugin đang giữ slot N, kèm CSP của plugin đó.
//! - `/u/<instanceId>/<file>`: file người dùng chọn cho instance, chỉ khi instance
//!   thuộc plugin giữ slot N, chỉ ảnh/font/media, kèm `nosniff`.
//! - Mọi response có `Cache-Control: no-store`.
//!
//! Đây là chỗ **duy nhất** biết dạng URL của file plugin (review #6).
//! Khóa pool → tra/cấp slot → nhả khóa → mới đọc file.

use std::fmt;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, PoisonError};

use crate::application::ports::AssetError;
use crate::domain::catalog::manifest::Manifest;
use crate::domain::scene::asset_ref::AssetRef;
use crate::domain::shared::ids::{AssetPath, InstanceId, PluginId};

/// File lớn hơn mức này trả 413 (đọc cả file vào RAM; chưa hỗ trợ Range).
pub const MAX_RESPONSE_BYTES: u64 = 64 * 1024 * 1024;

pub const POOL_SIZE: u8 = 32;
const SCHEME_PREFIX: &str = "tdp";
const HOST_SUFFIX: &str = ".localhost";

/// Tên các scheme cần đăng ký lúc dựng app: `tdp0` … `tdp31`.
pub fn scheme_names() -> Vec<String> {
    (0..POOL_SIZE)
        .map(|i| format!("{SCHEME_PREFIX}{i}"))
        .collect()
}

/// Origin dạng `scheme://host[:port]`, so khớp đúng từng phần (không so chuỗi con).
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Origin {
    scheme: String,
    host: String,
    port: Option<u16>,
}

impl Origin {
    pub fn for_slot(slot: u8) -> Self {
        Self {
            scheme: "http".into(),
            host: format!("{SCHEME_PREFIX}{slot}{HOST_SUFFIX}"),
            port: None,
        }
    }

    /// Lấy origin của một URL. Không phải URL có host (ví dụ `about:blank`) thì `None`.
    pub fn parse(url: &str) -> Option<Self> {
        let (scheme, rest) = url.split_once("://")?;
        let scheme = scheme.to_ascii_lowercase();
        if scheme.is_empty()
            || !scheme
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || b"+-.".contains(&c))
        {
            return None;
        }
        let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
        let authority = authority.rsplit_once('@').map_or(authority, |(_, h)| h);
        let (host, port) = match authority.rsplit_once(':') {
            Some((h, p)) if !h.ends_with(']') || p.parse::<u16>().is_ok() => {
                (h, Some(p.parse::<u16>().ok()?))
            }
            _ => (authority, None),
        };
        if host.is_empty() {
            return None;
        }
        let default_port = match scheme.as_str() {
            "http" | "ws" => Some(80),
            "https" | "wss" => Some(443),
            _ => None,
        };
        Some(Self {
            host: host.to_ascii_lowercase(),
            port: port.filter(|p| Some(*p) != default_port),
            scheme,
        })
    }

    /// Slot của origin nếu nó đúng là `http://tdpN.localhost` với `N < 32`.
    pub fn slot(&self) -> Option<u8> {
        if self.scheme != "http" || self.port.is_some() {
            return None;
        }
        let n = self
            .host
            .strip_prefix(SCHEME_PREFIX)?
            .strip_suffix(HOST_SUFFIX)?;
        if n.is_empty()
            || (n.len() > 1 && n.starts_with('0'))
            || !n.bytes().all(|c| c.is_ascii_digit())
        {
            return None;
        }
        n.parse::<u8>().ok().filter(|s| *s < POOL_SIZE)
    }
}

impl fmt::Display for Origin {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}://{}", self.scheme, self.host)?;
        if let Some(p) = self.port {
            write!(f, ":{p}")?;
        }
        Ok(())
    }
}

/// Cấp slot cho plugin. Slot **không bao giờ được nhả** trong phiên chạy, để một
/// origin không bao giờ phục vụ hai plugin (kể cả qua cache hay renderer cũ).
#[derive(Debug, Default)]
pub struct OriginPool {
    slots: Vec<PluginId>,
}

impl OriginPool {
    pub fn slot_for(&mut self, id: &PluginId) -> Result<u8, AssetError> {
        if let Some(i) = self.slots.iter().position(|p| p == id) {
            return Ok(i as u8);
        }
        if self.slots.len() >= POOL_SIZE as usize {
            return Err(AssetError::OriginPoolExhausted);
        }
        self.slots.push(id.clone());
        Ok((self.slots.len() - 1) as u8)
    }

    pub fn plugin_at(&self, slot: u8) -> Option<PluginId> {
        self.slots.get(slot as usize).cloned()
    }

    pub fn origin_of(&self, id: &PluginId) -> Option<Origin> {
        self.slots
            .iter()
            .position(|p| p == id)
            .map(|i| Origin::for_slot(i as u8))
    }
}

/// Những gì handler cần biết về catalog và cảnh. `lib.rs` cài bằng các service.
pub trait ProtocolLookup: Send + Sync {
    /// Thư mục file và manifest của plugin (để tính CSP).
    fn plugin(&self, id: &PluginId) -> Option<(PathBuf, Manifest)>;
    /// Plugin sở hữu instance.
    fn instance_owner(&self, id: &InstanceId) -> Option<PluginId>;
    /// Thư mục file người dùng của instance.
    fn user_files_dir(&self, id: &InstanceId) -> Option<PathBuf>;
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProtocolResponse {
    pub status: u16,
    pub headers: Vec<(String, String)>,
    pub body: Vec<u8>,
}

enum Route {
    Bundled(AssetPath),
    User(InstanceId, AssetPath),
}

pub struct PluginProtocol {
    pool: Arc<Mutex<OriginPool>>,
    lookup: Arc<dyn ProtocolLookup>,
}

impl PluginProtocol {
    pub fn new(lookup: Arc<dyn ProtocolLookup>) -> Self {
        Self {
            pool: Arc::new(Mutex::new(OriginPool::default())),
            lookup,
        }
    }

    /// Pool dùng chung. Chỉ Task 11 (tra origin để giết đúng renderer) và test dùng;
    /// code khác cấp slot qua `entry_url`/`asset_url`.
    pub fn pool(&self) -> &Arc<Mutex<OriginPool>> {
        &self.pool
    }

    // Pool chỉ có thao tác thêm, nên mutex bị poison không phá bất biến nào: dùng tiếp.
    fn slot_for(&self, id: &PluginId) -> Result<u8, AssetError> {
        self.pool
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .slot_for(id)
    }

    fn plugin_at(&self, slot: u8) -> Option<PluginId> {
        self.pool
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .plugin_at(slot)
    }

    /// URL trang vào của plugin. Cấp slot nếu plugin chưa có.
    pub fn entry_url(&self, id: &PluginId, entry: &AssetPath) -> Result<String, AssetError> {
        let slot = self.slot_for(id)?;
        Ok(format!(
            "{}/p/{}",
            Origin::for_slot(slot),
            encode_path(entry.as_str())
        ))
    }

    /// URL của một file mà tùy chỉnh trỏ tới (ảnh trong gói, hoặc ảnh người dùng chọn).
    pub fn asset_url(
        &self,
        instance: &InstanceId,
        r: &AssetRef,
        plugin: &PluginId,
    ) -> Result<String, AssetError> {
        let route = match r {
            AssetRef::Bundled(p) => {
                let p = AssetPath::parse(p).map_err(|_| AssetError::NotFound)?;
                format!("p/{}", encode_path(p.as_str()))
            }
            AssetRef::UserFile(f) => {
                let f = single_file(f).ok_or(AssetError::NotFound)?;
                format!("u/{instance}/{}", encode_path(f.as_str()))
            }
        };
        let slot = self.slot_for(plugin)?;
        Ok(format!("{}/{route}", Origin::for_slot(slot)))
    }

    /// Đổi `slot` + đường dẫn URL thành file trên ổ đĩa và plugin sở hữu.
    pub fn resolve(&self, slot: u8, url_path: &str) -> Result<(PathBuf, PluginId), AssetError> {
        let plugin = self.plugin_at(slot).ok_or(AssetError::NotFound)?;
        match parse_route(url_path)? {
            Route::Bundled(p) => {
                let (dir, _) = self.lookup.plugin(&plugin).ok_or(AssetError::NotFound)?;
                Ok((dir.join(p.as_str()), plugin))
            }
            Route::User(inst, f) => {
                if self.lookup.instance_owner(&inst).as_ref() != Some(&plugin) {
                    return Err(AssetError::Forbidden);
                }
                let dir = self
                    .lookup
                    .user_files_dir(&inst)
                    .ok_or(AssetError::NotFound)?;
                Ok((dir.join(f.as_str()), plugin))
            }
        }
    }

    /// Trả lời một request tới `tdp<slot>`. Không giữ khóa nào khi đọc file.
    pub fn handle(&self, slot: u8, url_path: &str) -> ProtocolResponse {
        let route = match parse_route(url_path) {
            Ok(r) => r,
            Err(e) => return error_response(&e),
        };
        let (path, plugin) = match self.resolve(slot, url_path) {
            Ok(x) => x,
            Err(e) => return error_response(&e),
        };
        let mut headers = base_headers();
        match route {
            Route::Bundled(p) => {
                let Some((_, manifest)) = self.lookup.plugin(&plugin) else {
                    return error_response(&AssetError::NotFound);
                };
                headers.push(("Content-Type".into(), content_type(p.as_str()).into()));
                headers.push((
                    "Content-Security-Policy".into(),
                    csp_for(&manifest, &Origin::for_slot(slot)),
                ));
                headers.push((
                    "Connection-Allowlist".into(),
                    connection_allowlist_for(&manifest),
                ));
            }
            Route::User(_, f) => {
                let ty = content_type(f.as_str());
                if !is_passive_media(ty) {
                    return error_response(&AssetError::Forbidden);
                }
                headers.push(("Content-Type".into(), ty.into()));
            }
        }
        match std::fs::metadata(&path) {
            Ok(m) if m.is_file() && m.len() > MAX_RESPONSE_BYTES => {
                return ProtocolResponse {
                    status: 413,
                    headers: base_headers(),
                    body: Vec::new(),
                };
            }
            Ok(m) if m.is_file() => {}
            _ => return error_response(&AssetError::NotFound),
        }
        match std::fs::read(&path) {
            Ok(body) => ProtocolResponse {
                status: 200,
                headers,
                body,
            },
            Err(_) => error_response(&AssetError::NotFound),
        }
    }
}

impl crate::application::ports::AssetUrls for PluginProtocol {
    fn entry_url(&self, plugin: &PluginId, entry: &AssetPath) -> Result<String, AssetError> {
        let url = PluginProtocol::entry_url(self, plugin, entry)?;
        // Kèm version: plugin cập nhật thì URL đổi, overlay mới biết để nạp lại trang.
        Ok(match self.lookup.plugin(plugin) {
            Some((_, m)) => format!("{url}?v={}", m.version()),
            None => url,
        })
    }
    fn asset_url(
        &self,
        instance: &InstanceId,
        r: &AssetRef,
        plugin: &PluginId,
    ) -> Result<String, AssetError> {
        PluginProtocol::asset_url(self, instance, r, plugin)
    }
}

/// CSP của plugin. Mạng chặn, trừ origin của chính plugin (file trong gói) và domain khai báo
/// (qua HTTPS). Script chỉ từ chính origin của plugin, không bao giờ từ ngoài.
/// Ghi rõ origin bên cạnh `'self'`, vì iframe sandbox có origin mờ.
pub fn csp_for(m: &Manifest, origin: &Origin) -> String {
    let own = format!("'self' {origin}");
    let mut hosts: Vec<String> = m
        .permissions()
        .network()
        .iter()
        .map(|h| format!("https://{h}"))
        .collect();
    hosts.sort();
    // Origin riêng luôn có: plugin `fetch()` được file trong gói của mình (spec mục 7).
    let connect = std::iter::once(own.clone())
        .chain(hosts)
        .collect::<Vec<_>>()
        .join(" ");
    [
        "default-src 'none'".to_owned(),
        format!("script-src {own} 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'"),
        format!("style-src {own} 'unsafe-inline'"),
        format!("img-src {own} data: blob:"),
        format!("font-src {own} data:"),
        format!("media-src {own} data: blob:"),
        format!("worker-src {own} blob:"),
        format!("connect-src {connect}"),
        "frame-src 'none'".to_owned(),
        "child-src 'none'".to_owned(),
        "object-src 'none'".to_owned(),
        "base-uri 'none'".to_owned(),
        "form-action 'none'".to_owned(),
    ]
    .join("; ")
}

/// `Connection-Allowlist` của plugin. CSP không quản WebRTC, DNS prefetch, preconnect và
/// việc trang tự chuyển đi nơi khác; header này chặn cả bốn (đo trên WebView2 159).
/// Cần Chromium `ALLOWLIST_MIN_MAJOR` trở lên. `redirects=allow` giữ cho domain khai báo
/// được chuyển hướng: đích vẫn bị CSP `connect-src` (fetch) và `frame-src` của trang overlay
/// (chuyển trang) kiểm.
pub fn connection_allowlist_for(m: &Manifest) -> String {
    let mut hosts: Vec<String> = m
        .permissions()
        .network()
        .iter()
        .map(|h| format!("\"https://{h}/*\""))
        .collect();
    hosts.sort();
    let list = std::iter::once("response-origin".to_owned())
        .chain(hosts)
        .collect::<Vec<_>>()
        .join(" ");
    format!("({list}); redirects=allow")
}

/// Bản Chromium đầu tiên hiểu `Connection-Allowlist`. Cũ hơn thì chỉ còn `frame-src`: plugin
/// vẫn gửi được dữ liệu qua WebRTC, tên miền tra DNS, preconnect và sang trang của plugin khác.
const ALLOWLIST_MIN_MAJOR: u32 = 152;

/// WebView có chặn được mọi đường gửi dữ liệu của plugin không. Không đọc được version thì
/// coi là không.
pub fn webview_enforces_allowlist(version: &str) -> bool {
    version
        .split('.')
        .next()
        .and_then(|major| major.trim().parse::<u32>().ok())
        .is_some_and(|major| major >= ALLOWLIST_MIN_MAJOR)
}

pub fn content_type(file: &str) -> &'static str {
    let ext = file
        .rsplit_once('.')
        .map(|(_, e)| e.to_ascii_lowercase())
        .unwrap_or_default();
    match ext.as_str() {
        "html" | "htm" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript",
        "css" => "text/css",
        "json" | "map" => "application/json",
        "wasm" => "application/wasm",
        "txt" => "text/plain; charset=utf-8",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "avif" => "image/avif",
        "bmp" => "image/bmp",
        "ico" => "image/x-icon",
        "svg" => "image/svg+xml",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "ogg" | "oga" => "audio/ogg",
        "m4a" => "audio/mp4",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        _ => "application/octet-stream",
    }
}

/// File người dùng chỉ được là ảnh, font, âm thanh, video. SVG bị loại vì có thể
/// chứa script nếu bị mở như một trang.
fn is_passive_media(ty: &str) -> bool {
    (ty.starts_with("image/") && ty != "image/svg+xml")
        || ty.starts_with("font/")
        || ty.starts_with("audio/")
        || ty.starts_with("video/")
}

fn base_headers() -> Vec<(String, String)> {
    vec![
        ("Cache-Control".into(), "no-store".into()),
        ("X-Content-Type-Options".into(), "nosniff".into()),
        // Iframe sandbox có origin "null": module script và canvas cần CORS.
        // Plugin khác không đọc được vì CSP `connect-src` của chúng chặn origin này.
        ("Access-Control-Allow-Origin".into(), "*".into()),
    ]
}

fn error_response(e: &AssetError) -> ProtocolResponse {
    let status = match e {
        AssetError::Forbidden => 403,
        _ => 404,
    };
    ProtocolResponse {
        status,
        headers: base_headers(),
        body: Vec::new(),
    }
}

/// `/p/<path>` hoặc `/u/<instanceId>/<file>`. Bỏ query và fragment, giải mã `%XX`
/// từng đoạn **một lần**, rồi kiểm bằng `AssetPath` (không `..`, không tuyệt đối).
fn parse_route(url_path: &str) -> Result<Route, AssetError> {
    let path = url_path.split(['?', '#']).next().unwrap_or("");
    let decoded = |raw: &str| -> Result<AssetPath, AssetError> {
        let segs = raw
            .split('/')
            .map(|s| {
                let d = percent_decode(s).ok_or(AssetError::NotFound)?;
                // Không nhận `/`, `\` hay `%` sau khi giải mã: chặn mã hóa hai lần.
                if d.contains(['/', '\\', '%']) {
                    Err(AssetError::NotFound)
                } else {
                    Ok(d)
                }
            })
            .collect::<Result<Vec<_>, _>>()?;
        AssetPath::parse(&segs.join("/")).map_err(|_| AssetError::NotFound)
    };
    if let Some(rest) = path.strip_prefix("/p/") {
        return decoded(rest).map(Route::Bundled);
    }
    if let Some(rest) = path.strip_prefix("/u/") {
        let (inst, file) = rest.split_once('/').ok_or(AssetError::NotFound)?;
        let inst = InstanceId::parse(inst).map_err(|_| AssetError::NotFound)?;
        let file = decoded(file)?;
        let file = single_file(file.as_str()).ok_or(AssetError::NotFound)?;
        return Ok(Route::User(inst, file));
    }
    Err(AssetError::NotFound)
}

/// Tên một file, không có thư mục con.
fn single_file(f: &str) -> Option<AssetPath> {
    AssetPath::parse(f)
        .ok()
        .filter(|p| !p.as_str().contains('/'))
}

fn percent_decode(s: &str) -> Option<String> {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' {
            let hex = s.get(i + 1..i + 3)?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// Mã hóa từng đoạn của đường dẫn (giữ `/`), chỉ để nguyên ký tự không cần mã hóa.
fn encode_path(p: &str) -> String {
    let mut out = String::with_capacity(p.len());
    for c in p.bytes() {
        if c.is_ascii_alphanumeric() || b"-._~/".contains(&c) {
            out.push(c as char);
        } else {
            out.push_str(&format!("%{c:02X}"));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::catalog::capabilities::KnownCapabilities;
    use crate::domain::catalog::manifest::RawManifest;
    use crate::domain::catalog::validator::ManifestValidator;
    use crate::infrastructure::test_support::TempDir;
    use serde_json::json;
    use std::collections::HashMap;

    fn manifest(id: &str, network: &[&str]) -> Manifest {
        let known = KnownCapabilities::v1_defaults();
        let raw = RawManifest::from_value(json!({
            "id": id, "name": "P", "version": "1.0.0", "apiVersion": 1,
            "entry": "index.html", "layout": { "default": "full" },
            "permissions": { "network": network }
        }))
        .unwrap();
        ManifestValidator::new(&known)
            .validate(raw, &|_| true)
            .unwrap()
    }

    fn pid(s: &str) -> PluginId {
        PluginId::parse(s).unwrap()
    }

    const INST_A: &str = "67e55044-10b1-426f-9247-bb680e5fe0c8";
    const INST_B: &str = "11111111-2222-4333-8444-555555555555";

    #[derive(Default)]
    struct Lookup {
        plugins: HashMap<PluginId, (PathBuf, Manifest)>,
        instances: HashMap<InstanceId, (PluginId, PathBuf)>,
    }
    impl ProtocolLookup for Lookup {
        fn plugin(&self, id: &PluginId) -> Option<(PathBuf, Manifest)> {
            self.plugins.get(id).cloned()
        }
        fn instance_owner(&self, id: &InstanceId) -> Option<PluginId> {
            self.instances.get(id).map(|(p, _)| p.clone())
        }
        fn user_files_dir(&self, id: &InstanceId) -> Option<PathBuf> {
            self.instances.get(id).map(|(_, d)| d.clone())
        }
    }

    struct Env {
        tmp: TempDir,
        proto: PluginProtocol,
    }

    /// Hai plugin `nhat.snow` và `nhat.rain`, mỗi plugin một instance có file người dùng.
    fn env() -> Env {
        let tmp = TempDir::new("proto");
        let mut lookup = Lookup::default();
        for (id, inst) in [("nhat.snow", INST_A), ("nhat.rain", INST_B)] {
            let dir = tmp.path().join(id);
            std::fs::create_dir_all(dir.join("js")).unwrap();
            std::fs::write(dir.join("index.html"), format!("<h1>{id}</h1>")).unwrap();
            std::fs::write(dir.join("js/app.js"), "console.log(1)").unwrap();
            std::fs::write(dir.join("a b.png"), "png").unwrap();
            let user = tmp.path().join("user").join(inst);
            std::fs::create_dir_all(&user).unwrap();
            std::fs::write(user.join("photo.png"), "photo").unwrap();
            std::fs::write(user.join("evil.js"), "alert(1)").unwrap();
            std::fs::write(user.join("evil.svg"), "<svg onload=alert(1)>").unwrap();
            lookup
                .plugins
                .insert(pid(id), (dir, manifest(id, &["api.open-meteo.com"])));
            lookup
                .instances
                .insert(InstanceId::parse(inst).unwrap(), (pid(id), user));
        }
        let proto = PluginProtocol::new(Arc::new(lookup));
        Env { tmp, proto }
    }

    fn slot(env: &Env, id: &str) -> u8 {
        env.proto.pool().lock().unwrap().slot_for(&pid(id)).unwrap()
    }

    fn header<'a>(r: &'a ProtocolResponse, name: &str) -> Option<&'a str> {
        r.headers
            .iter()
            .find(|(k, _)| k.eq_ignore_ascii_case(name))
            .map(|(_, v)| v.as_str())
    }

    #[test]
    fn resolves_plugin_file() {
        let env = env();
        let s = slot(&env, "nhat.snow");
        let (path, owner) = env.proto.resolve(s, "/p/js/app.js").unwrap();
        assert_eq!(path, env.tmp.path().join("nhat.snow").join("js/app.js"));
        assert_eq!(owner, pid("nhat.snow"));
        let r = env.proto.handle(s, "/p/index.html");
        assert_eq!(r.status, 200);
        assert_eq!(r.body, b"<h1>nhat.snow</h1>");
        // Tên file có dấu cách đi qua URL đã mã hóa.
        assert_eq!(env.proto.handle(s, "/p/a%20b.png").status, 200);
        // Query và fragment bị bỏ qua.
        assert_eq!(env.proto.handle(s, "/p/index.html?v=2#x").status, 200);
    }

    #[test]
    fn rejects_encoded_dotdot() {
        let env = env();
        let s = slot(&env, "nhat.snow");
        for bad in [
            "/p/../nhat.rain/index.html",
            "/p/%2e%2e/nhat.rain/index.html",
            "/p/%2E%2E%2Fnhat.rain%2Findex.html",
            "/p/js%5c..%5c..%5cnhat.rain%5cindex.html",
            "/p/js/%252e%252e/x",
            "/p//etc/passwd",
            "/p/C:%5cWindows%5cwin.ini",
            "/p/",
            "/x/index.html",
            "/p/%zz",
        ] {
            assert!(env.proto.resolve(s, bad).is_err(), "{bad}");
            assert!(env.proto.handle(s, bad).status >= 400, "{bad}");
        }
    }

    #[test]
    fn unknown_plugin_404() {
        let env = env();
        // Slot chưa cấp cho plugin nào.
        assert_eq!(env.proto.handle(7, "/p/index.html").status, 404);
        // Plugin giữ slot nhưng đã bị gỡ khỏi catalog.
        let s = env
            .proto
            .pool()
            .lock()
            .unwrap()
            .slot_for(&pid("nhat.gone"))
            .unwrap();
        assert_eq!(env.proto.handle(s, "/p/index.html").status, 404);
        // File không tồn tại.
        let s = slot(&env, "nhat.snow");
        assert_eq!(env.proto.handle(s, "/p/nope.js").status, 404);
    }

    #[test]
    fn resolves_user_file() {
        let env = env();
        let s = slot(&env, "nhat.snow");
        let r = env.proto.handle(s, &format!("/u/{INST_A}/photo.png"));
        assert_eq!(r.status, 200);
        assert_eq!(r.body, b"photo");
        assert_eq!(header(&r, "content-type"), Some("image/png"));
        assert_eq!(header(&r, "x-content-type-options"), Some("nosniff"));
        // Không có thư mục con trong /u/.
        assert!(env
            .proto
            .resolve(s, &format!("/u/{INST_A}/a/photo.png"))
            .is_err());
        assert!(env.proto.resolve(s, "/u/not-a-uuid/photo.png").is_err());
    }

    #[test]
    fn user_file_rejected_from_other_plugin_slot() {
        let env = env();
        let rain = slot(&env, "nhat.rain");
        let r = env.proto.handle(rain, &format!("/u/{INST_A}/photo.png"));
        assert_eq!(r.status, 403);
        assert_eq!(
            env.proto.resolve(rain, &format!("/u/{INST_A}/photo.png")),
            Err(AssetError::Forbidden)
        );
    }

    #[test]
    fn user_file_rejects_script_content_type() {
        let env = env();
        let s = slot(&env, "nhat.snow");
        for f in ["evil.js", "evil.svg"] {
            let r = env.proto.handle(s, &format!("/u/{INST_A}/{f}"));
            assert_eq!(r.status, 403, "{f}");
            assert!(r.body.is_empty(), "{f}");
        }
    }

    #[test]
    fn csp_blocks_network_by_default() {
        let csp = csp_for(&manifest("nhat.snow", &[]), &Origin::for_slot(3));
        // Chỉ đọc được file trong gói của chính mình (spec mục 7, đổi 2026-12-20).
        assert!(
            csp.contains("connect-src 'self' http://tdp3.localhost;"),
            "{csp}"
        );
        assert!(!csp.contains("https://"), "{csp}");
        assert!(csp.contains("default-src 'none'"), "{csp}");
    }

    #[test]
    fn csp_allows_declared_domains() {
        let csp = csp_for(
            &manifest("nhat.snow", &["api.open-meteo.com", "a.example.org"]),
            &Origin::for_slot(3),
        );
        let connect = csp
            .split(';')
            .map(str::trim)
            .find(|d| d.starts_with("connect-src"))
            .unwrap();
        assert_eq!(
            connect,
            "connect-src 'self' http://tdp3.localhost https://a.example.org https://api.open-meteo.com"
        );
    }

    #[test]
    fn csp_has_no_remote_script() {
        let origin = Origin::for_slot(3);
        let csp = csp_for(&manifest("nhat.snow", &["api.open-meteo.com"]), &origin);
        let script = csp
            .split(';')
            .map(str::trim)
            .find(|d| d.starts_with("script-src"))
            .unwrap();
        assert!(!script.contains("https:"), "{script}");
        assert!(!script.contains("open-meteo"), "{script}");
        assert!(!script.contains('*'), "{script}");
        assert!(script.contains("http://tdp3.localhost"), "{script}");
        // Plugin không nhúng được trang khác, không gửi form, không đổi base.
        for d in [
            "frame-src 'none'",
            "object-src 'none'",
            "base-uri 'none'",
            "form-action 'none'",
        ] {
            assert!(csp.contains(d), "{d}: {csp}");
        }
    }

    #[test]
    fn plugin_responses_carry_csp() {
        let env = env();
        let s = slot(&env, "nhat.snow");
        let r = env.proto.handle(s, "/p/index.html");
        let csp = header(&r, "content-security-policy").unwrap();
        assert!(
            csp.contains(&format!(
                "connect-src 'self' http://tdp{s}.localhost https://api.open-meteo.com"
            )),
            "{csp}"
        );
    }

    #[test]
    fn allowlist_only_own_origin_and_declared_domains() {
        let none = connection_allowlist_for(&manifest("nhat.snow", &[]));
        assert_eq!(none, "(response-origin); redirects=allow");
        let some =
            connection_allowlist_for(&manifest("nhat.snow", &["b.example.org", "a.example.org"]));
        assert_eq!(
            some,
            "(response-origin \"https://a.example.org/*\" \"https://b.example.org/*\"); redirects=allow"
        );
        // Không được mở WebRTC: mặc định của header là chặn.
        assert!(!some.contains("webrtc"), "{some}");
    }

    #[test]
    fn every_bundled_response_carries_allowlist() {
        let env = env();
        let s = slot(&env, "nhat.snow");
        // Plugin tự chuyển được sang trang khác trong gói, nên không chỉ `entry` mới cần.
        for path in ["/p/index.html", "/p/js/app.js"] {
            let r = env.proto.handle(s, path);
            assert_eq!(
                header(&r, "connection-allowlist"),
                Some("(response-origin \"https://api.open-meteo.com/*\"); redirects=allow"),
                "{path}"
            );
        }
    }

    #[test]
    fn old_or_unknown_webview_does_not_enforce_allowlist() {
        for (version, ok) in [
            ("152.0.3900.1", true),
            ("159.0.8154.112", true),
            ("151.0.3800.9", false),
            ("99.0.1", false),
            ("", false),
            ("abc", false),
        ] {
            assert_eq!(webview_enforces_allowlist(version), ok, "{version}");
        }
    }

    /// CSP của plugin không quản được việc iframe tự chuyển trang; `frame-src` của trang
    /// overlay thì có. Danh sách phải khớp đúng bể origin, không dùng ký tự đại diện.
    #[test]
    fn overlay_page_frames_only_plugin_origins() {
        let html = include_str!("../../../src/overlay/index.html");
        let policy = html
            .split_once("http-equiv=\"Content-Security-Policy\"")
            .and_then(|(_, r)| r.split_once("content=\""))
            .and_then(|(_, r)| r.split_once('"'))
            .map(|(c, _)| c)
            .expect("trang overlay phải có CSP");
        let want: Vec<String> = (0..POOL_SIZE)
            .map(|i| Origin::for_slot(i).to_string())
            .collect();
        let got: Vec<&str> = policy
            .split(';')
            .map(str::trim)
            .find_map(|d| d.strip_prefix("frame-src "))
            .expect("phải có frame-src")
            .split_whitespace()
            .collect();
        assert_eq!(got, want);
    }

    #[test]
    fn content_type_by_extension() {
        for (f, t) in [
            ("a.js", "text/javascript"),
            ("a.mjs", "text/javascript"),
            ("a.wasm", "application/wasm"),
            ("a.png", "image/png"),
            ("a.json", "application/json"),
            ("a.html", "text/html; charset=utf-8"),
            ("A.PNG", "image/png"),
            ("noext", "application/octet-stream"),
        ] {
            assert_eq!(content_type(f), t, "{f}");
        }
    }

    #[test]
    fn asset_url_bundled_vs_user() {
        let env = env();
        let inst = InstanceId::parse(INST_A).unwrap();
        let s = slot(&env, "nhat.snow");
        assert_eq!(
            env.proto
                .asset_url(
                    &inst,
                    &AssetRef::Bundled("img/a b.png".into()),
                    &pid("nhat.snow")
                )
                .unwrap(),
            format!("http://tdp{s}.localhost/p/img/a%20b.png")
        );
        assert_eq!(
            env.proto
                .asset_url(
                    &inst,
                    &AssetRef::UserFile("photo.png".into()),
                    &pid("nhat.snow")
                )
                .unwrap(),
            format!("http://tdp{s}.localhost/u/{INST_A}/photo.png")
        );
        assert_eq!(
            env.proto
                .entry_url(&pid("nhat.snow"), &AssetPath::parse("index.html").unwrap())
                .unwrap(),
            format!("http://tdp{s}.localhost/p/index.html")
        );
        // URL sinh ra phải đi ngược về đúng file.
        let url = env
            .proto
            .asset_url(
                &inst,
                &AssetRef::Bundled("a b.png".into()),
                &pid("nhat.snow"),
            )
            .unwrap();
        let path = url.split_once(".localhost").unwrap().1;
        assert_eq!(env.proto.handle(s, path).status, 200);
        // AssetRef xấu thì không sinh URL.
        assert!(env
            .proto
            .asset_url(&inst, &AssetRef::Bundled("../x".into()), &pid("nhat.snow"))
            .is_err());
        assert!(env
            .proto
            .asset_url(
                &inst,
                &AssetRef::UserFile("a/b.png".into()),
                &pid("nhat.snow")
            )
            .is_err());
    }

    #[test]
    fn each_plugin_gets_distinct_origin() {
        let env = env();
        let a = slot(&env, "nhat.snow");
        let b = slot(&env, "nhat.rain");
        assert_ne!(a, b);
        let pool = env.proto.pool().lock().unwrap();
        assert_ne!(
            pool.origin_of(&pid("nhat.snow")),
            pool.origin_of(&pid("nhat.rain"))
        );
        assert_eq!(pool.plugin_at(a), Some(pid("nhat.snow")));
        assert_eq!(pool.plugin_at(b), Some(pid("nhat.rain")));
        // CSP của plugin này không mở cho origin của plugin kia, hay cho mọi http.
        let csp_a = csp_for(&manifest("nhat.snow", &[]), &Origin::for_slot(a));
        assert!(!csp_a.contains(&format!("tdp{b}.")), "{csp_a}");
        assert!(
            !csp_a.contains(" http: ") && !csp_a.contains('*'),
            "{csp_a}"
        );
        drop(pool);
        assert!(env.proto.handle(a, "/p/index.html").body == b"<h1>nhat.snow</h1>");
        assert!(env.proto.handle(b, "/p/index.html").body == b"<h1>nhat.rain</h1>");
    }

    #[test]
    fn same_plugin_reuses_slot() {
        let mut pool = OriginPool::default();
        let a = pool.slot_for(&pid("nhat.snow")).unwrap();
        pool.slot_for(&pid("nhat.rain")).unwrap();
        assert_eq!(pool.slot_for(&pid("nhat.snow")).unwrap(), a);
    }

    #[test]
    fn pool_exhausted_errors_after_32() {
        let mut pool = OriginPool::default();
        for i in 0..POOL_SIZE {
            assert_eq!(pool.slot_for(&pid(&format!("p.{i}"))).unwrap(), i);
        }
        assert_eq!(
            pool.slot_for(&pid("p.extra")),
            Err(AssetError::OriginPoolExhausted)
        );
        // Plugin đã có slot vẫn lấy được.
        assert_eq!(pool.slot_for(&pid("p.5")).unwrap(), 5);
    }

    #[test]
    fn pool_exhausted_fails_only_that_instance() {
        let env = env();
        {
            let mut pool = env.proto.pool().lock().unwrap();
            pool.slot_for(&pid("nhat.snow")).unwrap();
            for i in 1..POOL_SIZE {
                pool.slot_for(&pid(&format!("p.{i}"))).unwrap();
            }
        }
        let entry = AssetPath::parse("index.html").unwrap();
        assert_eq!(
            env.proto.entry_url(&pid("nhat.rain"), &entry),
            Err(AssetError::OriginPoolExhausted)
        );
        // Plugin đã giữ slot vẫn chạy bình thường.
        assert!(env.proto.entry_url(&pid("nhat.snow"), &entry).is_ok());
        assert_eq!(env.proto.handle(0, "/p/index.html").status, 200);
    }

    #[test]
    fn slot_not_released_on_plugin_removal() {
        let env = env();
        let a = slot(&env, "nhat.snow");
        // Gỡ `nhat.snow`: lookup không còn nó, nhưng pool vẫn giữ slot.
        let mut lookup = Lookup::default();
        let dir = env.tmp.path().join("nhat.rain");
        lookup
            .plugins
            .insert(pid("nhat.rain"), (dir, manifest("nhat.rain", &[])));
        let proto = PluginProtocol {
            lookup: Arc::new(lookup),
            pool: env.proto.pool().clone(),
        };
        let entry = AssetPath::parse("index.html").unwrap();
        proto.entry_url(&pid("nhat.rain"), &entry).unwrap();
        let b = slot(&env, "nhat.rain");
        assert_ne!(a, b);
        assert_eq!(
            proto.pool().lock().unwrap().plugin_at(a),
            Some(pid("nhat.snow"))
        );
        // Slot cũ không phục vụ plugin mới.
        assert_eq!(proto.handle(a, "/p/index.html").status, 404);
        assert_eq!(proto.handle(b, "/p/index.html").status, 200);
    }

    #[test]
    fn oversized_file_is_413() {
        let env = env();
        let s = slot(&env, "nhat.snow");
        let f = std::fs::File::create(env.tmp.path().join("nhat.snow/big.bin")).unwrap();
        f.set_len(MAX_RESPONSE_BYTES + 1).unwrap();
        assert_eq!(env.proto.handle(s, "/p/big.bin").status, 413);
    }

    #[test]
    fn responses_are_no_store() {
        let env = env();
        let s = slot(&env, "nhat.snow");
        for path in [
            "/p/index.html".to_owned(),
            "/p/nope.js".to_owned(),
            format!("/u/{INST_A}/photo.png"),
            format!("/u/{INST_A}/evil.js"),
            "/p/%2e%2e/x".to_owned(),
        ] {
            let r = env.proto.handle(s, &path);
            assert_eq!(header(&r, "cache-control"), Some("no-store"), "{path}");
        }
        assert_eq!(
            header(&env.proto.handle(30, "/p/x"), "cache-control"),
            Some("no-store")
        );
    }

    #[test]
    fn origin_parse_distinguishes_tdp1_and_tdp10() {
        let o1 = Origin::parse("http://tdp1.localhost/p/index.html").unwrap();
        let o10 = Origin::parse("http://tdp10.localhost/p/index.html").unwrap();
        assert_ne!(o1, o10);
        assert_eq!(o1, Origin::for_slot(1));
        assert_eq!(o10, Origin::for_slot(10));
        assert_eq!(
            Origin::parse("HTTP://TDP1.localhost"),
            Some(Origin::for_slot(1))
        );
        assert_ne!(
            Origin::parse("http://tdp1.localhost:8080/"),
            Some(Origin::for_slot(1))
        );
        assert_ne!(
            Origin::parse("https://tdp1.localhost/"),
            Some(Origin::for_slot(1))
        );
        assert_eq!(Origin::parse("about:blank"), None);
        assert_eq!(Origin::parse("http://"), None);
        assert_eq!(Origin::for_slot(4).to_string(), "http://tdp4.localhost");
        assert_eq!(Origin::for_slot(4).slot(), Some(4));
        assert_eq!(
            Origin::parse("http://tdp99.localhost/").unwrap().slot(),
            None
        );
        assert_eq!(
            Origin::parse("http://evil.tdp1.localhost/").unwrap().slot(),
            None
        );
    }

    #[test]
    fn scheme_names_cover_pool() {
        let names = scheme_names();
        assert_eq!(names.len(), POOL_SIZE as usize);
        assert_eq!(names[0], "tdp0");
        assert_eq!(names[31], "tdp31");
    }
}
