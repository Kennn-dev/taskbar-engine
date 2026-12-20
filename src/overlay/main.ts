// Overlay: nơi chạy các iframe plugin. Task 8 thêm lấy scene/state ban đầu bằng lệnh.
import type { OverlayState, ResolvedScene } from "../shared/bindings";
import { IframeChannel } from "./adapters/IframeChannel";
import { TauriHostBridge } from "./adapters/TauriHostBridge";
import { OVERLAY_READY } from "./constants";
import { RuntimeManager } from "./domain/RuntimeManager";
import { MessageRouter } from "./MessageRouter";

const stage = document.getElementById("stage");
if (stage) {
  const bridge = new TauriHostBridge();
  const manager = new RuntimeManager(stage, bridge, (f) => new IframeChannel(f));
  const router = new MessageRouter(manager, bridge);
  window.addEventListener("message", (ev) => router.handle(ev));

  let scene: ResolvedScene | null = null;
  let state: OverlayState | null = null;
  const render = () => {
    if (!scene || !state) return;
    try {
      manager.apply(scene, state);
    } catch (e) {
      console.error("[overlay] apply lỗi", e);
    }
  };
  void bridge.onScene((s) => {
    scene = s;
    render();
  });
  void bridge.onOverlayState((s) => {
    state = s;
    render();
  });
  stage.setAttribute("data-state", OVERLAY_READY);
}
