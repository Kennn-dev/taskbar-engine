// Cổng ra ngoài của overlay/domain. Cài đặt thật nằm ở overlay/adapters/.
import type { TdMessage } from "../../shared/protocol";

/** Kênh tới một iframe plugin. */
export interface PluginChannel {
  post(m: TdMessage): void;
  /** `contentWindow` của iframe, để router nhận đúng nguồn tin. */
  source(): MessageEventSource | null;
}

export type HitRect = { x: number; y: number; w: number; h: number };

/** Những gì overlay cần từ host Rust. */
export interface HostBridge {
  storageGet(instanceId: string, key: string): Promise<unknown>;
  storageSet(instanceId: string, key: string, value: unknown): Promise<void>;
  storageRemove(instanceId: string, key: string): Promise<void>;
  log(instanceId: string, level: "info" | "error", args: unknown[]): void;
  instanceFailed(instanceId: string, reason: string): void;
  /**
   * Plugin treo (cấp plugin, ADR 0007): host giết renderer và đánh dấu mọi instance lỗi.
   * Xong (kể cả lỗi) thì resolve; tới lúc đó iframe phải còn, vì host tra renderer theo frame.
   */
  pluginHung(pluginId: string): Promise<void>;
  reportSubscriptions(names: string[]): void;
  reportHitRegions(instanceId: string, rects: unknown): void;
}

export type ChannelFactory = (iframe: HTMLIFrameElement) => PluginChannel;
