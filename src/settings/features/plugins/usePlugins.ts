// Trạng thái tab Plugin: danh sách, gói đang xem trước, yêu cầu gỡ đang chờ xác nhận.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  toUiError,
  type ImportPreview,
  type Plugin,
  type PluginsApi,
  type Signal,
} from "../../api/client";
import { setLang, t, type Lang } from "../../i18n";

export interface PluginsState {
  lang: Lang;
  plugins: Plugin[];
  signals: Signal[];
  preview: ImportPreview | null;
  removing: { plugin: Plugin; count: number } | null;
  busy: boolean;
  error: string | null;
  clearError(): void;
  pickPackage(): Promise<void>;
  confirmImport(): Promise<void>;
  cancelImport(): Promise<void>;
  askRemove(p: Plugin): Promise<void>;
  confirmRemove(): Promise<void>;
  cancelRemove(): void;
  exportPlugin(p: Plugin): Promise<void>;
}

export function usePlugins(
  api: PluginsApi,
  onAttention?: () => void,
): PluginsState {
  const [lang, setCurrentLang] = useState<Lang>("vi");
  const [plugins, setPlugins] = useState<Plugin[]>([]);
  const [signals, setSignals] = useState<Signal[]>([]);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [removing, setRemoving] = useState<PluginsState["removing"]>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bản đồng bộ của state, cho callback kéo thả đăng ký một lần.
  const previewRef = useRef<ImportPreview | null>(null);
  const busyRef = useRef(false);

  const showPreview = useCallback((p: ImportPreview | null) => {
    previewRef.current = p;
    setPreview(p);
  }, []);

  const reload = useCallback(async () => {
    try {
      const [l, p, s] = await Promise.all([
        api.getLanguage(),
        api.listPlugins(),
        api.listSignals(),
      ]);
      setLang(l);
      setCurrentLang(l);
      setPlugins(p);
      setSignals(s);
    } catch (e) {
      setError(toUiError(e).message);
    }
  }, [api]);

  /** Mỗi lúc một thao tác; đang bận thì bỏ qua (bấm đúp, thả file lúc đang cài). */
  const run = useCallback(async (op: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await op();
    } catch (e) {
      setError(toUiError(e).message);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  const openPackage = useCallback(
    async (path: string) => {
      setRemoving(null);
      const old = previewRef.current;
      showPreview(null);
      if (old) await api.cancelImport(old.previewId);
      showPreview(await api.previewImport(path));
    },
    [api, showPreview],
  );

  useEffect(() => {
    void reload();
    return api.onChanged(() => void reload());
  }, [api, reload]);

  useEffect(
    () =>
      api.onFilesDropped((paths) => {
        onAttention?.();
        if (busyRef.current) {
          setError(t("plugins.busy"));
          return;
        }
        const zip = paths.find((p) => p.toLowerCase().endsWith(".zip"));
        void run(async () => {
          if (zip) await openPackage(zip);
          else setError(t("plugins.dropZip"));
        });
      }),
    [api, onAttention, openPackage, run],
  );

  return {
    lang,
    plugins,
    signals,
    preview,
    removing,
    busy,
    error,
    clearError: () => setError(null),
    pickPackage: () =>
      run(async () => {
        const path = await api.pickPackage();
        if (path) await openPackage(path);
      }),
    confirmImport: () =>
      run(async () => {
        const p = previewRef.current;
        if (!p) return;
        try {
          const done = await api.confirmImport(p.previewId);
          if (done.presetFailed) setError(t("plugins.presetFailed"));
        } finally {
          // Rust bỏ preview dù cài được hay không; lỗi giữa chừng plugin vẫn có thể đã cài.
          showPreview(null);
          await reload();
        }
      }),
    cancelImport: () =>
      run(async () => {
        const p = previewRef.current;
        showPreview(null);
        if (p) await api.cancelImport(p.previewId);
      }),
    askRemove: (plugin) =>
      run(async () => {
        const count = await api.countInstances(plugin.id);
        setRemoving({ plugin, count });
      }),
    confirmRemove: () =>
      run(async () => {
        if (!removing) return;
        try {
          await api.removePlugin(removing.plugin.id);
        } finally {
          setRemoving(null);
          await reload();
        }
      }),
    cancelRemove: () => setRemoving(null),
    exportPlugin: (p) =>
      run(() => api.exportPlugin(p.id, `${p.id}-${p.version}.zip`)),
  };
}
