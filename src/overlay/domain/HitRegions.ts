// Vùng nhận click của plugin (spec phần tương tác): kiểm dữ liệu, đổi sang toạ độ
// overlay, và báo host không quá ~30 lần/giây.
import type { HitRectDto, InstanceRegionsDto } from "../../shared/bindings";
import type { InstanceGeometry } from "./geometry";
import type { Later } from "./InstanceRuntime";

export const MAX_HIT_RECTS = 32;
export const HIT_REPORT_MS = 33;
/** Số phần tử tối đa được xét trong một tin của plugin. */
export const MAX_SCANNED = 256;

/** Dữ liệu từ plugin: bỏ rect sai kiểu, không hữu hạn hay rỗng, rồi giữ tối đa 32. */
export function parseHitRects(data: unknown): HitRectDto[] {
  if (!Array.isArray(data)) return [];
  const out: HitRectDto[] = [];
  for (const r of data.slice(0, MAX_SCANNED) as unknown[]) {
    if (out.length === MAX_HIT_RECTS) break;
    if (typeof r !== "object" || r === null) continue;
    const { x, y, w, h } = r as Record<string, unknown>;
    if (!finite(x) || !finite(y) || !finite(w) || !finite(h) || w <= 0 || h <= 0) continue;
    out.push({ x, y, w, h });
  }
  return out;
}

function finite(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/**
 * Toạ độ instance → toạ độ overlay, cắt theo phần nhìn thấy của iframe. Phần tràn đang
 * bị cắt (`overflowAllowed = false`) không được chặn click của cửa sổ bên dưới.
 */
export function toOverlayRects(rects: readonly HitRectDto[], g: InstanceGeometry): HitRectDto[] {
  const minY = g.plugin.overflowAllowed ? 0 : g.plugin.taskbarTop;
  const out: HitRectDto[] = [];
  for (const r of rects) {
    const x = Math.max(0, r.x);
    const y = Math.max(minY, r.y);
    const w = Math.min(g.width, r.x + r.w) - x;
    const h = Math.min(g.height, r.y + r.h) - y;
    if (w > 0 && h > 0) out.push({ x: g.left + x, y: g.top + y, w, h });
  }
  return out;
}

/** Gửi ảnh chụp mới nhất của mọi vùng: ngay lần đầu, rồi gộp trong mỗi 33 ms. */
export class HitRegionReporter {
  private sent: string | null = null;
  private cooling = false;
  private dirty = false;

  constructor(
    private readonly snapshot: () => InstanceRegionsDto[],
    private readonly report: (regions: InstanceRegionsDto[]) => void,
    private readonly later: Later,
  ) {}

  /** Có thể có gì đó đã đổi (vùng, hình học, trạng thái instance). */
  touch(): void {
    if (this.cooling) this.dirty = true;
    else this.flush();
  }

  private flush(): void {
    const regions = this.snapshot();
    const key = JSON.stringify(regions);
    if (key === this.sent) return;
    this.sent = key;
    this.report(regions);
    this.cooling = true;
    this.later(() => {
      this.cooling = false;
      if (!this.dirty) return;
      this.dirty = false;
      this.flush();
    }, HIT_REPORT_MS);
  }
}
