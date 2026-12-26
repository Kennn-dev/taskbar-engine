// Dữ liệu chung của cửa sổ cài đặt: cảnh, plugin, phông, tín hiệu. Tải lại khi Rust báo đổi.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  toUiError,
  type Plugin,
  type SceneBook,
  type SettingsApi,
  type Signal,
} from "./api/client";
import { setLang } from "./i18n";

export interface AppData {
  /** `null` khi chưa tải xong lần đầu. */
  book: SceneBook | null;
  plugins: Plugin[];
  fonts: string[];
  signals: Signal[];
  pluginOf(id: string): Plugin | undefined;
  /** Chạy một thao tác rồi tải lại. Lỗi thì báo và trả `false`. */
  run(op: () => Promise<unknown>): Promise<boolean>;
}

export function useAppData(
  api: SettingsApi,
  onError: (message: string) => void,
): AppData {
  const [book, setBook] = useState<SceneBook | null>(null);
  const [plugins, setPlugins] = useState<Plugin[]>([]);
  const [fonts, setFonts] = useState<string[]>([]);
  const [signals, setSignals] = useState<Signal[]>([]);
  const asked = useRef(0);

  const newest = useRef<Promise<void>>(Promise.resolve());

  const load = useCallback(async () => {
    const turn = ++asked.current;
    try {
      const [b, p] = await Promise.all([
        api.scenes.getSceneBook(),
        api.scenes.listPlugins(),
      ]);
      // Đã có lần tải sau: bản này cũ hơn, bỏ, và chờ lần đó (nơi gọi cần dữ liệu mới).
      if (turn !== asked.current) return newest.current;
      setLang(b.language === "en" ? "en" : "vi");
      document.documentElement.lang = b.language;
      setBook(b);
      setPlugins(p);
    } catch (e) {
      onError(toUiError(e).message);
    }
  }, [api, onError]);
  const reload = useCallback(() => (newest.current = load()), [load]);

  useEffect(() => {
    void reload();
    const failed = (e: unknown) => onError(toUiError(e).message);
    api.scenes.listSystemFonts().then(setFonts, failed);
    api.plugins.listSignals().then(setSignals, failed);
    return api.scenes.onChanged(() => void reload());
  }, [api, onError, reload]);

  const run = useCallback(
    async (op: () => Promise<unknown>) => {
      let ok = true;
      try {
        await op();
      } catch (e) {
        ok = false;
        onError(toUiError(e).message);
      }
      await reload();
      return ok;
    },
    [onError, reload],
  );

  const pluginOf = useCallback(
    (id: string) => plugins.find((p) => p.id === id),
    [plugins],
  );
  return { book, plugins, fonts, signals, pluginOf, run };
}
