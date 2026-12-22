// Watchdog (plugin-api-spec mục 7, plan Task 11, ADR 0007): ping instance đang chạy,
// báo khi không pong trong `timeoutMs` ("hung") hoặc ném quá nhiều lỗi ("errors").
// Chỉ đếm và báo; quyết định gỡ cái gì nằm ở RuntimeManager.
import type { RuntimeState } from "./InstanceRuntime";

export type FailReason = "hung" | "errors";

/** Phần của InstanceRuntime mà watchdog cần. */
export interface Watched {
  readonly id: string;
  readonly state: RuntimeState;
  ping(): void;
}

/** Đồng hồ. Bản thật dùng `Date.now` và `setInterval`; test dùng `FakeClock`. */
export interface Clock {
  now(): number;
  /** Gọi `fn` mỗi `ms`; trả hàm dừng. */
  every(fn: () => void, ms: number): () => void;
}

export const realClock: Clock = {
  now: () => Date.now(),
  every: (fn, ms) => {
    const h = setInterval(fn, ms);
    return () => clearInterval(h);
  },
};

export type WatchdogOptions = {
  clock: Clock;
  pingMs: number;
  timeoutMs: number;
  maxErrorsPerMin: number;
  onFail(rt: Watched, reason: FailReason): void;
};

/** Thông số theo spec: ping 1 s, treo sau 5 s, hơn 20 lỗi mỗi phút. */
export const SPEC_LIMITS = { pingMs: 1000, timeoutMs: 5000, maxErrorsPerMin: 20 } as const;

const MINUTE_MS = 60_000;

type Entry = { lastSeen: number; errors: number[] };

export class Watchdog {
  private entries = new Map<Watched, Entry>();
  private stop: (() => void) | null = null;

  constructor(private readonly opts: WatchdogOptions) {}

  track(rt: Watched): void {
    this.entries.set(rt, { lastSeen: this.opts.clock.now(), errors: [] });
    this.stop ??= this.opts.clock.every(() => this.tick(), this.opts.pingMs);
  }

  untrack(rt: Watched): void {
    this.entries.delete(rt);
    if (this.entries.size === 0 && this.stop) {
      this.stop();
      this.stop = null;
    }
  }

  pong(rt: Watched): void {
    const e = this.entries.get(rt);
    if (e) e.lastSeen = this.opts.clock.now();
  }

  error(rt: Watched): void {
    const e = this.entries.get(rt);
    if (!e) return;
    const now = this.opts.clock.now();
    e.errors = e.errors.filter((t) => now - t < MINUTE_MS);
    e.errors.push(now);
    if (e.errors.length > this.opts.maxErrorsPerMin) this.fail(rt, "errors");
  }

  private tick(): void {
    const now = this.opts.clock.now();
    for (const [rt, e] of [...this.entries]) {
      // Chỉ ping instance đang chạy. Lúc đang nạp hay đang dừng thì không tính giờ.
      if (rt.state !== "ready") {
        e.lastSeen = now;
        continue;
      }
      if (now - e.lastSeen >= this.opts.timeoutMs) {
        this.fail(rt, "hung");
        continue;
      }
      rt.ping();
    }
  }

  private fail(rt: Watched, reason: FailReason): void {
    this.untrack(rt);
    this.opts.onFail(rt, reason);
  }
}
