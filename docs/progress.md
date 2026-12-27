# Progress — sổ bàn giao giữa các session AI

## Trạng thái hiện tại
- **Mốc:** M3 ⏸ code xong, chờ Nhat kiểm tay rồi merge (M2 đã merge, PR #3) · **Task kế tiếp:** không còn trong plan; xem `docs/backlog.md` · **Nhánh:** `m3` (đi từ `main` @670f624)
- **Cần Nhat:** QA Khung ảnh động (docs/qa/art-frame.md): 28.1–28.9. Có ghi plugin này vào mục 11 của spec không (`/spec-change`, chỉ là danh sách plugin có sẵn). Báo session plugin: spec đổi — tín hiệu `media.nowPlaying`, `sys.load`; hành động `media.control`, `audio.play` (mục 7b), loại *thêm*, ngày 2026-12-27. QA phần đó (docs/qa/host-actions.md): 27.1–27.15. QA giao diện mới, sao lưu và bộ cài tên mới (docs/qa/settings-ui.md): 26.1–26.39. QA plugin không mất khi mở Start (docs/qa/overlay-start-menu.md): 25.1–25.9. QA thú nuôi ảo (docs/qa/virtual-pet.md): 24.1–24.19. Tên công cụ đã tạo bảng mẫu hình thú (nguồn và giấy phép, ADR 0008). Báo session plugin: spec đổi — chỗ lưu chung cho cả plugin (`scope: "plugin"`), loại *thêm*, ngày 2026-12-25. Báo session plugin: spec đổi — plugin được `fetch()` file trong gói của chính nó (CSP `connect-src` có origin riêng), loại *thêm*, ngày 2026-12-20. Báo session plugin: spec đổi — tên dành riêng `instance.json`/`instance-files/`, file bị bỏ khi xuất (file ẩn, `node_modules`, `.zip`), giới hạn manifest/`instance.json` 1 MB, chuỗi 32 000 ký tự, `default` 32 tầng; loại *làm rõ (siết)*, ngày 2026-12-23. QA M1 (docs/qa/M1.md) còn trống: 6.2, 7.1, 9.1–9.3. QA M2 (docs/qa/M2.md): 10.1–16.2 (mục còn trống ở cột kết quả), gồm 14.1–14.6 (click/kéo) và 15.5–15.7 (âm thanh) mới. QA M3 (docs/qa/M3.md): 17.1–17.6, 18.1–18.7. Báo session plugin: spec đổi — tín hiệu mới `mic` `{ supported, active, level }`, loại *thêm*, ngày 2026-12-23. QA mèo trắng (docs/qa/white-cat.md): 21.1–21.18 (22.2–22.5 đã đạt), 22.1 kỳ vọng mới. QA tuyết rơi (docs/qa/weather-fall.md): 23.1–23.11. Báo session plugin: spec đổi — mục 11, plugin Tuyết rơi viết trong repo app, đọng ở đáy taskbar, mưa làm sau; loại *làm rõ*, ngày 2026-12-24.

## Nhật ký
<!-- Mục mới nhất ở trên cùng. Mẫu nằm trong skill task-workflow. -->

### 2026-12-28 · Bỏ cửa sổ cmd mở kèm app, version 0.1.1 (Nhat báo lỗi, ngoài plan) · ⏸ chờ QA tay
- Nguyên nhân: `main.rs` thiếu `windows_subsystem = "windows"` nên bản phát hành là chương trình console; tắt cửa sổ cmd là tắt luôn app. File chạy trong bộ cài 0.1.0 đúng là loại console.
- Đã làm: thêm dòng đó (bản debug vẫn có terminal), test trong `bundle_config.rs`, workflow phát hành kiểm file chạy thật. Nâng version 0.1.1 vì 0.1.0 đã phát hành.
- Review: không cần, rủi ro thấp.
- Cần Nhat: docs/qa/settings-ui.md 26.39.

### 2026-12-27 · Plugin có sẵn Khung ảnh động, chèn nhiều ảnh một lần (Nhat yêu cầu, ngoài plan) · ⏸ chờ QA tay
- Đã làm: `plugins/builtin/art-frame` (ảnh, GIF, sprite sheet; cỡ, vị trí, tốc độ, đi lại; không cần quyền nào). Engine có khả năng chung cho mọi plugin có tùy chỉnh `image`: lệnh `add_images` (mỗi ảnh một instance, xếp cạnh nhau) và tên riêng cho instance (`label`, đi theo gói chia sẻ).
- Sửa: gói chia sẻ của plugin đã có trên máy không còn bị từ chối, app chỉ thêm cấu hình của người gửi (`setupOnly`). Gói cập nhật có kèm cấu hình thì chọn thêm luôn được. Không đổi hợp đồng plugin.
- Đã chạy: vitest, tsc, check-architecture, cargo test, clippy (Linux); plugin trên host giả, giao diện trong Chromium. Chưa chạy trên Windows.
- Review: chưa có review độc lập.
- Cần Nhat: docs/qa/art-frame.md.

### 2026-12-27 · Cài nhiều plugin một lần (Nhat yêu cầu, ngoài plan) · ⏸ chờ QA tay
- Đã làm: chọn hoặc thả nhiều file zip; một hộp thoại liệt kê từng gói kèm quyền, cài lần lượt, gói lỗi không chặn gói khác, cùng plugin thì giữ bản mới nhất. Một file thì vẫn hộp thoại cũ. Thả được cả một file zip chứa nhiều gói plugin (lệnh mới `list_inner_packages`, `preview_import` thêm `inner`; tối đa 100 gói, mỗi gói vẫn trần 50 MB). Không đổi spec: gói plugin vẫn như cũ.
- Đã chạy: vitest, tsc, check-architecture, cargo test và clippy (Linux); giao diện chạy trong Chromium với manifest của 24 plugin ngoài; code đọc zip thật mở được bộ 24 plugin. Chưa bấm thử trên Windows.
- Review: không cần, rủi ro thấp.
- Cần Nhat: docs/qa/settings-ui.md 26.35–26.38.

### 2026-12-27 · Gộp 24 plugin ngoài vào `plugins/external/` (Nhat yêu cầu, ngoài plan) · ⏸ chờ QA tay
- Đã làm: gộp mọi plugin làm đêm 26/12 vào `main`; danh sách ở `plugins/README.md`. Vẫn cài bằng zip, không vào bộ cài, không đụng engine hay spec.
- Đã chạy: toàn bộ vitest; code đọc zip và kiểm manifest thật của app nhận mọi zip; từng plugin trên host giả ở 32, 48, 72 px. Chưa chạy trên Windows thật.
- Cần Nhat: trang QA của từng plugin trong `docs/qa/`. Đàn gảy, Đàn kiến: bố cục "cả taskbar" chặn chuột trên toàn taskbar, giữ mặc định một đoạn thì không.

### 2026-12-27 · Plugin cộng đồng: Đàn gảy và Đảo thời tiết · ⏸ chờ QA tay
- Đã làm: `plugins/external/bauhaus-strings` (dùng `audio.play`) và `plugins/external/weather-island` (gọi `api.open-meteo.com`, chọn thành phố trong cài đặt). Đã chạy trên host giả ở 32 px, chưa chạy trên Windows; đảo mới chạy với câu trả lời giả của máy chủ thời tiết.
- Cần Nhat: docs/qa/dan-gay-va-dao-thoi-tiet.md.

### 2026-12-27 · Plugin Đĩa than và Đàn kiến (Nhat yêu cầu, ngoài plan) · ⏸ chờ QA tay
- Đã làm: `plugins/external/vinyl-player`, `plugins/external/ant-colony`, cài bằng zip, không vào bộ cài. Cần `media.nowPlaying`, `media.control`, `sys.load` từ nhánh engine cùng ngày; thiếu thì vẫn chạy.
- Đã chạy: host giả ở taskbar 32 và 48 px. Chưa chạy trên Windows thật. Chưa có review độc lập.
- Cần Nhat: docs/qa/vinyl-player.md, docs/qa/ant-colony.md.

### 2026-12-27 · Plugin ngoài: bưu điện ống hơi và phóng tên lửa (Nhat giao làm đêm, ngoài plan) · ⏸ chờ QA tay
- `plugins/external/tube-post` và `plugins/external/launch-control`, cài bằng zip, không đụng engine hay spec. Mới chạy trên taskbar giả lập.
- Cần Nhat: docs/qa/tube-post.md, docs/qa/launch-control.md.

### 2026-12-27 · Plugin cỗ máy dây chuyền và origami (Nhat yêu cầu, ngoài plan) · ⏸ chờ QA tay
- Đã làm: `plugins/external/chain-machine` (đồng thau, hơi nước) và `plugins/external/origami` (giấy gấp). Không đụng engine hay spec, không thêm thư viện; hình vẽ hoàn toàn bằng code.
- Đã chạy: Chromium với host giả, nền sáng và tối; cỗ máy ở 32 px, origami ở 32 và 48 px. Chưa chạy trên taskbar thật.
- Review: không cần — rủi ro thấp (chỉ thêm plugin).
- Cần Nhat: docs/qa/chain-machine.md, docs/qa/origami.md.

### 2026-12-27 · Plugin đố chữ xưởng in và quán ramen đêm (Nhat yêu cầu, ngoài plan) · ⏸ chờ QA tay
- Đã làm: hai plugin bên thứ ba trong `plugins/external/`: `letterpress-word` (in chữ rời) và `ramen-stall` (manga đen trắng). Không đụng engine hay spec, không thêm thư viện. Chữ dùng font OFL và Apache-2.0, giấy phép kèm trong gói; hình vẽ bằng code.
- Đã chạy: Chromium với host giả, taskbar 32 và 48 px. Chưa chạy trên taskbar thật.
- Review: không cần, rủi ro thấp (chỉ thêm plugin).
- Cần Nhat: docs/qa/letterpress-word.md, docs/qa/ramen-stall.md.

### 2026-12-27 · Plugin khảo cổ hang động và khay mực loang (Nhat yêu cầu, ngoài plan) · ⏸ chờ QA tay
- Đã làm: `plugins/external/cave-dig` và `plugins/external/ink-marbling`, cài bằng zip. Không đụng engine hay spec. Toàn bộ hình vẽ bằng code trong plugin.
- Đã chạy: Chromium với host giả, taskbar 32 và 48 px. Chưa chạy trên Windows thật. Chưa có người review lại.
- Cần Nhat: docs/qa/cave-dig.md, docs/qa/ink-marbling.md.

### 2026-12-27 · Plugin ô ăn quan và đồng hồ gạch (Nhat yêu cầu, ngoài plan) · ⏸ chờ QA tay
- Đã làm: `plugins/external/o-an-quan` (đấu với máy ba mức, lưu ván) và `plugins/external/zellige-clock` (giờ ghép bằng gạch men, lật từng viên). Không đụng engine hay spec.
- Đã chạy: host giả, taskbar 32 và 48 px. Chưa chạy trên Windows.
- Cần Nhat: docs/qa/o-an-quan.md, docs/qa/zellige-clock.md.

### 2026-12-27 · Plugin nghe nhạc, xem mức bận, phát tiếng (Nhat yêu cầu, ngoài plan) · ⏸ chờ QA tay
- Đã làm: tín hiệu `media.nowPlaying` và `sys.load`; khuôn `request` → `result` với `media.control` và `audio.play`; quyền, công tắc tiếng ở Cài đặt, ở từng plugin và ở khay; host giả `npm run mock` để viết plugin không cần Windows.
- Nhat đồng ý 2026-12-27, spec đã cập nhật nguyên văn theo đề xuất. Quyết định: ADR 0014.
- Không thêm crate hay gói npm, chỉ bật thêm tính năng của crate `windows`.
- Đã chạy: test Rust và TS, clippy cho Linux, biên dịch và clippy cho Windows, plugin debug trong Chromium với host giả. Chưa chạy gì trên Windows thật.
- Review: PASS_WITH_NOTES (0 cao, 7 trung bình, 8 thấp), đã sửa hết, có test cho phần không thuộc Win32.
- Cần Nhat: docs/qa/host-actions.md.
- Session sau bắt đầu từ: góp ý QA của Nhat.

### 2026-12-27 · Plugin ngoài: mini golf và múa rối nước (Nhat giao làm đêm, ngoài plan) · ⏸ chờ QA tay
- `plugins/external/mini-golf` và `plugins/external/water-puppets`, cài bằng zip, không đụng engine hay spec. Mới chạy trên taskbar giả lập.
- Cần Nhat: docs/qa/mini-golf.md, docs/qa/water-puppets.md.

### 2026-12-27 · Plugin nến tập trung và gà đẻ trứng (Nhat yêu cầu, ngoài plan) · ⏸ chờ QA tay
- Đã làm: hai plugin bên thứ ba trong `plugins/external/`: `focus-candle` (tranh kính màu) và `clay-hens` (đất sét nặn). Không đụng engine hay spec, không thêm thư viện; hình vẽ hoàn toàn bằng code.
- Đã chạy: Chromium với host giả, taskbar 32 và 48 px, nền sáng và tối. Chưa chạy trên taskbar thật.
- Review: không cần — rủi ro thấp (chỉ thêm plugin).
- Cần Nhat: docs/qa/focus-candle.md, docs/qa/clay-hens.md.

### 2026-12-27 · Plugin phố neon và tàu đêm (Nhat yêu cầu, ngoài plan) · ⏸ chờ QA tay
- Đã làm: `plugins/external/neon-street` (nhún theo nhạc) và `plugins/external/night-train` (tàu theo giờ thật). Không đụng engine hay spec, không vào bộ cài.
- Đã chạy: Chromium với host giả, taskbar 32 và 48 px. Chưa chạy trên taskbar thật.
- Review: không cần — rủi ro thấp (chỉ hình trong hai plugin).
- Cần Nhat: docs/qa/neon-street.md, docs/qa/night-train.md.

### 2026-12-27 · Plugin bể cá giấy và bonsai thủy mặc (Nhat yêu cầu, ngoài plan) · ⏸ chờ QA tay
- Đã làm: `plugins/external/paper-aquarium` và `plugins/external/ink-bonsai`, cài bằng zip. Không đụng engine hay spec. Toàn bộ hình vẽ bằng code trong plugin.
- Đã chạy: Chromium với host giả (cùng sandbox và CSP), taskbar 32 px. Chưa chạy trên Windows thật. Chưa có người review lại.
- Cần Nhat: docs/qa/paper-aquarium.md 41.1–41.10, docs/qa/ink-bonsai.md 42.1–42.12.

### 2026-12-27 · Plugin bản đồ sao và khung thêu (Nhat yêu cầu, ngoài plan) · ⏸ chờ QA tay
- Đã làm: hai plugin bên thứ ba trong `plugins/external/`: `star-chart` (khắc đồng) và `embroidery-hoop` (chỉ thêu). Không đụng engine hay spec, không thêm thư viện; hình vẽ hoàn toàn bằng code.
- Đã chạy: Chromium với host giả, taskbar 32 và 48 px, nền sáng và tối. Chưa chạy trên taskbar thật.
- Review: không cần, rủi ro thấp (chỉ thêm plugin).
- Cần Nhat: docs/qa/star-chart.md, docs/qa/embroidery-hoop.md.

### 2026-12-26 · Thú nuôi ảo 1.1.1: bấm trứng đang ấp có phản hồi · ⏸ chờ QA tay
- Nhat bấm vào trứng mà không thấy gì: trứng đang ấp (1 giờ) bỏ qua mọi cú bấm. Nay trứng lắc và hiện "Đang ấp…", cả ở cú chạm đầu tiên. Bản lưu không đổi. Test đỏ trước.
- Làm trên nhánh của PR 16 (bảng to hơn), vì cùng sửa một file.
- Cần Nhat: docs/qa/virtual-pet.md 24.2.

### 2026-12-26 · Bảng chăm sóc thú to hơn (Nhat yêu cầu, ngoài plan) · ⏸ chờ QA tay
- Đã làm: bảng của `plugins/external/virtual-pet` có cỡ riêng theo chiều cao taskbar (nút 28 px ở taskbar 32 px, 40 px ở 48 px; trước là 15 px), nằm gọn trong taskbar (Nhat chọn). Vùng bấm nhỏ nhất 24 px, chữ nhỏ nhất 12 px. Lời "No rồi!" nay hiện cả khi bảng đang mở. Version 1.1.0. Không đụng engine hay spec.
- Đã chạy: Chromium với host giả, taskbar 32 và 48 px, scale 100/125/150/200%. Chưa chạy trên taskbar thật.
- Review: không cần — rủi ro thấp (chỉ hình và chỗ bấm trong một plugin).
- Cần Nhat: docs/qa/virtual-pet.md, nhất là 24.16–24.19.
- Session sau bắt đầu từ: góp ý QA của Nhat.

### 2026-12-26 · Giao diện mới, sao lưu, đổi tên app (Nhat duyệt thiết kế, ngoài plan) · ⏸ chờ QA tay
- Đã làm: cửa sổ cài đặt viết lại theo bản thiết kế 3.1 (cột cảnh, cột plugin, hình vị trí kéo được, Thư viện, Cài đặt toàn màn hình), có tiếng Anh và dùng được bằng bàn phím. App tên là "Bình Dân Engine Taskbar"; `identifier` giữ nguyên nên dữ liệu cũ còn.
- Bốn tính năng Nhat duyệt: tự mở cửa sổ ở lần chạy đầu; sao lưu và khôi phục mọi thứ bằng một file; đặt lại tùy chỉnh về mặc định; chọn xóa dữ liệu khi gỡ plugin. "Gỡ khỏi cảnh" và "Đặt lại" hoàn tác được.
- Thêm sau theo góp ý của Nhat: ảnh đại diện cho từng cảnh. App thu ảnh về 128×128 rồi lưu ngay trong `app-data.json` (trường tùy chọn `avatar` của cảnh), nên đi cùng file sao lưu.
- Cũng theo góp ý của Nhat: thanh tiêu đề tự vẽ kiểu Discord (`decorations: false`), hiện ảnh và tên cảnh đang dùng. Mất bảng chọn bố cục của Windows 11 khi rê chuột lên nút phóng to; Win + Z và kéo lên mép màn hình vẫn là của Windows.
- Soát khả năng tiếp cận (WCAG 2.1 AA, axe-core trên 26 màn) và sửa: đổi màn không còn làm mất chỗ đang đứng của bàn phím; phần bị hộp thoại che thì `inert`; viền ô nhập đủ 3:1; vùng bấm công tắc 44 px; thông báo có nút chờ 20 giây; cửa sổ xếp dọc khi Windows phóng to chữ; chạy được với chủ đề tương phản cao.
- Chuyển động: đổi cảnh thì nội dung trượt theo hướng, hộp thoại và thông báo mờ vào và mờ ra; trên taskbar plugin cũ mờ đi 200 ms, plugin mới hiện dần 280 ms. Windows tắt hiệu ứng động thì tất cả đứng yên. Phần này làm sau lần review.
- Soát lại giao diện (`/improve-ui`), Nhat duyệt sửa ba chỗ: nút trong hộp thoại plugin có sẵn không rớt dòng; khung báo lỗi ghi "bị lỗi" thay vì "bị treo" (app còn dừng plugin vì lý do khác); nút cài ghi "Cài", không trùng tên màn Cài đặt.
- Quyết định: ADR 0013 (định dạng file sao lưu, khôi phục bằng cách khởi động lại, bộ cài gỡ bản tên cũ).
- Không đổi spec, không thêm crate hay gói npm. Thêm phông Be Vietnam Pro (OFL 1.1, `src/settings/fonts/`).
- Đã chạy: test Rust và giao diện; chụp các màn trong Chromium với dữ liệu giả ở 1200×760 và 960×640. Bộ cài mới chỉ biên dịch thử phần gỡ bản cũ. Chưa chạy gì trên Windows thật.
- Review: PASS_WITH_NOTES (0 cao, 5 trung bình, 11 thấp). Đã sửa cả 5 mục trung bình và phần lớn mục thấp, có test cho từng điểm dừng khi khôi phục và khi trả lại dữ liệu cũ; hai mục thấp ghi ở backlog. Phần sửa chưa có người review lại.
- Cần Nhat: docs/qa/settings-ui.md.
- Session sau bắt đầu từ: góp ý QA của Nhat.

### 2026-12-26 · Sửa plugin biến mất khi mở Start (Nhat báo, ngoài plan) · ⏸ chờ QA tay
- Nguyên nhân (đo trên máy Nhat): mở Start hay Search thì Windows đưa taskbar lên band cao hơn và che overlay; đóng Start thì overlay vẫn nằm dưới tới lần foreground đổi kế tiếp.
- Đã làm: taskbar làm owner của overlay, gắn lại sau khi Explorer khởi động lại (ADR 0012). Đo trên bản thử: Start 3/3, Search 2/2 lượt plugin vẫn hiện.
- Sửa thêm sau lần đo, chưa chạy lại trên Windows: gắn chưa được thì thử lại (mở app lúc Start đang mở); overlay hiện lại sau toàn màn hình thì đặt lại topmost (F11).
- Còn mở: app treo thì click taskbar có thể kẹt tới khi hết treo (1/5 lượt).
- Cần Nhat: docs/qa/overlay-start-menu.md 25.1–25.9.

### 2026-12-25 · Plugin thú nuôi ảo và chỗ lưu theo plugin (Nhat yêu cầu, ngoài plan) · ⏸ chờ QA tay
- Đã làm: spec và app có chỗ lưu chung cho cả plugin (`scope: "plugin"`, gỡ khỏi cảnh không mất). Plugin `plugins/external/virtual-pet/`: trứng, chăm sóc (ăn, vuốt, dọn, thuốc), sống theo giờ thật kể cả khi tắt máy, 6 loài. Bộ dựng hình ở `plugins/art/virtual-pet/`. `firstRun` vẫn rỗng.
- Đã chạy: trong Chromium với host giả (iframe sandbox, 48 px, scale 100% và 200%): dọn, thuốc, cho ăn, vuốt đều đổi đúng bản lưu. Chưa chạy trên taskbar thật.
- Khác bản thiết kế: trứng nở sau khoảng 1 giờ (thiết kế ghi khoảng một ngày; hằng số `HATCH` trong `life.js`); gỡ hẳn plugin cũng không xóa dữ liệu.
- Review: PASS_WITH_NOTES (0 cao, 3 trung bình, 9 thấp). Đã sửa cả 3 mục trung bình, có test đỏ trước: đồng hồ máy lùi hay nhảy làm thú đứng im hoặc chết oan; dải hẹp làm nút nằm ngoài. Mục thấp đã sửa hoặc ghi ở backlog. Test khóa file hỏng chỉ chạy trên Windows, chưa chạy. Phần sửa chưa có người review lại.
- Tắt máy liền khoảng một tuần thì thú chết đói (6 ngày còn sống): đúng bản thiết kế.
- Nhat quyết định sau khi merge: không ghi vào spec, tách khỏi bộ cài. Plugin nằm ở `plugins/external/`, `id` đổi từ `builtin.virtual-pet` sang `nhat.virtual-pet`, cài bằng zip (cách đóng gói: `plugins/README.md`).
- Cần Nhat: docs/qa/virtual-pet.md.
- Session sau bắt đầu từ: góp ý QA của Nhat.

### 2026-12-24 · Chặn mở app hai lần · ⏸ chờ kiểm trên Windows (làm trên cloud)
- Nhat đồng ý thêm crate `tauri-plugin-single-instance` 2 (MIT/Apache-2.0, hợp ADR 0008). Đăng ký đầu tiên trong `lib.rs`; lần mở thứ hai thoát ngay, bản đang chạy mở cửa sổ cài đặt (trên thread riêng, như khay).
- Kiểm: `cargo test` (Linux), clippy Linux và `--target x86_64-pc-windows-msvc`, check-architecture đều sạch. Không có test tự động cho hành vi này (cần hai process thật): QA 20.8.
- Lưu ý: bản dev cùng identifier với bản cài, nên đang chạy bản cài thì `npm run tauri dev` sẽ thoát ngay và mở cài đặt của bản cài. Tắt bản cài trước khi chạy dev.

### 2026-12-24 · Task 20 và đóng mốc M3 · ⏸ chờ QA tay
- Đã làm: bộ cài NSIS cho người dùng hiện tại (3,3 MB, có Mèo trắng và Tuyết rơi), đòi WebView2 từ 152; workflow phát hành khi đẩy tag `v*` (tạo Release nháp); mỗi cửa sổ chỉ gọi được lệnh của nó; `docs/perf-check.md`.
- Đo trên bản cài: một plugin chỉ nghe `time` tốn 1,9% một nhân và 105 MB RAM; ba plugin 15% một nhân và 141 MB; tắt trang trí thì gần 0. Cài và gỡ im lặng trên máy Nhat: sạch.
- Chưa chạy: workflow trên GitHub, cài trên máy sạch, cài bằng tay.
- Review Task 20: PASS_WITH_NOTES (0 cao, 0 trung bình, 8 thấp). Review cả mốc: PASS_WITH_NOTES (0 cao, 3 trung bình, 9 thấp). Đã sửa, có test đỏ trước: gỡ bản che plugin có sẵn cùng version thì overlay chạy đúng bản có sẵn; cập nhật plugin thì instance lỗi chạy lại; tuyết không bị gạt nhầm sau khi tạm dừng (Tuyết rơi lên 1.1.1). Phần còn lại ở `docs/backlog.md`. Phần sửa chưa có người review lại.
- Cần Nhat: docs/qa/M3.md, weather-fall.md, white-cat.md; QA 20.8 (chặn mở hai bản app, đã thêm `tauri-plugin-single-instance`).
- Session sau bắt đầu từ: góp ý QA của Nhat.

### 2026-12-24 · Task 19 — Tab Dev và tray · ⏸ chờ QA tay
- Đã làm: tab Dev (nạp thư mục plugin, danh sách plugin dev, log theo từng plugin, copy log, mở thư mục log, mở DevTools). Sửa file là plugin tự chạy bản mới trong khoảng 0,5 giây; manifest hỏng thì giữ bản cũ. Icon khay: bật/tắt trang trí, bật/tắt click, đổi cảnh, mở cài đặt, thoát. Cửa sổ cài đặt chỉ tồn tại khi mở.
- Mỗi lần tải lại, app giết renderer cũ của plugin rồi mới dựng iframe, nên plugin đang treo vẫn cứu được bằng cách sửa file (đo trên app thật).
- Chạy thật trên máy Nhat bằng kịch bản tự động: đạt hết; dữ liệu app trả về như trước. Chưa đo: hộp thoại chọn thư mục, ba nút log/DevTools, chuột thật trên khay, plugin có nhận `pause` khi tắt từ khay.
- Quyết định: chữ ký khác plan, ghi ở cuối Task 19 trong plan. Crate mới `notify` 9 (CC0-1.0), đã có trong plan.
- Review: PASS_WITH_NOTES (0 cao, 5 trung bình, 8 thấp). Đã sửa 4 mục trung bình và 8 mục thấp, có test đỏ trước cho phần lõi. Phần sửa chưa có người review lại. Mục còn lại (phân quyền lệnh theo cửa sổ) là việc của Task 20.
- Cần Nhat: docs/qa/M3.md 19.1–19.9.
- Session sau bắt đầu từ: Task 20.

### 2026-12-23 · Task 23 — Plugin tuyết rơi có sẵn (Nhat yêu cầu, làm song song M3) · ⏸ chờ QA tay
- Đã làm: `plugins/builtin/weather-fall/`: tuyết rơi khắp taskbar, đọng thành lớp gợn ở đáy, dạt theo chuột; gạt tuyết bằng chuột và gió từng cơn (Nhat chọn sau khi xem bản đầu); 8 tùy chỉnh. Không đụng engine. `firstRun` vẫn rỗng: người dùng tự thêm vào cảnh.
- Đã chạy: trong Chromium với host giả nhỏ (iframe sandbox, 48 px, scale 200%, nền tối và sáng). Chưa chạy trên taskbar thật.
- Test thấy đỏ trước (đỏ vì chưa có file).
- Spec mục 11 đã sửa theo (Nhat đồng ý 2026-12-24): tuyết đọng ở **đáy** taskbar thay vì mép trên, và chỉ rơi trong taskbar (Nhat mô tả như vậy); chưa có kiểu mưa. Giữ id `builtin.weather-fall` để thêm mưa sau mà không mất cấu hình.
- Cần Nhat: docs/qa/weather-fall.md.

### 2026-12-23 · Task 18 — Tab Cảnh đầy đủ, tab Cài đặt chung · ⏸ chờ QA tay
- Đã làm: nhiều cảnh (tạo, đổi tên, xóa có hỏi lại), kéo thả thứ tự lớp, vị trí, độ rõ, cho phép click, chạy lại plugin lỗi, gợi ý cài lại plugin thiếu, cảnh báo quá 8 plugin, viền nét đứt trên taskbar quanh plugin đang sửa. Tab Cài đặt chung: click, vẽ tràn, chiều cao, pin, khởi động cùng Windows, ngôn ngữ.
- Plugin nào chạy khi mở app: theo ô bật/tắt của từng plugin (đã lưu), có câu giải thích trong tab Cảnh.
- Chạy thật trên máy Nhat bằng kịch bản tự động (13 mục, gồm kéo thả bằng sự kiện chuột của trình duyệt): đạt hết; dữ liệu app trả về như trước.
- Test Rust và test giao diện đều thấy đỏ trước (phần lớn đỏ vì chưa có file/hàm).
- Quyết định: chữ ký khác plan, ghi ở cuối Task 18 trong plan.
- Review: PASS_WITH_NOTES (0 cao, 5 trung bình, 7 thấp). Đã sửa cả 5 mục trung bình (kéo nhanh thanh trượt mất giá trị hoặc giật lùi; công tắc khởi động cùng Windows nói sai) và 6 mục thấp, có test đỏ trước cho phần giao diện; kéo thật trên app đã đúng. Phần sửa chưa có người review lại. Còn 1 mục thấp ở backlog.
- Cần Nhat: docs/qa/M3.md 18.1–18.7.
- Session sau bắt đầu từ: Task 19.

### 2026-12-23 · Chặn plugin gửi dữ liệu ra ngoài (Nhat yêu cầu, làm song song M3) · ✅ xong
- Đã làm: trang overlay có `frame-src` đúng 32 origin plugin; file trong gói trả về kèm `Connection-Allowlist`; log cảnh báo khi WebView2 cũ hơn 152; plugin thử `plugins-dev/bad-exfil` và `collector.mjs`. Không đổi giao thức hay spec: host nay mới đúng lời hứa ở mục 7.
- Quyết định: ADR 0010.
- Chạy thật trên máy Nhat (WebView2 159): trước khi sửa lọt 5 đường, sau khi sửa không lọt đường nào; mèo trắng và plugin debug chạy bình thường. Chưa đo: WebView2 cũ hơn 152, và trên WebView2 thật thì chưa thử plugin có khai báo domain (mới thử trong Chromium 159).
- Review: PASS_WITH_NOTES (2 trung bình ở plugin thử, 1 ở WebView2 cũ, 5 thấp). Đã sửa, trừ ca "chuyển sang plugin khác" chưa thêm vào `bad-exfil`: ca này mới đo trong Chromium 159, chưa đo trên WebView2.
- Cần Nhat: có chặn hẳn khi WebView2 quá cũ không (backlog, không gấp).
- Session sau bắt đầu từ: task kế tiếp của M3.

### 2026-12-23 · Task 22 — Plugin có sẵn đi kèm app · ⏸ chờ QA tay
- Đã làm: mèo trắng chuyển sang `plugins/builtin/white-cat/`, có trên cảnh ở lần mở đầu. App chỉ quét thư mục và đọc `builtin.json`, không nhắc tên plugin nào; `check-architecture` kiểm cả hai chiều. Bản zip version cao hơn được dùng thay bản có sẵn, gỡ thì quay về; bản có sẵn không gỡ được.
- Quyết định: ADR 0009. Spec mục 11 thêm mèo trắng cạnh Tuyết / mưa.
- Review: PASS_WITH_NOTES (2 trung bình, 8 thấp). Đã sửa cả 10, gồm: thư mục dev bị mất sau khi mở lại app nếu còn bản zip cũ; luật tách plugin lách được và báo nhầm (nay đọc tên thật từ đĩa, có test); `app-data.json` hỏng không còn bị coi là lần mở đầu. LẶP LẠI: thêm dòng vào skill `plugin-contract` và `architecture-guard`.
- Còn để Task 20: kiểm tài nguyên trong bộ cài thật, và tìm đường dẫn máy build còn sót trong file chạy bản release.
- Lỗi gặp khi chạy trên máy Nhat (có từ trước Task 22): 6/10 lần mở, overlay trống vì trang web gọi lệnh trước khi `AppState` được `manage`. Đã sửa: cửa sổ để `create: false`, `setup` tạo sau khi `manage`; `Win32OverlaySurface` gắn HWND sau và giữ lệnh tới sớm. Sửa này chưa qua reviewer. Test: `tests/windows_after_state.rs`.
- Đổi sau khi merge (Nhat yêu cầu 2026-12-23): lần mở đầu taskbar để trống, người dùng tự thêm mèo; `firstRun` để rỗng. QA 22.1 đổi kỳ vọng, cần kiểm lại.
- QA 22.1–22.5 đạt trên máy Nhat (AI chạy, không dùng chuột thật).
- Session sau bắt đầu từ: Task 18.

### 2026-12-23 · Task 21 — Plugin mèo trắng và tín hiệu `mic` · ⏸ chờ QA tay
- Đã làm: `plugins/builtin/white-cat/` (ngồi, nhìn chuột, đi dạo, chơi len, xoay vòng, ngủ, meo theo câu nói, nhảy khi bấm; 7 tùy chỉnh, gồm chỗ ở trái / giữa / phải / cả thanh do Nhat góp ý sau khi xem bản chạy thật; kéo và ném được cuộn len trong đoạn mèo ở; vuốt ve thì lim dim, hiện trái tim) và tín hiệu `mic` `{ supported, active, level }`. App không mở micro: chỉ đọc trạng thái phiên thu và đồng hồ mức của Windows.
- Task này làm song song với M3 theo yêu cầu của Nhat; Task kế tiếp của M3 vẫn là Task 18.
- Đã chạy: plugin trong Chromium với host giả nhỏ (48 px, 32 px, scale 125%, không tràn, nền sáng và tối, pause, ping, tắt tương tác). Chạy thật trên máy Nhat: mèo hiện đúng trên taskbar, `mic` có `active` và `level` khi chỉ Discord đang thu, log không lỗi. Còn chờ Nhat nói thử để biết mèo meo đúng theo câu (QA 21.5, 21.6).
- Test viết cùng lúc với code, chưa thấy đỏ trước (lệch quy tắc TDD).
- Quyết định: spec thêm tín hiệu `mic` (loại *thêm*), Nhat duyệt trong bản mô tả plugin rồi bảo làm (2026-12-23). Không thêm crate hay package.
- Review: PASS_WITH_NOTES (2 trung bình, 5 thấp). Đã sửa cả 7: mèo nháy khi `resize` và đổi tùy chỉnh trễ lúc ngủ; bù test cho `main.js` (jsdom); một phiên thu lỗi không che phiên khác; vùng click ôm sát dáng; quên mức mic cũ khi `pause`; thêm QA 21.12–21.15. LẶP LẠI: thêm hai dòng vào skill `plugin-contract`.
- Cần Nhat: docs/qa/white-cat.md.
- Session sau bắt đầu từ: kết quả QA 21.5.

### 2026-12-22 · Task 17 — Tab Plugin: import, gỡ, export · ⏸ chờ QA tay
- Đã làm: tab Plugin (cài từ zip bằng nút hoặc kéo thả, xem trước quyền, cập nhật, gỡ có báo số chỗ bị ảnh hưởng, xuất zip) và nút "Chia sẻ…" cho từng instance ở tab Cảnh. Gói chia sẻ mang theo giá trị, bố cục, độ mờ và ảnh riêng; mở ra thì instance được dựng lại.
- Sửa lỗi có sẵn: cập nhật plugin mà overlay vẫn chạy bản cũ, vì `entryUrl` không đổi → kèm `?v=<version>`.
- Riêng tư: gói xuất ra không kèm cấu hình và ảnh của người gửi trước, file ẩn (`.env`, `.git`), `node_modules`, và mọi file `.zip` trong thư mục plugin.
- Chạy thật trên máy Nhat với plugin thử `qa.transfer`: cài, chia sẻ, cập nhật, chặn bản thấp hơn, gỡ, dựng lại từ gói đều đạt; dữ liệu app sau khi thử giống hệt trước.
- Test Rust thấy đỏ trước. Test giao diện viết cùng lúc với code, chưa thấy đỏ trước.
- Quyết định: chữ ký khác plan, đã ghi ở cuối Task 17 trong plan.
- Review vòng 1: FAIL (1 cao, 3 trung bình, 9 thấp). Đã sửa, test đỏ trước rồi mới sửa:
  - (cao) gói lạ có tùy chỉnh lồng quá sâu làm `app-data.json` không đọc lại được, mất cảnh ở lần mở sau → `default` tối đa 32 tầng;
  - xuất plugin dev kéo theo `.env`, `.git`, gói cũ; chuỗi trong gói không có trần (nay 32 000 ký tự, manifest và `instance.json` tối đa 1 MB); số quá lớn thành `null`; file tạm đè file của người dùng; cài xong mà thêm cấu hình lỗi thì nay nói rõ là plugin đã cài; tab không đổi theo ngôn ngữ; thả file lúc bận hay lúc đang hỏi gỡ; bù test nối dây ở `client.ts` và `App.tsx`.
  - Chưa sửa, vì cần đổi spec: xem "Cần Nhat" ngay dưới. Phân quyền lệnh theo cửa sổ dời sang Task 20 (backlog).
- Review vòng 2: FAIL (1 cao, 1 trung bình, 3 thấp). Đã sửa cả 5, test đỏ trước (riêng mục "file cần thiết bị bỏ khi xuất" thì đưa vào câu hỏi spec):
  - (cao) khóa `$serde_json::…` trong gói lạ cũng làm `app-data.json` không đọc lại được → từ chối khóa đó, và `JsonSceneRepository::save` luôn tự đọc lại dữ liệu trước khi thay file cũ, nên cả nhóm lỗi này bị chặn;
  - lưu gói vào thư mục con của plugin dev thì lần xuất sau kéo gói cũ theo → bỏ mọi `.zip`;
  - `maxLength` quá trần được hạ xuống đúng số ký tự app giữ; siết lại test gói lạ.
- **Bản sửa vòng 2 chưa có reviewer xem lại** (quy trình tối đa 2 vòng); reviewer ghi là không cần vòng 3 nếu các test trên đỏ rồi xanh.
- Cần Nhat:
  - docs/qa/M3.md 17.1–17.6.
  - **Câu hỏi về spec:** `instance.json` và `instance-files/` ở gốc gói giờ là tên dành riêng cho cấu hình chia sẻ, nhưng `plugin-api-spec.md` chưa ghi. Plugin nào tự dùng hai tên này thì khi xuất sẽ bị thiếu file. → Nhat đồng ý (2026-12-23), đã ghi vào spec mục 2 và Changelog.
- Session sau bắt đầu từ: Task 18.

### 2026-12-22 · /milestone M2 — review cả nhánh, sửa lỗi · ⏸ chờ QA tay
- Review vòng 1: **FAIL** (1 cao, 6 trung bình, 5 thấp). Đã sửa 7 mục cao và trung bình:
  - (cao) `audio` kẹt ở mức cuối khi trình phát đóng, và không sống lại khi stream chết mà thiết bị không đổi → `audio_loop.rs`;
  - `report_subscriptions` chờ thread provider kết thúc ngay trên main thread → `SubscriptionQueue`;
  - đo khoảng thời gian bằng giờ hệ thống → `SystemClock` đơn điệu;
  - overlay nạp lại trang để sót đăng ký tín hiệu → `AppState::overlay_page_started()`;
  - gỡ instance đúng lúc đang ghi storage làm thư mục sống lại → `KvStore::discard`;
  - overlay đang dừng mà provider vẫn chạy → `subscriptions()` trả `[]`;
  - vòng lặp provider không có test → `OnChange`, `cursor::Motion`.
- Review vòng 2: **PASS_WITH_NOTES** (0 cao, 1 trung bình, 5 thấp). Đã sửa, test đỏ trước: chạy lại sau khi dừng không phát giá trị tín hiệu cũ; ghi storage lỗi đúng lúc gỡ instance không để sót file. Thêm test cho phân loại lỗi cpal và hàng đợi không chặn. Hai mục thấp vào backlog. Reviewer coi QA 15.5 và 15.6 là điều kiện trước khi merge vào `main`.
- Mục thấp vòng 1: `adding-a-signal.md` đã sửa, log lặp khi không có thiết bị âm thanh đã hết, ba mục còn lại vào backlog.
- Test của đợt sửa vòng 1 viết cùng lúc với code, chưa thấy đỏ trước (lệch quy tắc TDD).
- Chạy thật: `cursor`, `time`, `system`, `brightness` tới plugin trước và sau khi nạp lại overlay; CPU host khoảng 1% một nhân lúc im lặng, 4% lúc có âm thanh (bản debug). `audio` đúng cả lúc im lặng lẫn lúc có âm thanh (đối chiếu đồng hồ âm lượng Windows, khoảng 32 gói/giây). **Chưa kiểm**: đóng trình phát, đổi định dạng, đổi thiết bị (QA 15.3, 15.5–15.7).
- LẶP LẠI: thêm dòng vào skill `task-workflow`, `signal-provider`, `architecture-guard`.
- Khám sức khỏe: check-architecture sạch, không có code chết. Dependency có bản mới như đã ghi ở M1.
- Cần Nhat: QA docs/qa/M2.md; đồng ý gộp vào `m2` và mở PR `m2` → `main`.

### 2026-12-22 · Task 14 — Click/kéo vào decor · ⏸ chờ QA tay
- Đã làm: `domain/display/interaction_policy.rs` (`pick_target`, `HitRect`), `application/interaction_tracker.rs` (một thread, ngủ khi không có vùng, chỉ đổi style khi target đổi), port `PointerProbe`, `CaptureTargetPublisher`, lệnh `report_hit_regions`, event `capture-target`. Overlay: `HitRegions.ts` (lọc, cắt theo phần nhìn thấy, gộp 33 ms), chỉ iframe target có `pointer-events: auto`. 257 test Rust, 94 test TS.
- Chạy thật trên máy Nhat (chuột thật qua `mouse_event`): 20/20 click tới plugin debug, kéo 200 px ra ngoài overlay vẫn giữ, nhả thì đi xuyên lại, focus không đổi, `allowClicks = false` thì đi xuyên.
- Lỗi tìm thấy khi chạy thật: (1) bỏ `WS_EX_TRANSPARENT` mà giữ `WS_EX_LAYERED` thì click vẫn đi xuyên → bật/tắt cả hai; (2) plugin debug đo ô lúc còn `display: none` nên báo rect rỗng → sửa plugin.
- Quyết định: chữ ký lệch plan (gửi cả danh sách vùng một lần, `HitRegionQueue`, struct `Platform`), đã ghi vào plan. Feature `Win32_UI_Input_KeyboardAndMouse` của crate `windows` có sẵn.
- Review vòng 1: PASS_WITH_NOTES (1 trung bình, 6 thấp). Đã sửa: thời gian giữ sau khi nhả tính theo đồng hồ (trước đó tin vùng mới làm nó ngắn lại); danh sách không còn target thì nhả ngay; xóa vùng khi trang overlay nạp lại; plugin tự điều hướng thì bỏ vùng ngay; chỉ xét 256 phần tử mỗi tin; test cho mọi đường lỗi. Còn mở: renderer overlay chết (backlog), `GetAsyncKeyState` khi cửa sổ trước chạy quyền admin (QA 14.5b). LẶP LẠI: thêm dòng vào `task-workflow` (test chỗ nối dây) và `win32-adapter`.
- Cần Nhat: docs/qa/M2.md 14.1–14.6.
- Session sau bắt đầu từ: `/milestone M2`.

### 2026-12-22 · Sửa sau QA tự động Task 12/13/15/16 trên Windows · ✅ xong
- Chạy app thật (bản đã gộp code cloud): storage lưu đúng (`kv.json` `runs` tăng mỗi lần mở); `time`, `cursor`, `audio` (gói 0 khi im lặng), `brightness` (`supported: false` trên máy này) tới plugin debug.
- Lỗi tìm thấy: `system` (và `brightness`) chỉ gửi khi đổi, lần gửi đầu tới lúc instance chưa `ready` nên bị bỏ, plugin không bao giờ nhận. Sửa (commit 997b348): `RuntimeManager` nhớ giá trị mới nhất từng tín hiệu, gửi bù khi instance `ready` (`MessageRouter` gọi `manager.ready`) và khi chạy lại sau pause. Test `ready_instance_gets_latest_value_of_each_signal`, `resumed_instance_gets_values_missed_while_paused`. Kiểm lại trên app thật: đủ 5 tín hiệu.
- Review: không cần — rủi ro thấp (TS, có test).
- Cần Nhat: phần nhìn bằng mắt của 12.1, 13.x, 15.x, 16.x (kết quả đo đã ghi vào docs/qa/M2.md).

### 2026-12-22 · Task 11 — Watchdog và lỗi instance · ⏸ chờ QA tay
- Đã làm: `overlay/domain/Watchdog.ts` (ping 1 s, treo sau 5 s, hơn 20 lỗi/phút); `RuntimeManager` gom treo theo plugin (báo `pluginHung` một lần, cả nhóm `failed`), lỗi là cấp instance. Rust: port `PluginProcessControl`, `win32/webview_processes.rs` (hàm thuần `renderers_to_kill`, hỏi WebView2 qua `with_webview`, chờ 3 s, giết bằng handle), `SceneService::plugin_hung` (giết ngoài khóa rồi đánh dấu), lệnh `instance_failed`, `plugin_hung`. Thêm crate `webview2-com` 0.39, `windows-core` 0.62 (ADR 0007). Plugin hỏng `plugins-dev/bad-{loop,errors,fetch}`. 199 test Rust, 65 test TS.
- Chạy thật: bad-loop bị giết đúng renderer, bad-errors bị gỡ, bad-fetch bị CSP chặn cả mạng ngoài lẫn file plugin khác, plugin debug vẫn chạy.
- Quyết định: iframe treo chỉ ẩn tới khi Rust giết xong (gỡ trước thì WebView2 không còn thấy frame, `killed=[]`); ghi vào plan Task 11.
- Review vòng 1: FAIL. Cao: watchdog báo treo nhầm khi đồng hồ nhảy (sleep/wake, overlay ẩn lâu bị bóp timer) → sửa: tick cách tick trước quá `2 × pingMs` thì tính giờ lại, `setPaused(false)` gọi `watchdog.touch`; test `clock_gap_does_not_fail`, `resume_resets_timer`. Thấp đã sửa: `plugin_hung` chỉ đánh dấu instance đang chạy (cảnh active, đang bật), không ghi file khi không có gì (`plugin_hung_marks_only_running_instances`); `instance_failed` chạy async, cắt `reason` 64 ký tự. Trung bình (instance kẹt `loading`) và thấp còn lại ghi vào backlog. LẶP LẠI: thêm dòng "clock gap" vào bảng lỗi của skill plugin-contract.
- Review vòng 2: PASS_WITH_NOTES. Đã sửa: ngưỡng gap nâng lên `timeoutMs − pingMs` (overlay giật vài giây không che treo thật), test `hang_after_gap_still_fails`. Còn mở (thấp): chưa có test mức manager cho `touch` khi resume; chưa có test `plugin_hung` bỏ qua cảnh không active và không `save` khi không có gì; race nhỏ snapshot → mutate có thể ghi file thừa. LẶP LẠI: test chỉ phủ đơn vị con mà không phủ chỗ nối dây (lần 1, chưa thêm vào skill).
- Cần Nhat: docs/qa/M2.md 11.1–11.5.
- Session sau bắt đầu từ: Task 14.

### 2026-12-22 · Task 15 + 16 — Provider âm thanh và độ sáng · ⏸ chờ kiểm trên Windows (làm trên cloud)
- Làm ở đâu: session cloud Linux, máy Nhat tắt. Code Windows chỉ được kiểm bằng `cargo clippy --target x86_64-pc-windows-msvc` (biên dịch, chưa chạy thật).
- Đã làm: `infrastructure/signals/audio.rs` (`compute_frame`: FFT 1024, Hann, 32 dải log 20 Hz–16 kHz, −70..0 dB → 0..1; `should_emit`; `mixdown`; `AudioProvider` loopback cpal trên thread riêng, mở lại khi đổi thiết bị mặc định; 6 test). `infrastructure/signals/brightness.rs` (`payload_from`; `BrightnessProvider` đọc WMI mỗi giây, gửi khi đổi; 2 test). Mỗi provider có hàm `descriptor()` tự do; `signals::builtin_known()` cho catalog (hết lệch plan `v1_defaults` của Task 13); ngoài Windows các tín hiệu chỉ-Windows đăng ký bản không gửi gì. Crate `realfft` 3, `cpal` 0.18 và `wmi` 0.18 (cả ba có trong Tech Stack; `cpal`/`wmi` chỉ `cfg(windows)`). Tổng 228 test Rust (Linux), 61 test TS.
- Quyết định (đã ghi vào plan): độ sáng đọc định kỳ thay vì `WmiMonitorBrightnessEvent` (để `stop` dừng ngay); catalog dùng `builtin_known()` thay vì `registry.known()` (thứ tự dựng), test `builtin_known_matches_registry` giữ khớp. Task 15 và 16 gộp một commit.
- Chưa làm: QA tay docs/qa/M2.md 15.1–15.4, 16.1–16.2.
- Review: không cần theo bảng rủi ro; QA tay là bắt buộc trước khi đóng M2 vì code Windows chưa chạy thật.
- Session sau bắt đầu từ: Task 11 rồi Task 14 trên máy Nhat; chạy `npm run tauri dev` một lần để QA 12.1, 13.x, 15.x, 16.x.

### 2026-12-22 · Task 13 — Registry tín hiệu, provider cursor / time / system · ⏸ chờ kiểm trên Windows (làm trên cloud)
- Làm ở đâu: session cloud Linux, máy Nhat tắt. Code Windows (`cursor`, `system`, `win32/{cursor,theme}.rs`) chỉ được kiểm bằng `cargo clippy --target x86_64-pc-windows-msvc` (biên dịch, chưa chạy thật).
- Đã làm: `domain/signal/{descriptor, subscription}.rs`; `application/signal_registry.rs` (`SignalRegistry`, `SignalEmitter` throttle); port `SignalProvider`, `SignalSink`, `OverlayGeometrySource`; `infrastructure/signals/{ticker, time, cursor, system, mod}.rs`; `win32/{cursor, theme}.rs`; lệnh `report_subscriptions` (đồng bộ), `list_signal_descriptors`; `AppState.signals`; overlay nghe event `signal` và gọi `reportSubscriptions` thật. Crate `chrono` (có trong Tech Stack), feature `Win32_System_Registry` của `windows`. `docs/adding-a-signal.md`. Tổng 219 test Rust (Linux), 61 test TS.
- Quyết định (đã ghi vào plan): `CatalogService` vẫn `v1_defaults` tới Task 16 (plugin debug bắt buộc `audio`/`brightness`); `SignalSink` thay cho `EventPublisher`; `system` poll 2 s thay vì `WM_SETTINGCHANGE`; định dạng `time`: `weekday` 0 = Chủ nhật, `timezone` `+07:00` (spec chưa nói rõ: backlog, cần `/spec-change` để ghi vào spec).
- Chưa làm: QA tay Step 4 (docs/qa/M2.md 13.1–13.3). Chưa dừng provider khi app thoát (process thoát thì thread chết theo).
- Review: không cần — rủi ro thấp (theo bảng), nhưng code Windows chưa chạy thật nên QA 13.x là bắt buộc trước khi đóng M2.
- Session sau bắt đầu từ: Task 11 trên máy Nhat; chạy `npm run tauri dev` một lần để làm QA 12.1 và 13.x.

### 2026-12-22 · Task 12 — Storage của instance · ✅ xong (làm trên cloud, nhánh `m2-task12`)
- Làm ở đâu: session cloud trên Linux, vì máy Nhat đang tắt; Task 12 không đụng Win32. Build Linux cần `src-tauri/icons/icon.png` (chỉ tạo tạm, không commit). Nhánh riêng `m2-task12` tách từ `m2` @9a5ad0d để không đè việc Task 11 trên máy; merge vào `m2` trước khi làm tiếp.
- Đã làm: `application/instance_storage.rs` (`InstanceStorage`, quota `STORAGE_QUOTA_BYTES`, DTO `JsonValue`, `StorageGetResult`; 6 test), port `KvStore` + `InstanceLookup` (SceneService cài đặt), `infrastructure/json_kv_store.rs` (`instances/<id>/storage/kv.json`, `schema_version`, `.bak` khi hỏng; 6 test), lệnh `storage_get/set/remove` (async), `AppState.storage`, test composition (còn sau khi khởi động lại, mất khi gỡ instance). TS: `TauriHostBridge` gọi lệnh thật, hàng đợi nối tiếp theo instance, lỗi thành `Error("Code: detail")`; 5 test. Tổng 203 test Rust (trên Linux, thiếu test chỉ-Windows), 58 test TS.
- Quyết định: chữ ký lệch plan (get trả `Result`, thêm `InstanceLookup`, đường dẫn `storage/kv.json` theo `FsAssetStore`), đã sửa plan. `get` trả `{found, value}` để plugin phân biệt `null` đã lưu với chưa có key.
- Chưa kiểm: chạy thật trên Windows (plugin debug hiện `storage ok N`, N tăng mỗi lần mở lại app) — thêm vào QA M2 mục 12.1. Clippy trên Linux không kiểm code `cfg(windows)` (Task 12 không đụng).
- Review: không cần — rủi ro thấp.
- Session sau bắt đầu từ: merge `m2-task12` vào `m2`, rồi Task 11.

### 2026-12-22 · Task 10 — VisibilityPolicy, OverlayCoordinator, watcher Win32 · ⏸ chờ QA tay
- Đã làm: `domain/display/visibility_policy.rs` (`decide`, `is_touching`, `covers_monitor`, `autohide_taskbar_hidden`; 15 test). `application/overlay_coordinator.rs` (làm mới trên thread riêng qua `RefreshQueue`, gọi Win32 ngoài khóa; 9 test). `win32/system_probe.rs::snapshot` (fullscreen, pin, taskbar ẩn, cửa sổ chạm). `win32/win_events.rs` (hook foreground + locationchange gộp 100 ms, cửa sổ ẩn nhận TaskbarCreated/DPI/display/setting/power, poll 500 ms). `GlobalChanged` → làm mới overlay. `app.manage(state)` ngay sau `build` (ghi chú review M1). Tổng 183 test Rust, 53 test TS.
- Chạy thật trên máy Nhat: coordinator đặt overlay `(0,1000) 1920×80`, thread `win32-events` chạy; Brave phóng to bị nhận là cửa sổ chạm nên phần tràn bị cắt (đúng). Host 0,16% một nhân, RAM 42 MB.
- Quyết định: chữ ký lệch plan, đã ghi vào plan Task 10.
- Review vòng 1: FAIL (1 cao, 3 trung bình). Đã sửa: fullscreen nhận nhầm cửa sổ phóng to khi taskbar tự ẩn; QUNS áp cả màn phụ; TaskbarCreated mất khi probe `None`; đổi DPI không đặt lại. Mục thấp: log poll hạ `debug`, `GetMessageW -1`, bỏ qua Alt-Tab/cloak, trait sang `ports.rs` (+ luật script `ports-in-ports-rs`), `handle` private, surface async. LẶP LẠI: thêm dòng vào skill win32-adapter và architecture-guard. 190 test Rust. Review vòng 2: PASS_WITH_NOTES. Đã sửa: popup không viền phóng to (game borderless) vẫn là toàn màn hình (`has_caption`); `pending` giữ cả `foreground`; regex luật bắt `pub unsafe trait`. Còn mở (thấp, chờ QA quyết): Busy ở màn taskbar với cửa sổ nhỏ (QA 10.5b); độ trễ 300 ms sau đổi DPI có thể chưa đủ trên máy chậm (QA 10.5; nếu lỗi thì gửi thêm `force_place` từ `ScaleFactorChanged`); `send_after` sinh một thread mỗi message (gộp bằng timer khi rảnh); luật `ports-in-ports-rs` chưa có test.
- Cần Nhat: docs/qa/M2.md 10.1–10.7 (thêm 10.5b màn phụ, 10.5c Alt-Tab) (thao tác làm gián đoạn màn hình nên để Nhat tự làm).
- Session sau bắt đầu từ: Task 11 (nếu QA 10.x của Nhat không báo lỗi).

### 2026-12-21 · /milestone M1 — review toàn nhánh · ✅ xong, chờ Nhat QA
- Review vòng 1: **FAIL**, 1 cao + 3 trung bình + 8 thấp.
  - Cao: ô chữ trong form mất ký tự khi gõ (giá trị lấy thẳng từ Rust). Đã sửa: ô có bản nháp, chờ bộ gõ ghép xong mới gửi; test `text_keeps_typed_value_before_roundtrip`, `ime_composition_sends_only_final_text`.
  - TB: hộp thoại ảnh có svg mà Rust từ chối, báo nhầm "lỗi file". Đã sửa: đuôi ảnh một nguồn trong domain (`IMAGE_EXTENSIONS`, lệnh `image_extensions`), sai đuôi trả `InvalidValue`, ảnh quá 20 MB trả mã mới `FileTooLarge`.
  - TB: lệnh ghi file chạy trên main thread. Đã sửa: các lệnh đó và `list_system_fonts` là `#[tauri::command(async)]` (thread pool).
  - TB: Task 9 tự xếp rủi ro thấp. Đã ghi lại trong mục Task 9.
  - Thấp, đã sửa: `setLang` theo cảnh; overlay chờ `listen` xong mới hỏi trạng thái ban đầu; test lỗi qua `tauriScenesApi`.
  - Thấp, chưa làm: 5 mục vào backlog; `app.manage` sớm hơn ghi vào plan Task 10.
- Khám sức khỏe: check-architecture sạch; clippy `-W dead_code` không có gì; export TS không ai dùng chỉ là kiểu công khai và `PLUGIN_KINDS`/`HOST_KINDS` (giữ, mô tả giao thức). Dependency có bản mới ghi backlog, không nâng.
- LẶP LẠI: thêm dòng vào `architecture-guard` (danh sách Rust ↔ TS gõ tay) và `task-workflow` (xếp rủi ro, QA gõ phím thật).
- Review vòng 2: **PASS_WITH_NOTES**. Bản sửa vòng 1 đúng. Lỗi mới (TB): lệnh `async` không giữ thứ tự, lần gõ trước có thể ghi đè lần sau. Đã sửa: client gửi lệnh ghi nối tiếp (`serial`), test `writes_run_in_call_order_one_at_a_time`. Thấp, đã sửa: 3 test cho bản nháp của ô nhập, test khóa "20 MB" với `MAX_USER_IMAGE_BYTES`, ghi chú `ALLOWED_EXT`. Thấp, backlog: khe TOCTOU khi kiểm kích thước. LẶP LẠI: thêm dòng "lệnh async không giữ thứ tự" vào `architecture-guard`.

### 2026-12-21 · Task 9 — Cài đặt tối giản, form tự sinh · ✅ xong
- Đã làm: React 18 cho cửa sổ cài đặt: `api/client.ts` (`UiError`, `ScenesApi`), `i18n.ts`, `form/{SettingsForm, controlRegistry}` (9 loại + "chưa hỗ trợ"), `features/scenes/{ScenesTab, InstanceEditor, useScenes}`. Rust: DTO `application/settings_dto.rs`, 8 lệnh (`commands/{scenes,catalog}.rs`), port `FontCatalog` + `win32/fonts.rs`, `tauri-plugin-dialog` (quyền chỉ cho cửa sổ settings). Tổng 154 test Rust, 46 test TS.
- Chạy thật qua CDP: thêm instance debug → overlay có lớp mới; đổi nhãn/chế độ → plugin nhận ngay; đặt ảnh → URL `/u/<instance>/…`; tắt → lớp biến mất; gỡ → thư mục instance bị xóa.
- Quyết định: bản debug mở sẵn cửa sổ cài đặt vì tray tới Task 19 (ghi trong plan).
- Review: lúc đầu tự xếp thấp, sai: Task 9 thêm crate (`tauri-plugin-dialog`), quyền IPC và lệnh nhận đường dẫn file, nên là **Cao**. Review milestone M1 tính là review của Task 9 (xem mục /milestone M1).
- Cần Nhat: QA M1 mục 9.1–9.3 bằng mắt.
- Session sau bắt đầu từ: `/milestone M1`.

### 2026-12-21 · Task 8 — Composition root, plugin debug · ✅ xong
- Đã làm: `src/composition.rs` (dựng adapter → service → `AppState`, `dev_bootstrap`), `presentation/app_state.rs`, lệnh `get_resolved_scene`/`get_overlay_state`, `infrastructure/{tauri_event_publisher, system_clock}.rs`, `lib.rs` manage `Arc<PluginProtocol>` và `AppState`. Overlay lấy cảnh ban đầu bằng lệnh rồi nghe event. Plugin `plugins-dev/debug` (postMessage thô, 5 tín hiệu, 9 loại setting, `fetch("data.json")`, ô kéo được gửi `hitRegions`). 4 test composition; tổng 150 test Rust, 36 test TS.
- Chạy thật trên máy Nhat (đọc qua CDP của WebView2): iframe `sandbox="allow-scripts"`, plugin nhận `init` hợp lệ (instanceId, locale vi, geometry 1920×48, taskbarTop 16, đủ 5 tín hiệu, đủ 9 setting, ảnh `http://tdp0.localhost/p/dot.png`), `fetch` ok, storage trả lỗi đúng như dự kiến tới Task 12. Chụp màn hình: chữ debug vẽ đè lên taskbar, click vẫn xuống `Shell_TrayWnd`.
- Quyết định: `catalog.rs` dời sang Task 9; ghi vào plan cùng các chữ ký mới.
- Review: không cần — rủi ro thấp.
- Cần Nhat: không.
- Session sau bắt đầu từ: Task 9.

### 2026-12-21 · Task 7 — Overlay runtime (TS, theo class) · ✅ xong
- Đã làm: `shared/protocol.ts`, `overlay/domain/{ports, geometry, InstanceRuntime, RuntimeManager, testkit}.ts`, `overlay/MessageRouter.ts`, `overlay/adapters/{IframeChannel, TauriHostBridge}.ts`, `overlay/main.ts` nghe `scene-changed`/`overlay-state`. Rust: `application/overlay_state.rs`; `ResolvedScene`, `OverlayState` đã có trong `bindings.ts`. 36 test TS, 146 test Rust xanh.
- Quyết định: số thực trong DTO xuất ra TS là `number` (không `| null`), `settings` là `Record<string, unknown>`, bỏ feature `serde_json1`. Thêm `jsdom` ^28 (có trong Tech Stack; bản 29+ cần Node ≥ 22.13, máy đang 22.12). Storage, subscriptions, hit regions, instance_failed chưa có lệnh Rust: bridge trả lỗi hoặc chỉ ghi console tới Task 11–14 (đã ghi vào plan).
- Review: PASS_WITH_NOTES. Đã sửa cả 11 phát hiện: instance `failed` không tự mount lại; `load` lần hai → `fail("navigated")`; `destroy` có 250 ms ân hạn để plugin dọn dẹp; chỉ gửi `resize` khi geometry đổi; đổi locale thì nạp lại; bỏ làm tròn chiều cao (DPR lẻ); test cursor dịch theo `y`, z-order không nạp lại iframe; plan cập nhật; test `OverlayState::new`; router và `main.ts` không để lọt lỗi. Điều hướng trước lần `load` đầu: dời Task 12 (backlog).
- LẶP LẠI: chữ ký lệch plan (lần 3) → siết dòng trong `task-workflow`; mục backlog gán cho task mà không xử lý → thêm dòng `task-workflow`; hai lỗi mới về `destroy`/điều hướng → thêm vào `plugin-contract`.
- Cần Nhat: không (Task 6 vẫn chờ kiểm bằng mắt).
- Session sau bắt đầu từ: Task 8.

### 2026-12-21 · Task 6 — Domain Display và cửa sổ overlay · ✅ xong (cập nhật)
- Review: PASS_WITH_NOTES. Đã sửa: đổi ex-style xong gọi `SetWindowPos(SWP_FRAMECHANGED)` và log lỗi `Get/SetWindowLongPtrW`; DPI lấy bằng `GetDpiForMonitor` của đúng màn hình; test taskbar cạnh trên/dọc không tràn. Không làm `SetLayeredWindowAttributes` (lý do ở backlog). Ghi chú cho Task 10 đã vào plan (thử lại khi chưa có taskbar, gọi surface ngoài khóa, `WM_DPICHANGED`). Chạy lại trên máy Nhat: exstyle vẫn `0x80801B8`, overlay hiện, click vẫn xuyên xuống `Shell_TrayWnd`.
- LẶP LẠI: chưa trùng; thêm 2 dòng vào "Lỗi thường gặp" của `win32-adapter`.

### 2026-12-21 · Task 6 — (mục cũ) · ⏸ chờ review
- Cập nhật 2026-12-21: Claude kiểm trên màn hình Nhat, đạt 6.1, 6.3, 6.4 (chi tiết ở docs/qa/M1.md). 6.2 bấm thật bỏ dở vì Nhat đang dùng chuột; đo tự động vẫn đạt.
- Đã làm: `domain/display/geometry.rs` (ScreenRect, Dpi, TaskbarGeometry, OverlayLayout, 4 test), `infrastructure/win32/{system_probe, overlay_surface}.rs`, thêm crate `windows` 0.62 (có trong Tech Stack, cùng bản Tauri dùng). `lib.rs` đặt overlay lúc khởi động.
- Đã đo tự động trên máy Nhat: overlay `(0,1000)–(1920,1080)` (taskbar 32 px + tràn 48 px), topmost, click tại taskbar đi xuyên xuống `Shell_TrayWnd`. Sửa: bỏ `WS_EX_APPWINDOW`.
- Review: chưa chạy (task rủi ro cao). Chạy sau khi kiểm bằng mắt xong.
- Cần Nhat: nhìn dải đỏ và bấm thử taskbar, checklist `docs/qa/M1.md` mục 6.1–6.4 (hoặc cho Claude quyền xem màn hình để tự kiểm).
- Session sau bắt đầu từ: kiểm 6.1–6.4 → `/review` Task 6; song song làm Task 7.

### 2026-12-21 · Task 5 — Domain Scene, SceneService, lưu trữ có migration · ✅ xong
- Đã làm: `domain/scene/{scene, instance, layout, setting_values, scene_book, global_settings}.rs`, `application/{scene_service, scene_resolver}.rs`, `infrastructure/{json_scene_repository, migrations, fs_asset_store}.rs`, fixture `tests/fixtures/app-data/v0.json`. Đủ 20 test plan yêu cầu, thêm test lưu lỗi thì không đổi gì, xóa cảnh dọn dữ liệu, hết origin chỉ hỏng instance đó. 141 test Rust xanh.
- Quyết định: chữ ký khác plan đã ghi vào plan Task 5. SceneService sửa trên bản sao rồi mới thay, nên lưu lỗi không làm lệch bộ nhớ với file. Copy/xóa ảnh và tra catalog làm ngoài khóa. Sửa luôn `CatalogService::lock` còn `expect` (cùng lỗi review Task 4).
- Review: không cần — rủi ro thấp.
- Cần Nhat: không (câu hỏi `connect-src` vẫn mở, xem đầu file).
- Session sau bắt đầu từ: Task 6.

### 2026-12-21 · Task 4 — Protocol `tdpN` (mỗi plugin một origin), CSP, AssetRef → URL · ✅ xong
- Đã làm: `infrastructure/plugin_protocol.rs` (OriginPool 32 slot, Origin::parse, CSP, `/p/` và `/u/`, 413 khi file > 64 MB), đăng ký 32 scheme trong `lib.rs` (503 tới khi Task 8 `manage(Arc<PluginProtocol>)`). 22 test.
- Quyết định: `csp_for` nhận thêm `Origin`; tra cứu qua trait `ProtocolLookup` thay cho `PluginRepository::dir_of` (đã sửa plan Task 4 và Task 8). `Access-Control-Allow-Origin: *` cho module script/canvas từ origin `null`. `Hostname` từ chối `*.localhost`.
- Review: PASS_WITH_NOTES. Đã sửa: mutex poison không panic, handler luôn trả lời (catch_unwind → 500); chặn domain `*.localhost` trong `permissions.network`; sửa plan; giới hạn 413; test gỡ plugin không nhả slot làm lại cho thật, test CSP không chứa origin plugin khác. Còn mở, đã ghi backlog: fetch file trong gói (`connect-src` không có origin của plugin) và ảnh từ domain khai báo (cần Nhat chọn, xem "Cần Nhat"); `'unsafe-eval'`; Range cho media; mã lỗi riêng cho AssetRef xấu; plugin tự điều hướng iframe sang origin plugin khác (Task 7/12); `Origin::parse` với IPv6; gộp tra cứu hai lần trong `handle`.
- LẶP LẠI: `lock().expect` trong adapter (lần 2) → thêm vào "Lỗi thường gặp" của `architecture-guard`; chữ ký lệch plan mà chưa sửa plan (lần 2) → thêm vào `task-workflow`.
- Cần Nhat: có, câu hỏi về `connect-src` (không chặn Task 5–9).
- Session sau bắt đầu từ: Task 5.

### 2026-12-20 · Task 3 — Import/cài plugin, port, adapter, CatalogService, AppError · ✅ xong
- Đã làm: `application/{ports.rs, errors.rs, catalog_service.rs}`, `infrastructure/{zip_package_reader.rs (+ ZipPackageWriter), fs_plugin_repository.rs, test_support.rs}`, `domain/events.rs`. Thêm crate `zip` 9 (deflate). 12 test plan yêu cầu đều có, cộng thêm test cho rename-under-lock, id trùng dev/cài, `dev-folders.json` hỏng.
- Quyết định: chữ ký `PluginRepository` khác plan bản đầu (đã sửa plan). Một id chỉ là bản cài **hoặc** thư mục dev (`PluginIdConflict`). Thêm mã `PluginIdConflict`, `PreviewNotFound`. Không dùng `tempfile`. `dev-folders.json` có `schema_version` và `.bak` khi hỏng.
- Review: PASS_WITH_NOTES. Đã sửa: (1) khôi phục `.<id>.old` khi app tắt giữa lúc cài; (2) xóa đệ quy ra ngoài khóa (`purge_trash`); (3) luật id dev/cài, bỏ gói có id khác tên thư mục; (4) đếm cả entry thư mục, kiểm `archive.len()` sớm; (5) `dev-folders.json` có schema + `.bak`; (6) không panic khi mutex poisoned; (8) chặn tên trùng khác hoa thường; (7, 9, 11) ghi chú test, doc ràng buộc cùng ổ đĩa, sửa plan. Còn mở: (10) zip hỏng hiện báo `Io` — cân nhắc mã `ZipCorrupt` khi làm UI import (Task 17), đã ghi backlog. LẶP LẠI: lần đầu gặp, chưa thêm vào skill.
- Cần Nhat: không.
- Session sau bắt đầu từ: Task 4.

### 2026-12-20 · Task 2 — Domain Catalog, manifest, schema, plugin · ✅ xong
- Đã làm: `domain/shared` (`PluginId`, `AssetPath`, `LocalizedText`+`Lang`, `Fraction`, `Ratio`, `ParseError`), `domain/signal/name.rs` (`SignalName`), `domain/catalog` (`RawManifest`, `Manifest`, `ManifestValidator`, `SettingSchema` với `defaults`/`coerce`, `Permissions`/`Hostname`, `KnownCapabilities`, `Plugin`, `Capability`). 41 test domain, có đủ 18 test plan yêu cầu; fixture `src-tauri/tests/fixtures/manifests/full.json`.
- Thêm crate `thiserror` 1 và `semver` 1 (có sẵn trong Tech Stack). Không dùng crate `regex`: các regex của plan viết bằng tay.
- Chi tiết khác plan: `SettingDef { key, label, description, kind: SettingKind }` (các loại nằm ở `SettingKind`); `RawManifest::from_value` chỉ kiểm đủ trường bắt buộc, validator báo lỗi theo đường dẫn trường (`settings[3].step`). Validator còn kiểm thêm: `layout.allowed` phải chứa `default`, `defaultRegion` có `from < to`, `default` của select/range/color phải hợp lệ, `icon` và ảnh mặc định phải có trong gói.
- Review: không cần — rủi ro thấp.
- Cần Nhat: không.
- Session sau bắt đầu từ: `/next` → Task 3.

### 2026-12-20 · Task 1 — Scaffold, các lớp, specta, log, luật kiến trúc · ✅ xong
- Đã làm: crate `taskbar-decor` (lib `taskbar_decor_lib`) với 4 lớp `domain/application/infrastructure/presentation`; `tauri.conf.json` có 2 cửa sổ `overlay`, `settings` đúng plan; Vite 2 trang + vitest smoke.
- `log_sink::init` ghi `app.log` trong `app_log_dir()` (`%LOCALAPPDATA%\app.decorhost.desktop\logs`), xoay vòng 3 file × 1 MB. Tự viết writer xoay theo dung lượng vì `tracing-appender` chỉ xoay theo thời gian; vẫn dùng `tracing-appender::non_blocking`.
- `specta_builder()` (tauri-specta `=2.0.0-rc.30`, specta `=2.0.0-rc.29`, specta-typescript `=0.0.16`, ghim bản rc). Debug build export `src/shared/bindings.ts`; test `bindings_are_up_to_date` nằm ở `src-tauri/tests/bindings.rs` (đã sửa plan) vì presentation/ không được dùng `std::fs`.
- Đã thấy `domain_is_pure` đỏ khi thêm `use std::fs;` vào domain, rồi xóa. Không thêm `@types/node`: `vite.config.ts` dùng đường dẫn tương đối.
- Review: không cần — rủi ro thấp.
- Cần Nhat: không.
- Session sau bắt đầu từ: `/next` → Task 2 (Domain Catalog).

### 2026-12-20 · Mốc M0 — QA · ✅
- Đã làm: theo yêu cầu của Nhat, AI chạy `docs/qa/M0.md` trên máy Nhat. 6/6 ✅. Câu (e): toggle `ignore_cursor` đạt 61.1 lần/s, không thấy nhấp nháy, nhưng chỉ 8/20 click được nhận → Task 14 không bật/tắt theo nhịp. Tick Task 0 Step 2.
- Cần Nhat: merge PR M0.
- Session sau bắt đầu từ: `/next` → Task 1 sau khi merge.

### 2026-12-19 · Mốc M0 — `/milestone` · ⏸ chờ Nhat QA
- Đã làm: Task 0 ✅ (câu (e) ⏸). Review cả nhánh `main..m0-spike`: cùng phạm vi với hai vòng `/review` của Task 0 (vòng 2 PASS_WITH_NOTES, đã sửa hết). Khám sức khỏe: `check-architecture` sạch. App chính chưa có code (`src-tauri/`, `package.json` chưa tồn tại), nên chưa có code chết hay dependency để kiểm. Spike là code bỏ đi, không kiểm.
- Checklist QA: `docs/qa/M0.md`.
- Chưa push, chưa có PR: repo chưa có git remote và máy chưa cài `gh`.
- Cần Nhat: QA `docs/qa/M0.md` (bước 5–6 là câu (e)); thêm remote GitHub nếu muốn có PR, hoặc merge thẳng `m0-spike` vào `main`.
- Session sau bắt đầu từ: sau khi M0 được merge, `/next` → Task 1.

### 2026-12-19 · Task 0 — Spike cách ly iframe WebView2 · ✅ xong (câu (e) ⏸ chờ Nhat)
- Đã làm: AI tự chạy QA bước 1–7 (Nhat cấp quyền) và đo bằng `Get-CimInstance`. Mở rộng spike (`SPIKE_FRAMES`, `SPIKE_RELOAD`, `SPIKE_AUTO`, lệnh Rust giết renderer qua `webview2-com`; Nhat đồng ý thêm crate cho spike). Viết kết luận `docs/spikes/2026-webview2-isolation.md`.
- Kết quả chính: overlay không treo; nhưng plugin chung origin thì chung renderer, một plugin treo làm đứng mọi plugin. Gỡ iframe hay reload webview không giải phóng renderer. Origin riêng + giết renderer qua `GetProcessExtendedInfos` thì cách ly được; nạp lại mất ~0.3 s.
- Quyết định: [ADR 0007](decisions/0007-moi-plugin-mot-origin-giet-renderer.md) (đề xuất). Đã sửa plan Task 0, 4, 7, 11, Global Constraints, File Structure, và `docs/architecture.md`. Không cần `/spec-change`: hành vi plugin nhìn thấy không đổi. Thêm 2 mục vào backlog.
- Review: vòng 1 **FAIL** (2 cao: treo phải tính theo plugin vì các instance chung renderer; luật "mọi frame thuộc plugin" phải là hàm thuần có test). Đã sửa cả 11 phát hiện ở plan/ADR (dc5cc2b). Vòng 2 **PASS_WITH_NOTES**; đã sửa 4 ghi chú (hết slot chỉ fail instance đó, comment `HostBridge`, đồng bộ doc spike, lệnh test Task 11). Thêm bảng "Lỗi thường gặp" vào skill `task-workflow` (quên đồng bộ doc phụ khi đổi ADR).
- Nhat duyệt (2026-12-19): ADR 0007 chuyển sang "Chấp nhận"; đồng ý thêm crate `webview2-com` 0.39 và `windows-core` 0.62 vào app chính, dùng ở Task 11.
- Cần Nhat: bước 8–9 QA (câu (e)), không chặn.
- Session sau bắt đầu từ: `/next` → Task 1 (sau khi M0 đóng).

### 2026-12-18 · Task 0 — Spike cách ly iframe WebView2 · ⏸ dừng
- Đã làm: Step 1. App Tauri tối giản ở `spikes/webview2-isolation/` (host có đồng hồ rAF, 3 iframe sandbox A/B/C qua protocol `spike`, heartbeat và watchdog phía Rust, nút đổi `ignore_cursor` mỗi 16 ms). Đã soạn sẵn khung kết quả `docs/spikes/2026-webview2-isolation.md`.
- Chưa build được: máy chưa có Rust/cargo và VS Build Tools, nên code spike **chưa được biên dịch lần nào**.
- 2026-12-19: đã biên dịch thử trên Linux (cloud): `cargo build` sạch, không có warning; script trong 4 trang HTML qua `node --check`; iframe có `sandbox="allow-scripts"`. Riêng icon: Linux cần `icons/icon.png`, Windows dùng `icon.ico` có sẵn, nên không phải sửa. Vẫn cần chạy thật trên Windows để có số liệu.
- 2026-12-19: máy đã có Rust 1.100.1 (`~/.cargo/bin`, Git Bash chưa có trong PATH) và VS 2022 Build Tools. `cargo build` trong `spikes/webview2-isolation/src-tauri` xong sau 3 phút, không lỗi. Chỉ còn chạy checklist QA thủ công.
- Review: chưa (sẽ chạy `/review` sau khi có kết luận, vì Task 0 thuộc nhóm rủi ro cao).
- Cần Nhat: cài toolchain theo `docs/SETUP-AI.md` bước 1, chạy `cargo run` trong `spikes/webview2-isolation/src-tauri`, điền `docs/qa/M0-webview2-isolation.md`. Nếu build lỗi thì dán log cho AI sửa.
- Session sau bắt đầu từ: đọc kết quả QA → viết kết quả và kết luận vào doc spike (Step 3) → commit (Step 4).

### 2026-12-18 · Khởi tạo bộ khung quản lý AI · ✅
- Đã làm: thêm docs (spec, plan v2, kiến trúc, review), CLAUDE.md, 7 skill nội bộ, agent reviewer, 5 lệnh, hook, pre-commit.
- Quyết định: ADR 0001–0006.
- Cần Nhat: làm các bước trong `docs/SETUP-AI.md` (git init, cài hook, cài Node/Rust).
- Session sau bắt đầu từ: `/next` → Task 0.
