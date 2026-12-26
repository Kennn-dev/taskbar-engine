// Việc plugin nhờ host làm (spec mục 7b): một khuôn `request` → `result` cho mọi hành động.
import type { MediaAction } from "../../shared/bindings";
import type { InstanceRuntime } from "./InstanceRuntime";
import type { HostBridge } from "./ports";
import { sampleCount, type SoundBoard } from "./SoundBoard";
import { realClock, type Clock } from "./Watchdog";

/** Mã lỗi gửi cho plugin. Chỉ thêm, không đổi nghĩa. */
export type RequestCode =
  | "unsupported"
  | "denied"
  | "invalid"
  | "rateLimited"
  | "unavailable"
  | "internal";

export class RequestError extends Error {
  constructor(
    readonly code: RequestCode,
    message: string,
  ) {
    super(message);
  }
}

export type RequestResult =
  | { ok: true; value?: unknown }
  | { ok: false; code: RequestCode; message: string };

/** Số yêu cầu mỗi giây của một instance. */
export const MAX_PER_SECOND = 30;
/** Số mẫu âm thanh mỗi giây của một instance: kiểm mẫu chạy trên thread vẽ của mọi plugin. */
export const MAX_SAMPLES_PER_SECOND = 5_000_000;

const MEDIA_ACTIONS: readonly MediaAction[] = ["toggle", "play", "pause", "next", "previous"];

type Handler = (rt: InstanceRuntime, args: Record<string, unknown>) => Promise<unknown>;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export class HostRequests {
  private readonly handlers: ReadonlyMap<string, Handler>;
  /** Cửa sổ một giây đang đếm của từng instance. */
  private readonly rates = new WeakMap<InstanceRuntime, { since: number; count: number; samples: number }>();

  /** App nhạc trả lời chậm thì không dồn thêm lệnh vào host. */
  private mediaBusy = false;

  constructor(
    bridge: HostBridge,
    sounds: SoundBoard,
    private readonly recentlyTouched: (rt: InstanceRuntime) => boolean,
    private readonly clock: Clock = realClock,
  ) {
    this.handlers = new Map<string, Handler>([
      [
        "media.control",
        async (_rt, args) => {
          const action = MEDIA_ACTIONS.find((a) => a === args.action);
          if (!action) throw new RequestError("invalid", "action");
          if (this.mediaBusy) throw new RequestError("rateLimited", "lệnh nhạc trước chưa xong");
          this.mediaBusy = true;
          try {
            if (!(await bridge.mediaControl(action))) {
              throw new RequestError("unavailable", "không có app nhạc nào nhận lệnh này");
            }
          } finally {
            this.mediaBusy = false;
          }
        },
      ],
      [
        "audio.play",
        (rt, args) => {
          const rate = this.rates.get(rt);
          if (rate && (rate.samples += sampleCount(args)) > MAX_SAMPLES_PER_SECOND) {
            throw new RequestError("rateLimited", "quá nhiều mẫu âm thanh trong một giây");
          }
          return sounds.play(rt.id, args, () => rt.can("audio.play"));
        },
      ],
    ]);
  }

  /** Luôn trả về một kết quả, không bao giờ ném lỗi. */
  async handle(rt: InstanceRuntime, data: unknown): Promise<RequestResult> {
    try {
      const value = await this.run(rt, data);
      return value === undefined ? { ok: true } : { ok: true, value };
    } catch (e) {
      if (e instanceof RequestError) return { ok: false, code: e.code, message: e.message };
      return { ok: false, code: "internal", message: e instanceof Error ? e.message : String(e) };
    }
  }

  private async run(rt: InstanceRuntime, data: unknown): Promise<unknown> {
    if (this.tooMany(rt)) throw new RequestError("rateLimited", `tối đa ${MAX_PER_SECOND} mỗi giây`);
    if (!isRecord(data) || typeof data.name !== "string") throw new RequestError("invalid", "name");
    const handler = this.handlers.get(data.name);
    if (!handler) throw new RequestError("unsupported", data.name.slice(0, 64));
    const args = data.args ?? {};
    if (!isRecord(args)) throw new RequestError("invalid", "args");
    if (!rt.can(data.name)) {
      throw new RequestError("denied", "chưa khai báo, đang tắt, hoặc plugin đang dừng");
    }
    if (!this.recentlyTouched(rt)) {
      throw new RequestError("denied", "người dùng không đụng tới plugin gần đây");
    }
    return handler(rt, args);
  }

  private tooMany(rt: InstanceRuntime): boolean {
    const now = this.clock.now();
    const r = this.rates.get(rt);
    if (!r || now - r.since >= 1000) {
      this.rates.set(rt, { since: now, count: 1, samples: 0 });
      return false;
    }
    return ++r.count > MAX_PER_SECOND;
  }
}
