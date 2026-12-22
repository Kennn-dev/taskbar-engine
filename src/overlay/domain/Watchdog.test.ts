import { beforeEach, describe, expect, it } from "vitest";
import type { RuntimeState } from "./InstanceRuntime";
import { FakeClock } from "./testkit";
import { Watchdog, type FailReason, type Watched } from "./Watchdog";

class Target implements Watched {
  pings = 0;
  constructor(
    readonly id: string,
    public state: RuntimeState = "ready",
  ) {}
  ping(): void {
    this.pings++;
  }
}

let clock: FakeClock;
let fails: Array<[string, FailReason]>;
let dog: Watchdog;

beforeEach(() => {
  clock = new FakeClock();
  fails = [];
  dog = new Watchdog({
    clock,
    pingMs: 1000,
    timeoutMs: 5000,
    maxErrorsPerMin: 20,
    onFail: (rt, reason) => fails.push([rt.id, reason]),
  });
});

describe("Watchdog", () => {
  it("fails_after_5s_without_pong", () => {
    const t = new Target("a");
    dog.track(t);
    clock.advance(4000);
    expect(fails).toEqual([]);
    expect(t.pings).toBeGreaterThan(0);
    clock.advance(1000);
    expect(fails).toEqual([["a", "hung"]]);
    clock.advance(10000);
    expect(fails).toHaveLength(1); // báo một lần rồi thôi theo dõi
  });

  it("pong_resets", () => {
    const t = new Target("a");
    dog.track(t);
    for (let i = 0; i < 20; i++) {
      clock.advance(1000);
      dog.pong(t);
    }
    expect(fails).toEqual([]);
  });

  it("fails_on_21st_error_in_minute", () => {
    const t = new Target("a");
    dog.track(t);
    for (let i = 0; i < 20; i++) dog.error(t);
    expect(fails).toEqual([]);
    dog.error(t);
    expect(fails).toEqual([["a", "errors"]]);
  });

  it("old_errors_expire", () => {
    const t = new Target("a");
    dog.track(t);
    for (let i = 0; i < 20; i++) dog.error(t);
    // Vẫn trả lời ping trong lúc chờ, để chỉ đo phần lỗi.
    for (let i = 0; i < 61; i++) {
      clock.advance(1000);
      dog.pong(t);
    }
    for (let i = 0; i < 20; i++) dog.error(t);
    expect(fails).toEqual([]);
  });

  it("paused_not_pinged", () => {
    const t = new Target("a", "paused");
    dog.track(t);
    clock.advance(30000);
    expect(t.pings).toBe(0);
    expect(fails).toEqual([]);
    // Chạy lại thì tính giờ từ lúc chạy lại, không tính lúc dừng.
    t.state = "ready";
    clock.advance(4000);
    expect(fails).toEqual([]);
    clock.advance(2000);
    expect(fails).toEqual([["a", "hung"]]);
  });

  it("untracked_runtime_is_forgotten", () => {
    const t = new Target("a");
    dog.track(t);
    dog.untrack(t);
    clock.advance(10000);
    expect(fails).toEqual([]);
    expect(t.pings).toBe(0);
  });
});

describe("Watchdog clock gaps", () => {
  it("clock_gap_does_not_fail", () => {
    // Máy sleep hay timer bị bóp: hai lần tick cách nhau 60 s, plugin vẫn khỏe.
    const t = new Target("a");
    dog.track(t);
    clock.jump(60_000);
    clock.advance(1000);
    expect(fails).toEqual([]);
    dog.pong(t);
    clock.advance(3000);
    expect(fails).toEqual([]);
  });

  it("resume_resets_timer", () => {
    const t = new Target("a");
    dog.track(t);
    clock.advance(4000);
    dog.touch(t);
    clock.advance(4000);
    expect(fails).toEqual([]);
    clock.advance(1000);
    expect(fails).toEqual([["a", "hung"]]);
  });
});

describe("Watchdog gap does not hide a real hang", () => {
  it("hang_after_gap_still_fails", () => {
    const t = new Target("a");
    dog.track(t);
    clock.jump(60_000);
    clock.advance(1000);
    clock.advance(5000);
    expect(fails).toEqual([["a", "hung"]]);
  });
});
