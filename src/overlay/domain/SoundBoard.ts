// Tiếng của plugin (`audio.play`): kiểm dữ liệu, giữ số tiếng chồng nhau, dừng đúng lúc, và chỉ
// mở đường tiếng của trang overlay khi thật sự có tiếng do host phát.
import { RequestError } from "./HostRequests";
import { defaultLater, type Later } from "./InstanceRuntime";
import type { PlayingSound, Sound, SoundPlayer } from "./ports";

export const MAX_SECONDS = 10;
export const MAX_VOICES = 16;
const MAX_VOICE_NAME = 64;
const MIN_RATE = 8000;
const MAX_RATE = 96000;
/** Hết tiếng bao lâu thì đóng đường tiếng. Ngắn quá thì mỗi tiếng rời lại phải mở lại. */
export const IDLE_MS = 3000;
/** Người dùng vừa tắt tiếng hay tạm dừng: đóng gần như ngay, chỉ chừa cho tiếng tắt dần. */
export const HUSH_MS = 50;
const CLOSE_TRIES = 5;

interface Voice {
  owner: string;
  name: string | null;
  playing: PlayingSound;
}

const invalid = (what: string) => new RequestError("invalid", what);

const isSamples = (v: unknown): v is Float32Array =>
  Object.prototype.toString.call(v) === "[object Float32Array]";

/** Đếm mẫu trước khi kiểm từng mẫu. Dữ liệu sai thì tính 0, `parseSound` sẽ từ chối. */
export function sampleCount({ samples }: Record<string, unknown>): number {
  const channels: unknown[] = Array.isArray(samples) ? samples.slice(0, 2) : [samples];
  return channels.reduce((n: number, c) => n + (isSamples(c) ? c.length : 0), 0);
}

/** Kiểm và chuẩn hóa `args` của plugin. Giá trị ngoài −1…1 bị kẹp. */
export function parseSound(args: Record<string, unknown>): Sound & { voice: string | null } {
  const { samples, sampleRate, volume = 1, voice = null } = args;
  if (typeof sampleRate !== "number" || !(sampleRate >= MIN_RATE && sampleRate <= MAX_RATE)) {
    throw invalid("sampleRate");
  }
  if (typeof volume !== "number" || !(volume >= 0 && volume <= 1)) throw invalid("volume");
  if (voice !== null && (typeof voice !== "string" || voice.length > MAX_VOICE_NAME)) {
    throw invalid("voice");
  }
  const channels: unknown[] = Array.isArray(samples) ? samples : [samples];
  if (channels.length < 1 || channels.length > 2 || !channels.every(isSamples)) {
    throw invalid("samples");
  }
  const length = channels[0].length;
  if (length === 0 || length > MAX_SECONDS * sampleRate || channels.some((c) => c.length !== length)) {
    throw invalid("samples: độ dài");
  }
  for (const c of channels) {
    for (let i = 0; i < length; i++) {
      const v = c[i];
      if (v >= -1 && v <= 1) continue;
      if (!Number.isFinite(v)) throw invalid("samples: có số không hợp lệ");
      c[i] = v > 0 ? 1 : -1;
    }
  }
  return { channels, sampleRate, volume, voice };
}

export class SoundBoard {
  /** Cũ trước. */
  private voices: Voice[] = [];
  /** Tiếng đang chờ mở đường: tính như đang kêu, để đường tiếng không đóng giữa chừng. */
  private pending = 0;
  private audible = false;
  /** Các lần mở và đóng xếp hàng, để tới host đúng thứ tự. */
  private gate: Promise<void> = Promise.resolve();
  private idleTurn = 0;
  /** Những instance đã phát từ lúc mở đường tiếng. Không còn ai được phát thì đóng luôn. */
  private readonly users = new Set<string>();

  constructor(
    private readonly player: SoundPlayer,
    private readonly setAudible: (on: boolean) => Promise<void>,
    private readonly later: Later = defaultLater,
  ) {}

  /** `allowed` được hỏi lại sau khi chờ: người dùng có thể vừa tắt tiếng. */
  async play(
    owner: string,
    args: Record<string, unknown>,
    allowed: () => boolean,
  ): Promise<{ duration: number }> {
    const { voice, ...sound } = parseSound(args);
    this.pending++;
    this.users.add(owner);
    try {
      await this.open();
      const playing = await this.player.play(sound).catch((e: unknown) => {
        throw new RequestError("unavailable", String(e));
      });
      if (!allowed()) {
        playing.stop();
        throw new RequestError("denied", "vừa bị tắt");
      }
      this.add({ owner, name: voice, playing });
    } finally {
      this.pending--;
      this.closeWhenIdle();
    }
    return { duration: sound.channels[0].length / sound.sampleRate };
  }

  /** Dừng mọi tiếng của instance không còn được phát (dừng, tắt tiếng, đã gỡ). */
  keepOnly(allowed: (owner: string) => boolean): void {
    for (const v of this.voices) if (!allowed(v.owner)) v.playing.stop();
    let left = false;
    for (const u of this.users) if (!allowed(u)) left = this.users.delete(u);
    if (left && this.users.size === 0 && this.pending === 0) this.closeAfter(HUSH_MS);
  }

  private add(v: Voice): void {
    this.users.add(v.owner);
    const mine = this.voices.filter((x) => x.owner === v.owner);
    const replaced = v.name === null ? undefined : mine.find((x) => x.name === v.name);
    if (replaced) this.drop(replaced);
    else if (mine.length >= MAX_VOICES) this.drop(mine[0]);
    this.voices.push(v);
    void v.playing.ended.then(() => {
      this.voices = this.voices.filter((x) => x !== v);
      this.closeWhenIdle();
    });
  }

  private drop(v: Voice): void {
    this.voices = this.voices.filter((x) => x !== v);
    v.playing.stop();
  }

  private open(): Promise<void> {
    this.idleTurn++;
    if (!this.audible) {
      this.audible = true;
      this.gate = this.gate
        .catch(() => undefined)
        .then(() => this.setAudible(true))
        .catch((e: unknown) => {
          // Host báo hỏng hoặc trả lời muộn; lệnh mở vẫn có thể chạy sau đó, nên đóng lại cho chắc.
          this.audible = false;
          this.close();
          throw e;
        });
    }
    return this.gate;
  }

  private closeWhenIdle(): void {
    if (this.pending > 0 || this.voices.length > 0 || !this.audible) return;
    this.closeAfter(this.users.size > 0 ? IDLE_MS : HUSH_MS);
  }

  private closeAfter(ms: number): void {
    const turn = ++this.idleTurn;
    this.later(() => {
      if (turn !== this.idleTurn || !this.audible) return;
      this.audible = false;
      this.users.clear();
      this.player.sleep();
      this.close();
    }, ms);
  }

  /** Hỏng thì thử lại vài lần, trừ khi trong lúc đó có tiếng mới. */
  private close(tries = CLOSE_TRIES): void {
    this.gate = this.gate
      .catch(() => undefined)
      .then(() => this.setAudible(false))
      .catch((e: unknown) => {
        console.error("[overlay] không đóng được đường tiếng", e);
        if (tries > 1) {
          this.later(() => {
            if (!this.audible) this.close(tries - 1);
          }, IDLE_MS);
        }
      });
  }
}
