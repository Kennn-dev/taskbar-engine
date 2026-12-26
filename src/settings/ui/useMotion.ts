// Vừa đổi gì (cảnh, màn hay plugin) để CSS chọn chuyển động. Chỉ có mặt trong lúc chạy.
import { useEffect, useState } from "react";

export type Motion = "down" | "up" | "screen" | "plugin";

export interface Place {
  screen: string;
  /** Cảnh đang dùng; `null` khi chưa tải xong. */
  scene: string | null;
  plugin: string | null;
}

/** Dài hơn chuyển động dài nhất trong `settings.css`. */
export const MOTION_MS = 600;

export function motionOf(from: Place, to: Place, scenes: string[]): Motion | null {
  if (from.scene === null || to.scene === null) return null;
  if (from.screen !== to.screen) return "screen";
  if (to.screen !== "scene") return null;
  if (from.scene !== to.scene) {
    return scenes.indexOf(to.scene) < scenes.indexOf(from.scene) ? "up" : "down";
  }
  return from.plugin === to.plugin ? null : "plugin";
}

export function useMotion(place: Place, scenes: string[]): Motion | undefined {
  const [at, setAt] = useState(place);
  const [now, setNow] = useState<{ motion: Motion } | null>(null);
  if (
    at.screen !== place.screen ||
    at.scene !== place.scene ||
    at.plugin !== place.plugin
  ) {
    // Đặt ngay lúc render: nội dung mới và chuyển động của nó phải hiện cùng một lượt.
    setAt(place);
    const motion = motionOf(at, place, scenes);
    if (motion) setNow({ motion });
  }
  useEffect(() => {
    if (!now) return;
    const timer = setTimeout(() => setNow(null), MOTION_MS);
    return () => clearTimeout(timer);
  }, [now]);
  return now?.motion;
}
