# Taskbar Decor — Design (v2: nền tảng plugin)

_Ngày: 2026-12-18 · Trạng thái: chờ duyệt · Thay thế bản v1 cùng ngày_

## 1. Ý tưởng và lý do

Một app desktop cho Windows, đặt các hình động trang trí lên thanh taskbar. Hình có thể tràn lên trên mép taskbar và phản ứng với chuột, giờ, âm thanh, độ sáng.

Bản thân app là **một nơi để chạy plugin**, giống Wallpaper Engine với web wallpaper. Mọi decor đều là plugin, kể cả những decor đi kèm app. Mục tiêu sản phẩm là **cho người dùng tùy biến nhiều nhất có thể**:

- Tương tác: decor phản ứng khi rê chuột, ví dụ tuyết hoặc mưa đổi quán tính, mắt nhìn theo con trỏ. Ngoài ra có thể click hoặc kéo trực tiếp vào decor, ví dụ véo mặt; tính năng này bật/tắt được (5.2a).
- Đồ của chính mình: tên, câu quote, ảnh bản thân, áp vào các mẫu animation (mặt bị véo, ảnh chạy qua lại với tốc độ tự chỉnh).
- Plugin của người khác: tải về và dùng. Ví dụ tranh anime đổi sáng/chiều theo đồng hồ máy, sóng nhạc theo âm lượng, vampire hiện mờ khi đổi độ sáng, cặp mắt nhìn theo chuột.

Người viết plugin là người biết code. Giai đoạn đầu, Nhat tự viết plugin, đồng thời tìm người viết plugin và chia sẻ trong nhóm bạn bè. Vì vậy **bộ khung plugin (API, manifest, quy tắc) phải ổn định và đầy đủ từ đầu**: đây là phần quan trọng nhất của dự án.

Nói gọn, dự án này là **một công cụ chạy và quản lý plugin**. Mọi người chia sẻ plugin cho nhau bằng nhiều cách khác nhau, thường là gửi file (Drive, Discord, Zalo…), rồi import vào app và dùng trên máy của mình.

## 2. Mục tiêu / Không làm / Thất bại nếu

**Mục tiêu**
- Host chạy được nhiều plugin cùng lúc trên taskbar, mỗi plugin là một instance có vị trí và cài đặt riêng.
- Bộ khung plugin rõ ràng: manifest, các tín hiệu, các tùy chỉnh do plugin tự khai báo, quyền, vòng đời, API có đánh số phiên bản.
- App tự sinh màn hình cài đặt từ các tùy chỉnh mà plugin khai báo.
- Tín hiệu cấp cho plugin: chuột, giờ, âm thanh, độ sáng, hình học taskbar, trạng thái hệ thống.
- Click/kéo trực tiếp vào decor, bật/tắt được ở mức toàn app và từng instance (5.2a).
- Có chế độ dành cho người viết plugin: nạp plugin từ thư mục, tự tải lại khi sửa code, mở được devtools.
- Bộ khung plugin được chốt thành một tài liệu riêng (`2026-12-18-plugin-api-spec.md`), dùng chung cho dự án host và session viết plugin (xem 5.8).
- Plugin có sẵn: Tuyết / mưa _(Nhat quyết định)_ và Mèo trắng _(Nhat quyết định 2026-12-23, ADR 0009)_.
- Chia sẻ plugin bằng file zip, khi cài thì hiện rõ các quyền plugin xin.
- Decor được tràn lên trên mép taskbar, có cài đặt cho phần này.

**Không làm (dự án này)**
- Chợ plugin hay nơi chia sẻ online. App chỉ chạy và quản lý plugin; việc chia sẻ diễn ra bên ngoài app (thường là gửi file), sau đó người dùng import vào và dùng trên máy.
- Plugin native (DLL, Rust).
- Công cụ tạo plugin không cần code.
- Nhiều màn hình; taskbar ở cạnh trái, phải hoặc trên.
- Tự động cập nhật app.

**Thất bại nếu (dù về mặt kỹ thuật vẫn chạy)**
- Decor che mất hoặc làm trượt click vào taskbar. Ngoại lệ duy nhất: phần hình của một decor tương tác đang bật thì nhận click thay cho taskbar, và phải chỉ đúng phần hình đó (5.2a).
- Một plugin lỗi hoặc bị treo kéo sập cả app hay các plugin khác.
- Plugin đọc được file hay truy cập được mạng mà người dùng không hề biết.
- Người viết plugin phải hỏi lại Nhat mới làm được một plugin đơn giản, tức là tài liệu và bộ khung chưa đủ.
- App nặng thấy rõ khi chỉ bật vài plugin; decor hiện đè lên game hoặc video toàn màn hình; bị antivirus gắn cờ.

