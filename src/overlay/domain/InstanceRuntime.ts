// Vòng đời một iframe plugin. Chuyển trạng thái sai thì ném lỗi (review #10).
import type { HitRectDto, InstanceRegionsDto, OverlayState, ResolvedInstance } from "../../shared/bindings";
import { msg } from "../../shared/protocol";
import { instanceGeometry, type InstanceGeometry } from "./geometry";
import { parseHitRects, toOverlayRects } from "./HitRegions";
import type { ChannelFactory, HostBridge, PluginChannel } from "./ports";

export type RuntimeState = "loading" | "ready" | "paused" | "failed" | "destroyed";

/** Thuộc tính sandbox duy nhất được phép (plugin-api-spec mục 7). */
const SANDBOX = "allow-scripts";

/**
 * Thời gian chờ sau `destroy` để plugin kịp dọn dẹp (spec mục 6), rồi mới gỡ iframe.
 * Iframe mờ dần trong lúc này, nên phải dài hơn thời lượng mờ ở `index.html`.
 */
export const DESTROY_GRACE_MS = 250;

export type Later = (fn: () => void, ms: number) => void;
export const defaultLater: Later = (fn, ms) => {
  setTimeout(fn, ms);
};

export class InstanceRuntime {
  private _state: RuntimeState = "loading";
  private iframe: HTMLIFrameElement | null = null;
  private channel: PluginChannel | null = null;
  private loaded = false;
  /** Bản đã gửi trong `init`. */
  private greeted: { inst: ResolvedInstance; geometry: string } | null = null;
  private pauseWhenReady = false;
  private geom: InstanceGeometry;
  private z = 0;
  /** Đang được host chọn nhận chuột. */
  private captured = false;
  /** Vùng plugin báo gần nhất, toạ độ instance. */
  private hitRects: HitRectDto[] = [];

  constructor(
    private inst: ResolvedInstance,
    private overlay: OverlayState,
    private readonly bridge: HostBridge,
    private readonly createChannel: ChannelFactory,
    private readonly later: Later = defaultLater,
    /** Runtime tự đánh dấu lỗi (không qua manager). */
    private readonly onSelfFail: () => void = () => {},
  ) {
    this.geom = instanceGeometry(inst.layout, overlay);
  }

  get id(): string {
    return this.inst.id;
  }
  get state(): RuntimeState {
    return this._state;
  }
  get instance(): ResolvedInstance {
    return this.inst;
  }
  /** Đang nạp nhưng đã được yêu cầu dừng (sẽ dừng ngay khi `ready`). */
  get pausePending(): boolean {
    return this.pauseWhenReady;
  }
  get overlayState(): OverlayState {
    return this.overlay;
  }
  get geometry(): InstanceGeometry {
    return this.geom;
  }
  get element(): HTMLIFrameElement | null {
    return this.iframe;
  }
  source(): MessageEventSource | null {
    return this.channel?.source() ?? null;
  }

  private expect(allowed: RuntimeState[], action: string): void {
    if (!allowed.includes(this._state)) {
      throw new Error(`InstanceRuntime ${this.id}: không thể ${action} khi đang ${this._state}`);
    }
  }

  private post(kind: string, data?: unknown, id?: string): void {
    this.channel?.post(msg(kind, data, id));
  }

  /** Gửi trả lời (ví dụ `storageResult`) khi iframe còn sống. */
  reply(kind: string, data: unknown, id: string): void {
    if (this._state === "failed" || this._state === "destroyed") return;
    this.post(kind, data, id);
  }

  mount(container: HTMLElement): void {
    this.expect(["loading"], "mount");
    if (this.iframe) throw new Error(`InstanceRuntime ${this.id}: đã mount`);
    const f = container.ownerDocument.createElement("iframe");
    f.setAttribute("sandbox", SANDBOX);
    f.dataset.instanceId = this.id;
    f.style.position = "absolute";
    f.style.border = "0";
    f.style.background = "transparent";
    f.setAttribute("allowtransparency", "true");
    this.iframe = f;
    this.applyPointerEvents();
    this.channel = this.createChannel(f);
    this.applyGeometry();
    f.addEventListener("load", () => this.onLoad());
    f.setAttribute("src", this.inst.entryUrl);
    container.append(f);
  }

