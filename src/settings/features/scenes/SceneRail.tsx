// Cột ngoài cùng: Thư viện và các cảnh. Bấm một cảnh là taskbar thật đổi sang cảnh đó.
import type { SceneBook } from "../../api/client";
import { t } from "../../i18n";
import { LogoIcon } from "../../ui/icons";
import { SceneTile } from "./SceneTile";

export function SceneRail({
  book,
  library,
  onLibrary,
  onScene,
  onNew,
}: {
  book: SceneBook | null;
  /** Đang mở Thư viện. */
  library: boolean;
  onLibrary(): void;
  onScene(id: string): void;
  onNew(): void;
}) {
  return (
    <nav className="rail" aria-label={t("rail.label")}>
      <button
        type="button"
        className="rail-item"
        data-library
        aria-current={library ? "page" : undefined}
        onClick={onLibrary}
      >
        <LogoIcon />
        <span className="rail-name">{t("library.title")}</span>
      </button>
      <hr />
      {book?.scenes.map((s, i) => {
        const live = s.id === book.activeSceneId;
        const hint = t(live ? "rail.live" : "rail.switch", undefined, {
          name: s.name,
        });
        return (
          <button
            key={s.id}
            type="button"
            className={`rail-item scene${live ? " live" : ""}`}
            data-scene={s.id}
            aria-current={live && !library ? "page" : undefined}
            aria-label={hint}
            title={hint}
            onClick={() => onScene(s.id)}
          >
            <SceneTile scene={s} index={i}>
              {live && (
                <span className={`dot ${book.global.enabled ? "running" : ""}`} />
              )}
            </SceneTile>
            <span className="rail-name">{s.name}</span>
          </button>
        );
      })}
      {book && (
        <button
          type="button"
          className="rail-item new"
          data-scene-new
          onClick={onNew}
        >
          <span className="tile" aria-hidden="true">
            +
          </span>
          <span className="rail-name">{t("rail.new")}</span>
        </button>
      )}
    </nav>
  );
}
