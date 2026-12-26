import type { ReactNode } from "react";
import type { SceneBook } from "../../api/client";

const COLORS = 6;

/** Chữ trên ô cảnh: số ở cuối tên, không có thì hai chữ cái đầu. */
export function initials(name: string): string {
  const number = /\d+$/.exec(name.trim())?.[0];
  if (number) return number.slice(-3);
  const words = name.split(/\s+/).filter(Boolean).slice(0, 2);
  return words.map((w) => [...w][0]!.toUpperCase()).join("");
}

/** Ảnh đại diện của cảnh, hoặc chữ cái đầu trên màu của cảnh. */
export function SceneTile({
  scene,
  index,
  children,
}: {
  scene: SceneBook["scenes"][number];
  /** Vị trí trong danh sách cảnh: quyết định màu. */
  index: number;
  children?: ReactNode;
}) {
  return (
    <span className={`tile c${index % COLORS}`} aria-hidden="true">
      {scene.avatar ? <img alt="" src={scene.avatar} /> : initials(scene.name)}
      {children}
    </span>
  );
}
