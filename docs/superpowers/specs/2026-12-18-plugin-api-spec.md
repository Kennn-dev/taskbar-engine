# Taskbar Decor — Plugin API v1 (bản đặc tả)

_Ngày: 2026-12-18 · apiVersion: 1 · Trạng thái: chờ duyệt_

Đây là **nguồn chuẩn duy nhất** cho bộ khung plugin, dùng chung cho hai bên:
- **dự án host** (app Tauri chạy plugin), và
- **session viết plugin** (plugin Tuyết / mưa, cùng SDK và host giả).

Muốn đổi bất cứ điều gì ở đây thì sửa tài liệu này trước, rồi cả hai bên làm theo. Bối cảnh xem trong `2026-12-18-taskbar-decor-design.md`.

---

## 1. Plugin là gì

Một plugin là **một trang web tĩnh** (HTML/JS/CSS và tài nguyên đi kèm). Host nạp plugin vào một iframe cách ly nằm trên taskbar. Plugin tự vẽ theo cách nó muốn (canvas, DOM, PixiJS, Lottie…) và nhận dữ liệu từ host qua `postMessage`. Phần `postMessage` được SDK bọc lại.

Mỗi lần plugin được thêm vào một cảnh thì tạo ra một **instance**. Một plugin có thể có nhiều instance, mỗi instance có cài đặt riêng và lưu trữ riêng.

## 2. Cấu trúc gói

```
<plugin>/
  manifest.json     # bắt buộc
  index.html        # điểm vào (tên do manifest.entry quy định)
  ...               # JS, CSS, ảnh, font — tất cả phải nằm trong gói
```
- Chia sẻ dưới dạng **file zip**, trong đó `manifest.json` nằm ở gốc zip.
- **Mọi thư viện phải đóng gói sẵn trong plugin.** Không được tải từ CDN, vì mạng bị chặn mặc định (mục 7).
- Kích thước gói tối đa 50 MB.
- **Tên dành riêng ở gốc gói:** `instance.json` và thư mục `instance-files/`. Host dùng hai tên này khi người dùng "Chia sẻ…" một instance (gửi kèm cấu hình và ảnh của họ). Plugin không được tự đặt file hay thư mục trùng hai tên này (không phân biệt hoa thường): khi xuất gói, host bỏ chúng đi và thay bằng cấu hình chia sẻ (nếu có).
- **File bị bỏ khi xuất gói:** file hay thư mục ẩn (tên bắt đầu bằng `.`, ví dụ `.env`, `.git`), thư mục `node_modules`, và mọi file `.zip`. Plugin cần thư viện thì đóng gói sẵn thành file thường (ví dụ `lib/three.min.js`).
- **Giới hạn khác:** `manifest.json` tối đa 1 MB; `instance.json` tối đa 1 MB; mọi giá trị chuỗi của tùy chỉnh tối đa 32 000 ký tự (kể cả khi không khai `maxLength`); `default` của loại tùy chỉnh host chưa hỗ trợ lồng tối đa 32 tầng.

## 3. manifest.json

```json
{
  "id": "nhat.snowfall",
  "name": { "vi": "Tuyết rơi", "en": "Snowfall" },
  "version": "1.0.0",
  "apiVersion": 1,
  "author": "Nhat",
  "description": { "vi": "Tuyết rơi, dạt theo chuột", "en": "Snow that drifts with your cursor" },
  "entry": "index.html",
  "icon": "icon.png",
  "layout": {
    "default": "full",
    "allowed": ["full", "region"],
    "defaultRegion": { "from": 0.1, "to": 0.4 },
    "wantsOverflow": true
  },
  "signals": ["cursor"],
  "permissions": { "network": [] },
  "settings": [ ... ]
}
```

