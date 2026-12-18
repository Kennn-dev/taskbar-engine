---
name: vertical-slice
description: Use when a feature crosses layers — adding a Tauri command, a use case or service method, a new port/adapter, a new event to the overlay, or a new call from the settings UI — or when a command, AppError code, or bindings.ts type is missing or out of date.
---

# Vertical slice: làm một tính năng xuyên các lớp

Làm **từ trong ra ngoài**. Mỗi bước có test riêng, và bước sau chỉ dùng interface của bước trước.

## Thứ tự

| # | Lớp | Làm | Test |
|---|---|---|---|
| 1 | domain | Kiểu và quy tắc mới (xem skill `domain-modeling`) | unit thuần |
| 2 | application/ports.rs | Thêm trait **chỉ khi** cần IO mới | — |
| 3 | application | Method của service: **khóa → gọi domain → lưu qua port → nhả khóa → publish** | port giả in-memory |
| 4 | application/errors.rs | Thêm `AppErrorCode` nếu có lỗi mới; `From<DomainError>` | test ánh xạ |
| 5 | infrastructure | Adapter cài trait (nếu thêm ở bước 2) | tempdir / bản giả |
| 6 | lib.rs | Cắm adapter vào service (composition root) | `composition_builds_with_fakes` |
| 7 | presentation/commands/`<feature>`.rs | `#[tauri::command] #[specta::specta]`, chỉ đổi DTO ↔ use case; đăng ký trong `specta_builder()` | — |
| 8 | bindings | `npm run tauri dev` (tự export) → `bindings_are_up_to_date` xanh | — |
| 9 | `src/settings/api/client.ts` | Bọc command, đổi lỗi sang `UiError`; thêm khóa i18n `error.<code>` | vitest |
| 10 | features/ hoặc overlay | UI / runtime dùng client | vitest + RTL |

Bỏ qua bước nào không cần, nhưng **không đảo thứ tự**.

## Mẫu service (bước 3): quy tắc khóa

```rust
pub fn set_opacity(&self, scene: &SceneId, id: &InstanceId, v: f32) -> Result<(), AppError> {
    let snapshot = {
        let mut book = self.book.lock().expect("scene book poisoned");
        book.scene_mut(scene)?.set_opacity(id, Opacity::new(v))?;
        self.repo.save(&book)?;                 // lưu khi còn giữ khóa: dữ liệu nhất quán
        book.clone()
    };                                           // <- khóa được nhả ở đây
    self.events.publish(DomainEvent::SceneChanged(snapshot.active_id().clone()));
    Ok(())
}
```

Không bao giờ gọi một service khác, `EventPublisher`, hay Win32 trong lúc đang giữ khóa.

## Mẫu command (bước 7): mỏng

```rust
#[tauri::command] #[specta::specta]
pub fn set_instance_opacity(state: State<'_, AppState>, scene_id: String, instance_id: String, value: f32)
    -> Result<(), AppError> {
    state.scenes.set_opacity(&SceneId::parse(&scene_id)?, &InstanceId::parse(&instance_id)?, value)
}
```

## Lỗi thường gặp

- Viết UI trước rồi "nặn" API cho vừa → làm ngược thứ tự thì ranh giới sẽ lệch.
- Thêm trait cho thứ chỉ có một bản cài đặt và không cần thay bằng bản giả khi test → YAGNI, gọi thẳng struct domain.
- Quên đăng ký command trong `specta_builder()` → TS không thấy hàm.
- Ném chuỗi lỗi tự do → luôn dùng `AppErrorCode`.
