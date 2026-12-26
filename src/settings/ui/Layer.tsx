// Lớp phủ kiểu hộp thoại: đưa focus vào, giữ Tab ở trong, Esc để đóng, đóng xong trả focus.
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { useLeave } from "./leave";

const FOCUSABLE =
  "button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]";

/** Hộp thoại mờ đi cùng tấm nền tối của nó. */
const withScrim = (el: HTMLElement) => el.closest<HTMLElement>(".scrim") ?? el;

/** Các lớp đang mở, lớp trên cùng ở cuối. */
const open: HTMLElement[] = [];

export function Layer({
  role = "dialog",
  labelledBy,
  describedBy,
  className,
  onClose,
  children,
}: {
  role?: "dialog" | "alertdialog";
  labelledBy: string;
  describedBy?: string;
  className: string;
  onClose(): void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useLeave(ref, withScrim);

  useLayoutEffect(() => {
    const opener = document.activeElement;
    const first = ref.current?.querySelector<HTMLElement>("[data-first]");
    (first ?? ref.current)?.focus();
    const giveBack = () => {
      // Nút đã mở lớp này có thể không còn (mục trong menu): về nút mở menu.
      const back =
        opener instanceof HTMLElement &&
        opener !== document.body &&
        opener.isConnected
          ? opener
          : document.querySelector<HTMLElement>("[data-menu]");
      back?.focus();
    };
    // Phần bên dưới còn `inert` tới khi React cập nhật xong, chưa nhận focus được.
    return () => queueMicrotask(giveBack);
  }, []);

  // Nút đang focus mà bị tắt (lúc chờ) thì focus rơi về `body`, và phím không tới lớp này
  // nữa: Tab sẽ đi vào phần bị che. Bắt lại ở `document`, chỉ với lớp trên cùng.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    open.push(el);
    const onLostKey = (e: globalThis.KeyboardEvent) => {
      const at = document.activeElement;
      if (open[open.length - 1] !== el || (at && at !== document.body)) return;
      if (e.key === "Escape") close.current();
      else if (e.key === "Tab") el.focus(); // trình duyệt đi tiếp từ đây vào mục đầu
    };
    document.addEventListener("keydown", onLostKey);
    return () => {
      document.removeEventListener("keydown", onLostKey);
      open.splice(open.indexOf(el), 1);
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !ref.current) return;
    e.stopPropagation();
    const all = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (e.shiftKey ? at <= 0 : at === all.length - 1) {
      e.preventDefault();
      (e.shiftKey ? all[all.length - 1] : all[0])?.focus();
    }
  };

  return (
    <section
      ref={ref}
      role={role}
      aria-modal="true"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      tabIndex={-1}
      className={className}
      onKeyDown={onKeyDown}
    >
      {children}
    </section>
  );
}