| Trường | Bắt buộc | Ý nghĩa |
|---|---|---|
| `id` | có | Định danh duy nhất, dạng `tácgiả.tên`, chỉ gồm `a-z 0-9 . -` |
| `name`, `description` | `name` có | Một chuỗi, hoặc object `{ vi, en }` |
| `version` | có | semver. Import cùng `id` với version cao hơn thì tính là cập nhật |
| `apiVersion` | có | Hiện tại là `1` |
| `entry` | có | Đường dẫn tương đối tới file HTML |
| `icon` | không | PNG vuông, nên dùng 128 px |
| `layout.default` | có | `full`: phủ toàn bộ overlay · `region`: một đoạn ngang |
| `layout.allowed` | không | Những kiểu bố cục người dùng được chọn. Mặc định chỉ có `[default]` |
| `layout.defaultRegion` | không | `from`/`to` theo tỉ lệ 0–1 chiều ngang taskbar |
| `layout.wantsOverflow` | không | `true` nếu plugin có vẽ phần tràn lên trên mép taskbar |
| `interactive` | không | `true` nếu plugin muốn nhận click/kéo (mục 7a). Tính là một quyền |
| `signals` | không | Những tín hiệu **bắt buộc** (mục 5). Mỗi tín hiệu cũng tính là một quyền. App chưa có tín hiệu bắt buộc nào thì chặn cài |
| `optionalSignals` | không | Những tín hiệu "có thì dùng". App chưa có thì bỏ qua (mục 5.1) |
| `capabilities` | không | Những hành động **bắt buộc** plugin nhờ host làm (mục 7b). Mỗi hành động là một quyền. App chưa có thì chặn cài và báo "cần cập nhật app" |
| `optionalCapabilities` | không | Những hành động "có thì dùng". App chưa có thì bỏ qua |
| `permissions.network` | không | Danh sách domain được gọi tới, ví dụ `["api.open-meteo.com"]` |
| `settings` | không | Các tùy chỉnh (mục 4) |

Hành động ở mục 7b đều cần `interactive: true`; khai báo mà thiếu nó thì manifest không hợp lệ (trường `interactive`).

## 4. Các tùy chỉnh (settings)

Host đọc mảng `settings` và tự sinh form cài đặt. Mỗi phần tử có dạng:
```json
{ "key": "speed", "type": "range", "label": { "vi": "Tốc độ", "en": "Speed" },
  "default": 4, "min": 1, "max": 10, "step": 1, "description": "..." }
```

| `type` | Giá trị plugin nhận | Thuộc tính thêm |
|---|---|---|
| `text` | string | `maxLength`, `placeholder` |
| `textarea` | string | `maxLength` |
| `number` | number | `min`, `max`, `step` |
| `range` | number | `min`, `max`, `step` (bắt buộc) |
| `boolean` | boolean | |
| `select` | string | `options: [{ "value", "label" }]` |
| `color` | string `#rrggbb` hoặc `#rrggbbaa` | |
| `image` | string URL plugin dùng được ngay trong `<img>`/canvas | `default` là đường dẫn tương đối trong gói |
| `font` | string tên font family có trên máy | |

- `key` là duy nhất trong plugin. `default` là bắt buộc, trừ `image` (có thể để trống).
- Khi đổi cài đặt, plugin nhận `settingsChanged` **ngay lập tức** và phải cập nhật mà không cần tải lại trang.
- Danh sách `type` cũng có thể mở rộng. Gặp `type` mà app chưa biết thì app vẫn cài plugin, hiện dòng "app chưa hỗ trợ tùy chỉnh này" và luôn đưa cho plugin giá trị `default`. Vì vậy, với loại tùy chỉnh mới, `default` là bắt buộc.
- Với `image`, host copy file người dùng chọn vào thư mục dữ liệu của instance. Plugin không bao giờ thấy đường dẫn trên ổ đĩa.

## 5. Tín hiệu

Plugin chỉ nhận những tín hiệu đã khai báo trong `signals` hoặc `optionalSignals`. Bảng dưới là **bộ đầu tiên**; danh sách này sẽ còn mở rộng (mục 5.1).

**Hệ tọa độ**: pixel CSS, gốc ở **góc trên-trái của instance**. Toạ độ chuột có thể âm hoặc vượt kích thước instance khi chuột nằm ngoài vùng.

