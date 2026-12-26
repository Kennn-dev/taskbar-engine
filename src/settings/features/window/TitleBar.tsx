// Thanh tiêu đề tự vẽ, thay thanh của Windows. Kéo để dời cửa sổ và bấm đúp để phóng to do
// Tauri lo, qua `data-tauri-drag-region`.
import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import type { SceneBook, WindowApi } from "../../api/client";
import { t } from "../../i18n";
import {
  LogoIcon,
  MaximizeIcon,
  MinimizeIcon,
  RestoreIcon,
  ThinCloseIcon,
} from "../../ui/icons";
import { SceneTile } from "../scenes/SceneTile";

/** Bấm nút của thanh không được lấy mất focus của hộp thoại đang mở. */
const keepFocus = (e: MouseEvent) => e.preventDefault();

export function TitleBar({
  api,
  book,
  place,
  focused,
}: {
  api: WindowApi;
  book: SceneBook | null;
  /** Đang ở đâu trong app. */
  place: "scene" | "library" | "settings";
  focused: boolean;
}) {
  const [maximized, setMaximized] = useState(false);
  useEffect(() => {
    let on = true;
    // Còn đổi bằng Win + mũi tên hay kéo lên mép màn hình, nên phải hỏi lại mỗi lần đổi cỡ.
    const check = () =>
      void api.isMaximized().then(
        (m) => on && setMaximized(m),
        () => {},
      );
    check();
    window.addEventListener("resize", check);
    return () => {
      on = false;
      window.removeEventListener("resize", check);
    };
  }, [api]);

  // Như thanh của Windows: không nằm trong vòng Tab, bàn phím có Alt+F4 và Win + mũi tên.
  const button = (
    name: string,
    label: string,
    icon: ReactNode,
    act: () => Promise<void>,
  ) => (
    <button
      type="button"
      tabIndex={-1}
      data-window={name}
      aria-label={label}
      title={label}
      onMouseDown={keepFocus}
      onClick={() => void act().catch(() => {})}
    >
      {icon}
    </button>
  );
  const scene = book?.scenes.findIndex((s) => s.id === book.activeSceneId) ?? -1;
  return (
    <header
      className={`title-bar${focused ? "" : " idle"}`}
      data-tauri-drag-region="deep"
    >
      <div className="title-now" data-window-title>
        {place === "scene" && book && scene >= 0 ? (
          <>
            <SceneTile scene={book.scenes[scene]!} index={scene} />
            <span>{book.activeSceneName}</span>
          </>
        ) : (
          <>
            <LogoIcon />
            <span>
              {place === "settings"
                ? t("settings.title")
                : place === "library"
                  ? t("library.title")
                  : t("app.name")}
            </span>
          </>
        )}
      </div>
      <div className="title-buttons">
        {button("minimize", t("window.minimize"), <MinimizeIcon />, api.minimize)}
        {button(
          "maximize",
          t(maximized ? "window.restore" : "window.maximize"),
          maximized ? <RestoreIcon /> : <MaximizeIcon />,
          api.toggleMaximize,
        )}
        {button("close", t("close"), <ThinCloseIcon />, api.close)}
      </div>
    </header>
  );
}
