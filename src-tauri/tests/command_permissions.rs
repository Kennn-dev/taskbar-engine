//! Mỗi cửa sổ chỉ gọi được lệnh của nó (`permissions/`, `capabilities/`). Trang overlay chứa
//! iframe plugin, nên không được có lệnh cài plugin, ghi file hay đọc log.

use std::collections::BTreeSet;
use std::path::Path;

fn read(path: &str) -> String {
    std::fs::read_to_string(Path::new(env!("CARGO_MANIFEST_DIR")).join(path)).unwrap()
}

fn json(path: &str) -> serde_json::Value {
    serde_json::from_str(&read(path)).unwrap()
}

/// Lệnh mà bộ quyền `name` cho phép.
fn allowed(name: &str) -> BTreeSet<String> {
    let v = json(&format!("permissions/{name}.json"));
    assert_eq!(v["permission"].as_array().unwrap().len(), 1, "{name}");
    let p = &v["permission"][0];
    assert_eq!(p["identifier"], format!("{name}-commands"));
    let list = p["commands"]["allow"].as_array().unwrap();
    list.iter().map(|c| c.as_str().unwrap().into()).collect()
}

/// Lệnh đăng ký trong `collect_commands![…]`.
fn registered() -> BTreeSet<String> {
    let src = read("src/presentation/commands/mod.rs");
    let body = src.split("collect_commands![").nth(1).unwrap();
    let body = body.split(']').next().unwrap();
    body.split(',')
        .filter_map(|c| c.trim().rsplit_once("::"))
        .map(|(_, name)| name.to_owned())
        .collect()
}

/// Lệnh mà code TS trong `dir` gọi (`commands.camelCase`).
fn used_by(dir: &Path, out: &mut BTreeSet<String>) {
    for entry in std::fs::read_dir(dir).unwrap() {
        let path = entry.unwrap().path();
        let name = path.file_name().unwrap().to_string_lossy().into_owned();
        if path.is_dir() {
            used_by(&path, out);
        } else if (name.ends_with(".ts") || name.ends_with(".tsx")) && !name.contains(".test.") {
            let src: String = std::fs::read_to_string(&path)
                .unwrap()
                .split_whitespace()
                .collect();
            for part in src.split("commands.").skip(1) {
                let call: String = part.chars().take_while(|c| c.is_alphanumeric()).collect();
                let mut snake = String::new();
                for c in call.chars() {
                    if c.is_uppercase() {
                        snake.push('_');
                    }
                    snake.extend(c.to_lowercase());
                }
                out.insert(snake);
            }
        }
    }
}

#[test]
fn every_command_belongs_to_exactly_one_window() {
    let (overlay, settings) = (allowed("overlay"), allowed("settings"));
    assert!(overlay.is_disjoint(&settings));
    let all: BTreeSet<String> = overlay.union(&settings).cloned().collect();
    assert_eq!(all, registered(), "thêm lệnh thì thêm vào permissions/");
}

#[test]
fn each_window_may_call_only_what_its_code_uses() {
    for window in ["overlay", "settings"] {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../src")
            .join(window);
        let mut used = BTreeSet::new();
        used_by(&dir, &mut used);
        assert_eq!(used, allowed(window), "cửa sổ {window}");
    }
}

/// Cửa sổ cài đặt không có thanh của Windows: thiếu một quyền là có nút bấm không ăn.
#[test]
fn settings_window_can_drive_its_own_title_bar() {
    let conf = json("tauri.conf.json");
    let windows = conf["app"]["windows"].as_array().unwrap();
    let settings = windows.iter().find(|w| w["label"] == "settings").unwrap();
    assert_eq!(settings["decorations"], false);
    // Bóng còn giữ viền để kéo co giãn cửa sổ.
    assert_ne!(settings["shadow"], false);
    let c = json("capabilities/settings.json");
    let perms = c["permissions"].as_array().unwrap();
    for p in ["start-dragging", "minimize", "toggle-maximize", "close"] {
        let p = format!("core:window:allow-{p}");
        assert!(perms.iter().any(|x| *x == p.as_str()), "{p}");
    }
}

#[test]
fn capabilities_target_one_window_each() {
    for entry in
        std::fs::read_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("capabilities")).unwrap()
    {
        let name = entry.unwrap().file_name().to_string_lossy().into_owned();
        let c = json(&format!("capabilities/{name}"));
        // `remote` cấp lệnh theo origin, tức có thể cấp cho iframe plugin.
        assert!(
            c.get("remote").is_none() && c.get("webviews").is_none(),
            "{name}"
        );
        let windows = c["windows"].as_array().unwrap();
        assert_eq!(windows.len(), 1, "{name}");
        let window = windows[0].as_str().unwrap();
        let own = format!("{window}-commands");
        let perms: Vec<&str> = c["permissions"]
            .as_array()
            .unwrap()
            .iter()
            .map(|p| p.as_str().unwrap())
            .collect();
        assert!(perms.contains(&own.as_str()), "{name}");
        assert!(!perms.iter().any(|p| p.ends_with("-commands") && *p != own));
        if window == "overlay" {
            // Trang overlay chỉ cần nghe event.
            let mut rest = perms.clone();
            rest.retain(|p| *p != own);
            assert_eq!(
                rest,
                ["core:event:allow-listen", "core:event:allow-unlisten"]
            );
        }
    }
    let conf = json("tauri.conf.json");
    assert!(conf["app"]["security"].get("capabilities").is_none());
}
