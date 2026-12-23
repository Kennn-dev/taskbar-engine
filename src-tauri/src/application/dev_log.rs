//! Log cho người viết plugin: làm sạch dòng plugin gửi lên, và đọc lại từ file log.

use serde::Serialize;

/// Một dòng `decor.log` dài nhất.
pub const MAX_TEXT_CHARS: usize = 2000;
/// Số dòng nhiều nhất trả về UI.
pub const MAX_LINES: usize = 500;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct LogLine {
    pub time: String,
    pub level: String,
    pub message: String,
}

/// Cắt ngắn và gộp thành một dòng, để plugin không giả được dòng log của app.
pub fn clean_text(text: &str) -> String {
    let mut out: String = text
        .chars()
        .take(MAX_TEXT_CHARS)
        .map(|c| if c.is_control() { ' ' } else { c })
        .collect();
    if text.chars().nth(MAX_TEXT_CHARS).is_some() {
        out.push('…');
    }
    out
}

/// Đọc nội dung file log (dạng `tracing` ghi). Dòng không có mốc giờ là phần tiếp theo
/// của dòng trước.
pub fn parse(raw: &str) -> Vec<LogLine> {
    let mut out: Vec<LogLine> = Vec::new();
    for line in raw.lines() {
        match split_head(line) {
            Some(l) => out.push(l),
            None => {
                if let Some(last) = out.last_mut() {
                    last.message.push('\n');
                    last.message.push_str(line);
                }
            }
        }
    }
    out
}

fn split_head(line: &str) -> Option<LogLine> {
    let (time, rest) = line.split_once(' ')?;
    if !(time.ends_with('Z')
        && time.contains('T')
        && time.starts_with(|c: char| c.is_ascii_digit()))
    {
        return None;
    }
    let (level, message) = rest.trim_start().split_once(' ')?;
    if !["ERROR", "WARN", "INFO", "DEBUG", "TRACE"].contains(&level) {
        return None;
    }
    Some(LogLine {
        time: time.to_owned(),
        level: level.to_owned(),
        message: message.trim_start().to_owned(),
    })
}

/// Log của một instance: dòng của chính nó, và dòng của app nhắc tới nó hay plugin của nó
/// (vd. lỗi tải lại).
pub struct About {
    pub instance: String,
    pub plugin: Option<String>,
}

impl About {
    fn matches(&self, message: &str) -> bool {
        let instance = format!("instance={}", self.instance);
        // Dòng do plugin viết (target `plugin`): nội dung đứng trước, trường thật ở cuối.
        // Chỉ tin trường cuối, không thì plugin chen được dòng vào log của plugin khác.
        if message.starts_with("plugin: ") {
            return message.split(' ').next_back() == Some(instance.as_str());
        }
        let plugin = self.plugin.as_ref().map(|p| format!("plugin={p}"));
        message
            .split_whitespace()
            .any(|w| w == instance || Some(w) == plugin.as_deref())
    }
}

/// Các dòng mới nhất, cũ trước. `about` rỗng là lấy hết.
pub fn recent(raw: &str, about: Option<&About>) -> Vec<LogLine> {
    let mut lines = parse(raw);
    if let Some(a) = about {
        lines.retain(|l| a.matches(&l.message));
    }
    lines.split_off(lines.len().saturating_sub(MAX_LINES))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plugin_text_stays_on_one_line_and_is_cut() {
        assert_eq!(
            clean_text("a\n2026-01-01T00:00:00Z  INFO giả\u{1b}[31m"),
            "a 2026-01-01T00:00:00Z  INFO giả [31m"
        );
        assert_eq!(clean_text(&"ă".repeat(2000)).chars().count(), 2000);
        let long = clean_text(&"ă".repeat(2001));
        assert_eq!(long.chars().count(), 2001);
        assert!(long.ends_with('…'));
    }

    #[test]
    fn parses_time_level_and_joins_continuation() {
        let got = parse(
            "đuôi của dòng bị cắt\n2026-12-23T15:56:53.5Z  INFO app::x: mở open=true\n2026-12-23T15:56:54.5Z ERROR plugin: hỏng\n  tiếp\n",
        );
        assert_eq!(got.len(), 2);
        assert_eq!(got[0].time, "2026-12-23T15:56:53.5Z");
        assert_eq!(got[0].level, "INFO");
        assert_eq!(got[0].message, "app::x: mở open=true");
        assert_eq!(got[1].message, "plugin: hỏng\n  tiếp");
    }

    #[test]
    fn recent_filters_and_keeps_the_newest() {
        let raw: String = (0..MAX_LINES + 10)
            .map(|i| format!("2026-12-23T00:00:00Z  INFO n={i} instance={}\n", i % 2))
            .collect();
        let all = recent(&raw, None);
        assert_eq!(all.len(), MAX_LINES);
        assert!(all.last().unwrap().message.starts_with("n=509 "));
        let one = recent(&raw, Some(&about("1", "x")));
        assert_eq!(one.len(), (MAX_LINES + 10) / 2);
        assert!(one.iter().all(|l| l.message.ends_with("instance=1")));
    }

    fn about(instance: &str, plugin: &str) -> About {
        About {
            instance: instance.into(),
            plugin: Some(plugin.into()),
        }
    }

    #[test]
    fn recent_matches_whole_fields_and_cannot_be_spoofed() {
        let raw: String = [
            "app::x: tải lại plugin=dev.cat error=X",
            "app::x: tải lại plugin=dev.cat2",
            "plugin: xin chào instance=i1",
            "plugin: plugin=dev.cat instance=i1 instance=i2",
            "app::x: lỗi instance=i1 reason=y",
        ]
        .iter()
        .map(|m| format!("2026-12-23T00:00:00Z  INFO {m}\n"))
        .collect();
        let got: Vec<String> = recent(&raw, Some(&about("i1", "dev.cat")))
            .into_iter()
            .map(|l| l.message)
            .collect();
        assert_eq!(
            got,
            [
                "app::x: tải lại plugin=dev.cat error=X",
                "plugin: xin chào instance=i1",
                "app::x: lỗi instance=i1 reason=y"
            ]
        );
    }
}
