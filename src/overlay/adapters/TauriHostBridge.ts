// HostBridge thật, nói chuyện với Rust qua Tauri.
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { commands, type InstanceRegionsDto, type OverlayState, type ResolvedScene } from "../../shared/bindings";
import type { HostBridge } from "../domain/ports";

/** Lỗi Rust (`AppError { code, detail }`) thành `Error` có mã ở đầu, để plugin đọc được. */
function storageError(e: unknown): Error {
  if (typeof e === "object" && e !== null && typeof (e as { code?: unknown }).code === "string") {
    const { code, detail } = e as { code: string; detail?: string | null };
    return new Error(detail ? `${code}: ${detail}` : code);
  }
  return e instanceof Error ? e : new Error(String(e));
}

export class TauriHostBridge implements HostBridge {
  /** Hàng đợi storage theo từng instance (xem `queue`). */
  private tails = new Map<string, Promise<unknown>>();

  /**
   * Lệnh storage chạy trên thread pool phía Rust nên không giữ thứ tự gọi. Gửi nối tiếp
   * theo từng instance để `set` rồi `get` ngay sau đó luôn thấy giá trị mới.
   */
  private queue<T>(instanceId: string, op: () => Promise<T>): Promise<T> {
    const tail = this.tails.get(instanceId) ?? Promise.resolve();
    const run = tail.then(op, op);
    const settled = run.catch(() => undefined);
    this.tails.set(instanceId, settled);
    void settled.then(() => {
      if (this.tails.get(instanceId) === settled) this.tails.delete(instanceId);
    });
    return run.catch((e: unknown) => {
      throw storageError(e);
    });
  }

  storageGet(instanceId: string, key: string): Promise<unknown> {
    return this.queue(instanceId, async () => {
      const r = await commands.storageGet(instanceId, key);
      return r.found ? r.value : undefined;
    });
  }
  storageSet(instanceId: string, key: string, value: unknown): Promise<void> {
    return this.queue(instanceId, async () => {
      await commands.storageSet(instanceId, key, value);
    });
  }
  storageRemove(instanceId: string, key: string): Promise<void> {
    return this.queue(instanceId, async () => {
      await commands.storageRemove(instanceId, key);
    });
  }
  log(instanceId: string, level: "info" | "error", args: unknown[]): void {
    (level === "error" ? console.error : console.info)(`[plugin ${instanceId}]`, ...args);
  }
  instanceFailed(instanceId: string, reason: string): void {
    console.warn(`[overlay] instance ${instanceId} lỗi: ${reason}`);
    commands
      .instanceFailed(instanceId, reason)
      .catch((e) => console.error("[overlay] instance_failed lỗi", e));
  }
  async pluginHung(pluginId: string): Promise<void> {
    console.warn(`[overlay] plugin ${pluginId} treo`);
    try {
      await commands.pluginHung(pluginId);
    } catch (e) {
      console.error("[overlay] plugin_hung lỗi", e);
    }
  }
  reportSubscriptions(names: string[]): void {
    // RuntimeManager chỉ báo khi tập đổi. Lệnh đồng bộ phía Rust nên giữ thứ tự.
    commands.reportSubscriptions(names).catch((e: unknown) => {
      console.error("[overlay] không báo được tín hiệu đang cần", e);
    });
  }
  reportHitRegions(regions: InstanceRegionsDto[]): void {
    // Lệnh đồng bộ phía Rust nên giữ thứ tự; đã giới hạn nhịp ở HitRegionReporter.
    commands.reportHitRegions(regions).catch((e: unknown) => {
      console.error("[overlay] không báo được vùng nhận click", e);
    });
  }

  initialScene(): Promise<ResolvedScene> {
    return commands.getResolvedScene();
  }
  initialOverlayState(): Promise<OverlayState> {
    return commands.getOverlayState();
  }

  onScene(cb: (s: ResolvedScene) => void): Promise<UnlistenFn> {
    return listen<ResolvedScene>("scene-changed", (e) => cb(e.payload));
  }
  /** Event `signal` từ registry Rust: `{ name, payload }`. */
  onSignal(cb: (name: string, payload: unknown) => void): Promise<UnlistenFn> {
    return listen<{ name: string; payload: unknown }>("signal", (e) => {
      if (typeof e.payload?.name === "string") cb(e.payload.name, e.payload.payload);
    });
  }
  /** Instance đang được nhận chuột (`null`: click đi xuyên). */
  onCaptureTarget(cb: (instanceId: string | null) => void): Promise<UnlistenFn> {
    return listen<{ instanceId: string | null }>("capture-target", (e) => cb(e.payload?.instanceId ?? null));
  }
  /** Instance đang được sửa ở cửa sổ cài đặt (`null`: không có). */
  onHighlight(cb: (instanceId: string | null) => void): Promise<UnlistenFn> {
    return listen<{ instanceId: string | null }>("highlight-instance", (e) => cb(e.payload?.instanceId ?? null));
  }
  onOverlayState(cb: (s: OverlayState) => void): Promise<UnlistenFn> {
    return listen<OverlayState>("overlay-state", (e) => cb(e.payload));
  }
}
