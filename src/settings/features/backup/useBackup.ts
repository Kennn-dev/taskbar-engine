// Sao lưu và khôi phục. Khôi phục xong app tự khởi động lại, nên kết quả đọc ở lần mở sau.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  toUiError,
  type BackupApi,
  type BackupPreview,
  type BackupStatus,
} from "../../api/client";
import { t } from "../../i18n";
import type { Notices } from "../../ui/useNotice";

export interface Backup {
  status: BackupStatus | null;
  busy: "create" | "read" | "restart" | null;
  /** File đang chờ người dùng quyết định. */
  preview: { file: string; content: BackupPreview } | null;
  create(): Promise<void>;
  pick(): Promise<void>;
  cancel(): void;
  restore(): Promise<void>;
  goBack(): Promise<void>;
}

const two = (n: number) => String(n).padStart(2, "0");
/** `binh-dan-2026-12-26.zip`, theo giờ máy. */
export const backupName = (d: Date) =>
  `binh-dan-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.zip`;

export function useBackup(
  api: BackupApi,
  { say, fail }: Pick<Notices, "say" | "fail">,
  /** Đã biết ngôn ngữ người dùng chọn, nên báo được kết quả khôi phục. */
  ready: boolean,
): Backup {
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [busy, setBusy] = useState<Backup["busy"]>(null);
  const [preview, setPreview] = useState<Backup["preview"]>(null);
  const busyNow = useRef(false);

  const reload = useCallback(
    () =>
      api
        .getStatus()
        .then(setStatus, (e: unknown) => fail(toUiError(e).message)),
    [api, fail],
  );

  const run = useCallback(
    async (what: NonNullable<Backup["busy"]>, op: () => Promise<void>) => {
      if (busyNow.current) return;
      busyNow.current = true;
      setBusy(what);
      try {
        await op();
      } catch (e) {
        fail(toUiError(e).message);
      } finally {
        busyNow.current = false;
        setBusy(null);
      }
      await reload();
    },
    [fail, reload],
  );

  const goBack = useCallback(
    () => run("restart", () => api.goBack()),
    [api, run],
  );

  useEffect(() => {
    if (!ready) return;
    void reload();
    api.takeOutcome().then(
      (outcome) => {
        if (outcome === "restored") {
          say(t("backup.restored"), {
            label: t("backup.back"),
            run: () => void goBack(),
          });
        } else if (outcome === "wentBack") say(t("backup.wentBack"));
        else if (outcome === "failed") fail(t("backup.failed"));
        else if (outcome === "stuck") fail(t("backup.stuck"));
      },
      (e: unknown) => fail(toUiError(e).message),
    );
  }, [api, fail, goBack, ready, reload, say]);

  return {
    status,
    busy,
    preview,
    create: () =>
      run("create", async () => {
        if (await api.create(backupName(new Date()))) say(t("backup.saved"));
      }),
    pick: () =>
      run("read", async () => {
        const path = await api.pick();
        if (!path) return;
        const content = await api.preview(path);
        setPreview({ file: path.split(/[\\/]/).pop() || path, content });
      }),
    cancel: () => {
      const id = preview?.content.previewId;
      setPreview(null);
      if (id) api.cancelPreview(id).catch(() => {});
    },
    restore: () =>
      run("restart", async () => {
        if (!preview) return;
        try {
          await api.restore(preview.content.previewId);
        } finally {
          setPreview(null);
        }
      }),
    goBack,
  };
}
