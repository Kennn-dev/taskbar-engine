// Tính chỗ đặt trên taskbar: mọi phép dời và co giãn giữ 0 ≤ từ < đến ≤ 1.
import type { Layout } from "../../api/client";

export type Region = Extract<Layout, { kind: "region" }>;
export type Edge = "from" | "to" | "both";

/** Đoạn hẹp nhất, cũng là một nấc. */
export const STEP = 0.01;
const round = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

/** Dời cả đoạn, hoặc một mép, đi `by` (phần của taskbar). */
export function shift(r: Region, edge: Edge, by: number): Region {
  if (edge === "from") {
    return { ...r, from: round(clamp(r.from + by, 0, r.to - STEP)) };
  }
  if (edge === "to") {
    return { ...r, to: round(clamp(r.to + by, r.from + STEP, 1)) };
  }
  const d = clamp(by, -r.from, 1 - r.to);
  return { ...r, from: round(r.from + d), to: round(r.to + d) };
}