## 3. Ràng buộc

- Windows 10/11, taskbar ở cạnh dưới màn hình chính.
- Stack: Tauri + React, giống Bình Dân Manager (_lựa chọn của Claude_).
- Không chạm vào tiến trình explorer.exe.
- Phát hành bằng bộ cài trên GitHub Releases (_lựa chọn của Claude_).

## 4. Các hướng đã cân nhắc

**Gộp hay tách khỏi Bình Dân Manager**: chọn **app riêng** _(Nhat chọn)_. Lý do loại hướng gộp: BDM là app quản lý game, decor buộc BDM phải chạy nền 24/7, và lỗi ở phần overlay có thể kéo sập tính năng đổi tài khoản.

**Cách hiển thị**: chọn **cửa sổ overlay trong suốt, click xuyên qua, luôn nằm trên cùng**. Đã loại hai hướng: inject vào explorer.exe (dễ vỡ, dễ bị antivirus gắn cờ) và icon động ở khay hệ thống (quá nhỏ).

**Kiến trúc plugin**:

| Hướng | Ưu | Nhược | Kết quả |
|---|---|---|---|
| **A. Plugin là gói web (HTML/JS) chạy trong iframe cách ly; host cấp tín hiệu, plugin tự vẽ** | Người viết dùng ngay kiến thức web, bộ khung gọn; mô hình đã được kiểm chứng (web wallpaper của Wallpaper Engine, sandbox của Figma, quyền của Chrome) | Mỗi plugin tốn thêm RAM, bật nhiều cùng lúc thì nặng | **Đã chọn** _(Nhat chọn)_ |
| B. Plugin là JS chạy trên một sân khấu vẽ chung của host | Nhẹ, host kiểm soát hết | Phải xây cả bộ hàm vẽ trước khi ai đó viết được plugin; người viết bị bó buộc | Loại |
| C. Plugin native | Mạnh nhất | Chạy code native của người lạ, quá rủi ro | Loại |

Học từ Rainmeter: plugin **đăng ký nghe** những tín hiệu nó cần, và host chỉ đo những tín hiệu đang có plugin nghe.

## 5. Thiết kế

### 5.1 Các phần của app

1. **Overlay window**: cửa sổ Tauri không viền, nền trong suốt, luôn trên cùng, không hiện trong Alt+Tab, bỏ qua mọi sự kiện chuột. Cửa sổ phủ vùng taskbar cộng thêm phần tràn phía trên. Bên trong có một trang "host" chứa các iframe plugin.
2. **Settings window**: quản lý cảnh, quản lý plugin, cài đặt chung, chế độ dev. Đóng cửa sổ thì hủy hẳn webview.
3. **Tray icon**: Bật/Tắt decor · Đổi cảnh (submenu) · Mở cài đặt · Thoát.
4. **Backend (Rust)**: đo tín hiệu, theo dõi trạng thái hệ thống, quản lý plugin trên ổ đĩa.

### 5.2 Hành vi của overlay

- **Vị trí taskbar**: lấy qua `SHAppBarMessage(ABM_GETTASKBARPOS)`, tính lại khi đổi độ phân giải, DPI hoặc màn hình chính.
- **Taskbar tự ẩn** (`ABM_GETSTATE`): decor ẩn theo taskbar.
- **App toàn màn hình** (`SHQueryUserNotificationState`, kết hợp kiểm tra cửa sổ đang focus): ẩn decor và gửi `pause` cho mọi plugin.
- **Giữ ở trên cùng**: đặt lại `HWND_TOPMOST` mỗi khi foreground đổi, dùng `SetWinEventHook(EVENT_SYSTEM_FOREGROUND)`. Taskbar là owner của overlay để overlay không bị che khi mở Start hay Search (ADR 0012).
- **Chạy pin**: tùy chọn "tạm dừng khi dùng pin", mặc định bật.
- **Tràn lên trên mép taskbar** (cài đặt chung):
  - *Tự động* (mặc định): khi có cửa sổ chạm sát mép taskbar thì cắt decor gọn trong taskbar, khi phía trên trống thì cho tràn. Chuyển giữa hai trạng thái bằng hiệu ứng mờ dần khoảng 200 ms.
  - *Luôn tràn* · *Luôn cắt gọn*.
  - Độ cao tràn tối đa mặc định bằng 1,5 lần chiều cao taskbar, chỉnh được tới khoảng 3 lần (_lựa chọn của Claude_).

