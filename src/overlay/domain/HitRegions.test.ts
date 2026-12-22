// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import type { ResolvedScene } from "../../shared/bindings";
import { HIT_REPORT_MS, MAX_HIT_RECTS, MAX_SCANNED, parseHitRects, toOverlayRects } from "./HitRegions";
import { instanceGeometry } from "./geometry";
import { RuntimeManager } from "./RuntimeManager";
import { FakeBridge, FakeChannel, FakeClock, instance, state } from "./testkit";

let container: HTMLElement;
let bridge: FakeBridge;
let channels: Map<string, FakeChannel>;
let manager: RuntimeManager;
let clock: FakeClock;
/** Hẹn giờ giả: chạy tay bằng `runTimers`. */
let timers: Array<{ fn: () => void; ms: number }>;

const on = { interactionEnabled: true };
const RECT = { x: 10, y: 5, w: 20, h: 10 };

function scene(...instances: ReturnType<typeof instance>[]): ResolvedScene {
  return { id: "s", instances };
}
function frame(id: string): HTMLIFrameElement {
  return [...container.querySelectorAll("iframe")].find((x) => x.dataset.instanceId === id)!;
}
function ready(id: string) {
  frame(id).dispatchEvent(new Event("load"));
  manager.ready(manager.get(id)!);
}
function runTimers() {
  const due = timers;
  timers = [];
  for (const t of due) t.fn();
}
function last() {
  runTimers();
  return bridge.regions.at(-1);
}

beforeEach(() => {
  container = document.createElement("div");
  bridge = new FakeBridge();
  channels = new Map();
  timers = [];
  clock = new FakeClock();
  manager = new RuntimeManager(
    container,
    bridge,
    (iframe) => {
      const c = new FakeChannel();
      channels.set(iframe.dataset.instanceId!, c);
      return c;
    },
    (fn, ms) => {
      timers.push({ fn, ms });
    },
    clock,
  );
});

