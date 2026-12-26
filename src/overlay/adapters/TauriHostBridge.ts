// HostBridge thật, nói chuyện với Rust qua Tauri.
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import {
  commands,
  type InstanceRegionsDto,
  type MediaAction,
  type OverlayState,
  type ResolvedScene,
  type StorageScope,
} from "../../shared/bindings";
import { LogLimiter } from "../domain/LogLimiter";
import type { HostBridge } from "../domain/ports";

/** Dài hơn mức Rust giữ lại (2000) một chút, để nó biết mà ghi dấu "…". */
const MAX_LOG_CHARS = 2100;

function show(v: unknown): string {
  if (typeof v === "string") return v;
  try {
    return JSON.stringify(v) ?? String(v);
  } catch {
    return String(v); // Vòng tham chiếu, BigInt…
  }
}

/** Lỗi Rust (`AppError { code, detail }`) thành `Error` có mã ở đầu, để plugin đọc được. */
function hostError(e: unknown): Error {
  if (typeof e === "object" && e !== null && typeof (e as { code?: unknown }).code === "string") {
    const { code, detail } = e as { code: string; detail?: string | null };
    return new Error(detail ? `${code}: ${detail}` : code);
  }
  return e instanceof Error ? e : new Error(String(e));
}

export class TauriHostBridge implements HostBridge {
  /** Hàng đợi storage theo từng instance (xem `queue`). */
  private tails = new Map<string, Promise<unknown>>();
  private readonly logLimit = new LogLimiter();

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
      throw hostError(e);
    });
  }

  storageGet(scope: StorageScope, instanceId: string, key: string): Promise<unknown> {
    return this.queue(instanceId, async () => {
      const r = await commands.storageGet(scope, instanceId, key);
      return r.found ? r.value : undefined;
    });
  }
  storageSet(scope: StorageScope, instanceId: string, key: string, value: unknown): Promise<void> {
    return this.queue(instanceId, async () => {
      await commands.storageSet(scope, instanceId, key, value);
    });
  }
  storageRemove(scope: StorageScope, instanceId: string, key: string): Promise<void> {
    return this.queue(instanceId, async () => {
      await commands.storageRemove(scope, instanceId, key);
    });
  }
  log(instanceId: string, level: "info" | "error", args: unknown[]): void {
    const { text, dropped } = this.logLimit.take(instanceId, () =>
      args.map(show).join(" ").slice(0, MAX_LOG_CHARS),
    );
    if (text === null) return;
    (level === "error" ? console.error : console.info)(`[plugin ${instanceId}]`, ...args);
    const send = (line: string) =>
      commands
        .pluginLog(instanceId, level === "error", line)
        .catch((e: unknown) => console.error("[overlay] không ghi được log của plugin", e));
    if (dropped > 0) void send(`(log quá nhanh, đã bỏ ${dropped} dòng)`);
    void send(text);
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
  async mediaControl(action: MediaAction): Promise<boolean> {
    try {
      return await commands.mediaControl(action);
    } catch (e) {
      throw hostError(e);
    }
  }
  async setAudible(on: boolean): Promise<void> {
    try {
      await commands.setOverlayAudible(on);
    } catch (e) {
      throw hostError(e);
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
  /** File của plugin dev vừa đổi: phải dựng lại iframe. */
  onPluginReloaded(cb: (pluginId: string) => void): Promise<UnlistenFn> {
    return listen<{ pluginId: string } | null>("plugin-reloaded", (e) => {
      if (typeof e.payload?.pluginId === "string") cb(e.payload.pluginId);
    });
  }
  /** Instance đang được sửa ở cửa sổ cài đặt (`null`: không có). */
  onHighlight(cb: (instanceId: string | null) => void): Promise<UnlistenFn> {
    return listen<{ instanceId: string | null }>("highlight-instance", (e) => cb(e.payload?.instanceId ?? null));
  }
  onOverlayState(cb: (s: OverlayState) => void): Promise<UnlistenFn> {
    return listen<OverlayState>("overlay-state", (e) => cb(e.payload));
  }
}