### 5.2a Click/kéo vào decor (bật/tắt được) _(Nhat yêu cầu)_

Mặc định overlay để chuột đi xuyên qua. Muốn click hoặc kéo được vào decor mà không chặn taskbar xung quanh, app dùng **vùng nhận click**:

- Plugin khai báo `"interactive": true` trong manifest. Khi cài, app hiện quyền "Nhận click và kéo chuột".
- Plugin tự báo các hình chữ nhật đang có hình của nó qua `decor.setHitRegions([...])`, và cập nhật khi hình di chuyển (ví dụ con mèo đang đi).
- Backend vốn đã theo dõi vị trí chuột. Khi chuột nằm trong vùng nhận click của một instance tương tác đang bật, app tạm tắt chế độ click xuyên của overlay, và chỉ iframe của instance đó (instance nằm trên cùng tại điểm chuột) nhận `pointer-events`. Chuột ra khỏi vùng thì bật lại click xuyên.
- Đang giữ chuột (kéo) thì app giữ nguyên trạng thái bắt chuột cho tới khi nhả, kể cả khi chuột đã ra ngoài vùng.
- Plugin nhận sự kiện DOM bình thường (`pointerdown`, `pointermove`, `click`, `wheel`…). Plugin **không nhận phím**, và overlay không giành focus của cửa sổ đang dùng (`WS_EX_NOACTIVATE`).
- **Bật/tắt**: một công tắc chung "Cho phép click vào decor" trong cài đặt chung, kèm công tắc riêng cho từng instance của plugin tương tác. Mặc định cả hai đều bật (_lựa chọn của Claude_; đổi mặc định thành tắt nếu muốn an toàn hơn). Tray có mục bật/tắt nhanh.
- Đánh đổi: phần hình decor tương tác nằm đè lên icon taskbar sẽ chặn click vào icon đó. Người dùng xử lý bằng cách đặt decor vào chỗ trống, hoặc tắt tương tác cho instance đó.

### 5.3 Cảnh và instance

- **Cảnh** là danh sách các instance plugin đang chạy cùng lúc. Người dùng lưu được nhiều cảnh và đổi nhanh từ tray (_lựa chọn của Claude_).
- **Instance** là một plugin cộng với bộ cài đặt riêng của nó. Một plugin có thể có nhiều instance, ví dụ hai con mèo với hai ảnh khác nhau.
- Mỗi instance có:
  - **Bố cục**: `full` (phủ toàn overlay) hoặc `region` (một đoạn từ x đến x theo %, kèm chiều cao). Plugin khai báo bố cục mặc định, người dùng chỉnh được.
  - **Thứ tự lớp**: thứ tự trong danh sách, kéo thả để đổi.
  - Độ mờ chung, bật/tắt riêng từng instance.
- Mặc định giới hạn 8 instance chạy cùng lúc, và app cảnh báo khi vượt (_lựa chọn của Claude_).

### 5.4 Bộ khung plugin

**Cấu trúc gói**
```
my-plugin/
  manifest.json
  index.html        # điểm vào, chạy trong iframe
  ...               # JS, CSS, ảnh tùy ý
```
Khi chia sẻ, gói được nén thành file `.zip` (đổi đuôi riêng là tùy người làm).

**manifest.json**
```json
{
  "id": "nhat.pixel-cat",
  "name": "Pixel Cat",
  "version": "1.0.0",
  "apiVersion": 1,
  "author": "Nhat",
  "description": "Mèo đi dạo trên taskbar",
  "entry": "index.html",
  "layout": { "default": "region", "minHeightRatio": 1, "wantsOverflow": true },
  "signals": ["cursor", "time"],
  "permissions": [],
  "settings": [
    { "key": "image", "type": "image", "label": "Ảnh", "default": "cat.png" },
    { "key": "speed", "type": "range", "label": "Tốc độ", "min": 1, "max": 10, "default": 4 },
    { "key": "quote", "type": "text", "label": "Câu quote", "default": "" }
  ]
}
```

