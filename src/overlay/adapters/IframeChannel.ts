// PluginChannel thật: postMessage vào contentWindow của iframe.
import type { TdMessage } from "../../shared/protocol";
import type { PluginChannel } from "../domain/ports";

export class IframeChannel implements PluginChannel {
  constructor(private readonly iframe: HTMLIFrameElement) {}

  post(m: TdMessage): void {
    // Iframe sandbox không có allow-same-origin nên origin là "null": không thể ghim
    // targetOrigin. An toàn vì gửi thẳng vào đúng contentWindow của instance.
    this.iframe.contentWindow?.postMessage(m, "*");
  }

  source(): MessageEventSource | null {
    return this.iframe.contentWindow;
  }
}
