import type { InputHTMLAttributes } from "react";

/** Công tắc bật/tắt. Nhãn: `aria-label`, hoặc thẻ `label` bao ngoài. */
export function Switch({
  onChange,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "type"> & {
  onChange(on: boolean): void;
}) {
  return (
    <input
      {...rest}
      type="checkbox"
      role="switch"
      className="switch"
      onChange={(e) => onChange(e.target.checked)}
    />
  );
}
