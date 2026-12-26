//! Use case `decor.storage` (spec mục 8): mỗi instance một bộ `key → giá trị JSON`, và mỗi
//! plugin một bộ dùng chung giữa các instance. Mỗi bộ tối đa 1 MB. Overlay gọi qua lệnh `storage_get` / `storage_set` / `storage_remove`.

use std::collections::HashSet;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::errors::{AppError, AppErrorCode};
use super::ports::{InstanceLookup, KvOwner, KvStore};
use crate::domain::shared::ids::{InstanceId, PluginId};

/// Trần dung lượng của một bộ storage: độ dài JSON gọn của cả bộ, tính bằng byte.
pub const STORAGE_QUOTA_BYTES: usize = 1_048_576;

/// Chỗ lưu plugin muốn dùng.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub enum StorageScope {
    /// Riêng instance, mất khi gỡ instance.
    Instance,
    /// Chung cho mọi instance của plugin, còn lại khi gỡ instance.
    Plugin,
}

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
    /// Bên trong là các plugin vừa bị xóa dữ liệu: bản cũ còn chạy thêm giây lát, và lần
    /// lưu cuối của nó không được dựng lại dữ liệu đã xóa.
    lock: Mutex<HashSet<PluginId>>,
}

impl InstanceStorage {
    pub fn new(store: Arc<dyn KvStore>, instances: Arc<dyn InstanceLookup>) -> Self {
        Self {
            store,
            instances,
            lock: Mutex::new(HashSet::new()),
        }
    }

    fn lock(&self) -> MutexGuard<'_, HashSet<PluginId>> {
        self.lock.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Xóa mọi thứ plugin đã lưu: chỗ dùng chung và chỗ riêng của từng instance. Từ đây
    /// plugin không ghi được gì, tới khi `allow` (nó được cài lại). Một chỗ xóa lỗi thì vẫn
    /// xóa các chỗ còn lại, rồi báo `EraseFailed`.
    pub fn erase_plugin(&self, plugin: &PluginId) -> Result<(), AppError> {
        let owners = self
            .instances
            .instances_of(plugin)
            .into_iter()
            .map(KvOwner::Instance)
            .chain([KvOwner::Plugin(plugin.clone())]);
        let mut erased = self.lock();
        erased.insert(plugin.clone());
        let failed: Vec<String> = owners
            .filter_map(|o| self.store.erase(&o).err())
            .map(|e| e.to_string())
            .collect();
        if failed.is_empty() {
            return Ok(());
        }
        Err(AppError::with(AppErrorCode::EraseFailed, failed.join("; ")))
    }

    /// Plugin được cài lại: cho ghi như thường.
    pub fn allow(&self, plugin: &PluginId) {
        self.lock().remove(plugin);
    }

    pub fn get(
        &self,
        scope: StorageScope,
        id: &InstanceId,
        key: &str,
    ) -> Result<Option<Value>, AppError> {
        let (_, owner) = self.owner(scope, id)?;
        let _g = self.lock();
        Ok(self.store.load(&owner)?.get(key).cloned())
    }

    /// Vượt quota thì trả `StorageQuotaExceeded` và giữ nguyên dữ liệu cũ.
    pub fn set(
        &self,
        scope: StorageScope,
        id: &InstanceId,
        key: &str,
        value: Value,
    ) -> Result<(), AppError> {
        let (plugin, owner) = self.owner(scope, id)?;
        let saved = self.set_locked(&plugin, &owner, key, value);
        self.discard_if_gone(&owner)?;
        saved
    }

    fn set_locked(
        &self,
        plugin: &PluginId,
        owner: &KvOwner,
        key: &str,
        value: Value,
    ) -> Result<(), AppError> {
        let erased = self.lock();
        not_erased(&erased, plugin)?;
        let mut data = self.store.load(owner)?;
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
        Ok(self.store.save(owner, &data)?)
    }

