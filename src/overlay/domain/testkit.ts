// Dữ liệu và bản giả dùng chung cho test overlay (không dùng ở code chạy thật).
import type { InstanceRegionsDto, MediaAction, OverlayState, ResolvedInstance, StorageScope } from "../../shared/bindings";
import type { TdMessage } from "../../shared/protocol";
import type { HostBridge, PlayingSound, PluginChannel, Sound, SoundPlayer } from "./ports";

export function state(over: Partial<OverlayState> = {}): OverlayState {
  return {
    visible: true,
    paused: false,
    overflowAllowed: true,
    overlay: { width: 1000, height: 80 },
    taskbarTop: 40,
    taskbarHeight: 40,
    dpr: 1,
    ...over,
  };
}

export function instance(id: string, over: Partial<ResolvedInstance> = {}): ResolvedInstance {
  return {
    id,
    pluginId: "nhat.snow",
    entryUrl: `http://tdp0.localhost/p/index.html?${id}`,
    signals: ["cursor"],
    locale: "vi",
    layout: { kind: "full", heightRatio: 2 },
    opacity: 1,
    settings: { speed: 4 },
    interactionEnabled: false,
    capabilities: [],
    ...over,
  };
}

/** Kênh giả: ghi lại tin đã gửi; `win` đóng vai `contentWindow`. */
export class FakeChannel implements PluginChannel {
  sent: TdMessage[] = [];
  readonly win = {} as MessageEventSource;
  post(m: TdMessage): void {
    this.sent.push(m);
  }
  source(): MessageEventSource | null {
    return this.win;
  }
  kinds(): string[] {
    return this.sent.map((m) => m.kind);
  }
}

export class FakeBridge implements HostBridge {
  store = new Map<string, unknown>();
  logs: Array<[string, string, unknown[]]> = [];
  failed: Array<[string, string]> = [];
  hung: string[] = [];
  subs: string[][] = [];
  regions: InstanceRegionsDto[][] = [];
  async storageGet(scope: StorageScope, id: string, key: string) {
    return this.store.get(`${scope}:${id}/${key}`);
  }
  async storageSet(scope: StorageScope, id: string, key: string, value: unknown) {
    this.store.set(`${scope}:${id}/${key}`, value);
  }
  async storageRemove(scope: StorageScope, id: string, key: string) {
    this.store.delete(`${scope}:${id}/${key}`);
  }
  log(id: string, level: "info" | "error", args: unknown[]) {
    this.logs.push([id, level, args]);
  }
  instanceFailed(id: string, reason: string) {
    this.failed.push([id, reason]);
  }
  pluginHung(pluginId: string): Promise<void> {
    this.hung.push(pluginId);
    return Promise.resolve();
  }
  media: MediaAction[] = [];
  /** App nhạc giả nhận lệnh không. */
  mediaAccepts = true;
  audible: boolean[] = [];
  async mediaControl(action: MediaAction): Promise<boolean> {
    this.media.push(action);
    return this.mediaAccepts;
  }
  async setAudible(on: boolean): Promise<void> {
    this.audible.push(on);
  }
  reportSubscriptions(names: string[]) {
    this.subs.push(names);
  }
  reportHitRegions(regions: InstanceRegionsDto[]) {
    this.regions.push(regions);
  }
}

/** Loa giả: tiếng kêu tới khi gọi `finish` hoặc `stop`. */
export class FakePlayer implements SoundPlayer {
  playing: Array<{ sound: Sound; stopped: boolean; finish(): void }> = [];
  slept = 0;
  broken = false;
  async play(sound: Sound): Promise<PlayingSound> {
    if (this.broken) throw new Error("không có loa");
    let finish = () => {};
    const ended = new Promise<void>((r) => (finish = r));
    const entry = { sound, stopped: false, finish };
    this.playing.push(entry);
    return {
      ended,
      stop: () => {
        entry.stopped = true;
        finish();
      },
    };
  }
  sleep(): void {
    this.slept++;
  }
}

/** Đồng hồ giả: `advance` chạy các hàm `every` đúng theo nhịp. */
export class FakeClock {
  private t = 0;
  private timers: Array<{ fn: () => void; ms: number; next: number; on: boolean }> = [];
  now(): number {
    return this.t;
  }
  every(fn: () => void, ms: number): () => void {
    const timer = { fn, ms, next: this.t + ms, on: true };
    this.timers.push(timer);
    return () => {
      timer.on = false;
    };
  }
  /** Thời gian nhảy mà không timer nào chạy (máy sleep, timer bị bóp). */
  jump(ms: number): void {
    this.t += ms;
    for (const x of this.timers) if (x.next < this.t) x.next = this.t;
  }
  advance(ms: number): void {
    const end = this.t + ms;
    for (;;) {
      const due = this.timers.filter((x) => x.on && x.next <= end).sort((a, b) => a.next - b.next)[0];
      if (!due) break;
      this.t = due.next;
      due.next += due.ms;
      due.fn();
    }
    this.t = end;
  }
}
