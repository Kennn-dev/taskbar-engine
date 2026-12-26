// Cột ngoài cùng: Thư viện và các cảnh. Bấm một cảnh là taskbar thật đổi sang cảnh đó.
import type { SceneBook } from "../../api/client";
import { t } from "../../i18n";
import { LogoIcon } from "../../ui/icons";

const COLORS = 6;

/** Chữ trên ô cảnh: số ở cuối tên, không có thì hai chữ cái đầu. */
export function initials(name: string): string {
  const number = /\d+$/.exec(name.trim())?.[0];
  if (number) return number.slice(-3);
  const words = name.split(/\s+/).filter(Boolean).slice(0, 2);
  return words.map((w) => [...w][0]!.toUpperCase()).join("");
}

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
            className={`rail-item scene c${i % COLORS}${live ? " live" : ""}`}
            data-scene={s.id}
            aria-current={live && !library ? "page" : undefined}
            aria-label={hint}
            title={hint}
            onClick={() => onScene(s.id)}
          >
            <span className="tile" aria-hidden="true">
              {s.avatar ? <img alt="" src={s.avatar} /> : initials(s.name)}
              {live && (
                <span className={`dot ${book.global.enabled ? "running" : ""}`} />
              )}
            </span>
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
