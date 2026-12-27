// SoundPlayer thật: một AudioContext chung ở trang overlay.
import type { PlayingSound, Sound, SoundPlayer } from "../domain/ports";

/** Chừa khoảng trống khi nhiều tiếng chồng lên nhau; phần vượt do bộ nén giữ. */
const MASTER_GAIN = 0.7;
/** Tắt dần thay vì cắt ngang, để không nghe tiếng "tạch". */
const FADE_S = 0.015;
const RESUME_TIMEOUT_MS = 1000;

export class WebAudioPlayer implements SoundPlayer {
  private ctx: AudioContext | null = null;
  private out: AudioNode | null = null;
  /** Đã xin ngủ. `state` vẫn là `running` cho tới khi ngủ xong, nên không dựa vào nó được. */
  private asleep = false;

  private async ready(): Promise<{ ctx: AudioContext; out: AudioNode }> {
    if (!this.ctx || !this.out) {
      const ctx = new AudioContext({ latencyHint: "interactive" });
      const master = new GainNode(ctx, { gain: MASTER_GAIN });
      const limiter = new DynamicsCompressorNode(ctx, {
        threshold: -6,
        knee: 0,
        ratio: 20,
        attack: 0.002,
        release: 0.1,
      });
      master.connect(limiter).connect(ctx.destination);
      this.ctx = ctx;
      this.out = master;
    }
    const ctx = this.ctx;
    if (this.asleep || ctx.state !== "running") {
      // Trình duyệt chỉ cho phát sau khi người dùng đã bấm vào trang (bấm trong iframe con cũng
      // tính). Chưa bấm thì `resume` treo mãi, nên phải có hạn.
      const timeout = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("cần người dùng bấm vào plugin trước")), RESUME_TIMEOUT_MS),
      );
      await Promise.race([ctx.resume(), timeout]);
      this.asleep = false;
    }
    return { ctx, out: this.out };
  }

  async play(s: Sound): Promise<PlayingSound> {
    const { ctx, out } = await this.ready();
    const buffer = new AudioBuffer({
      numberOfChannels: s.channels.length,
      length: s.channels[0].length,
      sampleRate: s.sampleRate,
    });
    s.channels.forEach((c, i) => buffer.copyToChannel(c as Float32Array<ArrayBuffer>, i));
    const source = new AudioBufferSourceNode(ctx, { buffer });
    const gain = new GainNode(ctx, { gain: s.volume });
    source.connect(gain).connect(out);
    const ended = new Promise<void>((resolve) => {
      source.onended = () => {
        gain.disconnect();
        resolve();
      };
    });
    source.start();
    let stopping = false;
    return {
      ended,
      stop: () => {
        // Gọi lại giữa lúc đang tắt dần sẽ kéo âm lượng về mức đầu.
        if (stopping) return;
        stopping = true;
        const now = ctx.currentTime;
        gain.gain.setValueAtTime(s.volume, now);
        gain.gain.linearRampToValueAtTime(0, now + FADE_S);
        source.stop(now + FADE_S);
      },
    };
  }

  sleep(): void {
    this.asleep = true;
    void this.ctx?.suspend().catch(() => undefined);
  }
}
