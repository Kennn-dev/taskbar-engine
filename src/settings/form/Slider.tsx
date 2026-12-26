// Thanh trượt kèm số đang chọn, tự giữ bản nháp trong lúc kéo.
import type { InputHTMLAttributes } from "react";
import { useLatest, type Write } from "./useLatest";

export function Slider({
  value,
  onChange,
  format = String,
  ...rest
}: Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type"
> & {
  value: number;
  format?(v: number): string;
  /** Resolve khi `value` đã là giá trị mới lưu. */
  onChange: Write<number>;
}) {
  const [shown, change] = useLatest(value, onChange);
  return (
    <span className="slider">
      <input
        {...rest}
        type="range"
        value={shown}
        aria-valuetext={format(shown)}
        onChange={(e) => {
          const v = Number(e.target.value);
          change(() => v);
        }}
      />
      <output>{format(shown)}</output>
    </span>
  );
}
