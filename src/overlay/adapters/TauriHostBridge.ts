// HostBridge thật, nói chuyện với Rust qua Tauri. Các lệnh chưa có ở mốc này
// (storage: Task 12, subscriptions: Task 13, hit regions: Task 14, instance_failed: Task 11)
// được thay bằng hành vi an toàn: storage trả lỗi, còn lại chỉ ghi console.
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { commands, type OverlayState, type ResolvedScene } from "../../shared/bindings";
import type { HostBridge } from "../domain/ports";

const NOT_YET = "storage chưa hỗ trợ";

export class TauriHostBridge implements HostBridge {
  async storageGet(): Promise<unknown> {
    throw new Error(NOT_YET);
  }
  async storageSet(): Promise<void> {
    throw new Error(NOT_YET);
  }
  async storageRemove(): Promise<void> {
    throw new Error(NOT_YET);
  }
  log(instanceId: string, level: "info" | "error", args: unknown[]): void {
    (level === "error" ? console.error : console.info)(`[plugin ${instanceId}]`, ...args);
  }
  instanceFailed(instanceId: string, reason: string): void {
    console.warn(`[overlay] instance ${instanceId} lỗi: ${reason}`);
  }
  reportSubscriptions(): void {}
  reportHitRegions(): void {}

  initialScene(): Promise<ResolvedScene> {
    return commands.getResolvedScene();
  }
  initialOverlayState(): Promise<OverlayState> {
    return commands.getOverlayState();
  }

  onScene(cb: (s: ResolvedScene) => void): Promise<UnlistenFn> {
    return listen<ResolvedScene>("scene-changed", (e) => cb(e.payload));
  }
  onOverlayState(cb: (s: OverlayState) => void): Promise<UnlistenFn> {
    return listen<OverlayState>("overlay-state", (e) => cb(e.payload));
  }
}
