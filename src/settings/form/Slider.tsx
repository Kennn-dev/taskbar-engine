// Thanh trượt giữ giá trị đang kéo: giá trị từ Rust về chậm (IPC + lưu file), nếu hiện
// thẳng nó thì con trượt giật về chỗ cũ sau mỗi bước.
import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";

export interface SliderProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type"
> {
  value: number;
  onChange(v: number): void;
  format?(v: number): string;
}

export function Slider({
  value,
  onChange,
  format = String,
  ...rest
}: SliderProps) {
  const [draft, setDraft] = useState<number | null>(null);
  const pressed = useRef(false);
  useEffect(() => {
    if (!pressed.current) setDraft(null);
  }, [value]);
  const shown = draft ?? value;
  return (
    <>
      <input
        {...rest}
        type="range"
        value={shown}
        onPointerDown={() => (pressed.current = true)}
        onPointerUp={() => (pressed.current = false)}
        onPointerCancel={() => (pressed.current = false)}
        onBlur={() => {
          pressed.current = false;
          setDraft(null);
        }}
        onChange={(e) => {
          const v = Number(e.target.value);
          setDraft(v);
          onChange(v);
        }}
      />
      <output>{format(shown)}</output>
    </>
  );
}
