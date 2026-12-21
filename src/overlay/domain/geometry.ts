// Hình học của một instance trong overlay (CSS px). Spec mục 6.
import type { LayoutDto, OverlayState } from "../../shared/bindings";

/** Hình học gửi cho plugin (spec mục 6). */
export type PluginGeometry = {
  width: number;
  height: number;
  taskbarTop: number;
  taskbarHeight: number;
  overflowAllowed: boolean;
  dpr: number;
};

export type InstanceGeometry = {
  left: number;
  top: number;
  width: number;
  height: number;
  plugin: PluginGeometry;
};

/**
 * Instance nằm sát đáy overlay. Cao `taskbarHeight × heightRatio` (ratio 1 = chỉ
 * phủ taskbar), không quá chiều cao overlay. Region chiếm `[from, to)` chiều ngang.
 */
export function instanceGeometry(layout: LayoutDto, s: OverlayState): InstanceGeometry {
  const W = s.overlay.width;
  const H = s.overlay.height;
  const left = layout.kind === "region" ? layout.from * W : 0;
  const width = layout.kind === "region" ? (layout.to - layout.from) * W : W;
  const wanted = s.taskbarHeight * Math.max(1, layout.heightRatio);
  // Không làm tròn: với DPR lẻ, taskbar có thể cao 38,4 CSS px.
  const height = Math.min(H, wanted);
  const top = H - height;
  return {
    left,
    top,
    width,
    height,
    plugin: {
      width,
      height,
      // Bất biến từ Rust (OverlayLayout::compute): đáy overlay trùng đáy taskbar,
      // nên mép taskbar nằm cách đáy instance đúng `taskbarHeight`.
      taskbarTop: Math.max(0, height - s.taskbarHeight),
      taskbarHeight: s.taskbarHeight,
      overflowAllowed: s.overflowAllowed,
      dpr: s.dpr,
    },
  };
}
