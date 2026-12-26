// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { HostRequests, MAX_PER_SECOND, MAX_SAMPLES_PER_SECOND } from "./HostRequests";
import { RuntimeManager, TOUCH_GRACE_MS } from "./RuntimeManager";
import { HUSH_MS, IDLE_MS, MAX_VOICES, SoundBoard } from "./SoundBoard";
import { FakeBridge, FakeChannel, FakeClock, FakePlayer, instance, state } from "./testkit";

const ALL = ["media.control", "audio.play"];

let bridge: FakeBridge;
let clock: FakeClock;
let player: FakePlayer;
let manager: RuntimeManager;
let requests: HostRequests;
let channels: Map<string, FakeChannel>;
/** Hẹn giờ của SoundBoard. */
let timers: Array<{ fn: () => void; ms: number }>;

function apply(capabilities = ALL, over = {}, ids = ["a", "b"]) {
  const instances = ids.map((id) => instance(id, { capabilities, interactionEnabled: true }));
  manager.apply({ id: "s", instances }, state(over));
}

beforeEach(() => {
  const container = document.createElement("div");
  bridge = new FakeBridge();
  clock = new FakeClock();
  player = new FakePlayer();
  channels = new Map();
  timers = [];
  const sounds = new SoundBoard(player, (on) => bridge.setAudible(on), (fn, ms) => timers.push({ fn, ms }));
  manager = new RuntimeManager(
    container,
    bridge,
    (f) => {
      const c = new FakeChannel();
      channels.set(f.dataset.instanceId!, c);
      return c;
    },
    undefined,
    clock,
    () => sounds.keepOnly((id) => manager.get(id)?.can("audio.play") ?? false),
  );
  requests = new HostRequests(bridge, sounds, (rt) => manager.recentlyTouched(rt), clock);
  apply();
  for (const f of container.querySelectorAll("iframe")) f.dispatchEvent(new Event("load"));
  for (const id of ["a", "b"]) manager.ready(manager.get(id)!);
  manager.setCaptureTarget("a");
});

const ask = (name: string, args?: unknown, id = "a") =>
  requests.handle(manager.get(id)!, { name, args });
const code = async (p: ReturnType<typeof ask>) => {
  const r = await p;
  return r.ok ? "ok" : r.code;
};
const tone = (n = 800) => new Float32Array(n).fill(0.5);
const play = (over: object = {}, id = "a") =>
  ask("audio.play", { samples: tone(), sampleRate: 8000, ...over }, id);
const settle = () => new Promise((r) => setTimeout(r, 0));
const runTimers = () => timers.splice(0).forEach((t) => t.fn());

describe("quyền", () => {
  it("answers_unknown_and_malformed_requests", async () => {
    expect(await code(ask("lamp.blink"))).toBe("unsupported");
    expect(await code(ask("toString"))).toBe("unsupported");
    for (const bad of [undefined, null, 3, [], {}, { name: 1 }, { name: "media.control", args: [] }]) {
      expect(await code(requests.handle(manager.get("a")!, bad))).toBe("invalid");
    }
  });

  it("denies_what_is_not_usable_now", async () => {
    apply(["audio.play"]);
    expect(await code(ask("media.control", { action: "next" }))).toBe("denied");
    expect(channels.get("a")!.sent.at(-1)).toMatchObject({
      kind: "capabilitiesChanged",
      data: { capabilities: ["audio.play"] },
    });
    apply(ALL, { paused: true });
    expect(await code(ask("media.control", { action: "next" }))).toBe("denied");
    expect(bridge.media).toEqual([]);
  });

  it("needs_the_mouse_on_the_plugin_or_just_gone", async () => {
    expect(await code(ask("media.control", { action: "next" }, "b"))).toBe("denied");
    clock.jump(60_000);
    expect(await code(ask("media.control", { action: "next" }))).toBe("ok");
    manager.setCaptureTarget(null);
    clock.jump(TOUCH_GRACE_MS);
    expect(await code(ask("media.control", { action: "next" }))).toBe("ok");
    clock.jump(1);
    expect(await code(ask("media.control", { action: "next" }))).toBe("denied");
    clock.jump(-60_000);
    expect(await code(ask("media.control", { action: "next" }))).toBe("denied");
  });

  it("limits_each_instance_per_second", async () => {
    for (let i = 0; i < MAX_PER_SECOND; i++) expect(await code(ask("lamp.blink"))).toBe("unsupported");
    expect(await code(ask("lamp.blink"))).toBe("rateLimited");
    expect(await code(ask("lamp.blink", {}, "b"))).toBe("unsupported");
    clock.jump(1000);
    expect(await code(ask("lamp.blink"))).toBe("unsupported");
  });
});