| Tên | Payload | Khi nào gửi |
|---|---|---|
| `cursor` | `{ x, y, vx, vy, inside }` (`vx`/`vy`: px/giây; `inside`: chuột đang trong vùng instance) | Khi chuột di chuyển, tối đa ~60 Hz |
| `time` | `{ iso, hour, minute, second, weekday, timezone }` (giờ địa phương) | Mỗi giây |
| `audio` | `{ level, bands }` (`level` 0–1; `bands`: mảng 32 số 0–1, từ trầm đến cao) | ~30–60 Hz khi có âm thanh; một gói toàn 0 khi im lặng |
| `brightness` | `{ supported, value }` (`value` 0–100 hoặc `null`) | Khi bắt đầu và mỗi khi thay đổi |
| `system` | `{ theme: "light"\|"dark", accent: "#rrggbb", onBattery }` | Khi bắt đầu và mỗi khi thay đổi |
| `mic` | `{ supported, active, level }` (`active`: có app nào đang thu micro không; `level` 0–1: độ to, luôn 0 khi `active` là `false`) | Khi bắt đầu và mỗi khi thay đổi, tối đa ~25 Hz khi có người dùng micro |
| `media.nowPlaying` | `{ supported, status, title, artist, album, cover, position, duration, updatedAt, canToggle, canNext, canPrevious }` | Khi bắt đầu, và khi đổi bài, dừng, chạy tiếp, tua, có ảnh bìa |
| `sys.load` | `{ supported, cpu, memory }` (`cpu`, `memory`: 0–1) | Khi bắt đầu và mỗi khi thay đổi, tối đa 1 lần/giây |

Lưu ý cho người viết plugin: `brightness.supported` thường là `false` với màn hình rời. Plugin phải có cách xử lý khi đó, ví dụ ẩn đi hoặc dùng giá trị mặc định.

Lưu ý về `mic` (thêm 2026-12-23):
- Host **không mở micro và không thu âm**. Plugin chỉ biết có người đang dùng micro và độ to, không bao giờ nhận được âm thanh hay nội dung.
- `supported` là `false` khi máy không có micro hoặc host không đọc được; khi đó `active` là `false`, `level` là 0. Giá trị này đổi được lúc đang chạy (cắm, rút micro).
- `level` theo thang dB như `audio.level` (0 là −70 dB trở xuống, 1 là mức tối đa) và gồm cả tiếng ồn nền. Muốn bắt tiếng nói thì so với mức nền, đừng so với 0. Một số app giữ micro mở cả khi không ai nói, nên `active` không có nghĩa là đang có người nói.
- Bản app cũ chưa có tín hiệu này: khai báo trong `optionalSignals` nếu plugin vẫn chạy được khi thiếu nó.

Lưu ý về `media.nowPlaying`:
- `status` là `"playing"`, `"paused"` hoặc `"stopped"`. `"stopped"` gồm cả lúc không có app nào phát; khi đó mọi trường chữ, `cover`, `position`, `duration` là `null` và ba trường `can…` là `false`.
- `title`, `artist`, `album`: chuỗi hoặc `null`. Trình duyệt thường chỉ có `title`.
- `cover`: URL `data:` của ảnh bìa, dùng ngay trong `<img>` và canvas, hoặc `null`. Ảnh thường tới **sau** tên bài một chút, bằng một gói khác. Ảnh trên 1 MB bị bỏ.
- `position`, `duration`: giây, hoặc `null` khi app nhạc không cho biết. Host không gửi lại mỗi giây. Plugin tự tính: `position + (status === "playing" ? (Date.now() - updatedAt) / 1000 : 0)`. `updatedAt` là mili giây Unix.
- `canToggle`, `canNext`, `canPrevious`: app nhạc có nhận lệnh đó không.
- Host chỉ đọc thứ Windows hiện ở bảng điều khiển nhạc, không đọc file hay tài khoản nhạc.

Lưu ý về `sys.load`: `cpu` là phần trăm của **cả máy** (1 = mọi nhân đều bận), không phải của một nhân. Host không cho biết app nào đang chạy.

### 5.1 Quy tắc mở rộng tín hiệu

