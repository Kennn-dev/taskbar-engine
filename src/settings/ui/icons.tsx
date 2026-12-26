// Biểu tượng vẽ tay của cửa sổ cài đặt. Đều là hình trang trí: nút tự có nhãn chữ.
import type { SVGProps } from "react";

const stroke: SVGProps<SVGSVGElement> = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
};

export function LogoIcon() {
  return (
    <svg width="48" height="48" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#2f6ce0" />
      <g {...stroke} stroke="#fff" strokeWidth={2.8}>
        <path d="M12 6.5h5a3.6 3.6 0 0 1 0 7.2h-5zM12 13.7h5.8a3.6 3.6 0 0 1 0 7.2H12zM12 6.5v14.4" />
        <path d="M7.5 25.6h17" />
      </g>
    </svg>
  );
}

export const GearIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...stroke} strokeWidth={2}>
    <circle cx="12" cy="12" r="3" />
    <circle cx="12" cy="12" r="6.6" />
    <path
      d="M12 2.2v3.2M12 18.6v3.2M2.2 12h3.2M18.6 12h3.2M5.07 5.07l2.26 2.26M16.67 16.67l2.26 2.26M5.07 18.93l2.26-2.26M16.67 7.33l2.26-2.26"
      strokeWidth={3.2}
      strokeLinecap="butt"
    />
  </svg>
);

export const CloseIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" {...stroke}>
    <path d="M3 3l12 12M15 3L3 15" />
  </svg>
);

export const ChevronIcon = () => (
  <svg width="14" height="10" viewBox="0 0 14 10" {...stroke}>
    <path d="M2 2l5 5 5-5" />
  </svg>
);

const thin = { ...stroke, strokeWidth: 1, strokeLinecap: "square" as const };

export const MinimizeIcon = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" {...thin}>
    <path d="M1.5 6.5h9" />
  </svg>
);

export const MaximizeIcon = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" {...thin}>
    <rect x="1.5" y="1.5" width="9" height="9" />
  </svg>
);

export const RestoreIcon = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" {...thin}>
    <path d="M1.5 3.5h7v7h-7zM3.5 3.5v-2h7v7h-2" />
  </svg>
);

export const ThinCloseIcon = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" {...thin}>
    <path d="M1.5 1.5l9 9M10.5 1.5l-9 9" />
  </svg>
);

export const InfoIcon = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" {...stroke} strokeWidth={2}>
    <circle cx="10" cy="10" r="7.5" />
    <path d="M10 9.2v4.3M10 6.3v.1" />
  </svg>
);

export const WarnIcon = () => (
  <svg width="18" height="20" viewBox="0 0 18 20" {...stroke} strokeWidth={2}>
    <path d="M9 3.5L16.5 16.5h-15zM9 8.5v3.6M9 14.3v.1" />
  </svg>
);

export const DotIcon = () => (
  <svg width="18" height="20" viewBox="0 0 18 20" aria-hidden="true">
    <circle cx="9" cy="10.5" r="3" fill="currentColor" />
  </svg>
);

export const GripIcon = () => (
  <svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true">
    <g fill="currentColor">
      {[2, 8, 14].flatMap((y) =>
        [2, 8].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.5" />),
      )}
    </g>
  </svg>
);
