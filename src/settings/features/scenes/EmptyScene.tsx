// Cảnh chưa có plugin nào: mời thêm một plugin có sẵn.
import type { Plugin, SceneBook } from "../../api/client";
import { t } from "../../i18n";
import { PluginIcon } from "../../ui/PluginIcon";
import { nameOfPlugin } from "./instances";
import { FakeTaskbar } from "./PositionMap";

const SUGGESTED = 3;

export function EmptyScene({
  book,
  plugins,
  onAdd,
  onLibrary,
}: {
  book: SceneBook;
  plugins: Plugin[];
  onAdd(plugin: Plugin): void;
  onLibrary(): void;
}) {
  const builtin = plugins.filter((p) => p.source === "builtin");
  const suggested = (builtin.length ? builtin : plugins).slice(0, SUGGESTED);
  return (
    <main className="pane">
      <div className="map-area">
        <section className="map" aria-label={t("map.label")}>
          <p>Taskbar</p>
          <FakeTaskbar />
        </section>
      </div>
      <div className="scroll empty" data-empty>
        <h1>{t(book.firstRun ? "empty.first" : "empty.title")}</h1>
        <p className="lead">{t("empty.text")}</p>
        <div className="suggested">
          {suggested.map((p) => {
            const name = nameOfPlugin(p, p.id);
            return (
              <button
                key={p.id}
                type="button"
                data-suggest={p.id}
                onClick={() => onAdd(p)}
              >
                <PluginIcon icon={p.icon} name={name} />
                <span>
                  <strong>{name}</strong>
                  <small>
                    {t("plugin.addTo", undefined, {
                      scene: book.activeSceneName,
                    })}
                  </small>
                </span>
              </button>
            );
          })}
        </div>
        <button type="button" className="link" onClick={onLibrary}>
          {t("empty.library")}
        </button>
        {book.firstRun && <p className="tray-hint">{t("empty.tray")}</p>}
      </div>
    </main>
  );
}
