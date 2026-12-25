# 0012 — Taskbar làm owner của overlay
- **Ngày:** 2026-12-26 · **Trạng thái:** Đề xuất (Nhat chọn "Đo trên máy rồi sửa"; chờ QA tay)
- **Bối cảnh:** mở Start hay Search thì plugin biến mất. Đo trên máy Nhat (Windows 11 26H2, build 26300): Windows đưa `Shell_TrayWnd` từ band 1 lên band 6, còn overlay ở lại band 1 nên bị taskbar che; app không tự ẩn. Đóng Start rồi overlay vẫn nằm dưới taskbar (3/3 lượt) tới lần foreground đổi kế tiếp. `HWND_TOPMOST` chỉ xếp trong cùng một band nên không sửa được.
- **Quyết định:** đặt `Shell_TrayWnd` làm owner của overlay (`GWLP_HWNDPARENT`). Windows đưa cửa sổ này lên và về cùng taskbar. Gắn ở `place`, kể cả sau khi Explorer khởi động lại (`TaskbarCreated`), vì Explorer thoát thì Windows gỡ owner mà không báo. Không gắn khi foreground đổi, và kiểm owner bằng `GetWindowLongPtrW(GWLP_HWNDPARENT)`: lúc taskbar ở band 6, `GetWindow(GW_OWNER)` trả 0, và gắn lại lúc đó làm overlay kẹt ở band 6 tới khi tắt app (gặp ở bản thử đầu). `place` và `reassert_topmost` dùng `SWP_NOOWNERZORDER` để không kéo taskbar theo.
- **Đã cân nhắc:** `uiAccess` (phải ký số và cài vào thư mục được bảo vệ); `SetParent` vào taskbar (đổi overlay thành cửa sổ con, dễ hỏng hơn); đặt lại topmost liên tục (không vượt được band).
- **Hệ quả:**
  - Đặt owner khác tiến trình làm Windows gộp hàng đợi input của hai thread; app gỡ ra bằng `AttachThreadInput(…, FALSE)` mà vẫn giữ owner. Bản thử bị treo 3 giây: click nút Start vẫn có tác dụng sau 80–117 ms. Một kiểu cửa sổ thử khác thì bị kẹt 2,6 giây dù đã gỡ, chưa rõ vì sao; chưa đo app thật khi không gỡ.
  - Owner chết (đo bằng tiến trình thử): cửa sổ vẫn sống, owner về 0, gắn owner mới được. Chưa thử với Explorer thật.
- **Kiểm lại:** docs/qa/overlay-start-menu.md.
