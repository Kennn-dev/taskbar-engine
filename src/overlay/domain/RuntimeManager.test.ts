// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import type { ResolvedScene } from "../../shared/bindings";
import { RuntimeManager } from "./RuntimeManager";
import { FakeBridge, FakeChannel, instance, state } from "./testkit";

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