**Các loại tùy chỉnh** (app tự sinh control tương ứng): `text`, `textarea`, `number`, `range`, `boolean`, `select`, `color`, `image` (người dùng chọn ảnh; host copy ảnh vào thư mục dữ liệu của instance rồi đưa URL cho plugin), `font` (danh sách font hệ thống). Mỗi tùy chỉnh có `label`, `default`, và có thể có `description`. Riêng `label` có thể là chuỗi, hoặc object chứa bản dịch `{ "vi": ..., "en": ... }`.

**Tín hiệu — bộ đầu tiên** (plugin chỉ nhận những tín hiệu đã khai báo; bộ này sẽ còn mở rộng, xem "Kiến trúc mở rộng" bên dưới):

| Tín hiệu | Nội dung | Tần suất |
|---|---|---|
| `cursor` | vị trí chuột trong hệ tọa độ của instance (có thể nằm ngoài vùng), vận tốc, chuột có đang trong vùng instance không | ~60 Hz, chỉ khi chuột di chuyển |
| `time` | giờ địa phương, ngày, múi giờ | mỗi giây và khi đổi phút |
| `audio` | mức âm lượng đang phát (0–1) và phổ tần (ví dụ 32 dải) | ~30–60 Hz, chỉ khi có âm thanh |
| `brightness` | độ sáng màn hình (0–100) và sự kiện thay đổi; kèm cờ `supported` (thường không có với màn hình rời) | khi thay đổi |
| `system` | chế độ sáng/tối, màu accent, đang dùng pin không | khi thay đổi |

Plugin luôn nhận thêm: **hình học** (kích thước instance, chiều cao taskbar, phần tràn đang được phép), **vòng đời** (`init`, `pause`, `resume`, `settingsChanged`, `destroy`).

**Kiến trúc mở rộng** _(Nhat yêu cầu: số tín hiệu sẽ còn tăng nhiều, nên giữ kiến trúc mở rộng được cho toàn bộ app)_

- **Mỗi tín hiệu là một provider** ở backend, đăng ký vào **một registry duy nhất**. Provider tự mô tả mình bằng descriptor: tên, nhãn quyền (vi/en) hiện khi cài plugin, tần suất tối đa. Kiểm tra manifest, overlay, router, màn hình cài plugin, host giả… đều đọc danh sách tín hiệu từ registry, không ai được hardcode. **Thêm một tín hiệu mới = viết một provider rồi đăng ký nó**, ngoài ra không phải sửa chỗ nào khác trong app.
- **Đặt tên**: chữ thường. Được dùng namespace có dấu chấm cho nhóm tín hiệu, ví dụ `media.nowPlaying`, `sys.cpu`.
- **Giữ tương thích trong cùng `apiVersion`**: được thêm tín hiệu mới, được thêm trường mới vào payload. Không được đổi tên, xóa hay đổi ý nghĩa một trường đã có; muốn làm vậy thì phải lên `apiVersion` 2.
- **Plugin trên app cũ hơn**: `signals` là những tín hiệu bắt buộc, còn `optionalSignals` là những tín hiệu "có thì tốt". App thiếu tín hiệu bắt buộc thì chặn cài và báo "cần cập nhật app". Tín hiệu tùy chọn mà app chưa có thì bỏ qua. `init` báo cho plugin biết danh sách tín hiệu thực sự được cấp.
- **Áp dụng cùng nguyên tắc cho các phần khác có thể mở rộng**: loại tùy chỉnh (UI dùng registry `type → control`), loại bố cục, loại quyền. Gặp loại tùy chỉnh mà app chưa biết thì app không từ chối cả plugin: nó hiện dòng "app chưa hỗ trợ tùy chỉnh này" và dùng giá trị `default`.
- Ví dụ tín hiệu có thể thêm sau (chưa làm): bài nhạc đang phát, CPU/RAM, cửa sổ đang focus, thông báo, mạng.

**SDK**: một file JS nhỏ kèm khai báo TypeScript, bọc phần `postMessage`.
```js
import { decor } from "taskbar-decor-sdk";
decor.on("init", ({ settings, size, taskbar }) => { ... });
decor.on("cursor", ({ x, y, vx, vy, inside }) => { ... });
decor.on("settingsChanged", (settings) => { ... });
decor.on("pause", () => { ... });
await decor.storage.set("count", 3);   // lưu trữ key-value riêng cho từng instance
```
Kèm theo là một **repo mẫu** (template plugin) và **tài liệu bộ khung**. Tài liệu là sản phẩm chính, không phải phụ.

