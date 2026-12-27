//! Test quy tắc của context Scene (thuần, không IO).

use serde_json::{json, Map, Value};

use super::global_settings::GlobalSettings;
use super::instance::{InstanceStatus, Opacity};
use super::layout::Layout;
use super::scene::{Scene, SceneError, SceneName};
use super::scene_book::SceneBook;
use crate::domain::catalog::capabilities::KnownCapabilities;
use crate::domain::catalog::manifest::RawManifest;
use crate::domain::catalog::plugin::{Plugin, PluginSource};
use crate::domain::catalog::validator::ManifestValidator;
use crate::domain::scene::asset_ref::AssetRef;
use crate::domain::shared::ids::{InstanceId, SceneId};
use crate::domain::shared::ratio::Ratio;

fn plugin_with(id: &str, settings: Value) -> Plugin {
    let known = KnownCapabilities::v1_defaults();
    let raw = RawManifest::from_value(json!({
        "id": id, "name": "P", "version": "1.0.0", "apiVersion": 1, "entry": "index.html",
        "layout": { "default": "full", "allowed": ["full", "region"], "defaultRegion": { "from": 0.1, "to": 0.4 } },
        "interactive": true,
        "settings": settings
    }))
    .unwrap();
    let m = ManifestValidator::new(&known)
        .validate(raw, &|_| true)
        .unwrap();
    Plugin::new(m, PluginSource::Installed)
}

fn snow() -> Plugin {
    plugin_with(
        "nhat.snow",
        json!([
            { "key": "speed", "type": "range", "label": "Tốc độ", "default": 4, "min": 1, "max": 10, "step": 1 },
            { "key": "flake", "type": "image", "label": "Ảnh", "default": "img/flake.png" }
        ]),
    )
}

fn iid(n: u8) -> InstanceId {
    InstanceId::from_uuid(uuid::Uuid::from_bytes([n; 16]))
}

fn sid(n: u8) -> SceneId {
    SceneId::from_uuid(uuid::Uuid::from_bytes([n; 16]))
}

fn scene() -> Scene {
    Scene::new(sid(1), SceneName::parse("Mặc định").unwrap())
}

fn patch(v: Value) -> Map<String, Value> {
    v.as_object().unwrap().clone()
}

#[test]
fn add_instance_uses_schema_defaults() {
    let mut s = scene();
    let p = snow();
    s.add_instance(&p, iid(1));
    let inst = s.instance(&iid(1)).unwrap();
    assert_eq!(inst.values().get("speed"), Some(&json!(4)));
    assert_eq!(
        inst.values().image_ref("flake"),
        Some(AssetRef::Bundled("img/flake.png".into()))
    );
    assert_eq!(inst.plugin_id().as_str(), "nhat.snow");
    assert!(inst.enabled());
    assert!(inst.interactive());
    assert_eq!(inst.status(), InstanceStatus::Ok);
    assert_eq!(inst.opacity().get(), 1.0);
    assert!(matches!(inst.layout(), Layout::Full { .. }));
}

#[test]
fn update_values_coerces() {
    let mut s = scene();
    let p = snow();
    s.add_instance(&p, iid(1));
    s.update_values(
        &iid(1),
        &patch(json!({ "speed": 99 })),
        p.manifest().settings(),
    )
    .unwrap();
    assert_eq!(
        s.instance(&iid(1)).unwrap().values().get("speed"),
        Some(&json!(10))
    );

    let err = s
        .update_values(
            &iid(1),
            &patch(json!({ "speed": "fast" })),
            p.manifest().settings(),
        )
        .unwrap_err();
    assert!(matches!(err, SceneError::Schema(_)), "{err:?}");
    // Ảnh chỉ đổi qua `set_image`, không qua patch.
    assert!(s
        .update_values(
            &iid(1),
            &patch(json!({ "flake": "x.png" })),
            p.manifest().settings()
        )
        .is_err());
    // Patch lỗi thì không đổi gì (kể cả key hợp lệ đi kèm).
    let err = s.update_values(
        &iid(1),
        &patch(json!({ "speed": 2, "nope": 1 })),
        p.manifest().settings(),
    );
    assert!(err.is_err());
    assert_eq!(
        s.instance(&iid(1)).unwrap().values().get("speed"),
        Some(&json!(10))
    );
}

