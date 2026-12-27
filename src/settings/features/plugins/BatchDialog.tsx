// Xem trước nhiều gói plugin một lần: tick gói muốn cài, thấy quyền của từng gói.
import { useState } from "react";
import type { ImportPreview, Signal } from "../../api/client";
import { getLang, pick, t } from "../../i18n";
import { CloseIcon, WarnIcon } from "../../ui/icons";
import { Layer } from "../../ui/Layer";
import { PluginIcon } from "../../ui/PluginIcon";
import { permissionsOf } from "./permissions";
import type { Batch } from "./useInstall";

function Package({
  preview: p,
  file,
  signals,
  ticked,
  busy,
  onTick,
}: {
  preview: ImportPreview;
  file: string;
  signals: Signal[];
  ticked: boolean;
  busy: boolean;
  onTick(): void;
}) {
  const name = pick(p.name, getLang(), p.pluginId);
  const permissions = permissionsOf(p.capabilities, signals, p.newCapabilities);
  const version = p.currentVersion && !p.setupOnly
    ? t("install.versions", undefined, { old: p.currentVersion, version: p.version })
    : t("plugin.version", undefined, { version: p.version });
  const author = p.author
    ? t("plugin.author", undefined, { author: p.author })
    : "";
  return (
    <li data-package={file}>
      <label>
        <input
          type="checkbox"
          checked={ticked}
          disabled={busy}
          onChange={onTick}
        />
        <PluginIcon icon={p.icon} name={name} />
        <span className="grow">
          <strong>{name}</strong>
          <small>
            {version}
            {author}
          </small>
          <span className="asks">
            {permissions.map((x) => (
              <span key={x.key} className={x.warn ? "warn" : ""}>
                {x.warn && <WarnIcon />}
                {x.text}
                {x.isNew && <em className="badge">{t("perm.new")}</em>}
              </span>
            ))}
            {permissions.length === 0 && <span>{t("perm.none")}</span>}
          </span>
          {p.hasPreset && (
            <small>
              {t(p.setupOnly ? "install.setupShort" : "install.presetShort")}
            </small>
          )}
        </span>
      </label>
    </li>
  );
}

export function BatchDialog({
  batch: { items, progress },
  signals,
  sceneName,
  canAdd,
  busy,
  onCancel,
  onPickOther,
  onConfirm,
}: {
  batch: Batch;
  signals: Signal[];
  sceneName: string;
  /** Cài xong thì gói này thêm được vào cảnh đang dùng. */
  canAdd(p: ImportPreview): boolean;
  busy: boolean;
  onCancel(): void;
  onPickOther(): void;
  onConfirm(picked: Set<string>, addToScene: boolean): void;
}) {
  /** Gói người dùng bỏ tick; mặc định cài hết. */
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const good = items.flatMap((i) => i.preview ?? []);
  const picked = good.filter((p) => !skipped.has(p.previewId));
  const ids = () => new Set(picked.map((p) => p.previewId));
  const count = String(picked.length);
  /** Không có gì để cài, chỉ thêm cấu hình của người gửi vào cảnh. */
  const onlySetups = good.length > 0 && good.every((p) => p.setupOnly);
  const tick = (id: string) => {
    const next = new Set(skipped);
    if (!next.delete(id)) next.add(id);
    setSkipped(next);
  };
  const title =
    progress?.step === "reading"
      ? t("install.manyReading")
      : good.length > 0
        ? t(onlySetups ? "install.manySetups" : "install.manyTitle", undefined, {
            count,
          })
        : t("install.manyBad", undefined, { count: String(items.length) });
  return (
    <div className="scrim">
      <Layer
        labelledBy="batch-title"
        className="dialog batch"
        onClose={() => !busy && onCancel()}
      >
        <button
          type="button"
          className="round-close"
          aria-label={t("close")}
          disabled={busy}
          onClick={onCancel}
        >
          <CloseIcon />
        </button>
        <h1 id="batch-title">{title}</h1>
        {good.length > 1 && (
          <label className="tick-all">
            <input
              type="checkbox"
              data-tick-all
              checked={picked.length === good.length}
              disabled={busy}
              onChange={() =>
                setSkipped(
                  new Set(
                    picked.length === good.length
                      ? good.map((p) => p.previewId)
                      : [],
                  ),
                )
              }
            />
            {t("install.tickAll", undefined, {
              n: count,
              total: String(good.length),
            })}
          </label>
        )}
        <ul className="packages">
          {/* File hỏng lên đầu, không thì dễ sót giữa danh sách dài. */}
          {[
            ...items.filter((i) => !i.preview),
            ...items.filter((i) => i.preview),
          ].map((i) =>
            i.preview ? (
              <Package
                key={i.id}
                preview={i.preview}
                file={i.file}
                signals={signals}
                ticked={!skipped.has(i.preview.previewId)}
                busy={busy}
                onTick={() => tick(i.preview.previewId)}
              />
            ) : (
              <li key={i.id} className="bad" data-package={i.file}>
                <WarnIcon />
                <span className="grow">
                  <strong>{i.file}</strong>
                  <small>{i.message}</small>
                </span>
              </li>
            ),
          )}
        </ul>
        <div className="actions">
          <p role="status" className="muted grow" data-progress>
            {progress &&
              t(`install.${progress.step}`, undefined, {
                n: String(progress.n),
                total: String(progress.total),
              })}
          </p>
          <button
            type="button"
            className="btn"
            data-cancel
            disabled={busy}
            onClick={onCancel}
          >
            {t(good.length > 0 || busy ? "cancel" : "close")}
          </button>
          {good.length === 0 && !busy && (
            <button
              type="button"
              className="btn primary"
              data-pick-other
              onClick={onPickOther}
            >
              {t("install.pickOther")}
            </button>
          )}
          {(onlySetups || picked.some(canAdd)) && (
            <button
              type="button"
              className={onlySetups ? "btn primary" : "btn"}
              data-install-add
              disabled={busy || picked.length === 0}
              onClick={() => onConfirm(ids(), true)}
            >
              {t(onlySetups ? "install.setupAdd" : "install.andAdd", undefined, {
                scene: sceneName,
              })}
            </button>
          )}
          {good.length > 0 && !onlySetups && (
            <button
              type="button"
              className="btn primary"
              data-install-only
              disabled={busy || picked.length === 0}
              onClick={() => onConfirm(ids(), false)}
            >
              {t("install.manyTitle", undefined, { count })}
            </button>
          )}
        </div>
      </Layer>
    </div>
  );
}
