//! Tùy chỉnh của plugin (spec mục 4): đọc từ manifest, biết default, kẹp giá trị.

use serde_json::{Map, Value};
use std::collections::HashSet;
use thiserror::Error;

use super::capabilities::KnownCapabilities;
use super::manifest::ManifestError;
use crate::domain::shared::ids::AssetPath;
use crate::domain::shared::localized::LocalizedText;

#[derive(Debug, Clone, PartialEq)]
pub struct SelectOption {
    pub value: String,
    pub label: LocalizedText,
}

#[derive(Debug, Clone, PartialEq)]
pub enum SettingKind {
    Text {
        default: String,
        max_length: Option<u32>,
        placeholder: Option<LocalizedText>,
    },
    Textarea {
        default: String,
        max_length: Option<u32>,
    },
    Number {
        default: f64,
        min: Option<f64>,
        max: Option<f64>,
        step: Option<f64>,
    },
    Range {
        default: f64,
        min: f64,
        max: f64,
        step: f64,
    },
    Boolean {
        default: bool,
    },
    Select {
        default: String,
        options: Vec<SelectOption>,
    },
    Color {
        default: String,
    },
    /// `default` là đường dẫn trong gói, có thể để trống.
    Image {
        default: Option<AssetPath>,
    },
    Font {
        default: String,
    },
    /// Loại app này chưa biết: luôn đưa cho plugin giá trị `default`.
    Unsupported {
        type_name: String,
        default: Value,
    },
}

#[derive(Debug, Clone, PartialEq)]
pub struct SettingDef {
    key: String,
    label: LocalizedText,
    description: Option<LocalizedText>,
    kind: SettingKind,
}

impl SettingDef {
    pub fn key(&self) -> &str {
        &self.key
    }
    pub fn label(&self) -> &LocalizedText {
        &self.label
    }
    pub fn description(&self) -> Option<&LocalizedText> {
        self.description.as_ref()
    }
    pub fn kind(&self) -> &SettingKind {
        &self.kind
    }

    pub fn default_value(&self) -> Value {
        match &self.kind {
            SettingKind::Text { default, .. }
            | SettingKind::Textarea { default, .. }
            | SettingKind::Select { default, .. }
            | SettingKind::Color { default }
            | SettingKind::Font { default } => Value::String(default.clone()),
            SettingKind::Number { default, .. } | SettingKind::Range { default, .. } => {
                number(*default)
            }
            SettingKind::Boolean { default } => Value::Bool(*default),
            SettingKind::Image { default } => default
                .as_ref()
                .map_or(Value::Null, |p| Value::String(p.as_str().to_owned())),
            SettingKind::Unsupported { default, .. } => default.clone(),
        }
    }
}

/// Trần cho mọi giá trị chuỗi, kể cả khi manifest không khai `maxLength`: `app-data.json`
/// được ghi lại cả file mỗi lần sửa.
const MAX_TEXT_CHARS: usize = 32_000;
/// Trần độ lồng của `default` loại chưa hỗ trợ. `serde_json` chỉ đọc lại được 128 tầng,
/// vượt thì cả `app-data.json` bị coi là hỏng.
const MAX_DEFAULT_DEPTH: usize = 32;
/// `serde_json` hiểu object có khóa này đứng đầu là JSON thô, nên ghi ra thì không đọc lại được.
const RESERVED_KEY_PREFIX: &str = "$serde_json::";

#[derive(Debug, Clone, PartialEq, Eq, Error)]
pub enum SchemaError {
    #[error("không có tùy chỉnh `{0}`")]
    UnknownKey(String),
    #[error("tùy chỉnh `{key}` cần kiểu {expected}")]
    WrongType { key: String, expected: &'static str },
    #[error("`{value}` không phải lựa chọn của `{key}`")]
    BadOption { key: String, value: String },
    #[error("`{value}` không phải màu hex hợp lệ cho `{key}`")]
    BadColor { key: String, value: String },
}

#[derive(Debug, Clone, PartialEq, Default)]
pub struct SettingSchema(Vec<SettingDef>);

impl SettingSchema {
    pub fn defs(&self) -> &[SettingDef] {
        &self.0
    }

    /// Tùy chỉnh `image` đầu tiên: chỗ nhận ảnh khi người dùng thêm nhiều ảnh một lần.
    pub fn first_image(&self) -> Option<&SettingDef> {
        self.defs()
            .iter()
            .find(|d| matches!(d.kind(), SettingKind::Image { .. }))
    }

