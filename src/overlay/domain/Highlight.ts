// Viền nét đứt quanh instance đang được sửa trong cửa sổ cài đặt.
import type { InstanceGeometry } from "./geometry";

export class Highlight {
  private box: HTMLElement | null = null;

  constructor(private readonly container: HTMLElement) {}

  /** Vẽ quanh `g`, trên lớp `z`; `null` là bỏ viền. */
  show(g: InstanceGeometry | null, z: number): void {
    if (!g) {
      this.box?.remove();
      this.box = null;
      return;
    }
    if (!this.box) {
      this.box = this.container.ownerDocument.createElement("div");
      this.box.dataset.highlight = "";
      Object.assign(this.box.style, {
        position: "absolute",
        boxSizing: "border-box",
        border: "2px dashed #4da3ff",
        pointerEvents: "none",
      });
      this.container.append(this.box);
    }
    Object.assign(this.box.style, {
      left: `${g.left}px`,
      top: `${g.top}px`,
      width: `${g.width}px`,
      height: `${g.height}px`,
      zIndex: String(z),
    });
  }
}
