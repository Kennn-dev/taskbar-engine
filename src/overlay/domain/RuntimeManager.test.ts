// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import type { ResolvedScene } from "../../shared/bindings";
import { RuntimeManager } from "./RuntimeManager";
import { FakeBridge, FakeChannel, FakeClock, instance, state } from "./testkit";

let container: HTMLElement;
let bridge: FakeBridge;
let channels: Map<string, FakeChannel>;
let manager: RuntimeManager;

function scene(...instances: ReturnType<typeof instance>[]): ResolvedScene {
  return { id: "s", instances };
}

function frames(): HTMLIFrameElement[] {
  return [...container.querySelectorAll("iframe")];
}

function frame(id: string): HTMLIFrameElement {
  return frames().find((x) => x.dataset.instanceId === id)!;
}

function ready(id: string) {
  frame(id).dispatchEvent(new Event("load"));
  manager.get(id)!.onReady();
}

beforeEach(() => {
  document.body.innerHTML = "";
  container = document.createElement("div");
  bridge = new FakeBridge();
  channels = new Map();
  manager = new RuntimeManager(container, bridge, (iframe) => {
    const c = new FakeChannel();
    channels.set(iframe.dataset.instanceId!, c);
    return c;
  }, (fn) => fn());
});

describe("RuntimeManager", () => {
  it("z_order_follows_array", () => {
    manager.apply(scene(instance("a"), instance("b"), instance("c")), state());
    const z = (id: string) => Number(frame(id).style.zIndex);
    expect(z("a")).toBeLessThan(z("b"));
    expect(z("b")).toBeLessThan(z("c"));
    const fa = frame("a");
    manager.apply(scene(instance("c"), instance("a"), instance("b")), state());
    expect(frame("a")).toBe(fa);
    expect(z("c")).toBeLessThan(z("a"));
    expect(z("a")).toBeLessThan(z("b"));
  });

  it("diff_keeps_unchanged_iframes", () => {
    manager.apply(scene(instance("a"), instance("b")), state());
    const fa = frame("a");
    manager.apply(scene(instance("a")), state());
    expect(frames()).toEqual([fa]);
    expect(manager.get("b")).toBeUndefined();
    // entryUrl đổi (plugin cập nhật) thì dựng lại.
    manager.apply(scene(instance("a", { entryUrl: "http://tdp0.localhost/p/v2.html" })), state());
    expect(frames()[0]).not.toBe(fa);
  });

  it("settings_change_no_reload", () => {
    manager.apply(scene(instance("a")), state());
    ready("a");
    const f = frames()[0];
    manager.apply(scene(instance("a", { settings: { speed: 9 } })), state());
    expect(frames()[0]).toBe(f);
    expect(channels.get("a")!.sent.at(-1)).toMatchObject({
      kind: "settingsChanged",
      data: { settings: { speed: 9 } },
    });
    // Layout đổi → resize, không nạp lại.
    const region = { kind: "region" as const, from: 0, to: 0.5, heightRatio: 2 };
    manager.apply(scene(instance("a", { settings: { speed: 9 }, layout: region })), state());
    expect(frames()[0]).toBe(f);
    expect(channels.get("a")!.kinds().at(-1)).toBe("resize");
  });

  it("subscriptions_union", () => {
    manager.apply(
      scene(
        instance("a", { signals: ["cursor", "time"] }),
        instance("b", { signals: ["audio", "cursor"] }),
      ),
      state(),
    );
    expect(manager.subscriptions()).toEqual(["audio", "cursor", "time"]);
    expect(bridge.subs.at(-1)).toEqual(["audio", "cursor", "time"]);
  });

  it("forwards_any_signal_name_generically", () => {
    manager.apply(scene(instance("a", { signals: ["media.nowPlaying"] })), state());
    ready("a");
    manager.broadcastSignal("media.nowPlaying", { title: "x" });
    expect(channels.get("a")!.sent.at(-1)).toEqual({
      td: 1,
      kind: "signal",
      data: { name: "media.nowPlaying", payload: { title: "x" } },
    });
  });

  it("cursor_translated_and_inside_flag", () => {
    const region = { kind: "region" as const, from: 0.5, to: 1, heightRatio: 1 };
    manager.apply(scene(instance("full"), instance("right", { layout: region })), state());
    ready("full");
    ready("right");
    manager.broadcastSignal("cursor", { x: 100, y: 50, vx: 3, vy: 0 });
    expect(channels.get("full")!.sent.at(-1)!.data).toEqual({
      name: "cursor",
      payload: { x: 100, y: 50, vx: 3, vy: 0, inside: true },
    });
    expect(channels.get("right")!.sent.at(-1)!.data).toEqual({
      name: "cursor",
      // Region bắt đầu ở x 500, chỉ phủ taskbar nên top 40.
      payload: { x: -400, y: 10, vx: 3, vy: 0, inside: false },
    });
  });

  it("signal_only_to_declared_instances", () => {
    manager.apply(scene(instance("a", { signals: ["time"] }), instance("b", { signals: [] })), state());
    ready("a");
    ready("b");
    manager.broadcastSignal("time", { hour: 1 });
    expect(channels.get("a")!.kinds()).toEqual(["init", "signal"]);
    expect(channels.get("b")!.kinds()).toEqual(["init"]);
  });

  it("failed_runtime_not_remounted_on_state_change", () => {
    manager.apply(scene(instance("a")), state());
    ready("a");
    manager.get("a")!.fail("treo");
    manager.apply(scene(instance("a")), state({ dpr: 2 }));
    expect(manager.get("a")!.state).toBe("failed");
    expect(frames()).toEqual([]);
    // Plugin được nạp lại (entryUrl khác) thì dựng mới.
    manager.apply(scene(instance("a", { entryUrl: "http://tdp0.localhost/p/v2.html" })), state());
    expect(manager.get("a")!.state).toBe("loading");
  });

  it("locale_change_recreates_iframe", () => {
    manager.apply(scene(instance("a")), state());
    const f = frame("a");
    manager.apply(scene(instance("a", { locale: "en" })), state());
    expect(frame("a")).not.toBe(f);
  });

  it("pause_toggle_does_not_send_resize", () => {
    manager.apply(scene(instance("a")), state());
    ready("a");
    manager.apply(scene(instance("a")), state({ paused: true }));
    expect(channels.get("a")!.kinds()).toEqual(["init", "pause"]);
  });

  it("set_paused_pauses_all_and_by_window_finds_runtime", () => {
    manager.apply(scene(instance("a")), state());
    ready("a");
    manager.setPaused(true);
    expect(manager.get("a")!.state).toBe("paused");
    manager.setPaused(false);
    expect(manager.get("a")!.state).toBe("ready");
    expect(manager.byWindow(channels.get("a")!.win)).toBe(manager.get("a"));
    expect(manager.byWindow({} as MessageEventSource)).toBeUndefined();
  });
});

