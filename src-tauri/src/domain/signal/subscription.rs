//! Tập tín hiệu mà overlay đang cần (hợp của mọi instance đang chạy).

use std::collections::BTreeSet;

use super::name::SignalName;

#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct SubscriptionSet(BTreeSet<SignalName>);

impl SubscriptionSet {
    /// Từ danh sách overlay gửi lên. Tên sai định dạng bị bỏ qua.
    pub fn from_names<S: AsRef<str>>(names: impl IntoIterator<Item = S>) -> Self {
        Self(
            names
                .into_iter()
                .filter_map(|n| SignalName::parse(n.as_ref()).ok())
                .collect(),
        )
    }

    pub fn contains(&self, n: &SignalName) -> bool {
        self.0.contains(n)
    }

    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn signal_subscription_ignores_bad_names_and_duplicates() {
        let s = SubscriptionSet::from_names(["time", "time", "Bad", "cursor"]);
        assert!(s.contains(&SignalName::parse("time").unwrap()));
        assert!(s.contains(&SignalName::parse("cursor").unwrap()));
        assert_eq!(s.0.len(), 2);
        assert!(SubscriptionSet::from_names(Vec::<String>::new()).is_empty());
    }
}
