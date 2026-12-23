// Tab Plugin: cài từ zip (chọn file hoặc kéo thả), cập nhật, gỡ, export.
import type { PluginsApi } from "../../api/client";
import { pick, t } from "../../i18n";
import { ImportDialog } from "./ImportDialog";
import { usePlugins } from "./usePlugins";

export function PluginsTab({
  api,
  onAttention,
}: {
  api: PluginsApi;
  /** Có file được thả vào cửa sổ: app đưa tab này lên. */
  onAttention?: () => void;
}) {
  const s = usePlugins(api, onAttention);
  const { lang } = s;
  return (
    <div className="plugins-tab">
      <h2>{t("plugins.title", lang)}</h2>
      {s.error && (
        <p role="alert" onClick={s.clearError}>
          {s.error}
        </p>
      )}
      <button
        type="button"
        disabled={s.busy}
        onClick={() => void s.pickPackage()}
      >
        {t("plugins.import", lang)}
      </button>
      <small>{t("plugins.dropHint", lang)}</small>

      {s.preview && (
        <ImportDialog
          preview={s.preview}
          signals={s.signals}
          lang={lang}
          busy={s.busy}
          onConfirm={() => void s.confirmImport()}
          onCancel={() => void s.cancelImport()}
        />
      )}

      {s.plugins.length === 0 && <p>{t("plugins.empty", lang)}</p>}
      <ul className="plugins">
        {s.plugins.map((p) => (
          <li key={p.id} data-plugin={p.id}>
            <span>{pick(p.name, lang, p.id)}</span> <small>{p.version}</small>
            {p.source === "dev" && <small> {t("plugins.dev", lang)}</small>}
            {p.source === "builtin" && (
              <small> {t("plugins.builtin", lang)}</small>
            )}
            <button
              type="button"
              data-export
              disabled={s.busy}
              onClick={() => void s.exportPlugin(p)}
            >
              {t("plugins.export", lang)}
            </button>
            {p.source !== "builtin" && (
              <button
                type="button"
                data-remove
                disabled={s.busy || s.preview !== null}
                onClick={() => void s.askRemove(p)}
              >
                {t("plugins.remove", lang)}
              </button>
            )}
          </li>
        ))}
      </ul>

      {s.removing && (
        <div role="alertdialog" className="remove-dialog">
          <p>
            {t("plugins.removeAsk", lang, {
              name: pick(s.removing.plugin.name, lang, s.removing.plugin.id),
            })}
          </p>
          {s.removing.count > 0 && (
            <p>
              {t("plugins.removeAffects", lang, {
                count: String(s.removing.count),
              })}
            </p>
          )}
          <button
            type="button"
            data-confirm-remove
            disabled={s.busy}
            onClick={() => void s.confirmRemove()}
          >
            {t("plugins.remove", lang)}
          </button>
          <button type="button" disabled={s.busy} onClick={s.cancelRemove}>
            {t("cancel", lang)}
          </button>
        </div>
      )}
    </div>
  );
}
