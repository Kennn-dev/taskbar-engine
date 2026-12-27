// Nhận `message` từ iframe plugin và chuyển đúng chỗ (plugin-api-spec mục 9).
// Chỉ nhận tin từ đúng `contentWindow` của một instance đang có, và đúng định dạng.
import { isTdMessage, type TdMessage } from "../shared/protocol";
import type { StorageScope } from "../shared/bindings";
import type { HostRequests } from "./domain/HostRequests";
import type { InstanceRuntime } from "./domain/InstanceRuntime";
import type { HostBridge } from "./domain/ports";
import type { RuntimeManager } from "./domain/RuntimeManager";

type StorageData = { key?: unknown; value?: unknown; scope?: unknown };

const isScope = (v: unknown): v is StorageScope => v === "instance" || v === "plugin";

export class MessageRouter {
  constructor(
    private readonly manager: RuntimeManager,
    private readonly bridge: HostBridge,
    private readonly requests: HostRequests,
  ) {}

  /** Gắn vào `window.addEventListener("message", …)`. Không bao giờ ném lỗi. */
  handle(ev: MessageEvent): void {
    // Iframe sandbox có origin "null": phân biệt theo nguồn, không theo origin (ADR 0007).
    const rt = this.manager.byWindow(ev.source);
    if (!rt || !isTdMessage(ev.data)) return;
    try {
      this.route(rt, ev.data);
    } catch (e) {
      this.bridge.log(rt.id, "error", [`host: ${String(e)}`]);
    }
  }

  private route(rt: InstanceRuntime, m: TdMessage): void {
    switch (m.kind) {
      case "ready":
        this.manager.ready(rt);
        return;
      case "pong":
        this.manager.pong(rt);
        return;
      case "log":
        this.bridge.log(rt.id, "info", Array.isArray(m.data) ? m.data : [m.data]);
        return;
      case "error":
        this.bridge.log(rt.id, "error", [m.data]);
        this.manager.pluginError(rt);
        return;
      case "hitRegions":
        this.manager.setHitRegions(rt, m.data);
        return;
      case "request":
        if (m.id !== undefined) void this.answer(rt, m.id, m.data);
        return;
      case "storageGet":
      case "storageSet":
      case "storageRemove":
        this.storage(rt, m);
        return;
      default:
        return; // Kind lạ: bỏ qua.
    }
  }

  private async answer(rt: InstanceRuntime, id: string, data: unknown): Promise<void> {
    const result = await this.requests.handle(rt, data);
    try {
      rt.reply("result", result, id);
    } catch (e) {
      // `value` không gửi được qua postMessage: vẫn phải trả lời đúng một lần.
      this.bridge.log(rt.id, "error", [`host: ${String(e)}`]);
    }
  }

  private storage(rt: InstanceRuntime, m: TdMessage): void {
    const d = (m.data ?? {}) as StorageData;
    const id = m.id;
    if (id === undefined || typeof d.key !== "string") return;
    const key = d.key;
    const scope = d.scope === undefined ? "instance" : d.scope;
    const answer = (data: object) => {
      try {
        // Kèm lại `scope` để plugin biết host có hiểu nó (host cũ bỏ qua trường này).
        const echo = d.scope !== undefined && isScope(scope) ? { scope } : {};
        rt.reply("storageResult", { ...data, ...echo }, id);
      } catch (e) {
        this.bridge.log(rt.id, "error", [`host: ${String(e)}`]);
      }
    };
    let work: Promise<unknown>;
    if (!isScope(scope)) work = Promise.reject(new Error("InvalidValue: scope"));
    else if (m.kind === "storageGet") work = this.bridge.storageGet(scope, rt.id, key);
    else if (m.kind === "storageSet") work = this.bridge.storageSet(scope, rt.id, key, d.value);
    else work = this.bridge.storageRemove(scope, rt.id, key);
    work.then(
      (value) => answer(m.kind === "storageGet" ? { ok: true, value } : { ok: true }),
      (err) => answer({ ok: false, error: String(err) }),
    );
  }
}
