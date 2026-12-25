# Hình của plugin thú nuôi ảo

Bộ dựng hình cho `plugins/external/virtual-pet/art/` và `scenes.js`. Không nằm trong bộ cài. **Xem code ở đây là biết trước thú lớn lên thành gì.**

- `*_khop.py`: hình dáng và khớp (đầu, thân, tay chân, tai, đuôi) của từng loài.
- `*_canh.py`: các cảnh cử động, mỗi cảnh 96 khung.
- `xuat_plugin.py`: xuất mọi cảnh thành dải ảnh webp trong suốt và ghi `scenes.js`.

Cần Python 3 với `numpy` và `Pillow`. Chạy ở thư mục gốc của repo, mất khoảng hai phút:

```
python3 plugins/art/virtual-pet/xuat_plugin.py plugins/external/virtual-pet/art
```

Thêm `--meta` để chỉ tính lại `scenes.js` từ ảnh đã xuất. Đừng sửa tay ảnh hay `scenes.js`.

## Nguồn và giấy phép

Hình được vẽ lại bằng code cho riêng dự án này, theo bảng mẫu do Nhat gửi. Chưa ghi lại công cụ đã tạo ra bảng mẫu: phải hỏi Nhat và ghi vào đây trước khi mở mã nguồn (ADR 0008).