#[test]
fn set_image_returns_previous_ref() {
    let mut s = scene();
    let p = snow();
    s.add_instance(&p, iid(1));
    let old = s
        .set_image(
            &iid(1),
            "flake",
            AssetRef::UserFile("a.png".into()),
            p.manifest().settings(),
        )
        .unwrap();
    assert_eq!(old, Some(AssetRef::Bundled("img/flake.png".into())));
    let old = s
        .set_image(
            &iid(1),
            "flake",
            AssetRef::UserFile("b.png".into()),
            p.manifest().settings(),
        )
        .unwrap();
    assert_eq!(old, Some(AssetRef::UserFile("a.png".into())));
    assert!(s
        .set_image(
            &iid(1),
            "speed",
            AssetRef::UserFile("c.png".into()),
            p.manifest().settings()
        )
        .is_err());
}

#[test]
fn cannot_delete_last_scene() {
    let mut book = SceneBook::new(sid(1), SceneName::parse("A").unwrap());
    assert_eq!(
        book.delete_scene(&sid(1)),
        Err(SceneError::LastSceneCannotBeDeleted)
    );
    book.create_scene(sid(2), SceneName::parse("B").unwrap());
    book.set_active(&sid(2)).unwrap();
    book.delete_scene(&sid(2)).unwrap();
    assert_eq!(book.active_scene().id(), &sid(1));
    assert_eq!(book.scenes().len(), 1);
}

#[test]
fn ratio_and_opacity_clamped() {
    assert_eq!(Opacity::new(1.7).get(), 1.0);
    assert_eq!(Opacity::new(-1.0).get(), 0.0);
    assert_eq!(Opacity::new(f32::NAN).get(), 1.0);
    assert_eq!(Ratio::new(9.0).get(), 3.0);
    assert_eq!(Ratio::new(0.2).get(), 1.0);
    let mut s = scene();
    s.add_instance(&snow(), iid(1));
    s.set_opacity(&iid(1), Opacity::new(0.25)).unwrap();
    assert_eq!(s.instance(&iid(1)).unwrap().opacity().get(), 0.25);
}

#[test]
fn region_from_lt_to_enforced() {
    assert!(Layout::region(0.5, 0.2, 1.0).is_err());
    assert!(Layout::region(0.3, 0.3, 1.0).is_err());
    assert!(Layout::region(-0.1, 0.5, 1.0).is_err());
    assert!(Layout::region(0.2, 1.2, 1.0).is_err());
    let l = Layout::region(0.1, 0.4, 5.0).unwrap();
    assert_eq!(l.height_ratio().get(), 3.0);

    // Layout phải thuộc `allowed` của manifest.
    let only_full = plugin_with("nhat.full", json!([]));
    let mut s = scene();
    s.add_instance(&only_full, iid(1));
    s.set_layout(&iid(1), Layout::region(0.1, 0.2, 1.0).unwrap(), &only_full)
        .unwrap();
    let strict = {
        let known = KnownCapabilities::v1_defaults();
        let raw = RawManifest::from_value(json!({
            "id": "nhat.strict", "name": "P", "version": "1.0.0", "apiVersion": 1,
            "entry": "index.html", "layout": { "default": "full" }
        }))
        .unwrap();
        Plugin::new(
            ManifestValidator::new(&known)
                .validate(raw, &|_| true)
                .unwrap(),
            PluginSource::Installed,
        )
    };
    s.add_instance(&strict, iid(2));
    assert_eq!(
        s.set_layout(&iid(2), Layout::region(0.1, 0.2, 1.0).unwrap(), &strict),
        Err(SceneError::LayoutNotAllowed)
    );
}

#[test]
fn default_layout_follows_manifest() {
    let region = plugin_with("nhat.r", json!([]));
    let mut s = scene();
    s.add_instance(&region, iid(1));
    assert!(matches!(
        s.instance(&iid(1)).unwrap().layout(),
        Layout::Full { .. }
    ));
}

#[test]
fn reconcile_missing_then_restored() {
    let mut s = scene();
    let p = snow();
    s.add_instance(&p, iid(1));
    s.reconcile(&[]);
    assert_eq!(
        s.instance(&iid(1)).unwrap().status(),
        InstanceStatus::Missing
    );
    s.reconcile(std::slice::from_ref(&p));
    assert_eq!(s.instance(&iid(1)).unwrap().status(), InstanceStatus::Ok);
}