- **Tên**: chữ thường, có thể có namespace dạng `nhóm.tên` (ví dụ `media.nowPlaying`). Regex: `^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)*$`.
- **Trong cùng `apiVersion`**: được thêm tín hiệu mới, được thêm trường mới vào payload. Không đổi tên, không xóa, không đổi ý nghĩa trường đã có. Plugin phải **bỏ qua những trường nó không biết**.
- **Kiểm tra khi cài**: thiếu tín hiệu trong `signals` thì chặn cài và báo "cần cập nhật app". Thiếu tín hiệu trong `optionalSignals` thì vẫn cài.
- **Lúc chạy**: `init.signals` là danh sách tín hiệu thực sự được cấp. Plugin dùng danh sách này để biết tín hiệu tùy chọn nào đang có.
- Host giả và host thật lấy danh sách tín hiệu, nhãn quyền và tần suất từ cùng một **registry**. Không nơi nào được hardcode danh sách tín hiệu.

## 6. Hình học và vòng đời

**Hình học** được gửi kèm `init` và mỗi lần thay đổi qua sự kiện `resize`:
```ts
{
  width: number, height: number,   // kích thước instance (CSS px)
  taskbarTop: number,              // toạ độ y của mép trên taskbar trong instance
  taskbarHeight: number,
  overflowAllowed: boolean,        // hiện có được vẽ phía trên taskbarTop không
  dpr: number                      // devicePixelRatio
}
```
- Vùng `y < taskbarTop` là phần tràn. Khi `overflowAllowed = false`, host cắt bỏ phần này. Plugin không cần tự xử lý, nhưng có thể dùng thông tin này để bố trí lại hình.

**Vòng đời**:

| Sự kiện | Plugin phải làm gì |
|---|---|
| `init` `{ settings, geometry, locale, instanceId, signals, interactive }` | Dựng hình, sau đó SDK tự gửi `ready`. `signals`: các tín hiệu thực sự được cấp |
| `settingsChanged` `{ settings }` | Áp dụng ngay |
| `resize` `{ geometry }` | Vẽ lại theo kích thước mới |
| `pause` | **Dừng `requestAnimationFrame`, timer và audio**. Đây là bắt buộc |
| `resume` | Chạy tiếp |
| `destroy` | Dọn dẹp. Sau sự kiện này iframe sẽ bị gỡ |

- `init` có thêm `capabilities: string[]`: những hành động **đang dùng được ngay lúc này**.
- Sự kiện mới `capabilitiesChanged` `{ capabilities }`: danh sách đó vừa đổi (người dùng tắt tiếng, tắt tương tác…). Plugin nên ẩn hoặc làm mờ phần không dùng được.

## 7. Cách ly và quyền (người viết plugin cần biết)

- Plugin chạy trong `iframe sandbox="allow-scripts"`, có origin riêng và **không có** `allow-same-origin`. Vì vậy **không dùng được `localStorage`, `IndexedDB` hay cookie**. Muốn lưu dữ liệu thì dùng `decor.storage` hoặc `decor.storage.plugin` (mục 8).
- Không có quyền truy cập file, không có Tauri IPC, không mở được cửa sổ hay popup.
- **Mạng bị chặn**, trừ những domain khai báo trong `permissions.network`. Riêng file trong gói của chính plugin thì luôn đọc được bằng `fetch()` với đường dẫn tương đối (ví dụ `fetch("data.json")`, `WebAssembly.instantiateStreaming(fetch("x.wasm"))`). File của plugin khác thì không.
- **Không nhận phím.** Click và kéo chỉ nhận được khi plugin có `interactive: true`, và chỉ trong vùng nhận click (mục 7a). Plugin không khai báo `interactive` thì không bao giờ nhận sự kiện chuột từ DOM; muốn phản ứng theo chuột thì dùng tín hiệu `cursor`.
- **Không tự phát tiếng.** Muốn có tiếng thì dùng `audio.play` (mục 7b).
- Host ping plugin định kỳ và SDK tự trả lời. Plugin không phản hồi trong khoảng 5 giây (ví dụ do vòng lặp chặn luồng chính), hoặc ném lỗi chưa bắt quá 20 lần mỗi phút, thì host sẽ gỡ instance và đánh dấu lỗi.

