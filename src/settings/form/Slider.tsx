// Thanh trượt kèm số đang chọn. `Slider` tự giữ bản nháp; `SliderView` để nơi gọi giữ.
import type { InputHTMLAttributes } from "react";
import { useLatest, type Write } from "./useLatest";

interface Base extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type"
> {
  value: number;
  format?(v: number): string;
}

export function SliderView({
  value,
  onChange,
  format = String,
  ...rest
}: Base & { onChange(v: number): void }) {
  return (
    <>
      <input
        {...rest}
        type="range"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <output>{format(value)}</output>
    </>
  );
}

export function Slider({
  value,
  onChange,
  ...rest
}: Base & {
  /** Resolve khi `value` đã là giá trị mới lưu. */
  onChange: Write<number>;
}) {
  const [shown, change] = useLatest(value, onChange);
  return <SliderView {...rest} value={shown} onChange={(v) => change(() => v)} />;
}