describe("media.control", () => {
  it("passes_known_actions_and_reports_no_player", async () => {
    expect(await ask("media.control", { action: "toggle" })).toEqual({ ok: true });
    expect(await code(ask("media.control", { action: "eject" }))).toBe("invalid");
    bridge.mediaAccepts = false;
    expect(await code(ask("media.control", { action: "play" }))).toBe("unavailable");
    bridge.mediaControl = () => Promise.reject(new Error("Io: hỏng"));
    expect(await ask("media.control", { action: "play" })).toEqual({
      ok: false,
      code: "internal",
      message: "Io: hỏng",
    });
  });

  it("does_not_pile_up_commands_on_a_slow_player", async () => {
    let answer = (_: boolean) => {};
    bridge.mediaControl = () => new Promise<boolean>((r) => (answer = r));
    const first = ask("media.control", { action: "next" });
    expect(await code(ask("media.control", { action: "next" }))).toBe("rateLimited");
    answer(true);
    expect(await code(first)).toBe("ok");
    const again = ask("media.control", { action: "next" });
    answer(true);
    expect(await code(again)).toBe("ok");
  });
});

describe("audio.play", () => {
  it("rejects_bad_sound_data", async () => {
    for (const bad of [
      { samples: [0, 1] },
      { samples: null },
      { samples: new Float64Array(8) },
      { samples: tone(0) },
      { samples: tone(80_001) },
      { samples: [tone(8), tone(9)] },
      { samples: [tone(), tone(), tone()] },
      { samples: Float32Array.of(0, NaN) },
      { samples: Float32Array.of(Infinity) },
      { sampleRate: 7999 },
      { sampleRate: "8000" },
      { volume: 2 },
      { volume: NaN },
      { voice: 3 },
      { voice: "x".repeat(65) },
    ]) {
      expect(await code(play(bad)), JSON.stringify(bad)).toBe("invalid");
    }
    expect(player.playing).toHaveLength(0);
    expect(bridge.audible).toEqual([]);
  });

  it("plays_mono_and_stereo_clamped_and_tells_duration", async () => {
    expect(await play()).toEqual({ ok: true, value: { duration: 0.1 } });
    await play({ samples: [Float32Array.of(3, -3), Float32Array.of(0, 1)], volume: 0.5 });
    const s = player.playing[1]!.sound;
    expect(s.channels.map((c) => [...c])).toEqual([
      [1, -1],
      [0, 1],
    ]);
    expect(s.volume).toBe(0.5);
  });

  it("opens_the_sound_path_only_while_something_plays", async () => {
    await play();
    await play();
    expect(bridge.audible).toEqual([true]);
    player.playing[0]!.finish();
    await settle();
    expect(timers).toHaveLength(0);
    player.playing[1]!.finish();
    await settle();
    expect(timers.map((t) => t.ms)).toEqual([IDLE_MS]);
    // Gảy tiếp trước khi hết hạn chờ: không đóng.
    await play();
    runTimers();
    expect(bridge.audible).toEqual([true]);
    player.playing[2]!.finish();
    await settle();
    runTimers();
    await settle();
    expect(bridge.audible).toEqual([true, false]);
    expect(player.slept).toBe(1);
    await play();
    expect(bridge.audible).toEqual([true, false, true]);
  });

  it("same_voice_replaces_and_oldest_gives_way", async () => {
    await play({ voice: "E" });
    await play({ voice: "A" });
    await play({ voice: "E" });
    expect(player.playing.map((p) => p.stopped)).toEqual([true, false, false]);
    // `voice` của instance khác là chuyện khác.
    manager.setCaptureTarget("b");
    await play({ voice: "E" }, "b");
    expect(player.playing[2]!.stopped).toBe(false);
    for (let i = 0; i < MAX_VOICES - 1; i++) await play();
    expect(player.playing[1]!.stopped).toBe(true);
    expect(player.playing.filter((p) => !p.stopped)).toHaveLength(MAX_VOICES + 1);
  });

  it("stops_on_pause_mute_and_removal", async () => {
    await play();
    apply(ALL, { paused: true });
    expect(player.playing[0]!.stopped).toBe(true);
    apply();
    await play();
    apply(["media.control"]);
    expect(player.playing[1]!.stopped).toBe(true);
    apply();
    await play();
    apply(ALL, {}, ["b"]);
    expect(player.playing[2]!.stopped).toBe(true);
  });

  it("muted_while_the_sound_path_was_opening", async () => {
    let open = () => {};
    bridge.setAudible = () => new Promise<void>((r) => (open = r));
    const p = play();
    await settle();
    apply([]);
    open();
    expect(await code(p)).toBe("denied");
    expect(player.playing.every((x) => x.stopped)).toBe(true);
  });

  it("recovers_after_a_failure", async () => {
    player.broken = true;
    expect(await code(play())).toBe("unavailable");
    player.broken = false;
    expect(await code(play())).toBe("ok");
    player.playing[0]!.finish();
    await settle();
    runTimers();
    await settle();
    const real = bridge.setAudible.bind(bridge);
    bridge.setAudible = () => Promise.reject(new Error("Io"));
    expect(await code(play())).toBe("internal");
    bridge.setAudible = real;
    expect(await code(play())).toBe("ok");
  });

  it("limits_the_amount_of_sound_per_second", async () => {
    const big = () => play({ samples: tone(960_000), sampleRate: 96_000 });
    for (let i = 0; i < Math.floor(MAX_SAMPLES_PER_SECOND / 960_000); i++) {
      expect(await code(big())).toBe("ok");
    }
    expect(await code(big())).toBe("rateLimited");
    clock.jump(1000);
    expect(await code(big())).toBe("ok");
  });

  it("closes_the_path_after_a_failed_open", async () => {
    // Host báo hết hạn nhưng lệnh mở vẫn chạy sau đó: phải có lệnh đóng theo sau.
    const real = bridge.setAudible.bind(bridge);
    bridge.setAudible = async (on) => {
      await real(on);
      if (on) throw new Error("Io: hết hạn");
    };
    expect(await code(play())).toBe("internal");
    await settle();
    expect(bridge.audible).toEqual([true, false]);
  });

  it("retries_a_failed_close", async () => {
    await play();
    player.playing[0]!.finish();
    await settle();
    const real = bridge.setAudible.bind(bridge);
    bridge.setAudible = () => Promise.reject(new Error("Io"));
    runTimers();
    await settle();
    expect(bridge.audible).toEqual([true]);
    bridge.setAudible = real;
    runTimers();
    await settle();
    expect(bridge.audible).toEqual([true, false]);
  });

  it("closes_at_once_when_nobody_may_play_any_more", async () => {
    // Tiếng của host đã hết, đường còn mở chờ `IDLE_MS`: tắt tiếng thì không chờ nữa.
    await play();
    player.playing[0]!.finish();
    await settle();
    timers = [];
    apply(["media.control"]);
    expect(timers.map((x) => x.ms)).toEqual([HUSH_MS]);
    runTimers();
    await settle();
    expect(bridge.audible).toEqual([true, false]);
  });
});
