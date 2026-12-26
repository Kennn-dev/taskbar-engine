// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import css from "../index.html?raw";
import { DESTROY_GRACE_MS, InstanceRuntime } from "./InstanceRuntime";
import { FakeBridge, FakeChannel, instance, state } from "./testkit";

let container: HTMLElement;
let channel: FakeChannel;
let bridge: FakeBridge;

function runtime(over = {}, st = state()) {
  const rt = new InstanceRuntime(instance("a", over), st, bridge, () => channel);
  rt.mount(container);
  return rt;
}

function iframe(): HTMLIFrameElement {
  return container.querySelector("iframe")!;
}

function load(rt: InstanceRuntime) {
  iframe().dispatchEvent(new Event("load"));
  rt.onReady();
}

beforeEach(() => {
  document.body.innerHTML = "";
  container = document.createElement("div");
  document.body.append(container);
  channel = new FakeChannel();
  bridge = new FakeBridge();
});

describe("InstanceRuntime", () => {
  it("iframe_has_exact_sandbox_allow_scripts", () => {
    runtime();
    const f = iframe();
    expect(f.getAttribute("sandbox")).toBe("allow-scripts");
    // Đúng một token, không thêm quyền nào khác.
    expect(f.getAttribute("sandbox")!.trim().split(/\s+/)).toEqual(["allow-scripts"]);
    expect(f.getAttribute("src")).toBe("http://tdp0.localhost/p/index.html?a");
  });

  it("init_sent_on_load_with_signals_and_interactive", () => {
    const rt = runtime({ signals: ["cursor", "time"], interactionEnabled: true });
    expect(channel.sent).toEqual([]);
    expect(rt.state).toBe("loading");
    iframe().dispatchEvent(new Event("load"));
    expect(channel.sent).toHaveLength(1);
    const init = channel.sent[0];
    expect(init).toMatchObject({ td: 1, kind: "init" });
    expect(init.data).toMatchObject({
      instanceId: "a",
      locale: "vi",
      signals: ["cursor", "time"],
      interactive: true,
      settings: { speed: 4 },
      geometry: { width: 1000, height: 80, taskbarTop: 40, taskbarHeight: 40 },
    });
    rt.onReady();
    expect(rt.state).toBe("ready");
  });

  it("invalid_transition_throws", () => {
    const rt = runtime();
    expect(() => rt.resume()).toThrow(/loading/);
    load(rt);
    expect(() => rt.onReady()).toThrow();
    rt.destroy();
    expect(() => rt.pause()).toThrow(/destroyed/);
    expect(() => rt.destroy()).toThrow();
  });

  it("paused_does_not_deliver", () => {
    const rt = runtime();
    rt.deliver("cursor", { x: 1 });
    expect(channel.kinds()).toEqual([]);
    load(rt);
    rt.deliver("cursor", { x: 1 });
    rt.pause();
    rt.deliver("cursor", { x: 2 });
    expect(channel.kinds()).toEqual(["init", "signal", "pause"]);
    expect(channel.sent[1].data).toEqual({ name: "cursor", payload: { x: 1 } });
  });

  it("pause_sends_pause_then_hides", () => {
    const rt = runtime();
    load(rt);
    let visibilityWhenPaused = "";
    channel.post = (m) => {
      channel.sent.push(m);
      if (m.kind === "pause") visibilityWhenPaused = iframe().style.visibility;
    };
    rt.pause();
    expect(visibilityWhenPaused).not.toBe("hidden");
    expect(iframe().style.visibility).toBe("hidden");
    expect(rt.state).toBe("paused");
  });

  it("resume_shows_then_sends_resume", () => {
    const rt = runtime();
    load(rt);
    rt.pause();
    let visibilityWhenResumed = "";
    channel.post = (m) => {
      channel.sent.push(m);
      if (m.kind === "resume") visibilityWhenResumed = iframe().style.visibility;
    };
    rt.resume();
    expect(visibilityWhenResumed).toBe("visible");
    expect(rt.state).toBe("ready");
  });

  it("pause_while_loading_applies_after_ready", () => {
    const rt = runtime();
    rt.pause();
    expect(rt.state).toBe("loading");
    load(rt);
    expect(rt.state).toBe("paused");
    expect(channel.kinds()).toEqual(["init", "pause"]);
  });

  it("overflow_clip_path_when_disallowed", () => {
    const rt = runtime({}, state({ overflowAllowed: false }));
    expect(iframe().style.clipPath).toBe("inset(40px 0px 0px 0px)");
    rt.resize(state({ overflowAllowed: true }));
    expect(iframe().style.clipPath).toBe("");
  });

  it("second_load_fails_instance", () => {
    // Iframe tự điều hướng (có thể sang origin plugin khác): không còn tin được nguồn này.
    const rt = runtime();
    load(rt);
    iframe().dispatchEvent(new Event("load"));
    expect(rt.state).toBe("failed");
    expect(bridge.failed).toEqual([["a", "navigated"]]);
    expect(rt.source()).toBeNull();
  });

  it("destroy_gives_plugin_time_to_clean_up", () => {
    const timers: Array<() => void> = [];
    const rt = new InstanceRuntime(instance("a"), state(), bridge, () => channel, (fn) => {
      timers.push(fn);
    });
    rt.mount(container);
    load(rt);
    rt.destroy();
    expect(channel.kinds().at(-1)).toBe("destroy");
    expect(rt.state).toBe("destroyed");
    expect(rt.source()).toBeNull();
    // Iframe vẫn còn (mờ dần) để plugin kịp nhận `destroy`, rồi mới gỡ.
    expect(iframe().style.opacity).toBe("0");
    expect(iframe().style.pointerEvents).toBe("none");
    expect(iframe().dataset.leaving).toBeDefined();
    timers.forEach((t) => t());
    expect(iframe()).toBeNull();
  });

  it("fades_in_to_its_own_opacity_once_the_page_has_loaded", () => {
    const rt = runtime({ opacity: 0.6 });
    expect(iframe().style.opacity).toBe("0");
    // Đổi cỡ lúc đang nạp không làm nó hiện sớm.
    rt.resize(state({ taskbarHeight: 48 }));
    expect(iframe().style.opacity).toBe("0");
    iframe().dispatchEvent(new Event("load"));
    expect(iframe().style.opacity).toBe("0.6");
  });

  it("leaving_while_paused_stays_hidden", () => {
    const rt = new InstanceRuntime(instance("a"), state(), bridge, () => channel, () => {});
    rt.mount(container);
    load(rt);
    rt.pause();
    rt.destroy();
    expect(iframe().style.visibility).toBe("hidden");
  });

  it("fade_ends_before_the_frame_is_removed_and_respects_reduced_motion", () => {
    const leave = /iframe\[data-leaving\] \{ transition: opacity (\d+)ms/.exec(css)![1];
    expect(Number(leave)).toBeLessThan(DESTROY_GRACE_MS);
    expect(css).toMatch(/#stage iframe \{ transition: opacity \d+ms/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*#stage iframe, #stage iframe\[data-leaving\] \{ transition: none/);
  });

  it("resize_only_posted_when_plugin_geometry_changes", () => {
    const rt = runtime();
    load(rt);
    rt.resize(state({ paused: true }), instance("a", { opacity: 0.5 }));
    expect(iframe().style.opacity).toBe("0.5");
    expect(channel.kinds()).toEqual(["init"]);
    rt.resize(state({ overlay: { width: 500, height: 80 } }));
    expect(channel.kinds()).toEqual(["init", "resize"]);
  });

  it("sends_what_changed_between_init_and_ready", () => {
    const rt = runtime();
    iframe().dispatchEvent(new Event("load"));
    rt.setCapabilities(["audio.play"]);
    rt.updateSettings({ size: 9 } as never);
    rt.setInteraction(!instance("a").interactionEnabled);
    rt.resize(state({ overlay: { width: 500, height: 80 } }));
    expect(channel.kinds()).toEqual(["init"]);
    rt.onReady();
    expect(channel.kinds().slice(1).sort()).toEqual([
      "capabilitiesChanged",
      "interactionChanged",
      "resize",
      "settingsChanged",
    ]);
  });

  it("fail_reports_and_removes_iframe", () => {
    const rt = runtime();
    load(rt);
    rt.fail("treo");
    expect(rt.state).toBe("failed");
    expect(bridge.failed).toEqual([["a", "treo"]]);
    expect(iframe()).toBeNull();
  });
});