## 7a. Click/kéo (plugin `interactive`)

- Plugin báo các vùng đang có hình của nó bằng `decor.setHitRegions(rects)`. Mỗi `rect = { x, y, w, h }`, tính theo toạ độ của instance. Tối đa 32 rect. Gửi `[]` nghĩa là không nhận click.
- Gọi lại hàm này mỗi khi hình di chuyển. Host chỉ áp dụng tối đa ~30 lần/giây, nên không cần gọi theo từng frame.
- Khi chuột nằm trong một vùng, và tương tác đang được bật (công tắc chung và công tắc của instance), iframe nhận **sự kiện DOM bình thường**: `pointerdown/move/up`, `click`, `dblclick`, `contextmenu`, `wheel`. Plugin có thể đặt `cursor` bằng CSS.
- Đang giữ nút chuột thì host tiếp tục chuyển sự kiện cho plugin tới khi nhả, kể cả khi chuột ra khỏi vùng.
- Khi người dùng tắt tương tác, plugin nhận `interactionChanged { enabled: false }`. Plugin nên ẩn những gợi ý kiểu "bấm vào tôi".
- Chỉ khai báo vùng đúng bằng phần hình. Vùng quá rộng sẽ chặn click vào taskbar bên dưới.

## 7b. Nhờ host làm việc

- Plugin gửi `request`, host trả đúng một `result` cùng `id`. Mọi hành động đi theo khuôn này:
  ```ts
  { td: 1, kind: "request", id: "r1", data: { name: "media.control", args: { action: "toggle" } } }
  { td: 1, kind: "result",  id: "r1", data: { ok: true, value?: any } }
  { td: 1, kind: "result",  id: "r1", data: { ok: false, code: string, message?: string } }
  ```
- `code`: `unsupported` (host không biết hành động này) · `denied` (chưa khai báo, người dùng đã tắt, hoặc không có tương tác gần đây) · `invalid` (`args` sai) · `rateLimited` (gọi quá dày) · `unavailable` (hiểu nhưng lúc này không làm được, ví dụ không có app nhạc nào) · `internal`. Danh sách này còn thêm; gặp mã lạ thì coi như thất bại.
- **Cần tương tác gần đây:** host chỉ nhận khi chuột đang ở trong vùng click của instance (mục 7a), hoặc vừa rời chưa quá 5 giây. Plugin tự khai vùng click, nên với plugin rộng cả thanh thì chuột đi ngang taskbar cũng tính là tương tác.
- Đang `pause` thì mọi yêu cầu bị từ chối (`denied`).
- Host cũ hơn bản này không trả lời `request`, và `init` không có `capabilities`. Plugin đọc `init.capabilities ?? []` trước khi gọi.

| Hành động | `args` | Kết quả |
|---|---|---|
| `media.control` | `{ action: "toggle" \| "play" \| "pause" \| "next" \| "previous" }` | `ok` khi app nhạc nhận lệnh. Trạng thái mới tới qua `media.nowPlaying` |
| `audio.play` | `{ samples, sampleRate, volume?, voice? }` | `ok` khi tiếng bắt đầu, `value: { duration }` (giây) |

`audio.play`:
- `samples`: `Float32Array` (một kênh) hoặc mảng 1–2 `Float32Array` cùng độ dài (trái, phải), giá trị −1…1. Tối đa **10 giây** mỗi tiếng.
- `sampleRate`: 8000–96000. `volume`: 0–1, mặc định 1.
- `voice`: chuỗi tối đa 64 ký tự. Tiếng mới cùng `voice` thay tiếng cũ (ví dụ gảy lại cùng một dây). Không có `voice` thì các tiếng chồng lên nhau, tối đa 16 tiếng mỗi instance; quá thì tiếng cũ nhất dừng.
- Tối đa 30 yêu cầu mỗi giây (tính chung mọi hành động của một instance), và 5 triệu mẫu âm thanh mỗi giây. Quá thì `rateLimited`. Lệnh `media.control` gửi khi lệnh trước chưa xong cũng vậy.
- Trình duyệt chỉ cho phát tiếng sau khi người dùng đã **bấm** vào một plugin ít nhất một lần từ lúc mở app. Trước đó (mới rê chuột) thì trả `unavailable`.
- Host dừng mọi tiếng khi `pause`, khi người dùng tắt tiếng, và khi gỡ instance.
- Tự dựng tiếng bằng JS, hoặc dùng `OfflineAudioContext` (tổng hợp, hay giải mã file mp3/ogg trong gói) rồi gửi kết quả. **Đừng phát thẳng** bằng `AudioContext` hay `<audio>`: host tắt tiếng những đường đó, trừ lúc đang có tiếng của `audio.play` thì có thể lọt ra; không trông vào đó được, và sau này host có thể chặn hẳn.

