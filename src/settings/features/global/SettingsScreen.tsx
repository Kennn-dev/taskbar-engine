// Màn Cài đặt: phủ cả cửa sổ, chia thành từng mục.
import type { ReactNode } from "react";
import { version } from "../../../../package.json";
import { t } from "../../i18n";
import { CloseIcon } from "../../ui/icons";
import { Layer } from "../../ui/Layer";

export const PAGES = ["general", "taskbar", "backup", "dev"] as const;
export type Page = (typeof PAGES)[number];

export function SettingsScreen({
  page,
  onPage,
  onClose,
  children,
}: {
  page: Page;
  onPage(p: Page): void;
  onClose(): void;
  children: ReactNode;
}) {
  return (
    <Layer
      labelledBy="settings-title"
      className="settings-screen"
      onClose={onClose}
    >
      <nav aria-label={t("settings.sections")}>
        <h1 id="settings-title">{t("settings.title")}</h1>
        {PAGES.map((p) => (
          <button
            key={p}
            type="button"
            className="nav-item"
            data-page={p}
            aria-current={p === page ? "page" : undefined}
            onClick={() => onPage(p)}
          >
            {t(`settings.${p}`)}
          </button>
        ))}
        <span className="grow" />
        <small>Bình Dân Engine Taskbar {version}</small>
      </nav>
      <main key={page}>
        <div className="settings-page">
          <h2>{t(`settings.${page}`)}</h2>
          {children}
        </div>
      </main>
      <button
        type="button"
        className="round-close outlined"
        data-first
        data-close-settings
        aria-label={t("settings.close")}
        onClick={onClose}
      >
        <CloseIcon />
      </button>
    </Layer>
  );
}