describe("HitRegions", () => {
  it("translated_to_overlay_coords", () => {
    // Region 0,5–1 của overlay 1000×80; ratio 1 nên instance cao 40, nằm sát đáy.
    const layout = { kind: "region" as const, from: 0.5, to: 1, heightRatio: 1 };
    manager.apply(scene(instance("a", { ...on, layout })), state());
    ready("a");
    manager.setHitRegions(manager.get("a")!, [RECT]);
    expect(last()).toEqual([{ instanceId: "a", rects: [{ x: 510, y: 45, w: 20, h: 10 }] }]);
    // Hình học đổi thì vùng được tính lại, plugin không cần gửi lại.
    manager.apply(scene(instance("a", { ...on, layout: { ...layout, from: 0.2 } })), state());
    expect(last()![0].rects[0].x).toBe(210);
  });

  it("clipped_to_visible_part", () => {
    // Instance cao 80, mép taskbar ở 40. Không được tràn thì phần trên bị cắt: click ở
    // đó phải xuống cửa sổ bên dưới.
    const g = instanceGeometry({ kind: "full", heightRatio: 2 }, state());
    const clipped = instanceGeometry({ kind: "full", heightRatio: 2 }, state({ overflowAllowed: false }));
    const rects = [
      { x: -10, y: 30, w: 30, h: 20 },
      { x: 0, y: 0, w: 10, h: 40 },
      { x: 990, y: 70, w: 50, h: 50 },
    ];
    expect(toOverlayRects(rects, g)).toEqual([
      { x: 0, y: 30, w: 20, h: 20 },
      { x: 0, y: 0, w: 10, h: 40 },
      { x: 990, y: 70, w: 10, h: 10 },
    ]);
    expect(toOverlayRects(rects, clipped)).toEqual([
      { x: 0, y: 40, w: 20, h: 10 },
      { x: 990, y: 70, w: 10, h: 10 },
    ]);
  });

  it("capped_32_invalid_dropped", () => {
    const bad = [
      null,
      "x",
      {},
      { x: 0, y: 0, w: 0, h: 5 },
      { x: 0, y: 0, w: 5, h: -1 },
      { x: NaN, y: 0, w: 5, h: 5 },
      { x: 0, y: 0, w: Infinity, h: 5 },
      { x: "0", y: 0, w: 5, h: 5 },
    ];
    const good = Array.from({ length: 40 }, (_, i) => ({ x: i, y: 0, w: 1, h: 1 }));
    const got = parseHitRects([...bad, ...good]);
    expect(MAX_HIT_RECTS).toBe(32);
    expect(got).toEqual(good.slice(0, 32));
    for (const junk of [undefined, null, 5, "a", { length: 3 }]) expect(parseHitRects(junk)).toEqual([]);
    // Trường thừa không được đi tiếp sang Rust.
    expect(parseHitRects([{ ...RECT, evil: 1 }])).toEqual([RECT]);
  });

  it("disabled_reports_empty", () => {
    manager.apply(scene(instance("a", on)), state());
    ready("a");
    manager.setHitRegions(manager.get("a")!, [RECT]);
    expect(last()).toHaveLength(1);
    manager.apply(scene(instance("a", { interactionEnabled: false })), state());
    expect(last()).toEqual([]);
    // Bật lại: vùng plugin đã báo có hiệu lực ngay.
    manager.apply(scene(instance("a", on)), state());
    expect(last()).toHaveLength(1);
  });

  it("non_interactive_plugin_ignored", () => {
    manager.apply(scene(instance("a")), state());
    ready("a");
    manager.setHitRegions(manager.get("a")!, [RECT]);
    expect(last()).toEqual([]);
    manager.setCaptureTarget("a");
    expect(frame("a").style.pointerEvents).toBe("none");
  });

  it("not_running_reports_empty", () => {
    manager.apply(scene(instance("a", on)), state());
    // Báo trước `ready` (trong handler init): giữ lại, có hiệu lực khi sẵn sàng.
    manager.setHitRegions(manager.get("a")!, [RECT]);
    expect(last()).toEqual([]);
    ready("a");
    expect(last()).toHaveLength(1);
    // Dừng (pin, toàn màn hình): iframe đã ẩn, không được chặn click.
    manager.apply(scene(instance("a", on)), state({ paused: true }));
    expect(last()).toEqual([]);
    manager.apply(scene(instance("a", on)), state());
    expect(last()).toHaveLength(1);
    manager.apply(scene(), state());
    expect(last()).toEqual([]);
  });

  it("failed_instance_reports_empty", () => {
    // Mọi đường lỗi phải bỏ vùng ngay, không chờ Rust gửi cảnh mới.
    const fails: Record<string, () => void> = {
      errors: () => {
        for (let i = 0; i < 21; i++) manager.pluginError(manager.get("a")!);
      },
      hung: () => clock.advance(8000),
      navigated: () => frame("a").dispatchEvent(new Event("load")),
    };
    for (const [name, fail] of Object.entries(fails)) {
      manager.apply(scene(), state());
      manager.apply(scene(instance("a", on)), state());
      ready("a");
      manager.setHitRegions(manager.get("a")!, [RECT]);
      expect(last(), name).toHaveLength(1);
      fail();
      expect(manager.get("a")!.state, name).toBe("failed");
      expect(last(), name).toEqual([]);
    }
  });

  it("scan_is_bounded", () => {
    // Mảng khổng lồ toàn rect hỏng không được làm bận main thread của overlay.
    const junk: unknown[] = new Array(MAX_SCANNED).fill(null);
    expect(parseHitRects([...junk, RECT])).toEqual([]);
    expect(parseHitRects([...junk.slice(1), RECT])).toEqual([RECT]);
  });

  it("empty_rects_keep_instance_listed", () => {
    // Có mặt với danh sách rỗng khác với vắng mặt: đang kéo thì Rust không nhả.
    manager.apply(scene(instance("a", on)), state());
    ready("a");
    manager.setHitRegions(manager.get("a")!, []);
    expect(last()).toEqual([{ instanceId: "a", rects: [] }]);
  });

  it("reported_in_layer_order", () => {
    const a = instance("a", on);
    const b = instance("b", on);
    manager.apply(scene(a, b), state());
    ready("a");
    ready("b");
    expect(last()!.map((r) => r.instanceId)).toEqual(["a", "b"]);
    manager.apply(scene(b, a), state());
    expect(last()!.map((r) => r.instanceId)).toEqual(["b", "a"]);
  });

  it("throttled_with_trailing_report", () => {
    manager.apply(scene(instance("a", on)), state());
    ready("a");
    runTimers();
    runTimers();
    bridge.regions.length = 0;
    const rt = manager.get("a")!;
    for (let x = 0; x < 10; x++) manager.setHitRegions(rt, [{ ...RECT, x }]);
    expect(bridge.regions.map((r) => r[0].rects[0].x)).toEqual([0]);
    expect(timers.map((t) => t.ms)).toEqual([HIT_REPORT_MS]);
    expect(HIT_REPORT_MS).toBe(33);
    runTimers();
    expect(bridge.regions.map((r) => r[0].rects[0].x)).toEqual([0, 9]);
    // Không có gì mới thì không gửi lại, và không còn hẹn giờ nào.
    runTimers();
    manager.setHitRegions(rt, [{ ...RECT, x: 9 }]);
    runTimers();
    expect(bridge.regions).toHaveLength(2);
    expect(timers).toEqual([]);
  });

  it("first_apply_reports_even_when_empty", () => {
    // Trang overlay nạp lại: Rust có thể còn giữ vùng của trang cũ.
    manager.apply(scene(), state());
    expect(bridge.regions).toEqual([[]]);
  });

  it("pointer_events_only_target", () => {
    manager.apply(scene(instance("a", on), instance("b", on)), state());
    const pe = (id: string) => frame(id).style.pointerEvents;
    expect([pe("a"), pe("b")]).toEqual(["none", "none"]);
    manager.setCaptureTarget("a");
    expect([pe("a"), pe("b")]).toEqual(["auto", "none"]);
    manager.setCaptureTarget("b");
    expect([pe("a"), pe("b")]).toEqual(["none", "auto"]);
    // Tắt tương tác khi đang là target: ngắt ngay, không chờ Rust.
    manager.apply(scene(instance("a", on), instance("b")), state());
    expect(pe("b")).toBe("none");
    // Iframe dựng lại khi đang là target.
    manager.setCaptureTarget("a");
    manager.apply(scene(instance("a", { ...on, locale: "en" })), state());
    expect(pe("a")).toBe("auto");
    manager.setCaptureTarget(null);
    expect(pe("a")).toBe("none");
  });

  it("toggle_sends_interactionChanged", () => {
    manager.apply(scene(instance("a", on)), state());
    ready("a");
    manager.apply(scene(instance("a", { interactionEnabled: false })), state());
    manager.apply(scene(instance("a", on)), state());
    const sent = channels.get("a")!.sent.filter((m) => m.kind === "interactionChanged");
    expect(sent.map((m) => m.data)).toEqual([{ enabled: false }, { enabled: true }]);
  });
});
