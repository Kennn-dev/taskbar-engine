//! Chuỗi hiển thị nhiều ngôn ngữ trong manifest: một chuỗi, hoặc `{ vi, en }`.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Lang {
    #[default]
    Vi,
    En,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum LocalizedText {
    Plain(String),
    Map {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        vi: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        en: Option<String>,
    },
}

impl LocalizedText {
    /// Tạo từ JSON của manifest. Trả `None` nếu không phải chuỗi, hoặc là object
    /// không có bản `vi` lẫn `en` (chuỗi rỗng tính là không có).
    pub fn from_value(v: &serde_json::Value) -> Option<Self> {
        let t: Self = serde_json::from_value(v.clone()).ok()?;
        match &t {
            Self::Plain(s) if s.trim().is_empty() => None,
            Self::Map { vi, en } if non_empty(vi).is_none() && non_empty(en).is_none() => None,
            _ => Some(t),
        }
    }

    /// Thứ tự dự phòng: ngôn ngữ yêu cầu → vi → en.
    pub fn get(&self, lang: Lang) -> String {
        match self {
            Self::Plain(s) => s.clone(),
            Self::Map { vi, en } => {
                let wanted = match lang {
                    Lang::Vi => vi,
                    Lang::En => en,
                };
                non_empty(wanted)
                    .or_else(|| non_empty(vi))
                    .or_else(|| non_empty(en))
                    .unwrap_or_default()
                    .to_owned()
            }
        }
    }
}

fn non_empty(s: &Option<String>) -> Option<&str> {
    s.as_deref().filter(|s| !s.is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn localized_fallback_order() {
        let both = LocalizedText::from_value(&json!({ "vi": "Tuyết", "en": "Snow" })).unwrap();
        assert_eq!(both.get(Lang::Vi), "Tuyết");
        assert_eq!(both.get(Lang::En), "Snow");

        let only_vi = LocalizedText::from_value(&json!({ "vi": "Tuyết" })).unwrap();
        assert_eq!(only_vi.get(Lang::En), "Tuyết");

        let only_en = LocalizedText::from_value(&json!({ "en": "Snow", "vi": "" })).unwrap();
        assert_eq!(only_en.get(Lang::Vi), "Snow");

        let plain = LocalizedText::from_value(&json!("Mưa")).unwrap();
        assert_eq!(plain.get(Lang::En), "Mưa");
    }

    #[test]
    fn rejects_empty_or_wrong_shape() {
        assert!(LocalizedText::from_value(&json!("")).is_none());
        assert!(LocalizedText::from_value(&json!({})).is_none());
        assert!(LocalizedText::from_value(&json!(3)).is_none());
    }
}