## 8. SDK

Gói `taskbar-decor-sdk`: một file ESM, kèm khai báo TypeScript và không phụ thuộc thư viện nào khác.

```ts
import { decor } from "taskbar-decor-sdk";

decor.on("init", ({ settings, geometry, locale, instanceId }) => {});
decor.on("settingsChanged", ({ settings }) => {});
decor.on("resize", ({ geometry }) => {});
decor.on("pause", () => {});
decor.on("resume", () => {});
decor.on("destroy", () => {});
decor.on("cursor" | "time" | "audio" | "brightness" | "system" | "mic", (data) => {});

await decor.storage.get(key);          // → giá trị JSON hoặc undefined
await decor.storage.set(key, value);   // giá trị JSON, tổng tối đa 1 MB mỗi instance
await decor.storage.remove(key);

await decor.storage.plugin.get(key);        // như trên, nhưng cả plugin dùng chung một bộ
await decor.storage.plugin.set(key, value); // tổng tối đa 1 MB mỗi plugin
await decor.storage.plugin.remove(key);

decor.log(...args);                    // hiện trong tab Dev của host

decor.setHitRegions([{ x, y, w, h }]); // chỉ có tác dụng khi interactive: true
decor.on("interactionChanged", ({ enabled }) => {});

decor.on("capabilitiesChanged", ({ capabilities }) => {});
await decor.request(name, args);   // → value; thất bại thì ném lỗi có `code`
```
- SDK tự gửi `ready` sau khi handler `init` chạy xong (kể cả khi handler là async), và tự trả lời ping.
- Lỗi chưa bắt được SDK tự báo về host.

**Hai chỗ lưu** _(chỗ thứ hai bổ sung 2026-12-25)_:

| | `decor.storage` | `decor.storage.plugin` |
|---|---|---|
| Của ai | Riêng từng instance | Mọi instance của cùng plugin (cùng `id`), ở mọi cảnh |
| Dung lượng | 1 MB mỗi instance | 1 MB mỗi plugin, tính riêng với chỗ kia |
| Mất khi nào | Gỡ instance khỏi cảnh, hoặc xóa cảnh chứa nó | App không tự xóa: gỡ instance, xóa cảnh, cập nhật hay gỡ plugin rồi cài lại đều còn. Chỉ mất khi plugin tự `remove` hoặc người dùng xóa dữ liệu của app |
| Hợp với | Vị trí, trạng thái của riêng một chỗ trên taskbar | Tiến trình không được mất, ví dụ bản lưu của game |

- Bản cài từ zip, bản thư mục dev và bản có sẵn cùng `id` dùng chung `decor.storage.plugin`. Plugin khác `id` không đọc được của nhau.
- Hai instance cùng ghi một key thì lần ghi sau thắng, và host không báo cho instance kia. Trước khi sửa nên đọc lại.
- Lưu ngay sau mỗi thay đổi. Lưu trong handler `destroy` không kịp: kênh tin nhắn bị cắt ngay.
- Giá trị JSON lồng quá sâu (khoảng trên 120 tầng) bị từ chối, dữ liệu cũ còn nguyên.

## 9. Giao thức tin nhắn (dành cho người làm host và SDK)

