import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WebAudioPlayer } from "./WebAudioPlayer";

/** Chỉ đủ những gì `WebAudioPlayer` gọi tới. */
class FakeContext {
  static last: FakeContext;
  state = "suspended";
  currentTime = 5;
  destination = {};
  resumes = 0;
  /** Trình duyệt chưa cho phát thì `resume` treo mãi. */
  static blocked = false;
  constructor() {
    FakeContext.last = this;
  }
  resume() {
    this.resumes++;
    if (FakeContext.blocked) return new Promise<void>(() => {});
    this.state = "running";
    return Promise.resolve();
  }
  /** Ngủ xong muộn hơn lúc xin: `state` còn là `running`. */
  suspend() {
    return Promise.resolve();
  }
}
const ramps: unknown[][] = [];
class FakeNode {
  gain = {
    setValueAtTime: (...a: unknown[]) => ramps.push(a),
    linearRampToValueAtTime: (...a: unknown[]) => ramps.push(a),
  };
  onended: (() => void) | null = null;
  stops: number[] = [];
  connect<T>(to: T) {
    return to;
  }
  disconnect() {}
  start() {}
  stop(at: number) {
    this.stops.push(at);
  }
}

beforeEach(() => {
  ramps.length = 0;
  FakeContext.blocked = false;
  vi.useFakeTimers();
  vi.stubGlobal("AudioContext", FakeContext);
  for (const n of ["GainNode", "DynamicsCompressorNode", "AudioBufferSourceNode"]) {
    vi.stubGlobal(n, FakeNode);
  }
  vi.stubGlobal("AudioBuffer", class { copyToChannel() {} });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const sound = { channels: [new Float32Array(8)], sampleRate: 8000, volume: 0.5 };

describe("WebAudioPlayer", () => {
  it("gives_up_when_the_browser_blocks_sound_then_recovers", async () => {
    const p = new WebAudioPlayer();
    FakeContext.blocked = true;
    const failed = expect(p.play(sound)).rejects.toThrow("bấm");
    await vi.advanceTimersByTimeAsync(1000);
    await failed;
    FakeContext.blocked = false;
    await p.play(sound);
  });

  it("wakes_up_even_while_the_state_still_says_running", async () => {
    const p = new WebAudioPlayer();
    await p.play(sound);
    await p.play(sound);
    expect(FakeContext.last.resumes).toBe(1);
    p.sleep();
    expect(FakeContext.last.state).toBe("running");
    await p.play(sound);
    expect(FakeContext.last.resumes).toBe(2);
  });

  it("fades_out_once_however_often_it_is_stopped", async () => {
    const playing = await new WebAudioPlayer().play(sound);
    playing.stop();
    FakeContext.last.currentTime += 0.01;
    playing.stop();
    expect(ramps).toEqual([
      [0.5, 5],
      [0, 5.015],
    ]);
  });
});
