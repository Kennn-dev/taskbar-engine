// Cửa sổ cài đặt: tab Cảnh và tab Plugin. Tab Cài đặt chung và Dev ở Task 18, 19.
import { useCallback, useState, useSyncExternalStore } from "react";
import { tauriPluginsApi, tauriScenesApi } from "./api/client";
import { PluginsTab } from "./features/plugins/PluginsTab";
import { ScenesTab } from "./features/scenes/ScenesTab";
import { getLang, onLangChange, t } from "./i18n";

const TABS = ["scenes", "plugins"] as const;
type Tab = (typeof TABS)[number];

export function App() {
  const [tab, setTab] = useState<Tab>("scenes");
  const lang = useSyncExternalStore(onLangChange, getLang);
  const showPlugins = useCallback(() => setTab("plugins"), []);
  // Cả hai tab luôn được dựng: kéo thả zip chạy ở mọi tab, và form đang sửa không mất.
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
        <ScenesTab api={tauriScenesApi} />
      </section>
      <section role="tabpanel" hidden={tab !== "plugins"}>
        <PluginsTab api={tauriPluginsApi} onAttention={showPlugins} />
      </section>
    </main>
  );
}