#[test]
fn reconcile_adds_new_keys() {
    let mut s = scene();
    s.add_instance(&snow(), iid(1));
    s.update_values(
        &iid(1),
        &patch(json!({ "speed": 7 })),
        snow().manifest().settings(),
    )
    .unwrap();
    let v2 = plugin_with(
        "nhat.snow",
        json!([
            { "key": "speed", "type": "range", "label": "Tốc độ", "default": 4, "min": 1, "max": 5, "step": 1 },
            { "key": "wind", "type": "boolean", "label": "Gió", "default": true }
        ]),
    );
    s.reconcile(&[v2]);
    let vals = s.instance(&iid(1)).unwrap().values();
    assert_eq!(vals.get("wind"), Some(&json!(true)));
    // Giá trị cũ được giữ nhưng kẹp theo schema mới; key bị bỏ thì xóa.
    assert_eq!(vals.get("speed"), Some(&json!(5)));
    assert_eq!(vals.get("flake"), None);
}

#[test]
fn reorder_rejects_unknown_or_missing_ids() {
    let mut s = scene();
    let p = snow();
    for n in 1..=3 {
        s.add_instance(&p, iid(n));
    }
    assert_eq!(s.reorder(&[iid(1), iid(2)]), Err(SceneError::BadOrder));
    assert_eq!(
        s.reorder(&[iid(1), iid(2), iid(9)]),
        Err(SceneError::BadOrder)
    );
    assert_eq!(
        s.reorder(&[iid(1), iid(1), iid(2)]),
        Err(SceneError::BadOrder)
    );
    s.reorder(&[iid(3), iid(1), iid(2)]).unwrap();
    let ids: Vec<InstanceId> = s.instances().iter().map(|i| *i.id()).collect();
    assert_eq!(ids, vec![iid(3), iid(1), iid(2)]);
}

#[test]
fn soft_limit_over_8() {
    let mut s = scene();
    let p = snow();
    for n in 1..=8 {
        s.add_instance(&p, iid(n));
    }
    assert!(!s.exceeds_soft_limit());
    s.add_instance(&p, iid(9));
    assert!(s.exceeds_soft_limit());
    s.set_enabled(&iid(9), false).unwrap();
    assert_eq!(s.enabled_count(), 8);
    assert!(!s.exceeds_soft_limit());
}

#[test]
fn failed_then_retry() {
    let mut s = scene();
    s.add_instance(&snow(), iid(1));
    s.mark_failed(&iid(1)).unwrap();
    assert_eq!(
        s.instance(&iid(1)).unwrap().status(),
        InstanceStatus::Failed
    );
    // Reconcile không tự gỡ lỗi.
    s.reconcile(&[snow()]);
    assert_eq!(
        s.instance(&iid(1)).unwrap().status(),
        InstanceStatus::Failed
    );
    s.retry(&iid(1)).unwrap();
    assert_eq!(s.instance(&iid(1)).unwrap().status(), InstanceStatus::Ok);
    assert_eq!(s.retry(&iid(9)), Err(SceneError::InstanceNotFound));
}

#[test]
fn remove_instance_returns_it() {
    let mut s = scene();
    s.add_instance(&snow(), iid(1));
    let removed = s.remove_instance(&iid(1)).unwrap();
    assert_eq!(removed.id(), &iid(1));
    assert!(s.instances().is_empty());
    assert!(s.remove_instance(&iid(1)).is_err());
}

#[test]
fn scene_name_rules() {
    assert!(SceneName::parse("  ").is_err());
    assert!(SceneName::parse(&"x".repeat(41)).is_err());
    assert_eq!(SceneName::parse("  Tối  ").unwrap().as_str(), "Tối");
}

