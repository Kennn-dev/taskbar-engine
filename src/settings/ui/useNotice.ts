// Thông báo nổi ở cuối cửa sổ. Tin thường tự tắt sau 10 giây; lỗi nằm đó tới khi đóng.
import { useCallback, useEffect, useMemo, useState } from "react";

export interface NoticeAction {
  label: string;
  run(): void;
}
export interface Notice {
  kind: "info" | "error";
  text: string;
  action?: NoticeAction;
}
export interface Notices {
  notice: Notice | null;
  say(text: string, action?: NoticeAction): void;
  fail(text: string): void;
  close(): void;
  /** Đang báo lỗi thì đóng: người dùng đã làm việc khác. */
  clearError(): void;
  /** Đang trỏ chuột hay focus vào thông báo: đừng tắt nó. */
  hold(on: boolean): void;
}

export const NOTICE_MS = 10_000;

export function useNotice(): Notices {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [held, hold] = useState(false);

  useEffect(() => {
    if (notice?.kind !== "info" || held) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice, held]);

  const show = useCallback((n: Notice | null) => {
    hold(false);
    setNotice(n);
  }, []);
  const say = useCallback(
    (text: string, action?: NoticeAction) =>
      show({ kind: "info", text, action }),
    [show],
  );
  const fail = useCallback(
    (text: string) => show({ kind: "error", text }),
    [show],
  );
  const close = useCallback(() => show(null), [show]);
  const clearError = useCallback(
    () => setNotice((n) => (n?.kind === "error" ? null : n)),
    [],
  );
  return useMemo(
    () => ({ notice, say, fail, close, clearError, hold }),
    [notice, say, fail, close, clearError],
  );
}
