// Hỏi trước khi gỡ plugin khỏi máy; xóa dữ liệu của nó là lựa chọn riêng, mặc định không.
import { useState } from "react";
import type { Plugin } from "../../api/client";
import { t } from "../../i18n";
import { AskDialog } from "../../ui/AskDialog";
import { nameOfPlugin } from "../scenes/instances";

export function UninstallDialog({
  plugin,
  uses,
  busy,
  onNo,
  onYes,
}: {
  plugin: Plugin;
  /** Số chỗ đang dùng plugin, tính mọi cảnh. */
  uses: number;
  busy: boolean;
  onNo(): void;
  onYes(eraseData: boolean): void;
}) {
  const [erase, setErase] = useState(false);
  const name = nameOfPlugin(plugin, plugin.id);
  const effect = plugin.hidesBuiltin
    ? "uninstall.builtinBack"
    : uses > 0
      ? "uninstall.used"
      : "uninstall.unused";
  return (
    <AskDialog
      title={t(
        plugin.hidesBuiltin ? "uninstall.builtinTitle" : "uninstall.title",
        undefined,
        { name },
      )}
      no={t("cancel")}
      yes={t(erase ? "uninstall.yesErase" : "uninstall.yes")}
      danger
      busy={busy}
      onNo={onNo}
      onYes={() => onYes(erase)}
    >
      <p>{t(effect, undefined, { count: String(uses) })}</p>
      {plugin.source === "dev" && <p>{t("uninstall.dev")}</p>}
      <label className="erase">
        <input
          type="checkbox"
          data-erase
          checked={erase}
          onChange={(e) => setErase(e.target.checked)}
        />
        <span>
          <strong>{t("uninstall.erase")}</strong>
          <small>{t(erase ? "uninstall.eraseOn" : "uninstall.eraseOff")}</small>
        </span>
      </label>
    </AskDialog>
  );
}