#[test]
fn book_finds_instance_across_scenes_and_roundtrips_json() {
    let mut book = SceneBook::new(sid(1), SceneName::parse("A").unwrap());
    book.create_scene(sid(2), SceneName::parse("B").unwrap());
    book.scene_mut(&sid(2))
        .unwrap()
        .add_instance(&snow(), iid(7));
    assert_eq!(book.scene_of(&iid(7)), Some(sid(2)));
    book.update_global(GlobalSettings {
        allow_clicks: false,
        ..GlobalSettings::default()
    });

    let v = serde_json::to_value(&book).unwrap();
    assert_eq!(v["schemaVersion"], 1);
    let back: SceneBook = serde_json::from_value(v.clone()).unwrap();
    assert_eq!(back, book);

    // Dữ liệu của bản app chưa có mục tiếng: đọc được, và tiếng đang bật.
    let mut old = v.clone();
    old["scenes"][1]["instances"][0]
        .as_object_mut()
        .unwrap()
        .remove("sound")
        .unwrap();
    old["global"]
        .as_object_mut()
        .unwrap()
        .remove("allowSound")
        .unwrap();
    assert_eq!(serde_json::from_value::<SceneBook>(old).unwrap(), book);

    // Dữ liệu sai bất biến (active không tồn tại, không có cảnh) thì bị từ chối.
    let mut bad = v.clone();
    bad["active"] = json!(sid(9).to_string());
    assert!(serde_json::from_value::<SceneBook>(bad).is_err());
    let mut bad = v;
    bad["scenes"] = json!([]);
    assert!(serde_json::from_value::<SceneBook>(bad).is_err());
}

#[test]
fn global_defaults_match_constraints() {
    let g = GlobalSettings::default();
    assert!(g.pause_on_battery);
    assert!(!g.autostart);
    assert!(g.allow_clicks);
    assert!(g.enabled);
    assert_eq!(g.overflow_max_ratio.get(), 1.5);
    assert_eq!(
        serde_json::to_value(g.overflow_mode).unwrap(),
        json!("auto")
    );
    assert_eq!(serde_json::to_value(g.language).unwrap(), json!("vi"));
}

#[test]
fn preset_roundtrip_keeps_layout_opacity_values_and_images() {
    use super::preset::InstancePresetData;
    let p = snow();
    let mut s = scene();
    s.add_instance(&p, iid(1));
    s.update_values(
        &iid(1),
        &patch(json!({ "speed": 7 })),
        p.manifest().settings(),
    )
    .unwrap();
    s.set_layout(&iid(1), Layout::region(0.2, 0.5, 2.0).unwrap(), &p)
        .unwrap();
    s.set_opacity(&iid(1), Opacity::new(0.4)).unwrap();
    s.set_image(
        &iid(1),
        "flake",
        AssetRef::UserFile("ab12.png".into()),
        p.manifest().settings(),
    )
    .unwrap();

    let json = InstancePresetData::of(s.instance(&iid(1)).unwrap()).to_json();
    assert_eq!(json["schemaVersion"], 1);
    let back = InstancePresetData::from_json(&json);
    assert_eq!(
        back.images.get("flake").map(String::as_str),
        Some("ab12.png")
    );

    s.add_instance_with_preset(&p, iid(2), &back);
    let (a, b) = (s.instance(&iid(1)).unwrap(), s.instance(&iid(2)).unwrap());
    assert_eq!(a.layout(), b.layout());
    assert_eq!(a.opacity(), b.opacity());
    assert_eq!(b.values().get("speed"), Some(&json!(7)));
    // Ảnh chưa copy: vẫn là mặc định của gói, không trỏ vào file không có.
    assert_eq!(
        b.values().image_ref("flake"),
        Some(AssetRef::Bundled("img/flake.png".into()))
    );
}

#[test]
fn preset_from_stranger_drops_only_bad_parts() {
    use super::preset::InstancePresetData;
    let p = plugin_with(
        "nhat.x",
        json!([
            { "key": "speed", "type": "range", "label": "S", "default": 4, "min": 1, "max": 10, "step": 1 },
            { "key": "n", "type": "number", "label": "N", "default": 1 },
            { "key": "pic", "type": "image", "label": "P", "default": "a.png" }
        ]),
    );
    let bad = InstancePresetData::from_json(&json!({
        "layout": { "kind": "region", "from": 0.9, "to": 0.1, "heightRatio": 1.0 },
        "opacity": 9,
        "values": {
            "speed": 99,
            "n": "không phải số",
            "lạ": true,
            "pic": { "kind": "bundled", "path": "../../secret.png" }
        }
    }));
    let mut s = scene();
    s.add_instance_with_preset(&p, iid(1), &bad);
    let i = s.instance(&iid(1)).unwrap();
    assert_eq!(*i.layout(), Layout::default_for(p.manifest()));
    assert_eq!(i.opacity(), Opacity::new(1.0));
    assert_eq!(i.values().get("speed").and_then(Value::as_f64), Some(10.0));
    assert_eq!(i.values().get("n").and_then(Value::as_f64), Some(1.0));
    assert_eq!(i.values().get("lạ"), None);
    assert_eq!(
        i.values().image_ref("pic"),
        Some(AssetRef::Bundled("a.png".into()))
    );

    for name in [
        "../a.png", "a/b.png", "C:a.png", ".a.png", "a.svg", "a.exe", "",
    ] {
        let v = json!({ "values": { "pic": { "kind": "userFile", "path": name } } });
        assert!(
            InstancePresetData::from_json(&v).images.is_empty(),
            "{name}"
        );
    }
    for junk in [json!(null), json!([1]), json!({ "values": 3, "layout": 1 })] {
        assert_eq!(
            InstancePresetData::from_json(&junk),
            InstancePresetData::default()
        );
    }
}

