// Mục "Sao lưu": lưu mọi thứ ra một file, khôi phục từ file, quay về bản trước.
import { useState } from "react";
import { getLang, t } from "../../i18n";
import { AskDialog } from "../../ui/AskDialog";
import type { Backup } from "./useBackup";

const day = (ms: number) =>
  new Date(ms).toLocaleString(getLang() === "en" ? "en-GB" : "vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  });

export function BackupPage({ backup: b }: { backup: Backup }) {
  const [askBack, setAskBack] = useState(false);
  const last = b.status?.lastBackupMs;
  const idle = b.busy === null;
  return (
    <div data-backup>
      <p className="muted lead">{t("backup.lead")}</p>
      <section className="card option">
        <div>
          <h3>{t("backup.save")}</h3>
          <p className="muted">{t("backup.saveText")}</p>
          <p className="muted small" data-last-backup>
            {last
              ? t("backup.last", undefined, { when: day(last) })
              : t("backup.never")}
          </p>
        </div>
        <button
          type="button"
          className="btn primary"
          data-backup-create
          disabled={!idle}
          onClick={() => void b.create()}
        >
          {t(b.busy === "create" ? "backup.saving" : "backup.saveButton")}
        </button>
      </section>
      <section className="card option">
        <div>
          <h3>{t("backup.restore")}</h3>
          <p className="muted">{t("backup.restoreText")}</p>
        </div>
        <button
          type="button"
          className="btn"
          data-backup-pick
          disabled={!idle}
          onClick={() => void b.pick()}
        >
          {t(b.busy === "read" ? "backup.reading" : "backup.pick")}
        </button>
      </section>
      {b.status?.canGoBack && (
        <section className="card option">
          <div>
            <h3>{t("backup.back")}</h3>
            <p className="muted">{t("backup.backText")}</p>
          </div>
          <button
            type="button"
            className="btn"
            data-backup-back
            disabled={!idle}
            onClick={() => setAskBack(true)}
          >
            {t("backup.backButton")}
          </button>
        </section>
      )}
      {askBack && (
        <AskDialog
          title={t("backup.backAsk")}
          no={t("cancel")}
          yes={t("backup.backYes")}
          busy={!idle}
          onNo={() => setAskBack(false)}
          onYes={() => void b.goBack().then(() => setAskBack(false))}
        >
          <p>{t("backup.backAskText")}</p>
        </AskDialog>
      )}
      {b.preview && (
        <AskDialog
          title={t("backup.ask")}
          file={b.preview.file}
          no={t("cancel")}
          yes={t(b.busy === "restart" ? "backup.restarting" : "backup.yes")}
          busy={!idle}
          onNo={b.cancel}
          onYes={() => void b.restore()}
        >
          <p>
            {t("backup.askText", undefined, {
              when: day(b.preview.content.createdMs),
              scenes: String(b.preview.content.scenes),
              plugins: String(b.preview.content.plugins),
            })}
          </p>
          <p>{t("backup.askTrust")}</p>
        </AskDialog>
      )}
    </div>
  );
}
