# Đề xuất đổi spec: hành động của plugin, bài đang phát, mức bận của máy

- **Ngày:** 2026-12-27 · **Trạng thái:** ✅ Nhat đồng ý 2026-12-27, đã chép vào spec (`plugin-api-spec.md`).
- **Loại:** *thêm*. Không đổi nghĩa thứ gì đã có, vẫn `apiVersion` 1. Plugin cũ (mèo trắng, tuyết rơi, thú nuôi ảo) không bị ảnh hưởng.
- **Vì sao:** ba plugin cộng đồng cần: đĩa than (bài đang phát, nút điều khiển), đàn kiến (mức bận của máy), đàn gảy (phát tiếng). Theo ADR 0011: khả năng chung, một khuôn chung cho hành động.
- Đồng ý thì chép nguyên văn các đoạn dưới vào spec qua `/spec-change`.

## Mục 3, thêm hai dòng vào bảng manifest

| Trường | Bắt buộc | Ý nghĩa |
|---|---|---|
| `capabilities` | không | Những hành động **bắt buộc** plugin nhờ host làm (mục 7b). Mỗi hành động là một quyền. App chưa có thì chặn cài và báo "cần cập nhật app" |
| `optionalCapabilities` | không | Những hành động "có thì dùng". App chưa có thì bỏ qua |

Hành động ở mục 7b đều cần `interactive: true`; khai báo mà thiếu nó thì manifest không hợp lệ (trường `interactive`).

## Mục 5, thêm hai dòng vào bảng tín hiệu

| Tên | Payload | Khi nào gửi |
|---|---|---|
| `media.nowPlaying` | `{ supported, status, title, artist, album, cover, position, duration, updatedAt, canToggle, canNext, canPrevious }` | Khi bắt đầu, và khi đổi bài, dừng, chạy tiếp, tua, có ảnh bìa |
| `sys.load` | `{ supported, cpu, memory }` (`cpu`, `memory`: 0–1) | Khi bắt đầu và mỗi khi thay đổi, tối đa 1 lần/giây |

Lưu ý về `media.nowPlaying`:
- `status` là `"playing"`, `"paused"` hoặc `"stopped"`. `"stopped"` gồm cả lúc không có app nào phát; khi đó mọi trường chữ, `cover`, `position`, `duration` là `null` và ba trường `can…` là `false`.
- `title`, `artist`, `album`: chuỗi hoặc `null`. Trình duyệt thường chỉ có `title`.
- `cover`: URL `data:` của ảnh bìa, dùng ngay trong `<img>` và canvas, hoặc `null`. Ảnh thường tới **sau** tên bài một chút, bằng một gói khác. Ảnh trên 1 MB bị bỏ.
- `position`, `duration`: giây, hoặc `null` khi app nhạc không cho biết. Host không gửi lại mỗi giây. Plugin tự tính: `position + (status === "playing" ? (Date.now() - updatedAt) / 1000 : 0)`. `updatedAt` là mili giây Unix.
- `canToggle`, `canNext`, `canPrevious`: app nhạc có nhận lệnh đó không.
- Host chỉ đọc thứ Windows hiện ở bảng điều khiển nhạc, không đọc file hay tài khoản nhạc.

Lưu ý về `sys.load`: `cpu` là phần trăm của **cả máy** (1 = mọi nhân đều bận), không phải của một nhân. Host không cho biết app nào đang chạy.

## Mục 6, thêm vào bảng vòng đời

- `init` có thêm `capabilities: string[]`: những hành động **đang dùng được ngay lúc này**.
- Sự kiện mới `capabilitiesChanged` `{ capabilities }`: danh sách đó vừa đổi (người dùng tắt tiếng, tắt tương tác…). Plugin nên ẩn hoặc làm mờ phần không dùng được.

## Mục 7b (mới): Nhờ host làm việc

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

## Mục 7, thêm một ý

- **Không tự phát tiếng.** Muốn có tiếng thì dùng `audio.play` (mục 7b).

## Mục 8, thêm vào SDK

```ts
decor.on("capabilitiesChanged", ({ capabilities }) => {});
await decor.request(name, args);   // → value; thất bại thì ném lỗi có `code`
```

## Mục 9, thêm vào danh sách tin nhắn

- **Host → plugin**: `result`, `capabilitiesChanged`. **Plugin → host**: `request`.

## Dòng changelog

| Ngày | Thay đổi | Loại |
|---|---|---|
| 2026-12-27 | Tín hiệu `media.nowPlaying`, `sys.load`. Hành động theo khuôn `request` / `result`: `media.control`, `audio.play`; manifest thêm `capabilities` / `optionalCapabilities`; `init.capabilities` và `capabilitiesChanged`. Plugin không tự phát tiếng nữa. Mèo trắng, Tuyết rơi không bị ảnh hưởng; plugin debug thử cả bốn | thêm |

## Bốn điểm Nhat có thể muốn đổi

1. **Phải có tương tác gần đây** (5 giây) mới phát tiếng hay điều khiển nhạc. Rê chuột cũng tính là tương tác, không đòi bấm. Chặt trước, nới sau được; làm ngược lại thì vỡ plugin. Hệ quả: nến cháy hết chưa kêu "ding" được.
2. **Tiếng bật sẵn** cho plugin có xin quyền; tắt được cho cả app và cho từng plugin.
3. **`cover` gửi cả ảnh** vào plugin. Plugin có quyền mạng có thể gửi tên bài và ảnh bìa ra ngoài; màn cài plugin hiện cả hai quyền.
4. Tên gọi: `media.nowPlaying`, `sys.load`, `media.control`, `audio.play`. Đã phát hành thì không đổi được.
