// Overlay: nơi chạy các iframe plugin. Lấy cảnh và trạng thái ban đầu bằng lệnh,
// sau đó cập nhật theo event `scene-changed` / `overlay-state`, và chuyển event `signal`
// tới các instance đã khai báo tín hiệu đó.
import type { OverlayState, ResolvedScene } from "../shared/bindings";
import { IframeChannel } from "./adapters/IframeChannel";
import { TauriHostBridge } from "./adapters/TauriHostBridge";
import { WebAudioPlayer } from "./adapters/WebAudioPlayer";
import { OVERLAY_READY } from "./constants";
import { HostRequests } from "./domain/HostRequests";
import { RuntimeManager } from "./domain/RuntimeManager";
import { SoundBoard } from "./domain/SoundBoard";
import { MessageRouter } from "./MessageRouter";

const stage = document.getElementById("stage");
if (stage) {
  const bridge = new TauriHostBridge();
  const sounds = new SoundBoard(new WebAudioPlayer(), (on) => bridge.setAudible(on));
  const manager = new RuntimeManager(
    stage,
    bridge,
    (f) => new IframeChannel(f),
    undefined,
    undefined,
    () => sounds.keepOnly((id) => manager.get(id)?.can("audio.play") ?? false),
  );
  const requests = new HostRequests(bridge, sounds, (rt) => manager.recentlyTouched(rt));
  const router = new MessageRouter(manager, bridge, requests);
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
  // Nghe trước rồi mới hỏi, để không lỡ event nào ở giữa. Event tới sau thì mới hơn.
  void Promise.all([
    bridge.onScene((s) => {
      scene = s;
      render();
    }),
    bridge.onOverlayState((s) => {
      state = s;
      render();
    }),
    bridge.onCaptureTarget((id) => manager.setCaptureTarget(id)),
    bridge.onHighlight((id) => manager.setHighlight(id)),
    bridge.onPluginReloaded((id) => {
      manager.forgetPlugin(id);
      render();
    }),
    bridge.onSignal((name, payload) => {
      try {
        manager.broadcastSignal(name, payload);
      } catch (e) {
        console.error("[overlay] gửi tín hiệu lỗi", e);
      }
    }),
  ])
    .then(() =>
      Promise.all([bridge.initialScene(), bridge.initialOverlayState()]),
    )
    .then(([s, o]) => {
      scene ??= s;
      state ??= o;
      render();
    })
    .catch((e) => console.error("[overlay] không lấy được cảnh ban đầu", e));
  stage.setAttribute("data-state", OVERLAY_READY);
}
