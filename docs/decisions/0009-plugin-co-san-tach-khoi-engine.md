# 0009 — Plugin có sẵn đi kèm app nhưng tách khỏi code engine
- **Ngày:** 2026-12-23 · **Trạng thái:** Chấp nhận (Nhat yêu cầu)
- **Bối cảnh:** Nhat muốn mèo trắng có sẵn trong app từ lần mở đầu, nhưng việc phát triển, cập nhật, chỉnh sửa vẫn nằm ở thư mục plugin và không ảnh hưởng code engine. Trước đó spec mục 11 chỉ dự kiến một plugin có sẵn là Tuyết / mưa.
- **Quyết định:**
  1. Plugin có sẵn nằm ở `plugins/builtin/<tên>/`, theo đúng hợp đồng plugin và sandbox như plugin của người ngoài, không có đặc quyền.
  2. App không biết tên plugin nào: quét cả thư mục, đọc `builtin.json` để biết plugin nào có trên cảnh ở lần mở đầu. Máy kiểm bằng luật `engine-knows-no-plugin` và `plugin-standalone`.
  3. Nguồn mới `PluginSource::Builtin`, chạy thẳng từ thư mục app, không chép vào dữ liệu người dùng. Không gỡ được, chỉ tắt hoặc bỏ khỏi cảnh.
  4. Cùng id: thư mục dev hơn bản có sẵn; bản zip chỉ hơn khi version cao hơn. Nhờ vậy cập nhật được riêng một plugin mà không ra bản app mới, và bản app mới tự mang bản mới. Gỡ bản zip thì quay về bản có sẵn.
  5. Chỉ thêm vào cảnh khi app chưa từng có dữ liệu (dữ liệu hỏng cũng tính là đã có). Người dùng bỏ khỏi cảnh rồi thì không tự quay lại.
  6. Plugin hỏng hay thiếu thì app bỏ qua, ghi log và vẫn chạy.
- **Bổ sung 2026-12-23 (Nhat quyết định):** lần mở đầu taskbar để trống; plugin nào chạy là do người dùng tự bật trong cài đặt. Mèo vẫn đi kèm app và có trong danh sách plugin. `firstRun` để rỗng, cơ chế vẫn giữ, đổi lại chỉ cần sửa `builtin.json`.
- **Bổ sung 2026-12-25 (Nhat quyết định):** plugin bên thứ ba viết trong repo nằm ở `plugins/external/`, không vào bộ cài và không ghi vào spec; cài bằng zip. Cùng luật tách khỏi engine, máy kiểm như `builtin/`. Đầu tiên là thú nuôi ảo.
- **Đã cân nhắc:** cài plugin có sẵn vào thư mục dữ liệu lúc khởi động (bỏ vì phải đồng bộ hai bản và phân biệt "đã gỡ"); tách repo riêng cho plugin (để sau, khi có nhiều plugin; cấu trúc này chuyển đi được).
- **Hệ quả:** id của mèo đổi từ `dev.meo-trang` sang `builtin.white-cat`; bản thử cũ phải thêm lại. Tuyết / mưa vẫn trong kế hoạch, thêm vào chỉ cần đặt thư mục.