    /// Không có key thì không làm gì.
    pub fn remove(&self, scope: StorageScope, id: &InstanceId, key: &str) -> Result<(), AppError> {
        let (plugin, owner) = self.owner(scope, id)?;
        let saved = self.remove_locked(&plugin, &owner, key);
        self.discard_if_gone(&owner)?;
        saved
    }

    fn remove_locked(&self, plugin: &PluginId, owner: &KvOwner, key: &str) -> Result<(), AppError> {
        let erased = self.lock();
        not_erased(&erased, plugin)?;
        let mut data = self.store.load(owner)?;
        if data.remove(key).is_none() {
            return Ok(());
        }
        Ok(self.store.save(owner, &data)?)
    }

    /// Instance có thể bị gỡ (cùng thư mục dữ liệu) giữa lúc tra chủ và `save`, khi đó
    /// `save` vừa dựng lại thư mục. Cảnh luôn được sửa trước khi xóa file, và id không dùng
    /// lại, nên kiểm lần nữa **sau** khi ghi là đủ. Kiểm ngoài khóa: không khóa hai service
    /// lồng nhau. Gọi cả khi ghi lỗi: lần ghi dở có thể đã tạo thư mục.
    /// Bộ của plugin không đi theo instance nên không bao giờ bị xóa ở đây.
    fn discard_if_gone(&self, owner: &KvOwner) -> Result<(), AppError> {
        let KvOwner::Instance(id) = owner else {
            return Ok(());
        };
        let alive = self.owner(StorageScope::Instance, id);
        // Còn hoàn tác được thì giữ dữ liệu, kể cả lần ghi vừa rồi.
        if alive.is_err() && !self.instances.can_come_back(id) {
            let _g = self.lock();
            self.store.discard(id);
        }
        alive.map(|_| ())
    }

    /// Instance đã gỡ (hoặc id lạ) không được đọc hay ghi gì. Plugin lấy từ dữ liệu cảnh,
    /// không lấy từ bên gọi: plugin không chỉ được chỗ lưu của plugin khác.
    fn owner(&self, scope: StorageScope, id: &InstanceId) -> Result<(PluginId, KvOwner), AppError> {
        let plugin = self
            .instances
            .plugin_of(id)
            .ok_or_else(|| AppError::with(AppErrorCode::InstanceNotFound, id.to_string()))?;
        let owner = match scope {
            StorageScope::Instance => KvOwner::Instance(*id),
            StorageScope::Plugin => KvOwner::Plugin(plugin.clone()),
        };
        Ok((plugin, owner))
    }
}

