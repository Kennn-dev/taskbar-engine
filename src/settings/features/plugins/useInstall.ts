// Cài plugin từ file zip: chọn hoặc thả file, xem trước, rồi cài. Mỗi lúc một việc.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  toUiError,
  type ImportDone,
  type ImportPreview,
  type PluginsApi,
} from "../../api/client";
import { t } from "../../i18n";

export interface BadPackage {
  file: string;
  message: string;
}
export interface Install {
  preview: ImportPreview | null;
  /** File vừa chọn không cài được. */
  bad: BadPackage | null;
  busy: boolean;
  pickPackage(): Promise<void>;
  cancel(): Promise<void>;
  /** Trả kết quả khi cài xong; `null` khi lỗi (đã báo) hoặc đang bận. */
  confirm(addToScene: boolean): Promise<ImportDone | null>;
}

const fileName = (path: string) => path.split(/[\\/]/).pop() || path;

export function useInstall(
  api: PluginsApi,
  onError: (message: string) => void,
  /** Có gói mới để xem: đóng những hộp thoại khác. */
  onOpen: () => void,
): Install {
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [bad, setBad] = useState<BadPackage | null>(null);
  const [busy, setBusy] = useState(false);
  // Bản đồng bộ của state, cho callback kéo thả và cú bấm đúp.
  const previewNow = useRef<ImportPreview | null>(null);
  const busyNow = useRef(false);

  const show = useCallback((p: ImportPreview | null) => {
    previewNow.current = p;
    setPreview(p);
  }, []);

  const run = useCallback(
    async <T>(op: () => Promise<T>): Promise<T | null> => {
      if (busyNow.current) return null;
      busyNow.current = true;
      setBusy(true);
      try {
        return await op();
      } catch (e) {
        onError(toUiError(e).message);
        return null;
      } finally {
        busyNow.current = false;
        setBusy(false);
      }
    },
    [onError],
  );

  const discard = useCallback(async () => {
    const old = previewNow.current;
    show(null);
    setBad(null);
    if (old) await api.cancelImport(old.previewId);
  }, [api, show]);

  const openPackage = useCallback(
    async (path: string) => {
      onOpen();
      await discard();
      try {
        show(await api.previewImport(path));
      } catch (e) {
        setBad({ file: fileName(path), message: toUiError(e).message });
      }
    },
    [api, discard, onOpen, show],
  );

  useEffect(
    () =>
      api.onFilesDropped((paths) => {
        if (busyNow.current) {
          onError(t("install.busy"));
          return;
        }
        const zip = paths.find((p) => p.toLowerCase().endsWith(".zip"));
        if (zip) void run(() => openPackage(zip));
        else onError(t("install.dropZip"));
      }),
    [api, onError, openPackage, run],
  );

  return {
    preview,
    bad,
    busy,
    pickPackage: async () => {
      await run(async () => {
        const path = await api.pickPackage();
        if (path) await openPackage(path);
      });
    },
    cancel: async () => {
      await run(discard);
    },
    confirm: (addToScene) =>
      run(async () => {
        const p = previewNow.current;
        if (!p) return null;
        try {
          return await api.confirmImport(p.previewId, addToScene);
        } finally {
          // Rust bỏ bản xem trước dù cài được hay không.
          show(null);
        }
      }),
  };
}
