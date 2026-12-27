// Cài plugin từ file zip: chọn hoặc thả file, xem trước, rồi cài. Mỗi lúc một việc.
// Một file thì xem trước đầy đủ (`preview`), nhiều file thì xem theo danh sách (`batch`).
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
/** Một file trong danh sách: cài được (`preview`) hoặc không (`message`). */
export type BatchItem =
  | { path: string; file: string; preview: ImportPreview }
  | { path: string; file: string; preview: null; message: string };
export interface Batch {
  items: BatchItem[];
  /** Đang đọc hoặc cài file thứ `n`; `null` khi chờ người dùng. */
  progress: { step: "reading" | "installing"; n: number; total: number } | null;
}
export interface BatchDone {
  installed: number;
  updated: number;
  /** Đã cài nhưng không thêm được vào cảnh. */
  addFailed: number;
  /** Instance thêm sau cùng. */
  instanceId: string | null;
}
export interface Install {
  preview: ImportPreview | null;
  /** File vừa chọn không cài được. */
  bad: BadPackage | null;
  batch: Batch | null;
  busy: boolean;
  pickPackages(): Promise<void>;
  cancel(): Promise<void>;
  /** Trả kết quả khi cài xong; `null` khi lỗi (đã báo) hoặc đang bận. */
  confirm(addToScene: boolean): Promise<ImportDone | null>;
  /**
   * Cài lần lượt các gói có `previewId` trong `picked`, bỏ các gói còn lại. Gói lỗi không
   * chặn gói sau: nó ở lại danh sách kèm lý do. `null` khi đang bận.
   */
  confirmBatch(
    picked: ReadonlySet<string>,
    addToScene: (p: ImportPreview) => boolean,
  ): Promise<BatchDone | null>;
}

const fileName = (path: string) => path.split(/[\\/]/).pop() || path;

/** `a` mới hơn `b` theo semver (bỏ qua phần sau `+`). */
export function isNewer(a: string, b: string): boolean {
  const split = (v: string) => {
    const [, core = "", pre = ""] = /^([^-+]*)(?:-([^+]*))?/.exec(v) ?? [];
    return { core, pre };
  };
  const order = (x: string, y: string) =>
    x.localeCompare(y, "en", { numeric: true });
  const [x, y] = [split(a), split(b)];
  const core = order(x.core, y.core);
  if (core !== 0) return core > 0;
  if (!x.pre || !y.pre) return !x.pre && !!y.pre;
  return order(x.pre, y.pre) > 0;
}

const EMPTY = { preview: null, bad: null, batch: null };

export function useInstall(
  api: PluginsApi,
  onError: (message: string) => void,
  /** Có gói mới để xem: đóng những hộp thoại khác. */
  onOpen: () => void,
): Install {
  const [view, setView] = useState<Pick<Install, "preview" | "bad" | "batch">>(EMPTY);
  const [busy, setBusy] = useState(false);
  // Bản đồng bộ của state, cho callback kéo thả và cú bấm đúp.
  const now = useRef(view);
  const busyNow = useRef(false);

  const show = useCallback((v: Partial<typeof view>) => {
    now.current = { ...EMPTY, ...v };
    setView(now.current);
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
    const { preview, batch } = now.current;
    show({});
    const old = [preview, ...(batch?.items ?? []).map((i) => i.preview)];
    for (const p of old) if (p) await api.cancelImport(p.previewId);
  }, [api, show]);

  const openOne = useCallback(
    async (path: string) => {
      try {
        show({ preview: await api.previewImport(path) });
      } catch (e) {
        show({ bad: { file: fileName(path), message: toUiError(e).message } });
      }
    },
    [api, show],
  );

  const openMany = useCallback(
    async (paths: string[]) => {
      let items: BatchItem[] = [];
      const total = paths.length;
      for (const [i, path] of paths.entries()) {
        show({ batch: { items, progress: { step: "reading", n: i + 1, total } } });
        const file = fileName(path);
        try {
          const preview = await api.previewImport(path);
          // Nhiều file của cùng một plugin: chỉ giữ bản mới nhất.
          const same = items.find((x) => x.preview?.pluginId === preview.pluginId);
          const keepsNew =
            !same?.preview || isNewer(preview.version, same.preview.version);
          const older = { preview: null, message: t("install.older") } as const;
          if (same?.preview && keepsNew)
            items = items.map((x) =>
              x === same ? { path: x.path, file: x.file, ...older } : x,
            );
          items = [
            ...items,
            keepsNew ? { path, file, preview } : { path, file, ...older },
          ];
          const dropped = keepsNew ? same?.preview : preview;
          if (dropped) await api.cancelImport(dropped.previewId);
        } catch (e) {
          items = [
            ...items.filter((x) => x.path !== path),
            { path, file, preview: null, message: toUiError(e).message },
          ];
        }
      }
      show({ batch: { items, progress: null } });
    },
    [api, show],
  );

  const openPackages = useCallback(
    async (paths: string[]) => {
      onOpen();
      await discard();
      if (paths.length === 1) await openOne(paths[0]!);
      else await openMany(paths);
    },
    [discard, onOpen, openMany, openOne],
  );

  useEffect(
    () =>
      api.onFilesDropped((paths) => {
        if (busyNow.current) {
          onError(t("install.busy"));
          return;
        }
        const zips = paths.filter((p) => p.toLowerCase().endsWith(".zip"));
        if (zips.length > 0) void run(() => openPackages(zips));
        else onError(t("install.dropZip"));
      }),
    [api, onError, openPackages, run],
  );

  return {
    ...view,
    busy,
    pickPackages: async () => {
      await run(async () => {
        const paths = await api.pickPackages();
        if (paths.length > 0) await openPackages(paths);
      });
    },
    cancel: async () => {
      await run(discard);
    },
    confirm: (addToScene) =>
      run(async () => {
        const p = now.current.preview;
        if (!p) return null;
        try {
          return await api.confirmImport(p.previewId, addToScene);
        } finally {
          // Rust bỏ bản xem trước dù cài được hay không.
          show({});
        }
      }),
    confirmBatch: (picked, addToScene) =>
      run(async () => {
        const items = now.current.batch?.items ?? [];
        const done: BatchDone = {
          installed: 0,
          updated: 0,
          addFailed: 0,
          instanceId: null,
        };
        const failed: BatchItem[] = [];
        const chosen = items.filter(
          (i) => i.preview && picked.has(i.preview.previewId),
        );
        let n = 0;
        for (const { path, file, preview } of items) {
          if (!preview) continue;
          if (!picked.has(preview.previewId)) {
            // Không dọn được thì Rust tự dọn khi bản xem trước hết hạn.
            await api.cancelImport(preview.previewId).catch(() => {});
            continue;
          }
          const progress = {
            step: "installing",
            n: ++n,
            total: chosen.length,
          } as const;
          show({ batch: { items, progress } });
          try {
            const one = await api.confirmImport(
              preview.previewId,
              addToScene(preview),
            );
            if (preview.currentVersion) done.updated++;
            else done.installed++;
            if (one.addFailed) done.addFailed++;
            done.instanceId = one.instanceId ?? done.instanceId;
          } catch (e) {
            failed.push({
              path,
              file,
              preview: null,
              message: toUiError(e).message,
            });
          }
        }
        show({
          batch: failed.length > 0 ? { items: failed, progress: null } : null,
        });
        return done;
      }),
  };
}
