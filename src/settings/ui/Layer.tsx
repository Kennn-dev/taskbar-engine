// Lớp phủ kiểu hộp thoại: đưa focus vào, giữ Tab ở trong, Esc để đóng, đóng xong trả focus.
import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";

const FOCUSABLE =
  "button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]";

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

  useLayoutEffect(() => {
    const opener = document.activeElement;
    const first = ref.current?.querySelector<HTMLElement>("[data-first]");
    (first ?? ref.current)?.focus();
    return () => {
      // Nút đã mở lớp này có thể không còn (mục trong menu): về nút mở menu.
      const back =
        opener instanceof HTMLElement &&
        opener !== document.body &&
        opener.isConnected
          ? opener
          : document.querySelector<HTMLElement>("[data-menu]");
      back?.focus();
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
