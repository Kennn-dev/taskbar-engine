// Cửa sổ cài đặt: tab Cảnh, Plugin, Cài đặt chung, Dev.
import { useCallback, useState, useSyncExternalStore } from "react";
import {
  tauriDevApi,
  tauriGlobalApi,
  tauriPluginsApi,
  tauriScenesApi,
} from "./api/client";
import { DevTab } from "./features/dev/DevTab";
import { GlobalTab } from "./features/global/GlobalTab";
import { PluginsTab } from "./features/plugins/PluginsTab";
import { ScenesTab } from "./features/scenes/ScenesTab";
import { getLang, onLangChange, t } from "./i18n";

const TABS = ["scenes", "plugins", "global", "dev"] as const;
type Tab = (typeof TABS)[number];

export function App() {
  const [tab, setTab] = useState<Tab>("scenes");
  const lang = useSyncExternalStore(onLangChange, getLang);
  const showPlugins = useCallback(() => setTab("plugins"), []);
  // Mọi tab luôn được dựng: kéo thả zip chạy ở mọi tab, và form đang sửa không mất.
  return (
    <main>
      <nav role="tablist">
        {TABS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
          >
            {t(`tab.${id}`, lang)}
          </button>
        ))}
      </nav>
      <section role="tabpanel" hidden={tab !== "scenes"}>
        <ScenesTab api={tauriScenesApi} visible={tab === "scenes"} />
      </section>
      <section role="tabpanel" hidden={tab !== "plugins"}>
        <PluginsTab api={tauriPluginsApi} onAttention={showPlugins} />
      </section>
      <section role="tabpanel" hidden={tab !== "global"}>
        <GlobalTab api={tauriGlobalApi} />
      </section>
      <section role="tabpanel" hidden={tab !== "dev"}>
        <DevTab api={tauriDevApi} visible={tab === "dev"} />
      </section>
    </main>
  );
}
