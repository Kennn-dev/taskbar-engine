// Khung hộp thoại về một plugin: ảnh, tên, mô tả, quyền. Dùng cho xem, cài và cập nhật.
import type { ReactNode } from "react";
import { getLang, pick, t } from "../../i18n";
import type { Capability, ImportPreview, Plugin, Signal } from "../../api/client";
import { CloseIcon, DotIcon, WarnIcon } from "../../ui/icons";
import { Layer } from "../../ui/Layer";
import { PluginIcon } from "../../ui/PluginIcon";
import { useTint } from "../../ui/tint";
import { nameOfPlugin } from "../scenes/instances";
import { limitsOf, permissionsOf } from "./permissions";

function Shell({
  plugin,
  title,
  line,
  signals,
  added,
  onClose,
  children,
}: {
  plugin: {
    icon: string | null;
    description: Plugin["description"];
    capabilities: Capability[];
  };
  title: string;
  /** Phiên bản, tác giả, nguồn. */
  line: string;
  signals: Signal[];
  added?: Capability[];
  onClose(): void;
  children: ReactNode;
}) {
  const tint = useTint(plugin.icon);
  const permissions = permissionsOf(plugin.capabilities, signals, added);
  const description = pick(plugin.description, getLang(), "");
  return (
    <div className="scrim">
      <Layer
        labelledBy="plugin-title"
        className="dialog plugin-dialog"
        onClose={onClose}
      >
        <div className="cover" style={{ background: tint }} />
        <button
          type="button"
          className="round-close"
          aria-label={t("close")}
          onClick={onClose}
        >
          <CloseIcon />
        </button>
        <div className="body">
          <PluginIcon icon={plugin.icon} name={title} className="large" />
          <h1 id="plugin-title">{title}</h1>
          <p className="muted">{line}</p>
          <div className="card">
            {description && <p className="description">{description}</p>}
            <h2>{t("perm.title")}</h2>
            <ul className="permissions">
              {permissions.map((p) => (
                <li key={p.key} className={p.warn ? "warn" : ""}>
                  {p.warn ? <WarnIcon /> : <DotIcon />}
                  <span>
                    {p.text}
                    {p.isNew && <em className="badge">{t("perm.new")}</em>}
                  </span>
                </li>
              ))}
              {permissions.length === 0 && (
                <li>
                  <DotIcon />
                  {t("perm.none")}
                </li>
              )}
            </ul>
            <p className="muted">{limitsOf(plugin.capabilities)}</p>
          </div>
          {children}
        </div>
      </Layer>
    </div>
  );
}

const byAuthor = (author: string | null) =>
  author ? t("plugin.author", undefined, { author }) : "";

export function InfoDialog({
  plugin,
  signals,
  sceneName,
  inScene,
  onClose,
  onAdd,
  onEdit,
  onShare,
  onUninstall,
}: {
  plugin: Plugin;
  signals: Signal[];
  sceneName: string;
  inScene: boolean;
  onClose(): void;
  onAdd(): void;
  onEdit(): void;
  onShare(): void;
  onUninstall(): void;
}) {
  const builtin = plugin.source === "builtin";
  return (
    <Shell
      plugin={plugin}
      title={nameOfPlugin(plugin, plugin.id)}
      line={[
        t("plugin.version", undefined, { version: plugin.version }) +
          byAuthor(plugin.author),
        t(`source.${plugin.source}`),
      ].join(". ")}
      signals={signals}
      onClose={onClose}
    >
      <div className="actions">
        {builtin ? (
          <p className="muted small grow">{t("plugin.builtinNote")}</p>
        ) : (
          <>
            <button
              type="button"
              className="btn red"
              data-uninstall
              onClick={onUninstall}
            >
              {t(plugin.hidesBuiltin ? "plugin.useBuiltin" : "plugin.uninstall")}
            </button>
            <span className="grow" />
          </>
        )}
        <button
          type="button"
          className="btn"
          data-share-raw
          onClick={onShare}
        >
          {t("plugin.shareRaw")}
        </button>
        {inScene && (
          <button type="button" className="btn" data-add-again onClick={onAdd}>
            {t("plugin.addAgain")}
          </button>
        )}
        <button
          type="button"
          className="btn primary"
          data-first
          data-use
          onClick={inScene ? onEdit : onAdd}
        >
          {inScene
            ? t("plugin.edit")
            : t("plugin.addTo", undefined, { scene: sceneName })}
        </button>
      </div>
    </Shell>
  );
}

export function InstallDialog({
  preview,
  signals,
  sceneName,
  inScene,
  busy,
  onCancel,
  onConfirm,
}: {
  preview: ImportPreview;
  signals: Signal[];
  sceneName: string;
  /** Cảnh đang dùng đã có plugin này (nó đang thiếu trên máy). */
  inScene: boolean;
  busy: boolean;
  onCancel(): void;
  onConfirm(addToScene: boolean): void;
}) {
  const name = pick(preview.name, getLang(), preview.pluginId);
  const { currentVersion: old, version, hasPreset, setupOnly } = preview;
  // Đã có chỗ trong cảnh thì cài xong là hiện lại, không cần thêm bản nữa.
  const onlyInstall = !hasPreset && (old !== null || inScene);
  const title = setupOnly
    ? "install.setupTitle"
    : old
      ? "install.updateTitle"
      : "install.title";
  const add = setupOnly
    ? "install.setupAdd"
    : old
      ? "install.updateAndAdd"
      : "install.andAdd";
  return (
    <Shell
      plugin={preview}
      title={t(title, undefined, { name })}
      line={
        old && !setupOnly
          ? `${t("install.versions", undefined, { old, version })}${byAuthor(preview.author)}. ${t("install.keeps")}`
          : `${t("plugin.version", undefined, { version })}${byAuthor(preview.author)}.`
      }
      signals={signals}
      added={preview.newCapabilities}
      onClose={() => !busy && onCancel()}
    >
      {hasPreset && (
        <p>
          {t(
            setupOnly
              ? "install.setup"
              : old
                ? "install.presetUpdate"
                : "install.preset",
          )}
        </p>
      )}
      <div className="actions">
        <button
          type="button"
          className="btn"
          data-cancel
          disabled={busy}
          onClick={onCancel}
        >
          {t("cancel")}
        </button>
        <span className="grow" />
        {onlyInstall ? (
          <button
            type="button"
            className="btn primary"
            data-first
            data-install-only
            disabled={busy}
            onClick={() => onConfirm(false)}
          >
            {t(old ? "install.update" : "install.install")}
          </button>
        ) : (
          <>
            {!setupOnly && (
              <button
                type="button"
                className="btn"
                data-install-only
                disabled={busy}
                onClick={() => onConfirm(false)}
              >
                {t(old ? "install.updateOnly" : "install.only")}
              </button>
            )}
            <button
              type="button"
              className="btn primary"
              data-first
              data-install-add
              disabled={busy}
              onClick={() => onConfirm(true)}
            >
              {t(add, undefined, { scene: sceneName })}
            </button>
          </>
        )}
      </div>
    </Shell>
  );
}
