// Cho một phần tử vừa bị gỡ mờ dần thay vì biến mất ngay. React gỡ thật như thường (focus,
// trình đọc màn hình và test thấy ngay trạng thái mới); thứ mờ đi chỉ là một bản chụp.
import { useLayoutEffect, type RefObject } from "react";

const LEAVE_MS = 150;

const wantsLessMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true;

function snapshot(el: HTMLElement): HTMLElement {
  const box = el.getBoundingClientRect();
  const copy = el.cloneNode(true) as HTMLElement;
  copy.classList.add("leaving");
  copy.inert = true;
  copy.setAttribute("aria-hidden", "true");
  for (const e of [copy, ...copy.querySelectorAll("[id]")]) e.removeAttribute("id");
  Object.assign(copy.style, {
    position: "fixed",
    inset: "auto",
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    margin: "0",
  });
  return copy;
}

/** Bản chụp bắt đầu từ đầu trang; đưa nó về đúng chỗ đang cuộn. */
function copyScroll(from: number[], to: HTMLElement) {
  [to, ...to.querySelectorAll<HTMLElement>("*")].forEach((e, i) => {
    if (from[i]) e.scrollTop = from[i];
  });
}

/** Khi component gỡ đi, `pick(ref)` mờ dần tại chỗ. */
export function useLeave(
  ref: RefObject<HTMLElement>,
  pick: (el: HTMLElement) => HTMLElement = (el) => el,
) {
  useLayoutEffect(() => {
    const el = ref.current && pick(ref.current);
    return () => {
      const home = el?.closest<HTMLElement>(".notices, .app");
      if (!el || !home || !el.animate || wantsLessMotion()) return;
      const copy = snapshot(el);
      const scrolled = [el, ...el.querySelectorAll("*")].map((e) => e.scrollTop);
      // Chờ React gỡ xong. Còn trong trang thì đây không phải là gỡ (StrictMode chạy thử).
      queueMicrotask(() => {
        if (el.isConnected || !home.isConnected) return;
        home.append(copy);
        copyScroll(scrolled, copy);
        copy.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: LEAVE_MS,
          easing: "cubic-bezier(0.4, 0, 1, 1)",
        }).onfinish = () => copy.remove();
      });
    };
    // Phần tử gốc không đổi trong đời component.
  }, []);
}
