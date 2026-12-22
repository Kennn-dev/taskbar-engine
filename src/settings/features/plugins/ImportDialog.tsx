// Màn hình xác nhận trước khi cài: gói là gì, của ai, xin quyền gì.
import type { Capability, ImportPreview, Signal } from "../../api/client";
import { pick, t, type Lang } from "../../i18n";

function label(c: Capability, signals: Signal[], lang: Lang): string {
  switch (c.kind) {
    case "signal": {
      const s = signals.find((x) => x.name === c.name);
      return pick(s?.permissionLabel, lang, c.name);
    }
    case "network":
      return t("plugins.network", lang, { host: c.host });
    case "interactive":
      return t("plugins.interactive", lang);
  }
}

export function ImportDialog(props: {
  preview: ImportPreview;
  signals: Signal[];
  lang: Lang;
  busy: boolean;
  onConfirm(): void;
  onCancel(): void;
}) {
  const { preview: p, signals, lang, busy } = props;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-title"
      className="import-dialog"
    >
      <h3 id="import-title">{pick(p.name, lang, p.pluginId)}</h3>
      <p>
        {t("plugins.version", lang, { version: p.version })}
        {p.currentVersion &&
          ` (${t("plugins.updateFrom", lang, { version: p.currentVersion })})`}
      </p>
      {p.author && <p>{t("plugins.author", lang, { author: p.author })}</p>}
      {p.capabilities.length === 0 ? (
        <p>{t("plugins.noPermissions", lang)}</p>
      ) : (
        <>
          <p>{t("plugins.permissions", lang)}</p>
          <ul>
            {p.capabilities.map((c) => (
              <li key={JSON.stringify(c)}>{label(c, signals, lang)}</li>
            ))}
          </ul>
        </>
      )}
      {p.hasPreset && <p>{t("plugins.hasPreset", lang)}</p>}
      <button type="button" disabled={busy} onClick={props.onConfirm}>
        {t(p.currentVersion ? "plugins.update" : "plugins.install", lang)}
      </button>
      <button type="button" disabled={busy} onClick={props.onCancel}>
        {t("cancel", lang)}
      </button>
    </div>
  );
}
