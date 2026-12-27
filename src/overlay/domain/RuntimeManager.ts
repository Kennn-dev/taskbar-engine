// Giữ các InstanceRuntime khớp với ResolvedScene; phát tín hiệu cho đúng instance.
import type { InstanceRegionsDto, OverlayState, ResolvedInstance, ResolvedScene } from "../../shared/bindings";
import { Highlight } from "./Highlight";
import { HitRegionReporter } from "./HitRegions";
import { defaultLater, InstanceRuntime, type Later } from "./InstanceRuntime";
import type { ChannelFactory, HostBridge } from "./ports";
import { realClock, SPEC_LIMITS, Watchdog, type Clock, type FailReason } from "./Watchdog";

/** Chuột rời vùng click bao lâu thì vẫn coi là người dùng đang đụng tới plugin (spec mục 7b). */
export const TOUCH_GRACE_MS = 5000;

type CursorPayload = { x: number; y: number; [k: string]: unknown };

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export class RuntimeManager {
  private runtimes = new Map<string, InstanceRuntime>();
  private paused = false;
  /** Tập đã báo cho host gần nhất. */
  private subscribed: ReadonlySet<string> = new Set();
  private readonly watchdog: Watchdog;
  /** Plugin đã báo treo; bỏ qua báo trùng tới khi plugin được dựng lại. */
  private readonly hungPlugins = new Set<string>();
  /**
   * Giá trị mới nhất của từng tín hiệu. `system`, `brightness` chỉ gửi khi đổi, nên
   * instance sẵn sàng sau lần gửi đó phải được gửi bù. Chỉ nhớ tín hiệu đang đăng ký:
   * không ai cần thì provider dừng, giá trị cũ không còn đáng tin, và provider chạy lại
   * luôn gửi giá trị đầu.
   */
  private readonly latest = new Map<string, unknown>();
  private readonly hits: HitRegionReporter;
  /** Instance được host chọn nhận chuột (event `capture-target`). */
  private captureTarget: string | null = null;
  /** Lúc instance thôi nhận chuột gần nhất. */
  private readonly releasedAt = new Map<string, number>();
  private readonly highlight: Highlight;
  /** Instance đang được sửa. Giữ cả khi nó tạm rời cảnh, để quay lại là có viền. */
  private highlighted: string | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly bridge: HostBridge,
    private readonly createChannel: ChannelFactory,
    private readonly later: Later = defaultLater,
    private readonly clock: Clock = realClock,
    /** Có instance vừa đổi trạng thái: việc đang làm giúp nó có thể phải dừng. */
    private readonly onChanged: () => void = () => {},
  ) {
    this.highlight = new Highlight(container);
    this.watchdog = new Watchdog({
      clock,
      ...SPEC_LIMITS,
      onFail: (rt, reason) => this.onWatchdogFail(rt.id, reason),
    });
    this.hits = new HitRegionReporter(
      () => this.hitRegions(),
      (regions) => bridge.reportHitRegions(regions),
      later,
    );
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
    this.drawHighlight();
    this.onChanged();
  }

  /** Gỡ mọi instance của plugin; lần `apply` sau dựng lại từ đầu (file của nó vừa đổi). */
  forgetPlugin(pluginId: string): void {
    for (const [id, rt] of this.runtimes) {
      if (rt.instance.pluginId !== pluginId) continue;
      this.drop(rt);
      this.runtimes.delete(id);
    }
    this.onChanged();
  }

  /** Viền quanh instance đang được sửa; `null` là bỏ. */
  setHighlight(id: string | null): void {
    this.highlighted = id;
    this.drawHighlight();
  }

  private drawHighlight(): void {
    const rt = this.highlighted ? this.runtimes.get(this.highlighted) : undefined;
    this.highlight.show(rt?.geometry ?? null, this.runtimes.size + 1);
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
    rt.setCaptured(rt.id === this.captureTarget);
  }

  private create(inst: ResolvedInstance, state: OverlayState): InstanceRuntime {
    const rt = new InstanceRuntime(inst, state, this.bridge, this.createChannel, this.later, () => {
      this.hits.touch();
      this.onChanged();
    });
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
    if (!same(old.capabilities, inst.capabilities)) rt.setCapabilities(inst.capabilities);
    const placeChanged = !same(old.layout, inst.layout) || old.opacity !== inst.opacity;
    if (placeChanged || !same(rt.overlayState, state)) rt.resize(state, inst);
  }

  private drop(rt: InstanceRuntime): void {
    this.releasedAt.delete(rt.id);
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
    this.hits.touch();
    this.publishSubscriptions();
    this.onChanged();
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
    // Cũng là bước cuối của `apply`: hình học, thứ tự lớp, tương tác có thể đã đổi.
    this.hits.touch();
    this.onChanged();
  }

  /** Plugin báo vùng nhận click (dữ liệu chưa kiểm). */
  setHitRegions(rt: InstanceRuntime, data: unknown): void {
    rt.setHitRegions(data);
    this.hits.touch();
  }

  /** Host chọn instance nhận chuột; `null` là không ai. */
  setCaptureTarget(id: string | null): void {
    const before = this.captureTarget;
    if (before && before !== id) this.releasedAt.set(before, this.clock.now());
    this.captureTarget = id;
    for (const rt of this.runtimes.values()) rt.setCaptured(rt.id === id);
  }

  /** Người dùng đang (hoặc vừa) đụng tới instance. */
  recentlyTouched(rt: InstanceRuntime): boolean {
    if (this.captureTarget === rt.id) return true;
    const at = this.releasedAt.get(rt.id);
    if (at === undefined) return false;
    const ago = this.clock.now() - at;
    // Âm khi đồng hồ máy bị chỉnh lùi.
    return ago >= 0 && ago <= TOUCH_GRACE_MS;
  }

  private hitRegions(): InstanceRegionsDto[] {
    return [...this.runtimes.values()]
      .sort((a, b) => a.zIndex - b.zIndex)
      .map((rt) => rt.hitRegions())
      .filter((r) => r !== null);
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
    this.hits.touch();
  }

  /** Gửi tín hiệu cho instance đã khai báo nó. `cursor` (toạ độ overlay) được dịch về toạ độ instance. */
  broadcastSignal(name: string, payload: unknown): void {
    if (this.subscribed.has(name)) this.latest.set(name, payload);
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

  /** Hợp các tín hiệu mà instance đang chạy cần, sắp xếp. Overlay đang dừng thì không cần gì. */
  subscriptions(): string[] {
    if (this.paused) return [];
    const all = new Set<string>();
    for (const rt of this.runtimes.values()) {
      if (rt.state === "failed" || rt.state === "destroyed") continue;
      for (const s of rt.instance.signals) all.add(s);
    }
    return [...all].sort();
  }

  private publishSubscriptions(): void {
    const subs = this.subscriptions();
    if (same(subs, [...this.subscribed])) return;
    this.subscribed = new Set(subs);
    for (const name of [...this.latest.keys()]) {
      if (!this.subscribed.has(name)) this.latest.delete(name);
    }
    this.bridge.reportSubscriptions(subs);
  }
}

function isCursor(p: unknown): p is CursorPayload {
  if (typeof p !== "object" || p === null) return false;
  const c = p as Record<string, unknown>;
  return typeof c.x === "number" && typeof c.y === "number";
}