    pub fn get(&self, key: &str) -> Option<&SettingDef> {
        self.0.iter().find(|d| d.key == key)
    }

    /// Giá trị mặc định cho mọi key.
    pub fn defaults(&self) -> Map<String, Value> {
        self.0
            .iter()
            .map(|d| (d.key.clone(), d.default_value()))
            .collect()
    }

    /// Đưa giá trị người dùng nhập về dạng hợp lệ: kẹp `min`/`max`, làm tròn theo
    /// `step`, cắt theo `maxLength`. Sai kiểu, sai option, sai màu thì trả lỗi.
    pub fn coerce(&self, key: &str, value: &Value) -> Result<Value, SchemaError> {
        let def = self
            .get(key)
            .ok_or_else(|| SchemaError::UnknownKey(key.to_owned()))?;
        let wrong = |expected| SchemaError::WrongType {
            key: key.to_owned(),
            expected,
        };
        match &def.kind {
            SettingKind::Text { max_length, .. } | SettingKind::Textarea { max_length, .. } => {
                let s = value.as_str().ok_or_else(|| wrong("string"))?;
                Ok(Value::String(truncate(s, *max_length)))
            }
            SettingKind::Number { min, max, step, .. } => {
                let v = finite(value).ok_or_else(|| wrong("number"))?;
                fit(v, *min, *max, *step)
                    .map(number)
                    .ok_or_else(|| wrong("number"))
            }
            SettingKind::Range { min, max, step, .. } => {
                let v = finite(value).ok_or_else(|| wrong("number"))?;
                fit(v, Some(*min), Some(*max), Some(*step))
                    .map(number)
                    .ok_or_else(|| wrong("number"))
            }
            SettingKind::Boolean { .. } => value
                .as_bool()
                .map(Value::Bool)
                .ok_or_else(|| wrong("boolean")),
            SettingKind::Select { options, .. } => {
                let s = value.as_str().ok_or_else(|| wrong("string"))?;
                if options.iter().any(|o| o.value == s) {
                    Ok(Value::String(s.to_owned()))
                } else {
                    Err(SchemaError::BadOption {
                        key: key.to_owned(),
                        value: s.to_owned(),
                    })
                }
            }
            SettingKind::Color { .. } => {
                let s = value.as_str().ok_or_else(|| wrong("string"))?;
                if is_hex_color(s) {
                    Ok(Value::String(s.to_ascii_lowercase()))
                } else {
                    Err(SchemaError::BadColor {
                        key: key.to_owned(),
                        value: s.to_owned(),
                    })
                }
            }
            SettingKind::Image { .. } => match value {
                Value::Null | Value::String(_) => Ok(value.clone()),
                _ => Err(wrong("string")),
            },
            SettingKind::Font { .. } => value
                .as_str()
                .map(|s| Value::String(truncate(s, None)))
                .ok_or_else(|| wrong("string")),
            SettingKind::Unsupported { default, .. } => Ok(default.clone()),
        }
    }

