// Giữ các InstanceRuntime khớp với ResolvedScene; phát tín hiệu cho đúng instance.
import type { OverlayState, ResolvedInstance, ResolvedScene } from "../../shared/bindings";
import { InstanceRuntime, type Later } from "./InstanceRuntime";
import type { ChannelFactory, HostBridge } from "./ports";
import { realClock, SPEC_LIMITS, Watchdog, type Clock, type FailReason } from "./Watchdog";

type CursorPayload = { x: number; y: number; [k: string]: unknown };

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export class RuntimeManager {
  private runtimes = new Map<string, InstanceRuntime>();
  private paused = false;
  private lastSubs = "";
  private readonly watchdog: Watchdog;
  /** Plugin đã báo treo; bỏ qua báo trùng tới khi plugin được dựng lại. */
  private readonly hungPlugins = new Set<string>();
  /**
   * Giá trị mới nhất của từng tín hiệu. `system`, `brightness` chỉ gửi khi đổi, nên
   * instance sẵn sàng (hay chạy lại) sau lần gửi đó phải được gửi bù.
   */
  private readonly latest = new Map<string, unknown>();

  constructor(
    private readonly container: HTMLElement,
    private readonly bridge: HostBridge,
    private readonly createChannel: ChannelFactory,
    private readonly later?: Later,
    clock: Clock = realClock,
  ) {
    this.watchdog = new Watchdog({
      clock,
      ...SPEC_LIMITS,
      onFail: (rt, reason) => this.onWatchdogFail(rt.id, reason),
    });
  }

  /** Đồng bộ theo `id`: thêm, gỡ, cập nhật tại chỗ (không nạp lại iframe nếu không cần). */
  apply(scene: ResolvedScene, state: OverlayState): void {
    const wanted = new Set(scene.instances.map((i) => i.id));
    for (const [id, rt] of this.runtimes) {
      if (!wanted.has(id)) {
        this.drop(rt);
        this.runtimes.delete(id);
      }
    }
    scene.instances.forEach((inst, index) => {
      try {
        this.applyOne(inst, index, state);
      } catch (e) {
        // Một instance hỏng không được chặn các instance khác.
        this.bridge.log(inst.id, "error", [`host: ${String(e)}`]);
      }
    });
    this.setPaused(state.paused || !state.visible);
    this.publishSubscriptions();
  }

  private applyOne(inst: ResolvedInstance, index: number, state: OverlayState): void {
    let rt = this.runtimes.get(inst.id);
    if (rt?.state === "failed") {
      // Không tự mount lại instance đã lỗi (spec mục 7, plan Task 11), trừ khi
      // plugin được nạp lại (entryUrl đổi) hoặc instance rời scene rồi quay lại.
      if (rt.instance.entryUrl === inst.entryUrl) return;
      this.drop(rt);
      rt = undefined;
    }
    // Trang khác hoặc bộ tín hiệu khác (gửi kèm `init`): dựng lại iframe.
    // `locale` chỉ có trong `init`, nên đổi locale cũng phải nạp lại.
    if (
      rt &&
      (rt.instance.entryUrl !== inst.entryUrl ||
        rt.instance.locale !== inst.locale ||
        !same(rt.instance.signals, inst.signals))
    ) {
      this.drop(rt);
      rt = undefined;
    }
    if (!rt || rt.state === "destroyed") {
      rt = this.create(inst, state);
    } else {
      this.update(rt, inst, state);
    }
    // Thứ tự lớp bằng z-index: di chuyển iframe trong DOM sẽ làm nó nạp lại.
    rt.setZIndex(index + 1);
  }

  private create(inst: ResolvedInstance, state: OverlayState): InstanceRuntime {
    const rt = new InstanceRuntime(inst, state, this.bridge, this.createChannel, this.later);
    rt.mount(this.container);
    this.runtimes.set(inst.id, rt);
    this.hungPlugins.delete(inst.pluginId);
    this.watchdog.track(rt);
    if (this.paused) rt.pause();
    return rt;
  }

  private update(rt: InstanceRuntime, inst: ResolvedInstance, state: OverlayState): void {
    const old = rt.instance;
    if (!same(old.settings, inst.settings)) rt.updateSettings(inst.settings);
    if (old.interactionEnabled !== inst.interactionEnabled) rt.setInteraction(inst.interactionEnabled);
    const placeChanged = !same(old.layout, inst.layout) || old.opacity !== inst.opacity;
    if (placeChanged || !same(rt.overlayState, state)) rt.resize(state, inst);
  }

  private drop(rt: InstanceRuntime): void {
    this.watchdog.untrack(rt);
    if (rt.state !== "destroyed") rt.destroy();
  }

  /** Plugin trả lời ping. */
  pong(rt: InstanceRuntime): void {
    this.watchdog.pong(rt);
  }

  /** Plugin báo một lỗi chưa bắt. */
  pluginError(rt: InstanceRuntime): void {
    this.watchdog.error(rt);
  }

  private onWatchdogFail(id: string, reason: FailReason): void {
    const rt = this.runtimes.get(id);
    if (!rt?.alive) return;
    if (reason === "errors") {
      rt.fail("errors");
    } else {
      // Treo là cấp plugin (ADR 0007): mọi instance chung renderer, không biết ai là
      // thủ phạm. Báo một lần; Rust giết renderer và đánh dấu cả nhóm.
      const plugin = rt.instance.pluginId;
      if (this.hungPlugins.has(plugin)) return;
      this.hungPlugins.add(plugin);
      const group = [...this.runtimes.values()].filter(
        (r) => r.instance.pluginId === plugin && r.alive,
      );
      for (const r of group) {
        this.watchdog.untrack(r);
        r.fail("hung", false, true);
      }
      // Host tìm renderer theo frame: giữ iframe (đã ẩn) tới khi giết xong.
      const release = () => group.forEach((r) => r.releaseFrame());
      this.bridge.pluginHung(plugin).then(release, release);
    }
    this.publishSubscriptions();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    for (const rt of this.runtimes.values()) {
      if (paused && (rt.state === "ready" || (rt.state === "loading" && !rt.pausePending))) rt.pause();
      if (!paused && (rt.state === "paused" || rt.pausePending)) {
        rt.resume();
        this.watchdog.touch(rt);
        this.replay(rt);
      }
    }
  }

  get(id: string): InstanceRuntime | undefined {
    return this.runtimes.get(id);
  }

  byWindow(source: MessageEventSource | null): InstanceRuntime | undefined {
    if (!source) return undefined;
    for (const rt of this.runtimes.values()) {
      if (rt.source() === source) return rt;
    }
    return undefined;
  }

  /** Plugin báo `ready`: chuyển trạng thái rồi gửi bù giá trị tín hiệu mới nhất. */
  ready(rt: InstanceRuntime): void {
    rt.onReady();
    this.replay(rt);
  }

  /** Gửi tín hiệu cho instance đã khai báo nó. `cursor` (toạ độ overlay) được dịch về toạ độ instance. */
  broadcastSignal(name: string, payload: unknown): void {
    this.latest.set(name, payload);
    for (const rt of this.runtimes.values()) {
      if (rt.instance.signals.includes(name)) this.deliverTo(rt, name, payload);
    }
  }

  private deliverTo(rt: InstanceRuntime, name: string, payload: unknown): void {
    if (name === "cursor" && isCursor(payload)) {
      const g = rt.geometry;
      const x = payload.x - g.left;
      const y = payload.y - g.top;
      const inside = x >= 0 && y >= 0 && x < g.width && y < g.height;
      rt.deliver(name, { ...payload, x, y, inside });
    } else {
      rt.deliver(name, payload);
    }
  }

  private replay(rt: InstanceRuntime): void {
    if (rt.state !== "ready") return;
    for (const name of rt.instance.signals) {
      if (this.latest.has(name)) this.deliverTo(rt, name, this.latest.get(name));
    }
  }

  /** Hợp các tín hiệu mà instance đang chạy cần, sắp xếp. */
  subscriptions(): string[] {
    const all = new Set<string>();
    for (const rt of this.runtimes.values()) {
      if (rt.state === "failed" || rt.state === "destroyed") continue;
      for (const s of rt.instance.signals) all.add(s);
    }
    return [...all].sort();
  }

  private publishSubscriptions(): void {
    const subs = this.subscriptions();
    const key = subs.join(",");
    if (key !== this.lastSubs) {
      this.lastSubs = key;
      this.bridge.reportSubscriptions(subs);
    }
  }
}

function isCursor(p: unknown): p is CursorPayload {
  if (typeof p !== "object" || p === null) return false;
  const c = p as Record<string, unknown>;
  return typeof c.x === "number" && typeof c.y === "number";
}