  private onLoad(): void {
    if (this._state === "failed" || this._state === "destroyed") return;
    if (this.loaded) {
      // `load` lần hai: iframe đã tự điều hướng (có thể sang origin plugin khác),
      // nên contentWindow này không còn là của instance. Điều hướng trước lần
      // `load` đầu tiên thì chưa bắt được: backlog, Task 12.
      this.fail("navigated");
      this.onSelfFail();
      return;
    }
    this.loaded = true;
    // Bắt trình duyệt tính kiểu lúc còn trong suốt; trang nạp nhanh quá thì nó gộp hai giá
    // trị làm một và plugin hiện ra ngay, không có đoạn hiện dần.
    if (this.iframe) void getComputedStyle(this.iframe).opacity;
    this.applyOpacity();
    this.greeted = { inst: this.inst, geometry: JSON.stringify(this.geom.plugin) };
    this.post("init", {
      settings: this.inst.settings,
      geometry: this.geom.plugin,
      locale: this.inst.locale,
      instanceId: this.id,
      signals: this.inst.signals,
      interactive: this.inst.interactionEnabled,
      capabilities: this.inst.capabilities,
    });
  }

  onReady(): void {
    this.expect(["loading"], "nhận ready");
    this._state = "ready";
    this.catchUp();
    if (this.pauseWhenReady) {
      this.pauseWhenReady = false;
      this.pause();
    }
  }

  /** Gửi bù những gì đổi sau `init` mà trước `ready`: lúc đó plugin chưa nghe. */
  private catchUp(): void {
    if (!this.greeted) return;
    const { inst: was, geometry } = this.greeted;
    const { settings, interactionEnabled, capabilities } = this.inst;
    const changed = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
    if (changed(was.settings, settings)) this.post("settingsChanged", { settings });
    if (was.interactionEnabled !== interactionEnabled) {
      this.post("interactionChanged", { enabled: interactionEnabled });
    }
    if (changed(was.capabilities, capabilities)) this.post("capabilitiesChanged", { capabilities });
    if (JSON.stringify(this.geom.plugin) !== geometry) {
      this.post("resize", { geometry: this.geom.plugin });
    }
  }

  /** Gửi `pause` rồi mới ẩn, để plugin kịp dừng vòng vẽ. Đang nạp thì dừng ngay khi sẵn sàng. */
  pause(): void {
    if (this._state === "loading") {
      this.pauseWhenReady = true;
      return;
    }
    this.expect(["ready"], "pause");
    this.post("pause");
    if (this.iframe) this.iframe.style.visibility = "hidden";
    this._state = "paused";
  }

  /** Hiện rồi mới gửi `resume`. */
  resume(): void {
    if (this._state === "loading" && this.pauseWhenReady) {
      this.pauseWhenReady = false;
      return;
    }
    this.expect(["paused"], "resume");
    if (this.iframe) this.iframe.style.visibility = "visible";
    this._state = "ready";
    this.post("resume");
  }

  updateSettings(settings: ResolvedInstance["settings"]): void {
    this.expect(["loading", "ready", "paused"], "đổi settings");
    this.inst = { ...this.inst, settings };
    if (this._state !== "loading") this.post("settingsChanged", { settings });
  }

  /**
   * Cập nhật instance (layout, opacity…) và/hoặc trạng thái overlay. CSS luôn được
   * áp lại; plugin chỉ nhận `resize` khi hình học của nó thật sự đổi.
   */
  resize(overlay: OverlayState, inst: ResolvedInstance = this.inst): void {
    this.expect(["loading", "ready", "paused"], "resize");
    const before = JSON.stringify(this.geom.plugin);
    this.overlay = overlay;
    this.inst = inst;
    this.geom = instanceGeometry(inst.layout, overlay);
    this.applyGeometry();
    const changed = JSON.stringify(this.geom.plugin) !== before;
    if (changed && this._state !== "loading") this.post("resize", { geometry: this.geom.plugin });
  }

  setInteraction(enabled: boolean): void {
    this.expect(["loading", "ready", "paused"], "đổi tương tác");
    this.inst = { ...this.inst, interactionEnabled: enabled };
    this.applyPointerEvents();
    if (this._state !== "loading") this.post("interactionChanged", { enabled });
  }

  /** Danh sách việc plugin nhờ host làm được vừa đổi (người dùng tắt tiếng, tắt click…). */
  setCapabilities(capabilities: string[]): void {
    this.expect(["loading", "ready", "paused"], "đổi capabilities");
    this.inst = { ...this.inst, capabilities };
    if (this._state !== "loading") this.post("capabilitiesChanged", { capabilities });
  }

