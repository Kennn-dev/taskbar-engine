---
description: Đề xuất và áp dụng thay đổi hợp đồng plugin (plugin-api-spec.md) — cần Nhat đồng ý
---
Thay đổi đề xuất: $ARGUMENTS

Dùng skill `plugin-contract`. Đối chiếu đề xuất với `docs/decisions/0011-huong-nen-tang-plugin.md` (khả năng chung, chỉ thêm, có plugin thật cần).

1. Viết đề xuất cho Nhat **trước khi sửa gì**:
   - đổi gì, vì sao;
   - thuộc loại *thêm* hay *phá* (spec mục 5.1);
   - ảnh hưởng tới plugin đã có (Tuyết / mưa, debug) và tới host giả bên session plugin.

   Loại *phá* thì cần lên `apiVersion` 2 kèm ADR; nói rõ điều này trong đề xuất.
2. **Chờ Nhat trả lời "đồng ý".** Không có câu đó thì dừng.
3. Tạo file `.claude/spec-change.lock` (mở khóa hook), sửa spec, thêm một dòng vào mục "Changelog" cuối spec (ngày, thay đổi, loại), rồi **xóa** file lock. Nếu chưa xóa được (chưa có quyền xóa) thì đổi tên nó thành `.claude/spec-change.lock.done` và báo Nhat.
4. Cập nhật host và plugin debug theo spec mới, có test.
5. Ghi vào progress mục "Cần Nhat": *"Báo session plugin: spec đổi — <tóm tắt>"*.