**Đánh số phiên bản**: `apiVersion` là số nguyên. Host hỗ trợ phiên bản hiện tại và phiên bản liền trước. Plugin yêu cầu phiên bản cao hơn mức host hỗ trợ thì bị từ chối kèm thông báo "cần cập nhật app".

### 5.5 Cách ly và quyền

- Mỗi instance chạy trong một `iframe sandbox="allow-scripts"` (không có `allow-same-origin`). File của plugin được phục vụ qua một custom protocol của Tauri, mỗi plugin một gốc riêng.
- Plugin **không có** Tauri IPC, không đọc file, không đọc ổ đĩa. Mọi giao tiếp đều qua `postMessage` với host. Host kiểm tra nguồn và định dạng từng tin nhắn.
- CSP mặc định chặn mọi kết nối mạng.
- **Quyền** plugin có thể xin:
  - `network: ["api.example.com"]`: chỉ được gọi tới những domain đã khai báo.
  - `audio`, `brightness`, `cursor` cũng tính là quyền. Khi cài, app hiện rõ "plugin này đọc vị trí chuột / âm thanh đang phát".
- Màn hình cài đặt plugin hiện tên, tác giả, phiên bản và danh sách quyền. Người dùng bấm "Cài" mới cài.
- **Watchdog**: host ping từng iframe định kỳ. Instance không phản hồi (vòng lặp vô hạn) hoặc lỗi liên tục thì bị gỡ khỏi overlay và đánh dấu lỗi trong cài đặt. Các instance khác vẫn chạy bình thường.

### 5.6 Vòng đời và hiệu năng

- Khi decor ẩn (toàn màn hình, taskbar tự ẩn, chạy pin, tắt), host gửi `pause` và ẩn hẳn các iframe để Chromium dừng `requestAnimationFrame`. Khi hiện lại thì gửi `resume`.
- Host chỉ đo những tín hiệu đang có ít nhất một instance nghe. Ví dụ không có plugin nào nghe âm thanh thì không mở phần đọc âm thanh.
- Mục tiêu: chỉ host và một plugin đơn giản thì CPU dưới 2% và RAM dưới khoảng 120 MB. Mỗi plugin thêm vào tốn thêm một khoản tùy plugin. Màn hình cài đặt hiện cảnh báo nếu một instance chiếm CPU cao kéo dài (_lựa chọn của Claude_; chỉ làm nếu đo được với chi phí thấp).

### 5.7 Màn hình cài đặt

```
┌ Taskbar Decor ─────────────────────────────────────────────┐
│ [Cảnh] [Plugin] [Cài đặt chung] [Dev]                      │
│ Cảnh: [Mùa đông ▾] [+ Cảnh mới]                            │
│ ┌──────────────────────────┐ ┌────────────────────────────┐│
│ │ ≡ Tuyết rơi        (full)│ │ Mèo của tôi                ││
│ │ ≡ Mèo của tôi   10%–40%  │ │ Ảnh: [cat.png] [Đổi]       ││
│ │ ≡ Quote          70%–90% │ │ Tốc độ ──●──               ││
│ │ [+ Thêm từ plugin]       │ │ Quote: [Code xong đi ngủ]  ││
│ └──────────────────────────┘ │ Bố cục: (•)vùng ( )toàn bộ ││
│                              │ Từ ──●── Đến ────●──       ││
│                              └────────────────────────────┘│
└────────────────────────────────────────────────────────────┘
```
- Mọi thay đổi áp dụng **trực tiếp lên taskbar thật**, không cần khung xem trước riêng (_lựa chọn của Claude_). Khi đang chỉnh một instance, overlay hiện viền mờ bao quanh vùng của instance đó.
- Tab **Plugin**: danh sách plugin đã cài, quyền của từng plugin, nút import file zip, nút gỡ, nút export.
- Tab **Dev**: "Nạp plugin từ thư mục" (theo dõi thay đổi và tự tải lại), "Mở devtools của overlay", log `console` của từng instance.

### 5.8 Plugin có sẵn — viết ở session riêng _(Nhat quyết định)_

_(Bổ sung 2026-12-23)_ Mèo trắng là plugin có sẵn thứ hai, code ở `plugins/builtin/white-cat/`, đi kèm bộ cài; xem ADR 0009. Phần dưới nói về Tuyết / mưa.

