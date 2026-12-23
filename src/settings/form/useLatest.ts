// Bản nháp cho điều khiển kéo liên tục (thanh trượt, ô màu). Mỗi lần ghi phải đợi Rust lưu
// file, nên: hiện giá trị đang kéo, và khi đang có lệnh chạy thì chỉ giữ lại giá trị mới
// nhất để gửi tiếp. Ghi xong hết (kể cả lỗi) thì hiện lại giá trị đã lưu.
import { useCallback, useRef, useState } from "react";

export type Write<T> = (v: T) => Promise<unknown> | void;

/**
 * `write` phải resolve sau khi `saved` đã được tải lại. Hàm đặt giá trị nhận hàm sửa từ bản
 * mới nhất, để hai lần đổi liền nhau không ghi đè nhau.
 */
export function useLatest<T>(
  saved: T,
  write: Write<T>,
): [T, (change: (current: T) => T) => void] {
  const [draft, setDraft] = useState<{ v: T } | null>(null);
  const shown = useRef<T>(saved);
  const waiting = useRef<{ v: T } | null>(null);
  const busy = useRef(false);
  const writeNow = useRef(write);
  writeNow.current = write;
  if (!draft && !busy.current) shown.current = saved;

  const change = useCallback((f: (current: T) => T) => {
    const v = f(shown.current);
    shown.current = v;
    waiting.current = { v };
    setDraft({ v });
    if (busy.current) return;
    busy.current = true;
    void (async () => {
      while (waiting.current) {
        const next = waiting.current.v;
        waiting.current = null;
        try {
          await writeNow.current(next);
        } catch (e) {
          console.error("không lưu được", e);
        }
      }
      busy.current = false;
      setDraft(null);
    })();
  }, []);

  return [draft ? draft.v : saved, change];
}