    /// Đọc mảng `settings` của manifest. Lỗi báo theo đường dẫn `settings[i].field`.
    pub(super) fn parse(
        raw: &Value,
        known: &KnownCapabilities,
        files: &dyn Fn(&AssetPath) -> bool,
    ) -> Result<Self, ManifestError> {
        let items = match raw {
            Value::Null => return Ok(Self::default()),
            Value::Array(items) => items,
            _ => return Err(ManifestError::field("settings")),
        };
        let mut seen = HashSet::new();
        let mut defs = Vec::with_capacity(items.len());
        for (i, item) in items.iter().enumerate() {
            let def = parse_def(i, item, known, files)?;
            if !seen.insert(def.key.clone()) {
                return Err(ManifestError::DuplicateSettingKey(def.key));
            }
            defs.push(def);
        }
        Ok(Self(defs))
    }
}

fn parse_def(
    i: usize,
    item: &Value,
    known: &KnownCapabilities,
    files: &dyn Fn(&AssetPath) -> bool,
) -> Result<SettingDef, ManifestError> {
    let bad = |f: &str| {
        if f.is_empty() {
            ManifestError::field(format!("settings[{i}]"))
        } else {
            ManifestError::field(format!("settings[{i}].{f}"))
        }
    };
    let obj = item.as_object().ok_or_else(|| bad(""))?;
    let get = |k: &str| obj.get(k).unwrap_or(&Value::Null);

    let key = get("key")
        .as_str()
        .filter(|k| !k.is_empty() && !k.starts_with(RESERVED_KEY_PREFIX))
        .ok_or_else(|| bad("key"))?
        .to_owned();
    let type_name = get("type").as_str().ok_or_else(|| bad("type"))?;
    let label = LocalizedText::from_value(get("label")).ok_or_else(|| bad("label"))?;
    let description = optional_text(get("description")).map_err(|_| bad("description"))?;
    let default = get("default");

    let opt_f64 = |k: &str| -> Result<Option<f64>, ManifestError> {
        match get(k) {
            Value::Null => Ok(None),
            v => finite(v).map(Some).ok_or_else(|| bad(k)),
        }
    };
    let req_f64 = |k: &str| opt_f64(k)?.ok_or_else(|| bad(k));
    let opt_u32 = |k: &str| -> Result<Option<u32>, ManifestError> {
        match get(k) {
            Value::Null => Ok(None),
            v => v
                .as_u64()
                .and_then(|n| u32::try_from(n).ok())
                .map(Some)
                .ok_or_else(|| bad(k)),
        }
    };
    let req_str = |k: &str| {
        get(k)
            .as_str()
            .filter(|s| s.chars().count() <= MAX_TEXT_CHARS)
            .map(str::to_owned)
            .ok_or_else(|| bad(k))
    };

    let kind = if !known.knows_setting_type(type_name) {
        if default.is_null() || !storable(default, MAX_DEFAULT_DEPTH) {
            return Err(bad("default"));
        }
        SettingKind::Unsupported {
            type_name: type_name.to_owned(),
            default: default.clone(),
        }
    } else {
        match type_name {
            "text" | "textarea" => {
                let max_length = opt_u32("maxLength")?.map(|m| m.min(MAX_TEXT_CHARS as u32));
                let default = req_str("default")?;
                if max_length.is_some_and(|m| default.chars().count() > m as usize) {
                    return Err(bad("default"));
                }
                if type_name == "text" {
                    let placeholder =
                        optional_text(get("placeholder")).map_err(|_| bad("placeholder"))?;
                    SettingKind::Text {
                        default,
                        max_length,
                        placeholder,
                    }
                } else {
                    SettingKind::Textarea {
                        default,
                        max_length,
                    }
                }
            }
            "number" => {
                let (min, max, step) = (opt_f64("min")?, opt_f64("max")?, opt_f64("step")?);
                if matches!((min, max), (Some(a), Some(b)) if a > b) {
                    return Err(bad("max"));
                }
                if step.is_some_and(|s| s <= 0.0) {
                    return Err(bad("step"));
                }
                let default = req_f64("default")?;
                if min.is_some_and(|m| default < m) || max.is_some_and(|m| default > m) {
                    return Err(bad("default"));
                }
                SettingKind::Number {
                    default,
                    min,
                    max,
                    step,
                }
            }
            "range" => {
                let (min, max, step) = (req_f64("min")?, req_f64("max")?, req_f64("step")?);
                if min >= max {
                    return Err(bad("max"));
                }
                if step <= 0.0 {
                    return Err(bad("step"));
                }
                let default = req_f64("default")?;
                if !(min..=max).contains(&default) {
                    return Err(bad("default"));
                }
                SettingKind::Range {
                    default,
                    min,
                    max,
                    step,
                }
            }
            "boolean" => SettingKind::Boolean {
                default: default.as_bool().ok_or_else(|| bad("default"))?,
            },
            "select" => {
                let raw_options = get("options")
                    .as_array()
                    .filter(|a| !a.is_empty())
                    .ok_or_else(|| bad("options"))?;
                let mut options = Vec::with_capacity(raw_options.len());
                let mut values = HashSet::new();
                for o in raw_options {
                    let value = o
                        .get("value")
                        .and_then(Value::as_str)
                        .ok_or_else(|| bad("options"))?;
                    let label = o
                        .get("label")
                        .and_then(LocalizedText::from_value)
                        .ok_or_else(|| bad("options"))?;
                    if !values.insert(value.to_owned()) {
                        return Err(bad("options"));
                    }
                    options.push(SelectOption {
                        value: value.to_owned(),
                        label,
                    });
                }
                let default = req_str("default")?;
                if !values.contains(&default) {
                    return Err(bad("default"));
                }
                SettingKind::Select { default, options }
            }
            "color" => {
                let default = req_str("default")?;
                if !is_hex_color(&default) {
                    return Err(bad("default"));
                }
                SettingKind::Color {
                    default: default.to_ascii_lowercase(),
                }
            }
            "image" => {
                let default = match default {
                    Value::Null => None,
                    Value::String(s) if s.is_empty() => None,
                    Value::String(s) => {
                        let p = AssetPath::parse(s).map_err(|_| bad("default"))?;
                        if !files(&p) {
                            return Err(ManifestError::MissingFile(p.as_str().to_owned()));
                        }
                        Some(p)
                    }
                    _ => return Err(bad("default")),
                };
                SettingKind::Image { default }
            }
            "font" => SettingKind::Font {
                default: req_str("default")?,
            },
            // Loại có trong `KnownCapabilities` nhưng chưa có biến thể: coi như chưa hỗ trợ.
            other => {
                if default.is_null() || !storable(default, MAX_DEFAULT_DEPTH) {
                    return Err(bad("default"));
                }
                SettingKind::Unsupported {
                    type_name: other.to_owned(),
                    default: default.clone(),
                }
            }
        }
    };

    Ok(SettingDef {
        key,
        label,
        description,
        kind,
    })
}

/// JSON lưu rồi đọc lại được: lồng không quá `max` tầng, không có khóa dành riêng.
fn storable(v: &Value, max: usize) -> bool {
    match v {
        Value::Array(a) => max > 0 && a.iter().all(|x| storable(x, max - 1)),
        Value::Object(o) => {
            max > 0
                && o.iter()
                    .all(|(k, x)| !k.starts_with(RESERVED_KEY_PREFIX) && storable(x, max - 1))
        }
        _ => true,
    }
}

fn optional_text(v: &Value) -> Result<Option<LocalizedText>, ()> {
    match v {
        Value::Null => Ok(None),
        v => LocalizedText::from_value(v).map(Some).ok_or(()),
    }
}

fn finite(v: &Value) -> Option<f64> {
    v.as_f64().filter(|f| f.is_finite())
}

/// Kẹp vào `[min, max]` và làm tròn theo `step` (tính từ `min`, hoặc từ 0).
/// `None` khi phép tính tràn khỏi số hữu hạn.
fn fit(v: f64, min: Option<f64>, max: Option<f64>, step: Option<f64>) -> Option<f64> {
    let clamp = |x: f64| {
        let x = min.map_or(x, |m| x.max(m));
        max.map_or(x, |m| x.min(m))
    };
    let mut x = clamp(v);
    if let Some(step) = step {
        let base = min.unwrap_or(0.0);
        x = base + ((x - base) / step).round() * step;
        // Bước làm tròn có thể đẩy ra ngoài `max` (ví dụ max không chia hết cho step).
        if max.is_some_and(|m| x > m) {
            x -= step;
        }
        x = clamp(x);
    }
    // Bỏ sai số dấu phẩy động (0.1 + 0.2).
    let rounded = (x * 1e9).round() / 1e9;
    // Số quá lớn thì `x * 1e9` tràn; lúc đó phần lẻ không còn ý nghĩa, giữ nguyên `x`.
    let x = if rounded.is_finite() { rounded } else { x };
    x.is_finite().then_some(x)
}

/// Số nguyên thì ghi thành số nguyên trong JSON (`4`, không phải `4.0`).
fn number(x: f64) -> Value {
    if x.fract() == 0.0 && x.abs() < 9.0e15 {
        Value::from(x as i64)
    } else {
        serde_json::Number::from_f64(x).map_or(Value::Null, Value::Number)
    }
}

fn truncate(s: &str, max: Option<u32>) -> String {
    let max = max.map_or(MAX_TEXT_CHARS, |m| (m as usize).min(MAX_TEXT_CHARS));
    s.chars().take(max).collect()
}

/// `#rrggbb` hoặc `#rrggbbaa`.
fn is_hex_color(s: &str) -> bool {
    let Some(hex) = s.strip_prefix('#') else {
        return false;
    };
    matches!(hex.len(), 6 | 8) && hex.bytes().all(|c| c.is_ascii_hexdigit())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn schema(items: Value) -> SettingSchema {
        SettingSchema::parse(&items, &KnownCapabilities::v1_defaults(), &|_| true).unwrap()
    }

    fn sample() -> SettingSchema {
        schema(json!([
            { "key": "speed", "type": "range", "label": "Tốc độ", "default": 4, "min": 1, "max": 10, "step": 0.5 },
            { "key": "count", "type": "number", "label": "Số", "default": 3, "min": 0 },
            { "key": "shape", "type": "select", "label": "Hình", "default": "star",
              "options": [ { "value": "star", "label": "Sao" }, { "value": "dot", "label": "Chấm" } ] },
            { "key": "tint", "type": "color", "label": "Màu", "default": "#FFFFFF" },
            { "key": "title", "type": "text", "label": "Tiêu đề", "default": "ab", "maxLength": 3 },
            { "key": "wind", "type": "boolean", "label": "Gió", "default": false },
            { "key": "bg", "type": "image", "label": "Nền" },
            { "key": "pos", "type": "map", "label": "Vị trí", "default": [1, 2] }
        ]))
    }

    #[test]
    fn coerce_clamps_range_and_rounds_step() {
        let s = sample();
        assert_eq!(s.coerce("speed", &json!(99)).unwrap(), json!(10));
        assert_eq!(s.coerce("speed", &json!(-3)).unwrap(), json!(1));
        assert_eq!(s.coerce("speed", &json!(4.3)).unwrap(), json!(4.5));
        assert_eq!(s.coerce("speed", &json!(4.2)).unwrap(), json!(4));
        assert_eq!(s.coerce("count", &json!(-1)).unwrap(), json!(0));
        assert_eq!(s.coerce("count", &json!(1e6)).unwrap(), json!(1_000_000));
        assert!(matches!(
            s.coerce("speed", &json!("fast")),
            Err(SchemaError::WrongType { .. })
        ));
    }

    #[test]
    fn coerce_step_never_exceeds_max() {
        let s = schema(json!([
            { "key": "r", "type": "range", "label": "R", "default": 0, "min": 0, "max": 10, "step": 3 }
        ]));
        assert_eq!(s.coerce("r", &json!(10)).unwrap(), json!(9));
    }

    #[test]
    fn coerce_rejects_bad_select_option() {
        let s = sample();
        assert_eq!(s.coerce("shape", &json!("dot")).unwrap(), json!("dot"));
        assert_eq!(
            s.coerce("shape", &json!("heart")),
            Err(SchemaError::BadOption {
                key: "shape".into(),
                value: "heart".into()
            })
        );
    }

    #[test]
    fn coerce_checks_hex_color_and_text_length() {
        let s = sample();
        assert_eq!(
            s.coerce("tint", &json!("#AABBCC80")).unwrap(),
            json!("#aabbcc80")
        );
        assert!(matches!(
            s.coerce("tint", &json!("red")),
            Err(SchemaError::BadColor { .. })
        ));
        assert!(matches!(
            s.coerce("tint", &json!("#abc")),
            Err(SchemaError::BadColor { .. })
        ));
        assert_eq!(s.coerce("title", &json!("abcdef")).unwrap(), json!("abc"));
        assert_eq!(s.coerce("wind", &json!(true)).unwrap(), json!(true));
    }

    #[test]
    fn coerce_unsupported_always_returns_default() {
        let s = sample();
        assert_eq!(s.coerce("pos", &json!("anything")).unwrap(), json!([1, 2]));
        assert_eq!(
            s.coerce("nope", &json!(1)),
            Err(SchemaError::UnknownKey("nope".into()))
        );
    }

    #[test]
    fn defaults_fill_all_keys() {
        let d = sample().defaults();
        assert_eq!(d.len(), 8);
        assert_eq!(d["speed"], json!(4));
        assert_eq!(d["shape"], json!("star"));
        assert_eq!(d["tint"], json!("#ffffff"));
        assert_eq!(d["bg"], Value::Null);
        assert_eq!(d["pos"], json!([1, 2]));
        assert_eq!(d["wind"], json!(false));
    }

    #[test]
    fn image_default_must_exist_in_package() {
        let err = SettingSchema::parse(
            &json!([{ "key": "bg", "type": "image", "label": "Nền", "default": "a.png" }]),
            &KnownCapabilities::v1_defaults(),
            &|_| false,
        )
        .unwrap_err();
        assert_eq!(err, ManifestError::MissingFile("a.png".into()));
    }

    #[test]
    fn rejects_default_outside_range() {
        let err = SettingSchema::parse(
            &json!([{ "key": "r", "type": "range", "label": "R", "default": 11, "min": 0, "max": 10, "step": 1 }]),
            &KnownCapabilities::v1_defaults(),
            &|_| true,
        )
        .unwrap_err();
        assert_eq!(err, ManifestError::field("settings[0].default"));
    }
}