Mọi tin nhắn đều là object có dạng:
```ts
{ td: 1, kind: string, id?: string, data?: any }
```
- **Host → plugin**: `init`, `settingsChanged`, `resize`, `pause`, `resume`, `destroy`, `signal` (`data: { name, payload }`), `ping`, `storageResult` (`id` khớp với yêu cầu).
- **Plugin → host**: `ready`, `pong`, `storageGet` / `storageSet` / `storageRemove` (có `id`), `log`, `error`, `hitRegions` (`data: rect[]`).
- **Host → plugin** có thêm `interactionChanged` (`data: { enabled }`). `init` cũng có thêm trường `interactive: boolean` (tương tác có đang bật không).
- **Host → plugin**: `result`, `capabilitiesChanged`. **Plugin → host**: `request`.
- `storageGet` / `storageSet` / `storageRemove` có `data: { key, value?, scope? }`. `scope` là `"instance"` (mặc định khi không gửi) hoặc `"plugin"`; giá trị khác thì host trả lỗi, không đọc hay ghi gì. Yêu cầu có gửi `scope` thì `storageResult` kèm lại đúng `scope` đó trong `data`. Trả lời `ok` mà **không có** `scope` nghĩa là host cũ hơn 2026-12-25: nó không hiểu `scope` và đã dùng chỗ lưu của instance.
- Host chỉ nhận tin từ đúng `contentWindow` của iframe instance, và bỏ qua mọi tin sai định dạng.

## 10. Host giả (thuộc session plugin)

Là một trang web dùng để phát triển và kiểm thử plugin khi chưa có app. Yêu cầu:

- Nạp một plugin từ thư mục, chạy trong iframe với **cùng cờ sandbox và cùng CSP** như host thật.
- Vẽ một taskbar giả (có thể dùng ảnh taskbar thật làm nền), có phần tràn phía trên, và một công tắc `overflowAllowed`.
- Đổi được bố cục `full` / `region` và kéo được đoạn `region`.
- Tự sinh form cài đặt từ manifest. Mọi thay đổi gửi `settingsChanged` ngay.
- Giả lập tín hiệu: chuột lấy từ chuột thật trên trang; giờ có thanh tua nhanh; âm thanh lấy từ micro hoặc một file nhạc chọn từ máy; thanh trượt độ sáng có công tắc `supported`; công tắc light/dark.
- Có nút `pause` / `resume`, hiển thị log, cảnh báo khi plugin vẫn còn vẽ sau khi đã nhận `pause`.
- Với plugin `interactive`: có công tắc bật/tắt tương tác, vẽ viền các vùng nhận click để debug, và chỉ cho chuột đi vào iframe khi chuột nằm trong vùng (giống host thật).
- Kiểm tra manifest theo đặc tả này và báo lỗi rõ ràng.

**Định nghĩa "xong" cho một plugin**: chạy đúng trên host giả; manifest hợp lệ; dừng vẽ khi `pause`; áp dụng cài đặt mà không tải lại trang; không gọi mạng ngoài những domain đã khai báo.

## 11. Plugin có sẵn

_(Bổ sung 2026-12-23, Nhat quyết định)_ App có thêm một plugin có sẵn: **Mèo trắng** (`id`: `builtin.white-cat`), viết trong repo app ở `plugins/builtin/white-cat/`. Plugin có sẵn theo đúng đặc tả này, không có đặc quyền. Tiền tố id `builtin.` dành cho plugin đi kèm app; plugin khác không nên dùng.

**Tuyết rơi** (`id`: `builtin.weather-fall`), viết trong repo app ở `plugins/builtin/weather-fall/` _(Nhat duyệt 2026-12-24)_. Kiểu **mưa** làm sau, thêm vào chính plugin này (giữ nguyên `id` để người dùng không mất cấu hình).

| Tùy chỉnh (`key`) | Loại | Mặc định |
|---|---|---|
| Mật độ tuyết (`density`) | `range` 10–300, bước 10 | 80 |
| Tốc độ rơi (`speed`) | `range` 1–10, bước 1 | 5 |
| Độ dạt theo chuột (`drift`) | `range` 0–10, bước 1 | 5 |
| Màu tuyết (`color`) | `color` | `#ffffff` |
| Đọng lại dưới đáy taskbar (`settle`) | `boolean` | `true` |
| Độ dày lớp tuyết, % chiều cao taskbar (`depth`) | `range` 5–50, bước 5 | 20 |
| Gạt tuyết bằng chuột (`brush`) | `boolean` | `true` |
| Gió từng cơn (`gusts`) | `boolean` | `true` |

