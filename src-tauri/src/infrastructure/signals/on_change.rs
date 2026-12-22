//! Quy tắc "chỉ gửi khi đổi" cho tín hiệu dạng trạng thái (`system`, `brightness`).

/// Nhớ giá trị đã gửi. Mỗi lần `start` provider tạo cái mới, nên giá trị đầu luôn được gửi.
#[derive(Debug)]
pub struct OnChange<T>(Option<T>);

impl<T> Default for OnChange<T> {
    fn default() -> Self {
        Self(None)
    }
}

impl<T: PartialEq> OnChange<T> {
    /// Gọi `send` khi `value` khác lần gửi trước. `send` trả `false` (bị throttle) thì
    /// coi như chưa gửi, lần sau thử lại.
    pub fn offer(&mut self, value: T, send: impl FnOnce(&T) -> bool) {
        if self.0.as_ref() != Some(&value) && send(&value) {
            self.0 = Some(value);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn signal_on_change_sends_first_and_changed_only() {
        let mut sent = Vec::new();
        let mut c = OnChange::default();
        for v in [1, 1, 2, 2, 1] {
            c.offer(v, |v| {
                sent.push(*v);
                true
            });
        }
        assert_eq!(sent, vec![1, 2, 1]);
    }

    #[test]
    fn signal_on_change_retries_throttled_value() {
        let mut c = OnChange::default();
        c.offer(1, |_| true);
        c.offer(2, |_| false);
        let mut sent = false;
        c.offer(2, |_| {
            sent = true;
            true
        });
        assert!(sent);
    }
}
