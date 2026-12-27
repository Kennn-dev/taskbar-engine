// Cổng ra ngoài của overlay/domain. Cài đặt thật nằm ở overlay/adapters/.
import type { InstanceRegionsDto, MediaAction, StorageScope } from "../../shared/bindings";
import type { TdMessage } from "../../shared/protocol";

/** Kênh tới một iframe plugin. */
export interface PluginChannel {
  post(m: TdMessage): void;
  /** `contentWindow` của iframe, để router nhận đúng nguồn tin. */
  source(): MessageEventSource | null;
}

/** Những gì overlay cần từ host Rust. */
export interface HostBridge {
  /** `scope` chọn chỗ lưu: riêng instance, hay chung cho mọi instance của plugin (spec mục 8). */
  storageGet(scope: StorageScope, instanceId: string, key: string): Promise<unknown>;
  storageSet(scope: StorageScope, instanceId: string, key: string, value: unknown): Promise<void>;
  storageRemove(scope: StorageScope, instanceId: string, key: string): Promise<void>;
  log(instanceId: string, level: "info" | "error", args: unknown[]): void;
  instanceFailed(instanceId: string, reason: string): void;
  /**
   * Plugin treo (cấp plugin, ADR 0007): host giết renderer và đánh dấu mọi instance lỗi.
   * Xong (kể cả lỗi) thì resolve; tới lúc đó iframe phải còn, vì host tra renderer theo frame.
   */
  pluginHung(pluginId: string): Promise<void>;
  /** Lệnh cho app nhạc đang phát. `false`: không có app nào nhận. */
  mediaControl(action: MediaAction): Promise<boolean>;
  /** Mở hoặc tắt đường tiếng của cả trang overlay. Xong thì resolve. */
  setAudible(on: boolean): Promise<void>;
  reportSubscriptions(names: string[]): void;
  /** Mọi vùng nhận click hiện có, toạ độ overlay, theo thứ tự lớp (cuối là trên cùng). */
  reportHitRegions(regions: InstanceRegionsDto[]): void;
}

/** Một tiếng đã kiểm tra: 1 hoặc 2 kênh cùng độ dài, giá trị −1…1. */
export interface Sound {
  channels: Float32Array[];
  sampleRate: number;
  volume: number;
}

export interface PlayingSound {
  stop(): void;
  /** Resolve khi tiếng hết, kể cả do `stop`. */
  ended: Promise<void>;
}

/** Nơi phát ra tiếng thật. */
export interface SoundPlayer {
  /** Ném lỗi khi máy không phát được lúc này. */
  play(s: Sound): Promise<PlayingSound>;
  /** Không còn tiếng nào: nhả thiết bị cho đỡ tốn máy. */
  sleep(): void;
}

export type ChannelFactory = (iframe: HTMLIFrameElement) => PluginChannel;