- Bố cục `full` (cho chọn `region`), không vẽ phần tràn, `signals: ["cursor"]`, không `interactive`.
- Tuyết rơi trong phạm vi taskbar và đọng thành lớp ở **đáy** taskbar, không đọng trên mép.
- Hạt dạt theo vận tốc ngang của chuột (`vx`) khi chuột đi gần. Rê chuột qua lớp tuyết thì tuyết bị gạt ra rồi đầy lại dần; plugin chỉ dùng tín hiệu `cursor` nên không chặn click vào taskbar.

Những phần của bộ khung mà plugin này không dùng (âm thanh, giờ, độ sáng, `system`, `image`, `font`, `interactive`, `storage`…) được kiểm bằng **plugin debug của dự án host**. Plugin debug khai báo đủ mọi tín hiệu và mọi loại tùy chỉnh. **Host giả** cũng phải chạy được plugin debug đó (lấy từ repo host, thư mục `plugins-dev/debug/`).

Nếu viết plugin mà thấy bộ khung thiếu, thì **ghi lại và đề xuất sửa đặc tả** thay vì tự làm cách riêng.

---

## Changelog

| Ngày | Thay đổi | Loại |
|---|---|---|
| 2026-12-18 | Bản đầu tiên của API v1: tín hiệu mở rộng được, `optionalSignals`, `interactive` + hit regions, một plugin có sẵn (Tuyết / mưa) | — |
| 2026-12-20 | Plugin được `fetch()` file trong gói của chính nó (CSP `connect-src` có origin riêng của plugin) | thêm |
| 2026-12-23 | Ghi rõ tên dành riêng `instance.json`, `instance-files/`; file bị bỏ khi xuất (file ẩn, `node_modules`, `.zip`); giới hạn manifest / `instance.json` 1 MB, chuỗi 32 000 ký tự, `default` 32 tầng. Plugin có sẵn (Tuyết / mưa, debug) không bị ảnh hưởng | làm rõ (siết, không lên `apiVersion` vì v1 chưa phát hành) |
| 2026-12-23 | Tín hiệu mới `mic` `{ supported, active, level }`: có app nào đang thu micro không và độ to, không có âm thanh. Plugin có sẵn (Tuyết / mưa) không bị ảnh hưởng; host giả nên thêm công tắc `supported`/`active` và thanh trượt `level` | thêm |
| 2026-12-23 | Mục 11: thêm plugin có sẵn Mèo trắng (`builtin.white-cat`); tiền tố id `builtin.` dành cho plugin đi kèm app | làm rõ |
| 2026-12-24 | Mục 11: plugin Tuyết / mưa thành Tuyết rơi (cùng `id` `builtin.weather-fall`), viết trong repo app: đọng ở đáy taskbar thay vì mép trên, không vẽ phần tràn, tùy chỉnh mới; mưa làm sau. Giao thức, host và plugin debug không đổi | làm rõ |
| 2026-12-25 | Chỗ lưu theo plugin `decor.storage.plugin`: trường `scope` (`"instance"` \| `"plugin"`) trong `storageGet` / `storageSet` / `storageRemove`, `storageResult` kèm lại `scope`. Ghi rõ dữ liệu bị xóa khi nào. Không gửi `scope` thì như cũ, nên Mèo trắng và Tuyết rơi không bị ảnh hưởng; plugin debug thử cả hai chỗ lưu; host giả cần thêm | thêm |
| 2026-12-27 | Tín hiệu `media.nowPlaying`, `sys.load`. Hành động theo khuôn `request` / `result`: `media.control`, `audio.play`; manifest thêm `capabilities` / `optionalCapabilities`; `init.capabilities` và `capabilitiesChanged`. Plugin không tự phát tiếng nữa. Mèo trắng, Tuyết rơi không bị ảnh hưởng; plugin debug thử cả bốn | thêm |
