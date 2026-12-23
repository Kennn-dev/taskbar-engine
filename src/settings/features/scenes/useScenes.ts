// Trạng thái tab Cảnh: tải từ Rust, tải lại khi có event, gom lỗi thành một câu hiển thị.
import { useCallback, useEffect, useState } from "react";
import {
  toUiError,
  type Plugin,
  type SceneBook,
  type ScenesApi,
} from "../../api/client";
import { setLang } from "../../i18n";

export interface ScenesState {
  book: SceneBook | null;
  plugins: Plugin[];
  fonts: string[];
  error: string | null;
  /** Chạy một thao tác; lỗi thì hiện câu báo, xong thì tải lại. Trả `false` khi lỗi. */
  run(op: () => Promise<unknown>): Promise<boolean>;
  clearError(): void;
}

export function useScenes(api: ScenesApi): ScenesState {
  const [book, setBook] = useState<SceneBook | null>(null);
  const [plugins, setPlugins] = useState<Plugin[]>([]);
  const [fonts, setFonts] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const [b, p] = await Promise.all([api.getSceneBook(), api.listPlugins()]);
      // Câu lỗi (`toUiError`) và chuỗi chung dùng đúng ngôn ngữ người dùng chọn.
      setLang(b.language === "en" ? "en" : "vi");
      setBook(b);
      setPlugins(p);
    } catch (e) {
      setError(toUiError(e).message);
    }
  }, [api]);

  useEffect(() => {
    void reload();
    api.listSystemFonts().then(setFonts, (e) => setError(toUiError(e).message));
    return api.onChanged(() => void reload());
  }, [api, reload]);

  const run = useCallback(
    async (op: () => Promise<unknown>) => {
      let ok = false;
      try {
        await op();
        ok = true;
        setError(null);
      } catch (e) {
        setError(toUiError(e).message);
      }
      await reload();
      return ok;
    },
    [reload],
  );

  return { book, plugins, fonts, error, run, clearError: () => setError(null) };
}