#[test]
fn huge_number_keeps_a_number() {
    let p = plugin_with(
        "nhat.x",
        json!([{ "key": "n", "type": "number", "label": "N", "default": 1 },
               { "key": "s", "type": "number", "label": "S", "default": 1, "step": 1e-300 }]),
    );
    let schema = p.manifest().settings();
    assert_eq!(
        schema.coerce("n", &json!(1e300)).unwrap().as_f64(),
        Some(1e300)
    );
    // Tính ra không phải số hữu hạn thì từ chối, không lưu `null`.
    assert!(schema.coerce("s", &json!(1e300)).is_err());
}

#[test]
fn max_length_never_promises_more_than_the_host_keeps() {
    let p = plugin_with(
        "nhat.x",
        json!([{ "key": "t", "type": "text", "label": "T", "default": "", "maxLength": 100_000 }]),
    );
    let schema = p.manifest().settings();
    let crate::domain::catalog::setting_schema::SettingKind::Text { max_length, .. } =
        schema.get("t").unwrap().kind()
    else {
        panic!("phải là text");
    };
    let kept = schema.coerce("t", &json!("x".repeat(100_000))).unwrap();
    assert_eq!(
        Some(kept.as_str().unwrap().len()),
        max_length.map(|m| m as usize)
    );
}

#[test]
fn global_patch_changes_only_given_fields() {
    use crate::domain::scene::global_settings::{GlobalPatch, OverflowMode};
    use crate::domain::shared::localized::Lang;
    let g = GlobalSettings::default();
    assert!(!g.autostart, "khởi động cùng Windows mặc định tắt");
    assert_eq!(g.patched(&GlobalPatch::default()), g);
    let p = GlobalPatch {
        overflow_mode: Some(OverflowMode::Never),
        overflow_max_ratio: Some(Ratio::new(9.0)),
        pause_on_battery: Some(false),
        autostart: Some(true),
        language: Some(Lang::En),
        enabled: Some(false),
        allow_clicks: Some(false),
        allow_sound: Some(false),
    };
    assert_eq!(
        g.patched(&p),
        GlobalSettings {
            overflow_mode: OverflowMode::Never,
            overflow_max_ratio: Ratio::new(3.0),
            pause_on_battery: false,
            autostart: true,
            language: Lang::En,
            enabled: false,
            allow_clicks: false,
            allow_sound: false,
        }
    );
    let one = GlobalPatch {
        allow_clicks: Some(false),
        ..GlobalPatch::default()
    };
    assert_eq!(
        g.patched(&one),
        GlobalSettings {
            allow_clicks: false,
            ..g
        }
    );
}

#[test]
fn beside_moves_right_then_wraps_and_never_leaves_the_taskbar() {
    use crate::domain::scene::layout::Layout;
    let from = |n: usize| match Layout::region(0.5, 0.7, 1.5).unwrap().beside(n) {
        Layout::Region { from, to, .. } => {
            assert!((to.get() - from.get() - 0.2).abs() < 1e-6 && to.get() <= 1.0);
            (from.get() * 100.0).round()
        }
        Layout::Full { .. } => unreachable!(),
    };
    let got: Vec<f64> = (0..8).map(from).collect();
    assert_eq!(got, [50.0, 70.0, 0.0, 20.0, 40.0, 60.0, 80.0, 0.0]);
    assert_eq!(Layout::full(1.0).beside(3), Layout::full(1.0));
}
