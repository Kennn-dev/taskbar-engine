// Đổi cảnh, màn hay plugin thì nút vừa bấm có thể bị gỡ, và focus rơi về đầu trang: người
// dùng bàn phím phải Tab lại từ đầu. Khi đó đưa focus tới tiêu đề của phần chính.
import { useEffect, useRef } from "react";

export function useKeepFocus(...place: unknown[]) {
  const had = useRef(false);
  useEffect(() => {
    const seen = () => (had.current = true);
    document.addEventListener("focusin", seen, { once: true });
    return () => document.removeEventListener("focusin", seen);
  }, []);
  useEffect(() => {
    const at = document.activeElement;
    if (!had.current || (at && at !== document.body)) return;
    const title = document.querySelector<HTMLElement>(".pane h1");
    if (!title) return;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }, place);
}
