---
name: domain-modeling
description: Use when adding or changing a type in src-tauri/src/domain/ (entity, value object, aggregate, policy, domain event, domain error) or a class in src/overlay/domain/, when a business rule needs a home, or when tempted to make struct fields pub or validate inputs in a command or service.
---

# Domain modeling (Rust + TS)

**Nguyên tắc:** quy tắc nghiệp vụ nằm **bên trong** kiểu dữ liệu sở hữu nó. Một giá trị đã tồn tại thì chắc chắn hợp lệ. Bảng khái niệm (entity, value object, aggregate…) ở `docs/architecture.md` mục 1.3.

## Chọn loại

| Nó là gì | Dùng | Ví dụ |
|---|---|---|
| Một giá trị có ràng buộc, không cần danh tính | **Value object**: newtype, tạo qua `new`/`parse`, bất biến | `Opacity`, `PluginId`, `Layout`, `Ratio` |
| Một thứ có danh tính và thay đổi theo thời gian | **Entity**: có `id`, sửa qua method | `Instance` |
| Một cụm phải đổi cùng nhau để giữ quy tắc | **Aggregate root**: mọi sửa đổi đi qua nó | `Scene` (chứa `Instance`), `SceneBook` |
| Quy tắc dùng nhiều kiểu, không thuộc riêng kiểu nào | **Policy**: struct không có state, hàm thuần | `VisibilityPolicy`, `InteractionPolicy` |
| "Đã xảy ra" | **Domain event** (enum) | `DomainEvent::SceneChanged` |

## Mẫu chuẩn

```rust
// Value object: kẹp hoặc kiểm khi tạo, field private, không có setter.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Opacity(f32);
impl Opacity {
    pub fn new(v: f32) -> Self { Self(v.clamp(0.0, 1.0)) }          // kẹp: giá trị nào cũng chấp nhận được
    pub fn get(self) -> f32 { self.0 }
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct PluginId(String);
impl PluginId {
    pub fn parse(s: &str) -> Result<Self, CatalogError> {             // từ chối: giá trị sai là lỗi
        if ID_RE.is_match(s) { Ok(Self(s.to_owned())) } else { Err(CatalogError::InvalidId(s.into())) }
    }
    pub fn as_str(&self) -> &str { &self.0 }
}

// Aggregate root: field private, quy tắc nằm trong method, trả Result khi vi phạm.
pub struct SceneBook { scenes: Vec<Scene>, active: SceneId, /* ... */ }
impl SceneBook {
    pub fn delete_scene(&mut self, id: &SceneId) -> Result<(), SceneError> {
        if self.scenes.len() == 1 { return Err(SceneError::LastSceneCannotBeDeleted); }
        // ... nếu xóa cảnh đang dùng thì chuyển `active` sang cảnh khác
        Ok(())
    }
}
```

- **Kẹp hay từ chối?** Nếu người dùng kéo thanh trượt (độ mờ, tỉ lệ) thì kẹp. Nếu dữ liệu sai có nghĩa là có bug hoặc file độc hại (id, đường dẫn, version) thì từ chối bằng `Err`.
- **Lỗi** dùng `thiserror`, mỗi context một enum (`CatalogError`, `SceneError`). Ánh xạ sang `AppErrorCode` ở `application/errors.rs`, không ánh xạ trong domain.
- **serde**: được derive để chuyển dữ liệu. Domain không tự đọc hay ghi file.
- **Thời gian và số ngẫu nhiên**: domain nhận tham số (`now: DateTime`, `id: Uuid`), không gọi `Utc::now()` hay `Uuid::new_v4()` bên trong. Như vậy test mới tất định.

## TS (overlay/domain)

- Mỗi khái niệm là một class có máy trạng thái rõ ràng. Chuyển trạng thái không hợp lệ thì **ném lỗi**.
- Phụ thuộc bên ngoài (`HostBridge`, `PluginChannel`, `Clock`) nhận qua constructor dưới dạng interface.

```ts
const NEXT: Record<RuntimeState, RuntimeState[]> = {
  loading: ["ready", "failed", "destroyed"], ready: ["paused", "failed", "destroyed"],
  paused: ["ready", "failed", "destroyed"], failed: ["destroyed"], destroyed: [],
};
private go(to: RuntimeState) {
  if (!NEXT[this.state].includes(to)) throw new Error(`InstanceRuntime: ${this.state} -> ${to}`);
  this.state = to;
}
```

## Test

Mỗi quy tắc có ít nhất một unit test thuần trong `#[cfg(test)] mod tests` cùng file. Không dùng tempdir, không dùng Tauri. Tên test mô tả quy tắc: `cannot_delete_last_scene`.

## Lỗi thường gặp

| Sai | Đúng |
|---|---|
| `pub struct Instance { pub opacity: f32 }` | Field private, dùng `Opacity`, sửa qua `scene.set_opacity(id, Opacity::new(v))` |
| Kiểm `from < to` trong command hoặc React | `Layout::region(from, to, hr)` trả `Err` |
| Service tự sửa `scene.instances[i]` | Gọi method của `Scene` |
| `fn add_instance(&mut self, path: &Path)` | Nhận `&Plugin` (dữ liệu đã đọc xong) |
| Một hàm `validate()` gọi rải rác khắp nơi | Hợp lệ ngay từ lúc tạo (parse, don't validate) |