describe("RuntimeManager watchdog", () => {
  let clock: FakeClock;

  beforeEach(() => {
    clock = new FakeClock();
    manager = new RuntimeManager(
      container,
      bridge,
      (iframe) => {
        const c = new FakeChannel();
        channels.set(iframe.dataset.instanceId!, c);
        return c;
      },
      (fn) => fn(),
      clock,
    );
  });

  it("fail_marks_runtime_failed_and_reports", () => {
    manager.apply(scene(instance("a")), state());
    ready("a");
    const rt = manager.get("a")!;
    for (let i = 0; i < 21; i++) manager.pluginError(rt);
    expect(rt.state).toBe("failed");
    expect(bridge.failed).toEqual([["a", "errors"]]);
    expect(frame("a")).toBeUndefined();
  });

  it("hung_reports_plugin_hung_once_for_two_instances", () => {
    manager.apply(scene(instance("a"), instance("b")), state());
    ready("a");
    ready("b");
    expect(channels.get("a")!.kinds()).not.toContain("ping");
    clock.advance(1000);
    expect(channels.get("a")!.kinds()).toContain("ping");
    clock.advance(5000);
    expect(bridge.hung).toEqual(["nhat.snow"]);
    expect(manager.get("a")!.state).toBe("failed");
    expect(manager.get("b")!.state).toBe("failed");
    // Treo là cấp plugin: Rust đánh dấu cả nhóm, không gửi thêm instanceFailed.
    expect(bridge.failed).toEqual([]);
    clock.advance(10000);
    expect(bridge.hung).toEqual(["nhat.snow"]);
  });

  it("hung_of_one_plugin_does_not_touch_other_plugin", () => {
    manager.apply(
      scene(
        instance("a"),
        instance("b", { pluginId: "dev.debug", entryUrl: "http://tdp1.localhost/p/index.html" }),
      ),
      state(),
    );
    ready("a");
    ready("b");
    const b = manager.get("b")!;
    for (let i = 0; i < 6; i++) {
      clock.advance(1000);
      manager.pong(b);
    }
    expect(bridge.hung).toEqual(["nhat.snow"]);
    expect(manager.get("a")!.state).toBe("failed");
    expect(b.state).toBe("ready");
  });

  it("errors_stay_instance_level", () => {
    manager.apply(scene(instance("a"), instance("b")), state());
    ready("a");
    ready("b");
    const a = manager.get("a")!;
    for (let i = 0; i < 21; i++) manager.pluginError(a);
    expect(a.state).toBe("failed");
    expect(manager.get("b")!.state).toBe("ready");
    expect(bridge.hung).toEqual([]);
  });

  it("plugin_reloaded_after_hang_can_report_again", () => {
    manager.apply(scene(instance("a")), state());
    ready("a");
    clock.advance(6000);
    expect(bridge.hung).toEqual(["nhat.snow"]);
    // Plugin được nạp lại (entryUrl đổi): instance mới, treo lần nữa thì báo lại.
    manager.apply(scene(instance("a", { entryUrl: "http://tdp0.localhost/p/index.html?v2" })), state());
    ready("a");
    clock.advance(6000);
    expect(bridge.hung).toEqual(["nhat.snow", "nhat.snow"]);
  });
});