  /** Plugin được nhờ việc này ngay lúc này không. Đang dừng thì không được gì. */
  can(action: string): boolean {
    return this._state === "ready" && this.inst.capabilities.includes(action);
  }

  /** Plugin báo vùng nhận click. Giữ lại cả khi tương tác đang tắt, để bật lại là có. */
  setHitRegions(data: unknown): void {
    this.hitRects = parseHitRects(data);
  }

  /** Vùng cho host, toạ độ overlay. `null` khi instance không được nhận chuột lúc này. */
  hitRegions(): InstanceRegionsDto | null {
    if (this._state !== "ready" || !this.inst.interactionEnabled) return null;
    return { instanceId: this.id, rects: toOverlayRects(this.hitRects, this.geom) };
  }

  /** Chỉ iframe đang được host chọn mới nhận sự kiện chuột. */
  setCaptured(on: boolean): void {
    this.captured = on;
    this.applyPointerEvents();
  }

  private applyPointerEvents(): void {
    if (!this.iframe) return;
    this.iframe.style.pointerEvents = this.captured && this.inst.interactionEnabled ? "auto" : "none";
  }

  /** Watchdog hỏi còn sống không (SDK tự trả `pong`). */
  ping(): void {
    if (this._state === "ready") this.post("ping");
  }

  deliver(name: string, payload: unknown): void {
    if (this._state !== "ready") return;
    this.post("signal", { name, payload });
  }

  /**
   * Gỡ iframe và đánh dấu lỗi. `report = false` khi host đã được báo theo cách khác
   * (treo là cấp plugin: `pluginHung` đánh dấu cả nhóm). `hold = true`: chỉ ẩn iframe
   * và cắt kênh; gỡ hẳn bằng `releaseFrame` (host cần frame còn đó để tìm renderer).
   */
  fail(reason: string, report = true, hold = false): void {
    this.expect(["loading", "ready", "paused"], "đánh dấu lỗi");
    this._state = "failed";
    if (hold && this.iframe) {
      this.iframe.style.visibility = "hidden";
      this.channel = null;
    } else {
      this.removeIframe();
    }
    if (report) this.bridge.instanceFailed(this.id, reason);
  }

  /** Gỡ iframe đang giữ sau `fail(…, hold = true)`. */
  releaseFrame(): void {
    if (this._state === "failed") this.removeIframe();
  }

  get alive(): boolean {
    return this._state === "loading" || this._state === "ready" || this._state === "paused";
  }

  destroy(): void {
    this.expect(["loading", "ready", "paused", "failed"], "destroy");
    const wasAlive = this._state !== "failed";
    if (this.loaded && wasAlive) this.post("destroy");
    this._state = "destroyed";
    const f = this.iframe;
    // Cắt kênh ngay (router không còn nhận tin từ iframe này), cho mờ dần, rồi gỡ sau.
    this.iframe = null;
    this.channel = null;
    if (f && this.loaded && wasAlive) {
      f.style.pointerEvents = "none";
      f.dataset.leaving = "";
      f.style.opacity = "0";
      this.later(() => f.remove(), DESTROY_GRACE_MS);
    } else {
      f?.remove();
    }
  }

  get zIndex(): number {
    return this.z;
  }
  setZIndex(z: number): void {
    this.z = z;
    if (this.iframe) this.iframe.style.zIndex = String(z);
  }

  private removeIframe(): void {
    this.iframe?.remove();
    this.iframe = null;
    this.channel = null;
  }

  /** Trong suốt tới khi trang nạp xong, rồi hiện dần (thời lượng ở `index.html`). */
  private applyOpacity(): void {
    if (this.iframe) this.iframe.style.opacity = this.loaded ? String(this.inst.opacity) : "0";
  }

  private applyGeometry(): void {
    const f = this.iframe;
    if (!f) return;
    const g = this.geom;
    f.style.left = `${g.left}px`;
    f.style.top = `${g.top}px`;
    f.style.width = `${g.width}px`;
    f.style.height = `${g.height}px`;
    this.applyOpacity();
    // Không được tràn: cắt phần phía trên mép taskbar.
    f.style.clipPath = this.overlay.overflowAllowed ? "" : `inset(${g.plugin.taskbarTop}px 0px 0px 0px)`;
  }
}
