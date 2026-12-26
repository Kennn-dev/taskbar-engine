// Ô gõ số có giới hạn: đang gõ dở hay gõ quá giới hạn thì chưa gửi, rời ô thì về số đang có.
import type { InputHTMLAttributes } from "react";
import { useDraft } from "./useDraft";

export function NumberBox({
  value,
  min,
  max,
  step,
  onChange,
  ...rest
}: Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type" | "min" | "max" | "step"
> & {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange(v: number): void;
}) {
  const draft = useDraft(String(value), (s) => {
    const n = Number(s);
    if (s.trim() === "" || !(n >= min && n <= max)) return;
    // Về đúng nấc như con trượt; làm tròn để 0.1 + 0.2 không thành 0.30000000000000004.
    const snapped = min + Math.round((n - min) / step) * step;
    onChange(Number(Math.min(max, snapped).toFixed(6)));
  });
  return (
    <input
      {...rest}
      {...draft}
      type="number"
      className="input number"
      min={min}
      max={max}
      step={step}
    />
  );
}
