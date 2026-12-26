// Màu nền của một plugin, lấy từ chính biểu tượng của nó (manifest không có mục màu).
import { useEffect, useState } from "react";

export const NO_TINT = "#3f434d";

/**
 * Màu trung bình của các điểm có màu, ép về độ sáng vừa phải để chữ trắng đọc được.
 * `null` khi hình chỉ có đen, trắng, xám.
 */
export function tintOf(rgba: Uint8ClampedArray): string | null {
  let r = 0;
  let g = 0;
  let b = 0;
  let sum = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const [x, y, z, a] = [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!, rgba[i + 3]!];
    const max = Math.max(x, y, z);
    // Điểm càng rực càng nặng; nền trong suốt và viền đen trắng không tính.
    const w = max === 0 ? 0 : ((max - Math.min(x, y, z)) / max) * (a / 255);
    if (w < 0.15) continue;
    r += x * w;
    g += y * w;
    b += z * w;
    sum += w;
  }
  if (sum === 0) return null;
  const mean = [r / sum, g / sum, b / sum];
  const luma = 0.2126 * mean[0]! + 0.7152 * mean[1]! + 0.0722 * mean[2]!;
  const k = Math.min(1.4, 78 / Math.max(luma, 1));
  const hex = (v: number) =>
    Math.min(255, Math.round(v * k))
      .toString(16)
      .padStart(2, "0");
  return `#${mean.map(hex).join("")}`;
}

const known = new Map<string, string>();
const SIZE = 24;

function measure(icon: string, done: (tint: string) => void): void {
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, SIZE, SIZE);
    done(tintOf(ctx.getImageData(0, 0, SIZE, SIZE).data) ?? NO_TINT);
  };
  img.src = icon;
}

export function useTint(icon: string | null | undefined): string {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!icon || known.has(icon)) return;
    let live = true;
    measure(icon, (tint) => {
      known.set(icon, tint);
      if (live) redraw((n) => n + 1);
    });
    return () => {
      live = false;
    };
  }, [icon]);
  return (icon && known.get(icon)) || NO_TINT;
}