describe("RuntimeManager hung frames", () => {
  it("hung_frames_stay_until_host_answers", async () => {
    // Rust tra renderer theo frame: iframe phải còn trong DOM tới khi giết xong.
    let answer!: () => void;
    bridge.pluginHung = (id: string) => {
      bridge.hung.push(id);
      return new Promise<void>((r) => (answer = r));
    };
    const clock = new FakeClock();
    manager = new RuntimeManager(container, bridge, () => new FakeChannel(), (fn) => fn(), clock);
    manager.apply(scene(instance("a")), state());
    ready("a");
    clock.advance(6000);
    expect(manager.get("a")!.state).toBe("failed");
    expect(frame("a")).toBeDefined();
    expect(frame("a").style.visibility).toBe("hidden");
    answer();
    await Promise.resolve();
    await Promise.resolve();
    expect(frame("a")).toBeUndefined();
  });
});

describe("RuntimeManager latest signal", () => {
  function signals(id: string) {
    return channels
      .get(id)!
      .sent.filter((m) => m.kind === "signal")
      .map((m) => m.data);
  }

  it("ready_instance_gets_latest_value_of_each_signal", () => {
    // `system`/`brightness` chỉ gửi khi đổi: instance sẵn sàng sau lần gửi đầu vẫn
    // phải nhận giá trị hiện tại.
    manager.apply(scene(instance("a", { signals: ["system", "time"] })), state());
    manager.broadcastSignal("system", { theme: "dark" });
    manager.broadcastSignal("audio", { level: 1 });
    expect(signals("a")).toEqual([]);
    frame("a").dispatchEvent(new Event("load"));
    manager.ready(manager.get("a")!);
    expect(signals("a")).toEqual([{ name: "system", payload: { theme: "dark" } }]);
  });

  it("paused_overlay_needs_no_signals", () => {
    // Toàn màn hình, chạy pin: provider (âm thanh, chuột) phải dừng để đỡ tốn CPU.
    const s = scene(instance("a", { signals: ["audio", "cursor"] }));
    manager.apply(s, state());
    manager.apply(s, state({ paused: true }));
    expect(bridge.subs.at(-1)).toEqual([]);
    manager.apply(s, state({ visible: false }));
    manager.apply(s, state());
    expect(bridge.subs).toEqual([["audio", "cursor"], [], ["audio", "cursor"]]);
  });

  it("resume_does_not_replay_values_from_before_the_pause", () => {
    // Provider dừng trong lúc overlay dừng, nên giá trị cũ có thể đã sai từ lâu
    // (nhạc đã tắt, giờ của 2 tiếng trước). Provider chạy lại sẽ tự gửi giá trị đầu.
    const s = scene(instance("a", { signals: ["audio"] }));
    manager.apply(s, state());
    ready("a");
    manager.broadcastSignal("audio", { level: 1 });
    manager.apply(s, state({ paused: true }));
    // Gói còn trên đường khi provider vừa bị dừng cũng không được nhớ.
    manager.broadcastSignal("audio", { level: 0.9 });
    manager.apply(s, state());
    expect(signals("a")).toEqual([{ name: "audio", payload: { level: 1 } }]);
    manager.broadcastSignal("audio", { level: 0 });
    expect(signals("a").at(-1)).toEqual({ name: "audio", payload: { level: 0 } });
  });

  it("signal_nobody_needs_anymore_is_forgotten", () => {
    manager.apply(scene(instance("a", { signals: ["system"] })), state());
    manager.broadcastSignal("system", { theme: "dark" });
    manager.apply(scene(), state());
    manager.apply(scene(instance("b", { signals: ["system"] })), state());
    frame("b").dispatchEvent(new Event("load"));
    manager.ready(manager.get("b")!);
    expect(signals("b")).toEqual([]);
  });
});

describe("RuntimeManager scene change", () => {
  it("old_scene_fades_out_while_the_new_one_loads_and_can_come_back", () => {
    const timers: Array<() => void> = [];
    const m = new RuntimeManager(container, bridge, () => new FakeChannel(), (fn) => timers.push(fn));
    m.apply(scene(instance("a", { interactionEnabled: true })), state());
    frame("a").dispatchEvent(new Event("load"));
    m.ready(m.get("a")!);
    const old = frame("a");
    m.apply(scene(instance("b")), state());
    expect(m.get("a")).toBeUndefined();
    expect(container.contains(old)).toBe(true);
    expect(old.style.opacity).toBe("0");
    expect(m.subscriptions()).toEqual(["cursor"]);

    // Đổi về ngay lúc cảnh cũ còn đang mờ: có khung mới, khung cũ vẫn bị gỡ.
    m.apply(scene(instance("a")), state());
    const back = m.get("a")!.element!;
    expect(back).not.toBe(old);
    timers.forEach((t) => t());
    expect(container.contains(old)).toBe(false);
    expect(container.contains(back)).toBe(true);
  });
});
