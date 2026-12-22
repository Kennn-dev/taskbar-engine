//! Use case `decor.storage` (spec mục 8): mỗi instance một bộ `key → giá trị JSON`,
//! tổng tối đa 1 MB. Overlay gọi qua lệnh `storage_get` / `storage_set` / `storage_remove`.

use std::sync::{Arc, Mutex, PoisonError};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::errors::{AppError, AppErrorCode};
use super::ports::{InstanceLookup, KvStore};
use crate::domain::shared::ids::InstanceId;

/// Trần dung lượng storage của một instance: độ dài JSON gọn của cả bộ, tính bằng byte.
pub const STORAGE_QUOTA_BYTES: usize = 1_048_576;

/// Giá trị JSON tùy ý đi qua lệnh Tauri (`unknown` ở TS).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, specta::Type)]
#[serde(transparent)]
pub struct JsonValue(#[specta(type = specta_typescript::Unknown)] pub Value);

/// Kết quả `storage_get`. `found: false` nghĩa là chưa có key (plugin nhận `undefined`).
#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
pub struct StorageGetResult {
    pub found: bool,
    #[specta(type = specta_typescript::Unknown)]
    pub value: Value,
}

pub struct InstanceStorage {
    store: Arc<dyn KvStore>,
    instances: Arc<dyn InstanceLookup>,
    /// Đọc → sửa → ghi phải liền một mạch, kể cả khi lệnh chạy song song trên thread pool.
    lock: Mutex<()>,
}

impl InstanceStorage {
    pub fn new(store: Arc<dyn KvStore>, instances: Arc<dyn InstanceLookup>) -> Self {
        Self {
            store,
            instances,
            lock: Mutex::new(()),
        }
    }

    pub fn get(&self, id: &InstanceId, key: &str) -> Result<Option<Value>, AppError> {
        self.check(id)?;
        let _g = self.lock.lock().unwrap_or_else(PoisonError::into_inner);
        Ok(self.store.load(id)?.get(key).cloned())
    }

    /// Vượt quota thì trả `StorageQuotaExceeded` và giữ nguyên dữ liệu cũ.
    pub fn set(&self, id: &InstanceId, key: &str, value: Value) -> Result<(), AppError> {
        self.check(id)?;
        let saved = self.set_locked(id, key, value);
        self.discard_if_gone(id)?;
        saved
    }

    fn set_locked(&self, id: &InstanceId, key: &str, value: Value) -> Result<(), AppError> {
        let _g = self.lock.lock().unwrap_or_else(PoisonError::into_inner);
        let mut data = self.store.load(id)?;
        data.insert(key.to_owned(), value);
        let size = serde_json::to_vec(&data)
            .map_err(|e| AppError::with(AppErrorCode::InvalidValue, e.to_string()))?
            .len();
        if size > STORAGE_QUOTA_BYTES {
            return Err(AppError::with(
                AppErrorCode::StorageQuotaExceeded,
                format!("{size} > {STORAGE_QUOTA_BYTES} byte"),
            ));
        }
        Ok(self.store.save(id, &data)?)
    }

    /// Không có key thì không làm gì.
    pub fn remove(&self, id: &InstanceId, key: &str) -> Result<(), AppError> {
        self.check(id)?;
        let saved = self.remove_locked(id, key);
        self.discard_if_gone(id)?;
        saved
    }

    fn remove_locked(&self, id: &InstanceId, key: &str) -> Result<(), AppError> {
        let _g = self.lock.lock().unwrap_or_else(PoisonError::into_inner);
        let mut data = self.store.load(id)?;
        if data.remove(key).is_none() {
            return Ok(());
        }
        Ok(self.store.save(id, &data)?)
    }

    /// Instance có thể bị gỡ (cùng thư mục dữ liệu) giữa `check` và `save`, khi đó `save`
    /// vừa dựng lại thư mục. Cảnh luôn được sửa trước khi xóa file, và id không dùng lại,
    /// nên kiểm lần nữa **sau** khi ghi là đủ. Kiểm ngoài khóa: không khóa hai service lồng
    /// nhau. Gọi cả khi ghi lỗi: lần ghi dở có thể đã tạo thư mục.
    fn discard_if_gone(&self, id: &InstanceId) -> Result<(), AppError> {
        let alive = self.check(id);
        if alive.is_err() {
            let _g = self.lock.lock().unwrap_or_else(PoisonError::into_inner);
            self.store.discard(id);
        }
        alive
    }

    /// Instance đã gỡ (hoặc id lạ) không được tạo lại thư mục dữ liệu.
    fn check(&self, id: &InstanceId) -> Result<(), AppError> {
        if self.instances.exists(id) {
            Ok(())
        } else {
            Err(AppError::with(
                AppErrorCode::InstanceNotFound,
                id.to_string(),
            ))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::application::ports::StorageError;
    use serde_json::{json, Map};
    use std::collections::{HashMap, HashSet};

    #[derive(Default)]
    struct MemKv {
        data: Mutex<HashMap<InstanceId, Map<String, Value>>>,
        saves: Mutex<u32>,
        /// Giả lập instance bị gỡ đúng lúc đang ghi.
        remove_on_save: Option<Arc<Known>>,
        /// Ghi dở rồi lỗi (đĩa đầy, đổi tên thất bại).
        fail_save: bool,
    }

    impl KvStore for MemKv {
        fn load(&self, i: &InstanceId) -> Result<Map<String, Value>, StorageError> {
            Ok(self
                .data
                .lock()
                .unwrap()
                .get(i)
                .cloned()
                .unwrap_or_default())
        }
        fn save(&self, i: &InstanceId, d: &Map<String, Value>) -> Result<(), StorageError> {
            *self.saves.lock().unwrap() += 1;
            self.data.lock().unwrap().insert(*i, d.clone());
            if let Some(known) = &self.remove_on_save {
                known.0.lock().unwrap().remove(i);
            }
            if self.fail_save {
                return Err(StorageError("đĩa đầy".into()));
            }
            Ok(())
        }
        fn discard(&self, i: &InstanceId) {
            self.data.lock().unwrap().remove(i);
        }
    }

    #[derive(Default)]
    struct Known(Mutex<HashSet<InstanceId>>);

    impl InstanceLookup for Known {
        fn exists(&self, id: &InstanceId) -> bool {
            self.0.lock().unwrap().contains(id)
        }
    }

    fn iid(n: u8) -> InstanceId {
        InstanceId::parse(&format!("00000000-0000-4000-8000-0000000000{n:02}")).unwrap()
    }

    fn fixture() -> (InstanceStorage, Arc<MemKv>) {
        let kv = Arc::new(MemKv::default());
        let known = Known(Mutex::new([iid(1), iid(2)].into_iter().collect()));
        (InstanceStorage::new(kv.clone(), Arc::new(known)), kv)
    }

    #[test]
    fn storage_roundtrip() {
        let (s, _) = fixture();
        assert_eq!(s.get(&iid(1), "n").unwrap(), None);
        s.set(&iid(1), "n", json!({ "a": [1, 2] })).unwrap();
        assert_eq!(s.get(&iid(1), "n").unwrap(), Some(json!({ "a": [1, 2] })));
        s.set(&iid(1), "n", json!(null)).unwrap();
        assert_eq!(s.get(&iid(1), "n").unwrap(), Some(Value::Null));
        s.remove(&iid(1), "n").unwrap();
        assert_eq!(s.get(&iid(1), "n").unwrap(), None);
    }

    #[test]
    fn storage_quota_rejects_and_keeps_old() {
        let (s, kv) = fixture();
        s.set(&iid(1), "a", json!("cũ")).unwrap();
        let big = "x".repeat(STORAGE_QUOTA_BYTES);
        let err = s.set(&iid(1), "b", json!(big)).unwrap_err();
        assert_eq!(err.code, AppErrorCode::StorageQuotaExceeded);
        assert_eq!(s.get(&iid(1), "a").unwrap(), Some(json!("cũ")));
        assert_eq!(s.get(&iid(1), "b").unwrap(), None);
        assert_eq!(*kv.saves.lock().unwrap(), 1);
    }

    #[test]
    fn storage_quota_counts_whole_set_and_allows_exact_limit() {
        let (s, _) = fixture();
        // {"k":"…"} = 8 byte + nội dung chuỗi.
        let fits = "x".repeat(STORAGE_QUOTA_BYTES - 8);
        s.set(&iid(1), "k", json!(fits)).unwrap();
        let err = s.set(&iid(1), "z", json!(0)).unwrap_err();
        assert_eq!(err.code, AppErrorCode::StorageQuotaExceeded);
        // Ghi đè key cũ bằng giá trị nhỏ hơn thì được, vì tính theo cả bộ sau khi sửa.
        s.set(&iid(1), "k", json!("nhỏ")).unwrap();
    }

    #[test]
    fn storage_instances_isolated() {
        let (s, _) = fixture();
        s.set(&iid(1), "k", json!(1)).unwrap();
        s.set(&iid(2), "k", json!(2)).unwrap();
        assert_eq!(s.get(&iid(1), "k").unwrap(), Some(json!(1)));
        assert_eq!(s.get(&iid(2), "k").unwrap(), Some(json!(2)));
        s.remove(&iid(2), "k").unwrap();
        assert_eq!(s.get(&iid(1), "k").unwrap(), Some(json!(1)));
    }

    #[test]
    fn storage_unknown_instance_rejected_without_writing() {
        let (s, kv) = fixture();
        for r in [
            s.get(&iid(9), "k").map(|_| ()),
            s.set(&iid(9), "k", json!(1)),
            s.remove(&iid(9), "k"),
        ] {
            assert_eq!(r.unwrap_err().code, AppErrorCode::InstanceNotFound);
        }
        assert_eq!(*kv.saves.lock().unwrap(), 0);
    }

    #[test]
    fn storage_write_racing_with_removal_leaves_nothing() {
        for (remove_key, fail_save) in [(false, false), (true, false), (false, true), (true, true)]
        {
            let known = Arc::new(Known(Mutex::new([iid(1)].into_iter().collect())));
            let kv = Arc::new(MemKv {
                remove_on_save: Some(known.clone()),
                fail_save,
                ..MemKv::default()
            });
            let old = [("k".to_owned(), json!(1))].into_iter().collect();
            kv.data.lock().unwrap().insert(iid(1), old);
            let s = InstanceStorage::new(kv.clone(), known);
            let r = if remove_key {
                s.remove(&iid(1), "k")
            } else {
                s.set(&iid(1), "k", json!(2))
            };
            assert_eq!(r.unwrap_err().code, AppErrorCode::InstanceNotFound);
            assert!(kv.data.lock().unwrap().is_empty());
        }
    }

    #[test]
    fn storage_remove_missing_key_does_not_write() {
        let (s, kv) = fixture();
        s.remove(&iid(1), "không-có").unwrap();
        assert_eq!(*kv.saves.lock().unwrap(), 0);
    }
}