fn not_erased(erased: &HashSet<PluginId>, plugin: &PluginId) -> Result<(), AppError> {
    if erased.contains(plugin) {
        return Err(AppError::with(
            AppErrorCode::PluginNotFound,
            plugin.as_str(),
        ));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::application::ports::StorageError;
    use crate::domain::shared::ids::PluginId;
    use serde_json::{json, Map};
    use std::collections::HashMap;
    use StorageScope::{Instance, Plugin};

    #[derive(Default)]
    struct MemKv {
        data: Mutex<HashMap<KvOwner, Map<String, Value>>>,
        saves: Mutex<u32>,
        /// Giả lập instance bị gỡ đúng lúc đang ghi.
        remove_on_save: Option<Arc<Known>>,
        fail_erase: Option<KvOwner>,
        /// Ghi dở rồi lỗi (đĩa đầy, đổi tên thất bại).
        fail_save: bool,
    }

    impl KvStore for MemKv {
        fn load(&self, i: &KvOwner) -> Result<Map<String, Value>, StorageError> {
            Ok(self
                .data
                .lock()
                .unwrap()
                .get(i)
                .cloned()
                .unwrap_or_default())
        }
        fn save(&self, i: &KvOwner, d: &Map<String, Value>) -> Result<(), StorageError> {
            *self.saves.lock().unwrap() += 1;
            self.data.lock().unwrap().insert(i.clone(), d.clone());
            if let Some(known) = &self.remove_on_save {
                known.0.lock().unwrap().clear();
            }
            if self.fail_save {
                return Err(StorageError("đĩa đầy".into()));
            }
            Ok(())
        }
        fn discard(&self, i: &InstanceId) {
            self.data.lock().unwrap().remove(&KvOwner::Instance(*i));
        }
        fn erase(&self, o: &KvOwner) -> Result<(), StorageError> {
            if self.fail_erase.as_ref() == Some(o) {
                return Err(StorageError("đang bị khóa".into()));
            }
            self.data.lock().unwrap().remove(o);
            Ok(())
        }
    }

    /// Instance đang có, và instance vừa gỡ mà còn hoàn tác được.
    #[derive(Default)]
    struct Known(
        Mutex<HashMap<InstanceId, PluginId>>,
        Mutex<Option<InstanceId>>,
    );

    impl InstanceLookup for Known {
        fn plugin_of(&self, id: &InstanceId) -> Option<PluginId> {
            self.0.lock().unwrap().get(id).cloned()
        }
        fn can_come_back(&self, id: &InstanceId) -> bool {
            self.1.lock().unwrap().as_ref() == Some(id)
        }
        fn instances_of(&self, plugin: &PluginId) -> Vec<InstanceId> {
            let all = self.0.lock().unwrap();
            all.iter()
                .filter(|(_, p)| *p == plugin)
                .map(|(i, _)| *i)
                .collect()
        }
    }

    fn iid(n: u8) -> InstanceId {
        InstanceId::parse(&format!("00000000-0000-4000-8000-0000000000{n:02}")).unwrap()
    }

    fn pid(s: &str) -> PluginId {
        PluginId::parse(s).unwrap()
    }

    /// Instance 1, 2, 3; 1 và 3 cùng một plugin.
    fn fixture() -> (InstanceStorage, Arc<MemKv>) {
        let kv = Arc::new(MemKv::default());
        let known = Known(
            Mutex::new(
                [
                    (iid(1), pid("nhat.pet")),
                    (iid(2), pid("nhat.other")),
                    (iid(3), pid("nhat.pet")),
                ]
                .into(),
            ),
            Mutex::default(),
        );
        (InstanceStorage::new(kv.clone(), Arc::new(known)), kv)
    }

    #[test]
    fn storage_roundtrip() {
        let (s, _) = fixture();
        assert_eq!(s.get(Instance, &iid(1), "n").unwrap(), None);
        s.set(Instance, &iid(1), "n", json!({ "a": [1, 2] }))
            .unwrap();
        assert_eq!(
            s.get(Instance, &iid(1), "n").unwrap(),
            Some(json!({ "a": [1, 2] }))
        );
        s.set(Instance, &iid(1), "n", json!(null)).unwrap();
        assert_eq!(s.get(Instance, &iid(1), "n").unwrap(), Some(Value::Null));
        s.remove(Instance, &iid(1), "n").unwrap();
        assert_eq!(s.get(Instance, &iid(1), "n").unwrap(), None);
    }

    #[test]
    fn storage_quota_rejects_and_keeps_old() {
        let (s, kv) = fixture();
        s.set(Instance, &iid(1), "a", json!("cũ")).unwrap();
        let big = "x".repeat(STORAGE_QUOTA_BYTES);
        let err = s.set(Instance, &iid(1), "b", json!(big)).unwrap_err();
        assert_eq!(err.code, AppErrorCode::StorageQuotaExceeded);
        assert_eq!(s.get(Instance, &iid(1), "a").unwrap(), Some(json!("cũ")));
        assert_eq!(s.get(Instance, &iid(1), "b").unwrap(), None);
        assert_eq!(*kv.saves.lock().unwrap(), 1);
    }

    #[test]
    fn storage_quota_counts_whole_set_and_allows_exact_limit() {
        let (s, _) = fixture();
        // {"k":"…"} = 8 byte + nội dung chuỗi.
        let fits = "x".repeat(STORAGE_QUOTA_BYTES - 8);
        s.set(Instance, &iid(1), "k", json!(fits)).unwrap();
        let err = s.set(Instance, &iid(1), "z", json!(0)).unwrap_err();
        assert_eq!(err.code, AppErrorCode::StorageQuotaExceeded);
        // Ghi đè key cũ bằng giá trị nhỏ hơn thì được, vì tính theo cả bộ sau khi sửa.
        s.set(Instance, &iid(1), "k", json!("nhỏ")).unwrap();
    }

    #[test]
    fn storage_instances_isolated() {
        let (s, _) = fixture();
        s.set(Instance, &iid(1), "k", json!(1)).unwrap();
        s.set(Instance, &iid(2), "k", json!(2)).unwrap();
        assert_eq!(s.get(Instance, &iid(1), "k").unwrap(), Some(json!(1)));
        assert_eq!(s.get(Instance, &iid(2), "k").unwrap(), Some(json!(2)));
        s.remove(Instance, &iid(2), "k").unwrap();
        assert_eq!(s.get(Instance, &iid(1), "k").unwrap(), Some(json!(1)));
    }

    #[test]
    fn storage_unknown_instance_rejected_without_writing() {
        let (s, kv) = fixture();
        for r in [
            s.get(Instance, &iid(9), "k").map(|_| ()),
            s.set(Instance, &iid(9), "k", json!(1)),
            s.remove(Instance, &iid(9), "k"),
        ] {
            assert_eq!(r.unwrap_err().code, AppErrorCode::InstanceNotFound);
        }
        assert_eq!(*kv.saves.lock().unwrap(), 0);
    }

    #[test]
    fn storage_write_racing_with_removal_leaves_nothing() {
        for (remove_key, fail_save) in [(false, false), (true, false), (false, true), (true, true)]
        {
            let known = Arc::new(Known(
                Mutex::new([(iid(1), pid("nhat.pet"))].into()),
                Mutex::default(),
            ));
            let kv = Arc::new(MemKv {
                remove_on_save: Some(known.clone()),
                fail_save,
                ..MemKv::default()
            });
            let old = [("k".to_owned(), json!(1))].into_iter().collect();
            kv.data
                .lock()
                .unwrap()
                .insert(KvOwner::Instance(iid(1)), old);
            let s = InstanceStorage::new(kv.clone(), known);
            let r = if remove_key {
                s.remove(Instance, &iid(1), "k")
            } else {
                s.set(Instance, &iid(1), "k", json!(2))
            };
            assert_eq!(r.unwrap_err().code, AppErrorCode::InstanceNotFound);
            assert!(kv.data.lock().unwrap().is_empty());
        }
    }

    #[test]
    fn storage_remove_missing_key_does_not_write() {
        let (s, kv) = fixture();
        s.remove(Instance, &iid(1), "không-có").unwrap();
        assert_eq!(*kv.saves.lock().unwrap(), 0);
    }

    #[test]
    fn plugin_scope_shared_by_instances_of_same_plugin_only() {
        let (s, _) = fixture();
        s.set(Plugin, &iid(1), "pet", json!("no")).unwrap();
        assert_eq!(s.get(Plugin, &iid(3), "pet").unwrap(), Some(json!("no")));
        assert_eq!(s.get(Plugin, &iid(2), "pet").unwrap(), None);
        // Hai chỗ lưu tách nhau dù cùng key.
        assert_eq!(s.get(Instance, &iid(1), "pet").unwrap(), None);
        s.set(Instance, &iid(1), "pet", json!(1)).unwrap();
        s.remove(Plugin, &iid(3), "pet").unwrap();
        assert_eq!(s.get(Plugin, &iid(1), "pet").unwrap(), None);
        assert_eq!(s.get(Instance, &iid(1), "pet").unwrap(), Some(json!(1)));
    }

    #[test]
    fn plugin_scope_has_its_own_quota() {
        let (s, _) = fixture();
        let fits = "x".repeat(STORAGE_QUOTA_BYTES - 8);
        s.set(Instance, &iid(1), "k", json!(fits)).unwrap();
        s.set(Plugin, &iid(1), "k", json!(fits)).unwrap();
        let err = s.set(Plugin, &iid(3), "z", json!(0)).unwrap_err();
        assert_eq!(err.code, AppErrorCode::StorageQuotaExceeded);
    }

    #[test]
    fn plugin_scope_rejects_unknown_instance() {
        let (s, kv) = fixture();
        for r in [
            s.get(Plugin, &iid(9), "k").map(|_| ()),
            s.set(Plugin, &iid(9), "k", json!(1)),
            s.remove(Plugin, &iid(9), "k"),
        ] {
            assert_eq!(r.unwrap_err().code, AppErrorCode::InstanceNotFound);
        }
        assert_eq!(*kv.saves.lock().unwrap(), 0);
    }

    #[test]
    fn plugin_scope_survives_removal_racing_with_write() {
        let known = Arc::new(Known(
            Mutex::new([(iid(1), pid("nhat.pet"))].into()),
            Mutex::default(),
        ));
        let kv = Arc::new(MemKv {
            remove_on_save: Some(known.clone()),
            ..MemKv::default()
        });
        let s = InstanceStorage::new(kv.clone(), known);
        s.set(Plugin, &iid(1), "pet", json!(5)).unwrap();
        let data = kv.data.lock().unwrap();
        assert_eq!(data[&KvOwner::Plugin(pid("nhat.pet"))]["pet"], json!(5));
    }

    /// Gỡ instance đúng lúc nó đang ghi, nhưng người dùng còn hoàn tác được.
    #[test]
    fn write_during_an_undoable_removal_keeps_the_data() {
        let known = Arc::new(Known(
            Mutex::new([(iid(1), pid("nhat.pet"))].into()),
            Mutex::new(Some(iid(1))),
        ));
        let kv = Arc::new(MemKv {
            remove_on_save: Some(known.clone()),
            ..MemKv::default()
        });
        let s = InstanceStorage::new(kv.clone(), known);
        assert!(s.set(Instance, &iid(1), "n", json!(1)).is_err());
        let data = kv.data.lock().unwrap();
        assert!(data.contains_key(&KvOwner::Instance(iid(1))));
    }

    #[test]
    fn one_failed_erase_does_not_stop_the_others() {
        let known = Arc::new(Known(
            Mutex::new([(iid(1), pid("nhat.pet"))].into()),
            Mutex::default(),
        ));
        let kv = Arc::new(MemKv {
            fail_erase: Some(KvOwner::Instance(iid(1))),
            ..MemKv::default()
        });
        let s = InstanceStorage::new(kv.clone(), known);
        s.set(Instance, &iid(1), "n", json!(1)).unwrap();
        s.set(Plugin, &iid(1), "pet", json!(1)).unwrap();
        let e = s.erase_plugin(&pid("nhat.pet")).unwrap_err();
        assert_eq!(e.code, AppErrorCode::EraseFailed);
        let data = kv.data.lock().unwrap();
        assert!(!data.contains_key(&KvOwner::Plugin(pid("nhat.pet"))));
    }

    #[test]
    fn erase_plugin_removes_all_its_data_and_refuses_late_writes() {
        let (s, kv) = fixture();
        for i in [1, 2, 3] {
            s.set(Instance, &iid(i), "n", json!(i)).unwrap();
            s.set(Plugin, &iid(i), "pet", json!(i)).unwrap();
        }
        s.erase_plugin(&pid("nhat.pet")).unwrap();
        let left: std::collections::HashSet<_> = kv.data.lock().unwrap().keys().cloned().collect();
        let other = [
            KvOwner::Instance(iid(2)),
            KvOwner::Plugin(pid("nhat.other")),
        ];
        assert_eq!(left, other.into());

        // Bản cũ còn chạy thêm giây lát và tự lưu lần cuối.
        assert!(s.set(Plugin, &iid(1), "pet", json!(9)).is_err());
        assert!(s.set(Instance, &iid(1), "n", json!(9)).is_err());
        assert_eq!(s.get(Plugin, &iid(1), "pet").unwrap(), None);
        s.set(Plugin, &iid(2), "pet", json!(9)).unwrap();
        s.allow(&pid("nhat.pet"));
        s.set(Plugin, &iid(1), "pet", json!(1)).unwrap();
    }
}
