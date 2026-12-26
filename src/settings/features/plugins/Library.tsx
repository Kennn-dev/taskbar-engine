// Thư viện: mọi plugin trên máy, lọc theo đang dùng hay chưa, tìm không cần gõ dấu.
import type { Plugin, SceneBook } from "../../api/client";
import { getLang, pick, t } from "../../i18n";
import { InfoIcon } from "../../ui/icons";
import { PluginIcon } from "../../ui/PluginIcon";
import { useTint } from "../../ui/tint";
import { nameOfPlugin } from "../scenes/instances";

export const FILTERS = ["all", "used", "free"] as const;
export type Filter = (typeof FILTERS)[number];

/** Bỏ dấu và viết thường, để "meo" tìm ra "Mèo". */
export const plain = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");

export function matching(
  plugins: Plugin[],
  book: SceneBook | null,
  filter: Filter,
): Plugin[] {
  if (filter === "all") return plugins;
  const used = new Set(book?.scenes.flatMap((s) => s.pluginIds));
  return plugins.filter((p) => used.has(p.id) === (filter === "used"));
}

export function LibraryFilters({
  plugins,
  book,
  filter,
  onFilter,
}: {
  plugins: Plugin[];
  book: SceneBook | null;
  filter: Filter;
  onFilter(f: Filter): void;
}) {
  return (
    <>
      <div className="column-title">{t("library.title")}</div>
      <div className="column-list">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            className="nav-item"
            data-filter={f}
            aria-pressed={f === filter}
            onClick={() => onFilter(f)}
          >
            {t(`library.${f}`)}
            {book && <span>{matching(plugins, book, f).length}</span>}
          </button>
        ))}
      </div>
    </>
  );
}

function Card({
  plugin,
  sceneName,
  inScene,
  onUse,
  onInfo,
}: {
  plugin: Plugin;
  sceneName: string;
  inScene: boolean;
  onUse(): void;
  onInfo(): void;
}) {
  const name = nameOfPlugin(plugin, plugin.id);
  const tint = useTint(plugin.icon);
  const use = inScene
    ? t("plugin.edit")
    : t("plugin.addTo", undefined, { scene: sceneName });
  return (
    <article className="plugin-card" data-plugin={plugin.id}>
      <div className="cover" style={{ background: tint }} />
      <div className="body">
        <PluginIcon icon={plugin.icon} name={name} className="medium" />
        <h2>{name}</h2>
        <p>{pick(plugin.description, getLang(), "")}</p>
        <div className="actions">
          <button
            type="button"
            className={inScene ? "btn use" : "btn primary use"}
            data-use
            title={use}
            onClick={onUse}
          >
            {use}
          </button>
          <button
            type="button"
            className="btn icon"
            data-info
            aria-label={t("plugin.infoOf", undefined, { name })}
            title={t("plugin.info")}
            onClick={onInfo}
          >
            <InfoIcon />
          </button>
        </div>
      </div>
    </article>
  );
}

export function Library({
  plugins,
  book,
  filter,
  query,
  busy,
  onQuery,
  onShowAll,
  onInstall,
  onAdd,
  onEdit,
  onInfo,
}: {
  plugins: Plugin[];
  /** `null` khi đang tải lần đầu. */
  book: SceneBook | null;
  filter: Filter;
  query: string;
  busy: boolean;
  onQuery(q: string): void;
  onShowAll(): void;
  onInstall(): void;
  onAdd(p: Plugin): void;
  onEdit(p: Plugin): void;
  onInfo(p: Plugin): void;
}) {
  const found = matching(plugins, book, filter).filter((p) =>
    plain(nameOfPlugin(p, p.id)).includes(plain(query)),
  );
  const inScene = new Set(book?.instances.map((i) => i.pluginId));
  const searching = query.trim() !== "";
  return (
    <main className="pane" data-library-page>
      <header className="bar">
        <h1 className="sr-only">{t("library.title")}</h1>
        <input
          type="search"
          className="input search"
          data-search
          aria-label={t("library.search")}
          placeholder={t("library.search")}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
        />
        <span className="grow" />
        <button
          type="button"
          className="btn primary"
          data-install
          disabled={busy}
          onClick={onInstall}
        >
          {t("library.install")}
        </button>
      </header>
      <div className="scroll library">
        {!book ? (
          <>
            <p role="status" className="muted">
              {t("library.loading")}
            </p>
            <div className="plugin-grid" aria-hidden="true">
              <div className="skeleton" />
              <div className="skeleton" />
              <div className="skeleton" />
            </div>
          </>
        ) : found.length === 0 ? (
          <div role="status" className="no-result" data-no-result>
            <h2>
              {searching
                ? t("library.noMatch", undefined, { query: query.trim() })
                : t("library.noneHere")}
            </h2>
            <p>
              {t(
                searching
                  ? "library.noMatchHint"
                  : filter === "free"
                    ? "library.allUsed"
                    : "library.noneHint",
              )}
            </p>
            {(searching || filter !== "all") && (
              <button type="button" className="btn" onClick={onShowAll}>
                {t("library.showAll")}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="plugin-grid">
              {found.map((p) => (
                <Card
                  key={p.id}
                  plugin={p}
                  sceneName={book.activeSceneName}
                  inScene={inScene.has(p.id)}
                  onUse={() => (inScene.has(p.id) ? onEdit(p) : onAdd(p))}
                  onInfo={() => onInfo(p)}
                />
              ))}
            </div>
            <p className="drop-hint">{t("library.drop")}</p>
          </>
        )}
      </div>
    </main>
  );
}