_(Bổ sung 2026-12-24)_ Tuyết rơi cũng viết trong repo app (`plugins/builtin/weather-fall/`), đọng ở đáy taskbar; mưa làm sau. Spec mục 11 là bản đúng, phần dưới giữ lại làm bối cảnh.

Plugin có sẵn viết ở session riêng: **Tuyết / mưa** (chọn kiểu, mật độ, độ dạt theo chuột, màu, đọng trên mép). Chi tiết ở mục 11 của `2026-12-18-plugin-api-spec.md`. Plugin này **không nằm trong phạm vi dự án host**: nó được viết trước, ở một session riêng, rồi import vào app bằng đường import zip thông thường (5.9). Từ đó có ba hệ quả:

- **Bộ khung phải được chốt trước khi viết dòng code nào.** Nguồn chuẩn duy nhất là `2026-12-18-plugin-api-spec.md`, cả host và plugin đều làm theo tài liệu này. Muốn đổi bộ khung thì phải sửa tài liệu trước, rồi cả hai bên làm theo.
- **Session plugin cần một host giả để chạy thử**, vì lúc đó app chưa có. Host giả là một trang web: nạp plugin vào iframe cách ly, tự sinh form cài đặt từ manifest, giả lập các tín hiệu (chuột lấy từ chuột thật trên trang, giờ chỉnh được, âm thanh từ micro hoặc từ một file nhạc, thanh trượt độ sáng). Phần này thuộc session plugin, đi kèm SDK.
- **Phủ phần còn lại của bộ khung bằng plugin debug.** Tuyết / mưa chỉ dùng `cursor` và vài loại tùy chỉnh. Vì vậy dự án host viết một plugin "debug" khai báo **đủ mọi tín hiệu và mọi loại tùy chỉnh**, có cả `interactive` và `storage`, và hiện ra mọi thứ nó nhận được. Plugin debug là bài kiểm tra chính của bộ khung, và host giả cũng phải chạy được nó. Khi host xong thì import Tuyết / mưa vào để kiểm tra lần cuối.

### 5.9 Chia sẻ

- **Export**: một instance hoặc một plugin xuất ra file zip. Export instance là gói plugin cộng với cài đặt hiện tại của instance đó.
- **Import**: chọn file hoặc kéo thả. App hiện thông tin và quyền, người dùng bấm "Cài".
- Import một plugin có cùng `id` nhưng `version` cao hơn thì tính là cập nhật, giữ nguyên các instance đang dùng.
- Dữ liệu lưu tại `%APPDATA%/<tên app>/`: thư mục `plugins/`, `instances/` (ảnh người dùng chọn), và `scenes.json`.

## 6. Những phần đã chốt (Nhat quyết định)

- App riêng, không gộp vào Bình Dân Manager.
- Mục tiêu là tùy biến tối đa: tương tác chuột; đồ của chính mình (tên, quote, ảnh) cùng các mẫu animation; plugin từ người khác phản ứng theo giờ, âm thanh, độ sáng, chuột.
- Kiến trúc A: plugin là gói web chạy trong iframe cách ly, gần với mô hình Wallpaper Engine. App là nơi để dùng plugin, và Nhat sẽ tự viết thêm plugin cho mình.
- Người viết plugin là người biết code. Giai đoạn đầu chia sẻ trong nhóm bạn bè. App là công cụ chạy và quản lý plugin; chia sẻ bằng gửi file rồi import vào app.
- Phần tràn lên trên mép taskbar là một cài đặt của người dùng.
- Click/kéo trực tiếp vào decor là một tính năng bật/tắt được.
- Bộ plugin có sẵn được viết ở một session riêng, trước, rồi import vào app.
- Kết quả hiển thị trên taskbar như bản mô phỏng đã duyệt (mèo đi dạo, tuyết, xe chạy ngang, mèo ngồi cạnh khay, tràn lên mép).

## 7. Để cho người làm quyết định

- Tên app, icon, đuôi file plugin.
- Cách đọc âm thanh (WASAPI loopback) và độ sáng (WMI) trong Rust.
- Cách lưu settings và scenes.
- Chi tiết UI và style của cửa sổ cài đặt.
- Thư viện vẽ dùng trong các plugin có sẵn (canvas thuần, PixiJS…).
